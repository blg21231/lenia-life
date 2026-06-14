import { describe, it, expect } from "vitest";
import { makeLenia, stepLenia, stamp, type LeniaCore } from "../../src/sim/lenia";
import { mass, centerOfMass } from "../../src/sim/metrics";
import { getCreature } from "../../src/sim/bestiary";
import { ORBIUM, type Grid } from "../../src/sim/types";

// covers AC3 — Orbium lives and moves (rule-driven, not scripted).

const N = 64;
const STEPS = 300;
const grid: Grid = { width: N, height: N };

function loadOrbium(): LeniaCore {
  const orb = getCreature("orbium")!;
  const core = makeLenia(grid, orb.params!, new Float32Array(N * N));
  stamp(core, orb.pattern.w, orb.pattern.h, orb.pattern.cells, 20, 20);
  return core;
}

// toroidal distance on one axis
function td(a: number, b: number, L: number): number {
  const d = Math.abs(a - b) % L;
  return Math.min(d, L - d);
}

describe("AC3 loaded Orbium params equal the pinned canonical values", () => {
  it("params === ORBIUM", () => {
    const orb = getCreature("orbium")!;
    expect(orb.params).toEqual({
      R: ORBIUM.R,
      mu: ORBIUM.mu,
      sigma: ORBIUM.sigma,
      dt: ORBIUM.dt,
      beta: [...ORBIUM.beta],
    });
  });
});

describe("AC3 Orbium persists (mass within ±25% the whole run) and stays in [0,1]", () => {
  it("mass band + field bounds over 300 steps", () => {
    const core = loadOrbium();
    const m0 = mass(core.field);
    for (let s = 0; s < STEPS; s++) {
      stepLenia(core);
      const m = mass(core.field);
      expect(m).toBeGreaterThan(0.75 * m0);
      expect(m).toBeLessThan(1.25 * m0);
      // field bounded every step
      let mn = Infinity;
      let mx = -Infinity;
      for (let i = 0; i < core.field.length; i++) {
        if (core.field[i] < mn) mn = core.field[i];
        if (core.field[i] > mx) mx = core.field[i];
      }
      expect(mn).toBeGreaterThanOrEqual(0);
      expect(mx).toBeLessThanOrEqual(1);
    }
  });
});

describe("AC3 Orbium is a soliton in motion (net displacement + constant velocity)", () => {
  it("net COM displacement >= 10 cells with speed CV <= 25% over >=5 segments", () => {
    const core = loadOrbium();
    const [x0, y0] = centerOfMass(core.field, grid);
    let prev: [number, number] = [x0, y0];
    const speeds: number[] = [];
    const SEG = 40;
    const segs = Math.floor(STEPS / SEG); // 7 segments
    for (let k = 0; k < segs; k++) {
      for (let s = 0; s < SEG; s++) stepLenia(core);
      const c = centerOfMass(core.field, grid);
      const d = Math.hypot(td(prev[0], c[0], N), td(prev[1], c[1], N));
      speeds.push(d / SEG);
      prev = c;
    }
    expect(speeds.length).toBeGreaterThanOrEqual(5);
    const [x1, y1] = prev;
    const net = Math.hypot(td(x0, x1, N), td(y0, y1, N));
    const mean = speeds.reduce((a, b) => a + b, 0) / speeds.length;
    const sd = Math.sqrt(speeds.reduce((a, b) => a + (b - mean) ** 2, 0) / speeds.length);
    const cv = sd / mean;
    // eslint-disable-next-line no-console
    console.log(`AC3 Orbium: net COM disp ${net.toFixed(2)} cells, speed CV ${cv.toFixed(3)}`);
    expect(net).toBeGreaterThanOrEqual(10);
    expect(cv).toBeLessThanOrEqual(0.25);
  });
});

describe("AC3 rule-causality control: G≡0 (rule disabled) ⇒ <1 cell displacement", () => {
  it("with growth neutralized, the same Orbium does not translate", () => {
    const core = loadOrbium();
    const [x0, y0] = centerOfMass(core.field, grid);
    for (let s = 0; s < STEPS; s++) stepLenia(core, true); // disableGrowth
    const [x1, y1] = centerOfMass(core.field, grid);
    const net = Math.hypot(td(x0, x1, N), td(y0, y1, N));
    // eslint-disable-next-line no-console
    console.log(`AC3 G≡0 control: net COM disp ${net.toFixed(4)} cells`);
    expect(net).toBeLessThan(1);
  });
});
