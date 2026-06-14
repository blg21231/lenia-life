import { describe, it, expect } from "vitest";
import { makeLenia, stepLenia, randomField } from "../../src/sim/lenia";
import { makeLife, step as stepLife, hashCells, randomSoup } from "../../src/sim/life";
import { ORBIUM, type Grid } from "../../src/sim/types";

// covers AC5(a) — seeded-deterministic: same seed ⇒ bit-identical trajectory.

function fieldHash(f: Float32Array): number {
  // hash the raw float bits so any divergence is detected
  const view = new Uint32Array(f.buffer, f.byteOffset, f.length);
  let h = 0x811c9dc5;
  for (let i = 0; i < view.length; i++) {
    h ^= view[i] & 0xffffffff;
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

describe("AC5a Lenia core is bit-identical for the same seed", () => {
  it("two runs from the same seed produce identical field trajectories", () => {
    const grid: Grid = { width: 48, height: 48 };
    const N = 40;
    const params = { R: ORBIUM.R, mu: ORBIUM.mu, sigma: ORBIUM.sigma, dt: ORBIUM.dt, beta: [...ORBIUM.beta] };

    const a = makeLenia(grid, params, randomField(grid, 7, 0, 0.3));
    const b = makeLenia(grid, params, randomField(grid, 7, 0, 0.3));
    for (let s = 0; s < N; s++) {
      stepLenia(a);
      stepLenia(b);
      expect(fieldHash(a.field)).toBe(fieldHash(b.field));
    }
    // full array equality at the end
    expect(Array.from(a.field)).toEqual(Array.from(b.field));
  });

  it("a different seed diverges (sanity: the hash actually depends on the field)", () => {
    const grid: Grid = { width: 48, height: 48 };
    const params = { R: ORBIUM.R, mu: ORBIUM.mu, sigma: ORBIUM.sigma, dt: ORBIUM.dt, beta: [...ORBIUM.beta] };
    const a = makeLenia(grid, params, randomField(grid, 7, 0, 0.3));
    const b = makeLenia(grid, params, randomField(grid, 8, 0, 0.3));
    for (let s = 0; s < 20; s++) {
      stepLenia(a);
      stepLenia(b);
    }
    expect(fieldHash(a.field)).not.toBe(fieldHash(b.field));
  });
});

describe("AC5a Conway core is deterministic for the same seed", () => {
  it("two random soups from the same seed stay bit-identical", () => {
    const w = 32;
    const h = 32;
    const a = makeLife(w, h, randomSoup(w, h, 99, 0.4));
    const b = makeLife(w, h, randomSoup(w, h, 99, 0.4));
    for (let g = 0; g < 30; g++) {
      stepLife(a);
      stepLife(b);
      expect(hashCells(a.cells)).toBe(hashCells(b.cells));
    }
  });
});
