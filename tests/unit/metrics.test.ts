import { describe, it, expect } from "vitest";
import { mass, centerOfMass, detectStructures } from "../../src/sim/metrics";
import type { Grid } from "../../src/sim/types";

// Supports AC3/AC4 — mass, toroidal-aware COM, connected-component structure detection.

describe("mass = sum of field", () => {
  it("sums all cells", () => {
    const f = new Float32Array([0.1, 0.2, 0.3, 0.4]);
    expect(mass(f)).toBeCloseTo(1.0, 6);
  });
});

describe("toroidal center of mass", () => {
  const grid: Grid = { width: 8, height: 8 };

  it("locates a single bright cell", () => {
    const f = new Float32Array(64);
    f[3 * 8 + 5] = 1; // (x=5,y=3)
    const [cx, cy] = centerOfMass(f, grid);
    expect(cx).toBeCloseTo(5, 6);
    expect(cy).toBeCloseTo(3, 6);
  });

  it("wraps across the seam (two cells straddling x=0/x=7 average near the edge, not the middle)", () => {
    const f = new Float32Array(64);
    f[0 * 8 + 0] = 1; // x=0
    f[0 * 8 + 7] = 1; // x=7  — adjacent across the torus
    const [cx] = centerOfMass(f, grid);
    // toroidal mean is at the seam (~7.5 mod 8), NOT 3.5
    const nearSeam = Math.min(((cx % 8) + 8) % 8, 8 - (((cx % 8) + 8) % 8));
    expect(Math.min(Math.abs(cx - 7.5), Math.abs(cx + 0.5))).toBeLessThan(0.001);
    expect(nearSeam).toBeGreaterThan(0); // sanity
  });
});

describe("structure detection: connected components above threshold", () => {
  const grid: Grid = { width: 16, height: 16 };

  it("finds two separated blobs", () => {
    const f = new Float32Array(256);
    const set = (x: number, y: number) => {
      f[y * 16 + x] = 0.9;
    };
    // blob A near (2,2)
    set(2, 2);
    set(3, 2);
    set(2, 3);
    // blob B near (12,12)
    set(12, 12);
    set(13, 12);
    set(12, 13);
    const s = detectStructures(f, grid, 0.1);
    expect(s.count).toBe(2);
    expect(s.components.length).toBe(2);
    for (const c of s.components) {
      expect(c.mass).toBeGreaterThan(0);
      expect(c.cellCount).toBe(3);
    }
  });

  it("a grid-filling field is one big component (extent ~ whole grid)", () => {
    const f = new Float32Array(256).fill(0.5);
    const s = detectStructures(f, grid, 0.1);
    expect(s.count).toBe(1);
    expect(s.components[0].extentFrac).toBeGreaterThan(0.9);
  });

  it("treats components as connected across the toroidal seam", () => {
    const f = new Float32Array(256);
    f[5 * 16 + 0] = 0.9;
    f[5 * 16 + 15] = 0.9; // adjacent across the seam → one component
    const s = detectStructures(f, grid, 0.1);
    expect(s.count).toBe(1);
  });
});
