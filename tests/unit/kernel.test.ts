import { describe, it, expect } from "vitest";
import { makeKernel, kernelShell } from "../../src/sim/kernel";
import { ORBIUM } from "../../src/sim/types";

// covers AC2 — Lenia kernel is a normalized ring/shell.

describe("AC2 kernel integrates to 1 (normalized)", () => {
  it("sums to 1 within 1e-6 at Orbium R", () => {
    const k = makeKernel(ORBIUM.R, ORBIUM.beta);
    let sum = 0;
    for (let i = 0; i < k.weights.length; i++) sum += k.weights[i];
    expect(Math.abs(sum - 1)).toBeLessThan(1e-6);
  });
});

describe("AC2 kernel is ring-shaped (peak at r>0, ~0 at center and beyond R)", () => {
  it("center weight is ~0 and far weight is 0", () => {
    const R = ORBIUM.R;
    const k = makeKernel(R, ORBIUM.beta);
    const size = k.size;
    const c = (size - 1) / 2;
    const at = (dx: number, dy: number) => k.weights[(c + dy) * size + (c + dx)];
    // center contributes negligibly relative to the peak ring
    const center = at(0, 0);
    const ringPeak = Math.max(
      at(0, Math.round(R * 0.5)),
      at(Math.round(R * 0.5), 0),
      at(0, Math.round(R * 0.45)),
    );
    expect(center).toBeLessThan(ringPeak * 0.05);
    // beyond R (the grid corner, dist = R*sqrt(2) > R) the kernel is exactly 0
    expect(at(R, R)).toBe(0);
    // the edge midpoint (dist == R) is also 0 (boundary of support)
    expect(at(R, 0)).toBe(0);
  });

  it("the radial profile peaks at a nonzero radius", () => {
    // sample the shell function directly
    let bestR = -1;
    let best = -Infinity;
    for (let i = 1; i <= 100; i++) {
      const r = i / 100; // normalized radius in (0,1]
      const v = kernelShell(r, ORBIUM.beta);
      if (v > best) {
        best = v;
        bestR = r;
      }
    }
    expect(bestR).toBeGreaterThan(0.1);
    expect(bestR).toBeLessThan(0.9);
    expect(kernelShell(0.001, ORBIUM.beta)).toBeLessThan(best * 0.05);
  });
});

describe("AC2 multi-shell support via beta", () => {
  it("a two-shell beta still normalizes to 1", () => {
    const k = makeKernel(ORBIUM.R, [1, 0.5]);
    let sum = 0;
    for (const w of k.weights) sum += w;
    expect(Math.abs(sum - 1)).toBeLessThan(1e-6);
  });
});
