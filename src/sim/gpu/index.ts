// SHARED SEAM (Round 2) — the unified SimDriver factory the renderer consumes.
//
// Orchestrator seed: a WORKING CPU driver wrapping the canonical pure core (lenia.ts) so the renderer
// (workstream C) is never blocked. Workstream B ENHANCES this file: add a real WebGPU GPUComputePipeline
// backend (webgpu-lenia.ts) + capability detection, and have createDriver() select "webgpu" when a
// HARDWARE adapter is available, falling back to this CPU path (byte-for-byte the pure core). The
// renderer only ever calls createDriver — identical on both backends. Node-import-safe (no top-level
// navigator/GPU access).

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
import { makeLenia, stepLenia, stamp, randomField, type LeniaCore } from "../lenia";
import { mass as fieldMass, centerOfMass } from "../metrics";
import { getCreature } from "../bestiary";
import { createWebGpuDriver, isSoftwareAdapter } from "./webgpu-lenia";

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

/** CPU driver: the pure Lenia core wrapped to the SimDriver interface. Deterministic, always available. */
export function createCpuDriver(opts?: DriverOptions): SimDriver {
  const size = opts?.size ?? 256;
  const grid: Grid = { width: size, height: size };
  const params: LeniaParams = { ...ORBIUM, beta: [...ORBIUM.beta] };
  let core: LeniaCore = makeLenia(grid, params, new Float32Array(size * size));

  const loadCreature = (cr: Creature): void => {
    core.field.fill(0);
    if (cr.params) Object.assign(core.params, cr.params, { beta: [...cr.params.beta] });
    const p = cr.pattern;
    stamp(core, p.w, p.h, p.cells, Math.floor((size - p.w) / 2), Math.floor((size - p.h) / 2));
  };

  // boot with the canonical Orbium centered so something alive renders immediately.
  const orbium = getCreature("orbium");
  if (orbium) loadCreature(orbium);

  return {
    backend: "cpu",
    step() {
      stepLenia(core);
    },
    mass() {
      return fieldMass(core.field);
    },
    com() {
      return centerOfMass(core.field, core.grid);
    },
    coreFieldDownsampled(n: number) {
      return downsample(core.field, core.grid, n);
    },
    field() {
      return core.field;
    },
    ticks() {
      return core.step;
    },
    grid() {
      return core.grid;
    },
    brush(x: number, y: number, radius: number, amp: number) {
      const w = core.grid.width;
      const h = core.grid.height;
      for (let dy = -radius; dy <= radius; dy++)
        for (let dx = -radius; dx <= radius; dx++) {
          if (dx * dx + dy * dy > radius * radius) continue;
          const gx = ((Math.round(x) + dx) % w + w) % w;
          const gy = ((Math.round(y) + dy) % h + h) % h;
          core.field[gy * w + gx] = Math.min(1, core.field[gy * w + gx] + amp);
        }
    },
    setParam(name: ParamName, value: number) {
      if (name === "mu") core.params.mu = value;
      else if (name === "sigma") core.params.sigma = value;
      else if (name === "dt") core.params.dt = value;
      else if (name === "kernelRadius") core.params.R = value;
    },
    load(cr: Creature) {
      loadCreature(cr);
    },
    reset(seed: number) {
      core = makeLenia(core.grid, core.params, randomField(core.grid, seed, 0, 1));
    },
    dispose() {
      /* no GPU resources */
    },
  };
}

// ── WebGPU capability detection (metadata-only; never runs a compute probe) ──
// LESSON (build #1): headless Chromium exposes only a SwiftShader SOFTWARE WebGPU
// adapter on which a compute submission WEDGES the page event loop. So we detect via
// adapter metadata ONLY and REJECT software/fallback adapters, honoring an explicit
// globalThis.EE_FORCE_WEBGPU override. All navigator/GPU access is guarded so importing
// this module in bare Node (no navigator) never throws.

function gpuForced(): boolean {
  try {
    return Boolean((globalThis as { EE_FORCE_WEBGPU?: unknown }).EE_FORCE_WEBGPU);
  } catch {
    return false;
  }
}

function getGpu(): GPU | undefined {
  try {
    const nav = (globalThis as { navigator?: { gpu?: GPU } }).navigator;
    return nav?.gpu;
  } catch {
    return undefined;
  }
}

/** Resolve a HARDWARE adapter, or null. Rejects software/fallback adapters by metadata. */
async function acquireHardwareAdapter(): Promise<GPUAdapter | null> {
  const gpu = getGpu();
  if (!gpu) return null;
  let adapter: GPUAdapter | null = null;
  try {
    adapter = await gpu.requestAdapter({ powerPreference: "high-performance" });
  } catch {
    return null;
  }
  if (!adapter) return null;
  if (!gpuForced() && isSoftwareAdapter(adapter)) return null;
  return adapter;
}

/** True when a hardware (non-software) WebGPU adapter is reachable. Metadata-only; Node-safe. */
export async function webgpuAvailable(): Promise<boolean> {
  const adapter = await acquireHardwareAdapter();
  return adapter !== null;
}

/**
 * Create the simulation driver. When a HARDWARE WebGPU adapter is present and the caller
 * didn't force "cpu", return the real GPUComputePipeline driver at opts.size; otherwise
 * fall back to the deterministic CPU core (byte-for-byte the pure core). The renderer only
 * ever calls createDriver — identical on both backends.
 */
export async function createDriver(opts?: DriverOptions): Promise<SimDriver> {
  if (opts?.backend !== "cpu") {
    const adapter = await acquireHardwareAdapter();
    if (adapter) {
      try {
        const device = await adapter.requestDevice();
        return await createWebGpuDriver(device, opts);
      } catch {
        // device acquisition / pipeline build failed → safe fallback.
      }
    }
  }
  return createCpuDriver(opts);
}

interface PerfResult {
  backend: "webgpu" | "cpu";
  size: number;
  steps: number;
  stepsPerSec: number;
  hardwareGpu: boolean;
  timestamp: string;
}

/**
 * Step a ≥1024² field for ≥`steps` steps and report median steps/sec. Writes perf.json
 * (committed artifact, AC6 liveness floor) and logs to console. When no hardware GPU is
 * present (or process.env.CI), runs the CPU fallback at a reduced size so CI never hangs —
 * recording backend+size+rate HONESTLY.
 */
export async function runPerfProbe(opts?: { steps?: number; size?: number; writePath?: string }): Promise<PerfResult> {
  const steps = opts?.steps ?? 100;
  const hardwareGpu = await webgpuAvailable();
  const ci = (() => {
    try {
      return Boolean((globalThis as { process?: { env?: { CI?: string } } }).process?.env?.CI);
    } catch {
      return false;
    }
  })();

  // Full scale on hardware GPU; reduced size on GPU-less CI so the probe still RUNS.
  const fullSize = opts?.size ?? 1024;
  const size = hardwareGpu ? fullSize : ci ? 128 : 256;

  const driver = await createDriver({ backend: hardwareGpu ? "auto" : "cpu", size });

  // warmup
  driver.step();
  const flush = (driver as { flush?: () => Promise<void> }).flush;
  if (flush) await flush.call(driver);

  const perStep: number[] = [];
  for (let i = 0; i < steps; i++) {
    const t0 = (globalThis.performance ?? Date).now();
    driver.step();
    if (flush) await flush.call(driver);
    const t1 = (globalThis.performance ?? Date).now();
    perStep.push(t1 - t0);
  }
  driver.dispose();

  perStep.sort((a, b) => a - b);
  const medianMs = perStep[Math.floor(perStep.length / 2)] || 1e-6;
  const stepsPerSec = 1000 / medianMs;

  const result: PerfResult = {
    backend: driver.backend,
    size,
    steps,
    stepsPerSec: Math.round(stepsPerSec * 100) / 100,
    hardwareGpu,
    timestamp: new Date().toISOString(),
  };

  // Write perf.json when a filesystem is available (Node); browser probe just logs.
  // The node:fs/path imports are obscured from Vite's static analyzer (via a runtime
  // specifier) so the browser bundle never externalizes node builtins (keeps build clean).
  const writePath = opts?.writePath;
  try {
    const proc = (globalThis as { process?: { cwd?: () => string } }).process;
    if (proc?.cwd) {
      const dyn = (s: string) => import(/* @vite-ignore */ s);
      const fs = (await dyn("node:fs")) as typeof import("node:fs");
      const path = (await dyn("node:path")) as typeof import("node:path");
      const out = writePath ?? path.join(proc.cwd(), "perf.json");
      fs.writeFileSync(out, JSON.stringify(result, null, 2) + "\n");
    }
  } catch {
    // browser / no fs — console output below is the record.
  }

  // eslint-disable-next-line no-console
  console.log(
    `[perf] backend=${result.backend} size=${result.size} steps=${result.steps} rate=${result.stepsPerSec}/s hardwareGpu=${result.hardwareGpu}`,
  );
  return result;
}
