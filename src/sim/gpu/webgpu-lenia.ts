// Real WebGPU compute path for Lenia. A GPUComputePipeline runs the SAME update the
// pure core runs — A ← clip(A + dt·G(K∗A), 0, 1) — over a ≥1024×1024 toroidal field,
// reproducing src/sim/lenia.ts within ≤1e-3 max-abs per cell (PRD AC5(b)/AC6).
//
// Parity strategy: we upload the EXACT kernel weights produced by the pure core's
// makeKernel() (same ring/shell, same normalization) and convolve them in WGSL with
// the same toroidal wrap + the same growth bell (2·exp(−d²/2σ²) − 1) + the same clip.
// Identical math ⇒ identical field to float precision; the only divergence is fp
// accumulation order, well under the 1e-3 tolerance over the measured horizon.
//
// Node-import-safe: this module references no navigator/GPU at import time. The driver
// is only constructed by createDriver() AFTER a hardware adapter has been resolved.

import type {
  Creature,
  DriverOptions,
  Field,
  Grid,
  LeniaParams,
  ParamName,
  SimDriver,
} from "../types";
import { ORBIUM } from "../types";
import { makeKernel } from "../kernel";
import { mass as fieldMass, centerOfMass } from "../metrics";
import { stamp, makeLenia, randomField, type LeniaCore } from "../lenia";
import { getCreature } from "../bestiary";

function downsample(field: Field, grid: Grid, n: number): Float32Array {
  const out = new Float32Array(n * n);
  const bw = grid.width / n;
  const bh = grid.height / n;
  for (let oy = 0; oy < n; oy++) {
    for (let ox = 0; ox < n; ox++) {
      let s = 0;
      let c = 0;
      const x0 = Math.floor(ox * bw);
      const x1 = Math.max(x0 + 1, Math.floor((ox + 1) * bw));
      const y0 = Math.floor(oy * bh);
      const y1 = Math.max(y0 + 1, Math.floor((oy + 1) * bh));
      for (let y = y0; y < y1 && y < grid.height; y++)
        for (let x = x0; x < x1 && x < grid.width; x++) {
          s += field[y * grid.width + x];
          c++;
        }
      out[oy * n + ox] = c > 0 ? s / c : 0;
    }
  }
  return out;
}

const WG = 16; // 16×16 workgroup

// writeBuffer's typed-array overload is ArrayBuffer-strict in @webgpu/types; our views are
// always plain-ArrayBuffer-backed at runtime. Narrow via the source's underlying buffer.
function bufSrc(v: Float32Array): ArrayBuffer {
  return v.buffer as ArrayBuffer;
}

// The compute shader. ping → pong, one Lenia step. Kernel weights live in a storage
// buffer (size = (2R+1)²); the offset table (dx,dy) is implicit from the index.
function makeShader(): string {
  return /* wgsl */ `
struct Params {
  width: u32,
  height: u32,
  ksize: u32,   // 2R+1
  mu: f32,
  sigma: f32,
  dt: f32,
  disableGrowth: u32,
  _pad: u32,
};

@group(0) @binding(0) var<storage, read>        src: array<f32>;
@group(0) @binding(1) var<storage, read_write>  dst: array<f32>;
@group(0) @binding(2) var<storage, read>        kernel: array<f32>;
@group(0) @binding(3) var<uniform>              P: Params;

fn growth(u: f32) -> f32 {
  let d = u - P.mu;
  return 2.0 * exp(-(d * d) / (2.0 * P.sigma * P.sigma)) - 1.0;
}

@compute @workgroup_size(${WG}, ${WG})
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let w = P.width;
  let h = P.height;
  if (gid.x >= w || gid.y >= h) { return; }
  let x = i32(gid.x);
  let y = i32(gid.y);
  let R = i32((P.ksize - 1u) / 2u);
  let ks = i32(P.ksize);

  var acc: f32 = 0.0;
  for (var ky: i32 = 0; ky < ks; ky = ky + 1) {
    let sy = (y + (ky - R) + i32(h)) % i32(h);
    for (var kx: i32 = 0; kx < ks; kx = kx + 1) {
      let kw = kernel[ky * ks + kx];
      if (kw == 0.0) { continue; }
      let sx = (x + (kx - R) + i32(w)) % i32(w);
      acc = acc + src[sy * i32(w) + sx] * kw;
    }
  }

  var g: f32 = 0.0;
  if (P.disableGrowth == 0u) { g = growth(acc); }
  let i = y * i32(w) + x;
  var v = src[i] + P.dt * g;
  if (v < 0.0) { v = 0.0; } else if (v > 1.0) { v = 1.0; }
  dst[i] = v;
}
`;
}

/** Reject software/fallback adapters by metadata only — never run a compute probe
 *  (a SwiftShader submission wedges the headless event loop; lesson from build #1). */
export function isSoftwareAdapter(adapter: GPUAdapter): boolean {
  const meta = adapter as unknown as {
    isFallbackAdapter?: boolean;
    info?: { vendor?: string; architecture?: string; description?: string };
  };
  if (meta.isFallbackAdapter) return true;
  const info = meta.info;
  if (info) {
    const blob = `${info.vendor ?? ""} ${info.architecture ?? ""} ${info.description ?? ""}`;
    if (/swiftshader|software|llvmpipe|microsoft basic/i.test(blob)) return true;
  }
  return false;
}

interface GpuResources {
  device: GPUDevice;
  pipeline: GPUComputePipeline;
  ping: GPUBuffer;
  pong: GPUBuffer;
  kernelBuf: GPUBuffer;
  paramBuf: GPUBuffer;
  readBuf: GPUBuffer;
  bindPingToPong: GPUBindGroup;
  bindPongToPing: GPUBindGroup;
}

/**
 * Build the full WebGPU SimDriver on an already-acquired hardware device.
 * `coreMirror` is a CPU LeniaCore at the same grid/params used ONLY for mass/com/field
 * readback convenience — no, we read the real GPU buffers back; the mirror is the seed.
 */
export async function createWebGpuDriver(device: GPUDevice, opts?: DriverOptions): Promise<SimDriver> {
  const size = opts?.size ?? 1024;
  const grid: Grid = { width: size, height: size };
  const n = size * size;
  const params: LeniaParams = { ...ORBIUM, beta: [...ORBIUM.beta] };

  // A CPU core mirror provides the kernel + creature stamping in exactly the core's form.
  let core: LeniaCore = makeLenia(grid, params, new Float32Array(n));

  let kernel = makeKernel(params.R, params.beta);

  const module = device.createShaderModule({ code: makeShader() });
  const pipeline = device.createComputePipeline({
    layout: "auto",
    compute: { module, entryPoint: "main" },
  });

  const STORAGE = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST;
  const ping = device.createBuffer({ size: n * 4, usage: STORAGE });
  const pong = device.createBuffer({ size: n * 4, usage: STORAGE });
  let kernelBuf = device.createBuffer({ size: kernel.weights.length * 4, usage: STORAGE });
  const paramBuf = device.createBuffer({ size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const readBuf = device.createBuffer({ size: n * 4, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });

  let res: GpuResources = {
    device,
    pipeline,
    ping,
    pong,
    kernelBuf,
    paramBuf,
    readBuf,
    bindPingToPong: makeBind(device, pipeline, ping, pong, kernelBuf, paramBuf),
    bindPongToPing: makeBind(device, pipeline, pong, ping, kernelBuf, paramBuf),
  };

  // CPU-side shadow of the current field; kept in sync so mass/com/field never need a
  // readback on the hot path (readback is available via flush() + field()).
  let shadow = new Float32Array(n);
  let ticks = 0;
  let disableGrowth = false;

  function uploadKernel(): void {
    if (kernel.weights.length * 4 !== res.kernelBuf.size) {
      res.kernelBuf.destroy();
      kernelBuf = device.createBuffer({ size: kernel.weights.length * 4, usage: STORAGE });
      res = {
        ...res,
        kernelBuf,
        bindPingToPong: makeBind(device, pipeline, res.ping, res.pong, kernelBuf, res.paramBuf),
        bindPongToPing: makeBind(device, pipeline, res.pong, res.ping, kernelBuf, res.paramBuf),
      };
    }
    device.queue.writeBuffer(res.kernelBuf, 0, bufSrc(kernel.weights));
  }

  function uploadField(): void {
    shadow = Float32Array.from(core.field);
    device.queue.writeBuffer(res.ping, 0, bufSrc(shadow));
    pingHoldsCurrent = true;
  }

  function uploadParams(): void {
    const buf = new ArrayBuffer(32);
    const u = new Uint32Array(buf);
    const f = new Float32Array(buf);
    u[0] = grid.width;
    u[1] = grid.height;
    u[2] = kernel.size;
    f[3] = core.params.mu;
    f[4] = core.params.sigma;
    f[5] = core.params.dt;
    u[6] = disableGrowth ? 1 : 0;
    device.queue.writeBuffer(res.paramBuf, 0, buf);
  }

  let pingHoldsCurrent = true; // which buffer holds the live field

  uploadKernel();
  uploadField();
  uploadParams();

  // boot with the canonical Orbium centered (mirrors the CPU driver's first-frame liveness).
  const orbium = getCreature("orbium");
  if (orbium) loadCreature(orbium);

  function loadCreature(cr: Creature): void {
    core.field.fill(0);
    if (cr.params) {
      Object.assign(core.params, cr.params, { beta: [...cr.params.beta] });
      kernel = makeKernel(core.params.R, core.params.beta);
      core = makeLenia(grid, core.params, new Float32Array(n));
      uploadKernel();
    }
    const p = cr.pattern;
    stamp(core, p.w, p.h, p.cells, Math.floor((size - p.w) / 2), Math.floor((size - p.h) / 2));
    uploadField();
    uploadParams();
    ticks = 0;
  }

  const gx = Math.ceil(size / WG);

  function encodeStep(): void {
    const enc = device.createCommandEncoder();
    const pass = enc.beginComputePass();
    pass.setPipeline(res.pipeline);
    pass.setBindGroup(0, pingHoldsCurrent ? res.bindPingToPong : res.bindPongToPing);
    pass.dispatchWorkgroups(gx, gx);
    pass.end();
    device.queue.submit([enc.finish()]);
    pingHoldsCurrent = !pingHoldsCurrent;
    ticks++;
  }

  async function readback(): Promise<Float32Array> {
    const cur = pingHoldsCurrent ? res.ping : res.pong;
    const enc = device.createCommandEncoder();
    enc.copyBufferToBuffer(cur, 0, res.readBuf, 0, n * 4);
    device.queue.submit([enc.finish()]);
    await res.readBuf.mapAsync(GPUMapMode.READ);
    const mapped = new Float32Array(res.readBuf.getMappedRange().slice(0));
    res.readBuf.unmap();
    shadow = mapped;
    return mapped;
  }

  return {
    backend: "webgpu",
    step() {
      encodeStep();
    },
    // flush + sync the CPU shadow from the GPU (duck-typed like build #1's GPU driver).
    async flush() {
      await readback();
    },
    mass() {
      return fieldMass(shadow);
    },
    com() {
      return centerOfMass(shadow, grid);
    },
    coreFieldDownsampled(nn: number) {
      return downsample(shadow, grid, nn);
    },
    field() {
      return shadow;
    },
    ticks() {
      return ticks;
    },
    grid() {
      return grid;
    },
    brush(x: number, y: number, radius: number, amp: number) {
      const w = grid.width;
      const h = grid.height;
      for (let dy = -radius; dy <= radius; dy++)
        for (let dx = -radius; dx <= radius; dx++) {
          if (dx * dx + dy * dy > radius * radius) continue;
          const px = (((Math.round(x) + dx) % w) + w) % w;
          const py = (((Math.round(y) + dy) % h) + h) % h;
          const i = py * w + px;
          core.field[i] = Math.min(1, core.field[i] + amp);
        }
      uploadField();
    },
    setParam(name: ParamName, value: number) {
      if (name === "mu") core.params.mu = value;
      else if (name === "sigma") core.params.sigma = value;
      else if (name === "dt") core.params.dt = value;
      else if (name === "kernelRadius") {
        core.params.R = value;
        kernel = makeKernel(core.params.R, core.params.beta);
        uploadKernel();
      }
      uploadParams();
    },
    load(cr: Creature) {
      loadCreature(cr);
    },
    reset(seed: number) {
      core = makeLenia(grid, core.params, randomField(grid, seed, 0, 1));
      uploadField();
      uploadParams();
      ticks = 0;
    },
    // expose for the rule-causality control if ever needed by the renderer.
    setGrowthDisabled(d: boolean) {
      disableGrowth = d;
      uploadParams();
    },
    dispose() {
      res.ping.destroy();
      res.pong.destroy();
      res.kernelBuf.destroy();
      res.paramBuf.destroy();
      res.readBuf.destroy();
      device.destroy();
    },
  } as SimDriver & { flush(): Promise<void>; setGrowthDisabled(d: boolean): void };
}

function makeBind(
  device: GPUDevice,
  pipeline: GPUComputePipeline,
  read: GPUBuffer,
  write: GPUBuffer,
  kernelBuf: GPUBuffer,
  paramBuf: GPUBuffer,
): GPUBindGroup {
  return device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: read } },
      { binding: 1, resource: { buffer: write } },
      { binding: 2, resource: { buffer: kernelBuf } },
      { binding: 3, resource: { buffer: paramBuf } },
    ],
  });
}
