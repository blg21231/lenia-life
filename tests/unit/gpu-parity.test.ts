import { describe, it, expect } from "vitest";
import { createDriver, webgpuAvailable } from "../../src/sim/gpu/index";
import { createCpuDriver } from "../../src/sim/gpu/index";
import { makeLenia, stepLenia, stamp } from "../../src/sim/lenia";
import { ORBIUM, type Grid, type LeniaParams } from "../../src/sim/types";
import { getCreature } from "../../src/sim/bestiary";

// covers AC5(b) / AC6 — in bare Node (no WebGPU) the auto driver resolves to the CPU
// backend running the IDENTICAL pure core; createDriver({backend:"cpu"}) is deterministic;
// where a hardware GPU exists, GPU↔core field parity ≤1e-3 (else SKIP WITH LOG, never fake).

function maxAbsDiff(a: Float32Array, b: Float32Array): number {
  let m = 0;
  for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i]));
  return m;
}

// Reproduce the pure core exactly the way the drivers boot it: Orbium centered.
function pureCore(size: number) {
  const grid: Grid = { width: size, height: size };
  const params: LeniaParams = { ...ORBIUM, beta: [...ORBIUM.beta] };
  const core = makeLenia(grid, params, new Float32Array(size * size));
  const orbium = getCreature("orbium");
  if (orbium) {
    if (orbium.params) Object.assign(core.params, orbium.params, { beta: [...orbium.params.beta] });
    const p = orbium.pattern;
    stamp(core, p.w, p.h, p.cells, Math.floor((size - p.w) / 2), Math.floor((size - p.h) / 2));
  }
  return core;
}

describe("AC5b/AC6 auto driver in bare Node falls back to the identical CPU core", () => {
  it("createDriver({backend:'auto'}) resolves backend 'cpu' here (no hardware WebGPU)", async () => {
    const hw = await webgpuAvailable();
    const driver = await createDriver({ backend: "auto", size: 64 });
    if (!hw) {
      expect(driver.backend).toBe("cpu");
    } else {
      // a hardware GPU would legitimately give "webgpu"; both honor the same contract.
      expect(["cpu", "webgpu"]).toContain(driver.backend);
    }
    driver.dispose();
  });

  it("the CPU driver's field equals the pure core over a horizon (same boot/params/seed)", async () => {
    const size = 64;
    const driver = await createDriver({ backend: "cpu", size });
    expect(driver.backend).toBe("cpu");
    const core = pureCore(size);

    const N = 30;
    for (let s = 0; s < N; s++) {
      driver.step();
      stepLenia(core);
      expect(maxAbsDiff(driver.field(), core.field)).toBe(0);
    }
    driver.dispose();
  });
});

describe("AC5(a tie-in) the CPU driver is seeded-deterministic", () => {
  it("two CPU drivers from the same reset seed produce identical fields", () => {
    const a = createCpuDriver({ size: 48 });
    const b = createCpuDriver({ size: 48 });
    a.reset(123);
    b.reset(123);
    for (let s = 0; s < 25; s++) {
      a.step();
      b.step();
    }
    expect(Array.from(a.field())).toEqual(Array.from(b.field()));
    a.dispose();
    b.dispose();
  });
});

describe("AC5b GPU↔core parity (hardware-gated)", () => {
  it("the WebGPU compute path reproduces the pure core ≤1e-3 max-abs, or skips with log", async () => {
    const hw = await webgpuAvailable();
    if (!hw) {
      // eslint-disable-next-line no-console
      console.log(
        "[gpu-parity] SKIP: no hardware WebGPU adapter in this environment (software/fallback rejected by metadata). GPU↔core parity asserted in tests/e2e/gpu.spec.ts where a real adapter exists.",
      );
      expect(hw).toBe(false);
      return;
    }
    const size = 1024;
    const driver = await createDriver({ backend: "auto", size });
    expect(driver.backend).toBe("webgpu");
    const core = pureCore(size);
    const flush = (driver as { flush?: () => Promise<void> }).flush;

    const N = 20;
    for (let s = 0; s < N; s++) {
      driver.step();
      stepLenia(core);
    }
    if (flush) await flush.call(driver);
    const diff = maxAbsDiff(driver.field(), core.field);
    // eslint-disable-next-line no-console
    console.log(`[gpu-parity] hardware WebGPU ${size}² over ${N} steps: max-abs diff = ${diff}`);
    expect(diff).toBeLessThanOrEqual(1e-3);
    driver.dispose();
  });
});
