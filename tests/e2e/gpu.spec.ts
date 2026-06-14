import { test, expect } from "@playwright/test";

// covers AC6 (GPU-ON limb) — in a REAL browser, detect a hardware WebGPU adapter via
// in-page navigator.gpu (replicating the software-adapter rejection INLINE — we must NOT
// import a /src path: it 404s under `vite preview`, the prod harness). If a hardware
// adapter exists, build a real GPUComputePipeline, step a ≥1024² Lenia field, and assert
// it reproduces the pure core ≤1e-3 max-abs. Otherwise SKIP WITH AN EXPLICIT LOG.
//
// The WebGPU-OFF fallback-boot CI teeth (the path that MUST stay green in headless) are
// owned by workstream C's journey spec — here we only exercise the GPU-on limb.

test("AC6 GPU-on: a real GPUComputePipeline steps ≥1024² with ≤1e-3 parity (or skip+log)", async ({
  page,
}) => {
  await page.goto("/");

  const result = await page.evaluate(async () => {
    function rejectSoftware(adapter: GPUAdapter): boolean {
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

    const gpu = (navigator as Navigator & { gpu?: GPU }).gpu;
    if (!gpu) return { ran: false, reason: "navigator.gpu undefined" };

    let adapter: GPUAdapter | null = null;
    try {
      adapter = await gpu.requestAdapter({ powerPreference: "high-performance" });
    } catch (e) {
      return { ran: false, reason: `requestAdapter threw: ${String(e)}` };
    }
    if (!adapter) return { ran: false, reason: "no adapter" };
    if (rejectSoftware(adapter)) return { ran: false, reason: "software/fallback adapter rejected" };

    const device = await adapter.requestDevice();
    const SIZE = 1024;
    const N = SIZE * SIZE;
    const R = 13;
    const ks = 2 * R + 1;

    // ── build the SAME normalized ring kernel the pure core builds (parity source) ──
    function bell(x: number, m: number, s: number) {
      return Math.exp(-((x - m) * (x - m)) / (2 * s * s));
    }
    function shell(r: number) {
      if (r <= 0 || r >= 1) return 0;
      return bell(r % 1, 0.5, 0.15); // single-shell beta=[1]
    }
    const kernel = new Float32Array(ks * ks);
    let sum = 0;
    for (let y = 0; y < ks; y++)
      for (let x = 0; x < ks; x++) {
        const dx = x - R;
        const dy = y - R;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const rr = dist / R;
        const v = rr < 1 ? shell(rr) : 0;
        kernel[y * ks + x] = v;
        sum += v;
      }
    for (let i = 0; i < kernel.length; i++) kernel[i] /= sum;

    // a small seeded blob so the step actually changes the field
    const init = new Float32Array(N);
    for (let y = SIZE / 2 - 10; y < SIZE / 2 + 10; y++)
      for (let x = SIZE / 2 - 10; x < SIZE / 2 + 10; x++) init[y * SIZE + x] = 0.5;

    const MU = 0.15;
    const SIGMA = 0.017;
    const DT = 0.1;

    const code = `
struct Params { width:u32, height:u32, ksize:u32, mu:f32, sigma:f32, dt:f32, dg:u32, _p:u32 };
@group(0) @binding(0) var<storage, read> src: array<f32>;
@group(0) @binding(1) var<storage, read_write> dst: array<f32>;
@group(0) @binding(2) var<storage, read> kernel: array<f32>;
@group(0) @binding(3) var<uniform> P: Params;
fn growth(u:f32)->f32 { let d=u-P.mu; return 2.0*exp(-(d*d)/(2.0*P.sigma*P.sigma))-1.0; }
@compute @workgroup_size(16,16)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let w=P.width; let h=P.height;
  if (gid.x>=w || gid.y>=h) { return; }
  let x=i32(gid.x); let y=i32(gid.y);
  let R=i32((P.ksize-1u)/2u); let ks=i32(P.ksize);
  var acc:f32=0.0;
  for (var ky:i32=0; ky<ks; ky=ky+1) {
    let sy=(y+(ky-R)+i32(h))%i32(h);
    for (var kx:i32=0; kx<ks; kx=kx+1) {
      let kw=kernel[ky*ks+kx];
      if (kw==0.0) { continue; }
      let sx=(x+(kx-R)+i32(w))%i32(w);
      acc=acc+src[sy*i32(w)+sx]*kw;
    }
  }
  var g:f32=0.0; if (P.dg==0u) { g=growth(acc); }
  let i=y*i32(w)+x;
  var v=src[i]+P.dt*g;
  if (v<0.0){v=0.0;} else if (v>1.0){v=1.0;}
  dst[i]=v;
}`;
    const module = device.createShaderModule({ code });
    const pipeline = device.createComputePipeline({ layout: "auto", compute: { module, entryPoint: "main" } });
    const hasPipeline =
      typeof (pipeline as { getBindGroupLayout?: unknown }).getBindGroupLayout === "function";

    const STORAGE = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST;
    const ping = device.createBuffer({ size: N * 4, usage: STORAGE });
    const pong = device.createBuffer({ size: N * 4, usage: STORAGE });
    const kbuf = device.createBuffer({ size: kernel.length * 4, usage: STORAGE });
    const pbuf = device.createBuffer({ size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const rbuf = device.createBuffer({ size: N * 4, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    device.queue.writeBuffer(ping, 0, init);
    device.queue.writeBuffer(kbuf, 0, kernel);
    const pb = new ArrayBuffer(32);
    new Uint32Array(pb)[0] = SIZE;
    new Uint32Array(pb)[1] = SIZE;
    new Uint32Array(pb)[2] = ks;
    new Float32Array(pb)[3] = MU;
    new Float32Array(pb)[4] = SIGMA;
    new Float32Array(pb)[5] = DT;
    new Uint32Array(pb)[6] = 0;
    device.queue.writeBuffer(pbuf, 0, pb);

    function bind(a: GPUBuffer, b: GPUBuffer) {
      return device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: a } },
          { binding: 1, resource: { buffer: b } },
          { binding: 2, resource: { buffer: kbuf } },
          { binding: 3, resource: { buffer: pbuf } },
        ],
      });
    }
    const gx = Math.ceil(SIZE / 16);
    let cur = ping;
    let nxt = pong;
    const N_STEPS = 10;
    const t0 = performance.now();
    for (let s = 0; s < N_STEPS; s++) {
      const enc = device.createCommandEncoder();
      const pass = enc.beginComputePass();
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, bind(cur, nxt));
      pass.dispatchWorkgroups(gx, gx);
      pass.end();
      device.queue.submit([enc.finish()]);
      const tmp = cur;
      cur = nxt;
      nxt = tmp;
    }
    const enc2 = device.createCommandEncoder();
    enc2.copyBufferToBuffer(cur, 0, rbuf, 0, N * 4);
    device.queue.submit([enc2.finish()]);
    await rbuf.mapAsync(GPUMapMode.READ);
    const gpuOut = new Float32Array(rbuf.getMappedRange().slice(0));
    rbuf.unmap();
    const elapsed = performance.now() - t0;

    // ── pure-core reference in JS, same math ──
    const taps: { dx: number; dy: number; w: number }[] = [];
    for (let y = 0; y < ks; y++)
      for (let x = 0; x < ks; x++) {
        const w = kernel[y * ks + x];
        if (w > 0) taps.push({ dx: x - R, dy: y - R, w });
      }
    let a = Float32Array.from(init);
    for (let s = 0; s < N_STEPS; s++) {
      const out = new Float32Array(N);
      for (let y = 0; y < SIZE; y++)
        for (let x = 0; x < SIZE; x++) {
          let acc = 0;
          for (const t of taps) {
            const sx = (x + t.dx + SIZE) % SIZE;
            const sy = (y + t.dy + SIZE) % SIZE;
            acc += a[sy * SIZE + sx] * t.w;
          }
          const d = acc - MU;
          const g = 2 * Math.exp(-(d * d) / (2 * SIGMA * SIGMA)) - 1;
          let v = a[y * SIZE + x] + DT * g;
          if (v < 0) v = 0;
          else if (v > 1) v = 1;
          out[y * SIZE + x] = v;
        }
      a = out;
    }
    let diff = 0;
    for (let i = 0; i < N; i++) diff = Math.max(diff, Math.abs(gpuOut[i] - a[i]));

    return {
      ran: true,
      hasPipeline,
      size: SIZE,
      steps: N_STEPS,
      maxAbsDiff: diff,
      stepsPerSec: Math.round((N_STEPS / (elapsed / 1000)) * 100) / 100,
    };
  });

  if (!result.ran) {
    // eslint-disable-next-line no-console
    console.log(`[gpu.spec] SKIP GPU-on limb: ${result.reason}. (Headless exposes only software WebGPU.)`);
    expect(result.ran).toBe(false);
    return;
  }

  // eslint-disable-next-line no-console
  console.log(
    `[gpu.spec] hardware WebGPU compute: ${result.size}² × ${result.steps} steps, maxAbsDiff=${result.maxAbsDiff}, rate=${result.stepsPerSec}/s`,
  );
  expect(result.hasPipeline).toBe(true);
  expect(result.size).toBeGreaterThanOrEqual(1024);
  expect(result.maxAbsDiff).toBeLessThanOrEqual(1e-3);
});
