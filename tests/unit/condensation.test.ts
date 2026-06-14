import { describe, it, expect } from "vitest";
import {
  VIABLE_PARAMS,
  STERILE_PARAMS,
  COND,
  coherentSeed,
  scramble,
  countPersistentStructures,
} from "../../src/sim/condensation";
import type { Grid } from "../../src/sim/types";

// covers AC4 — genuine self-organization: localized persistent organism-like
// structures condense from noise at viable params; sterile → 0; scramble locality control.

const grid: Grid = { width: COND.N, height: COND.N };

describe("AC4 order from noise: viable params condense >=1 localized persistent structure", () => {
  it("the coherent viable seed yields >=1 organism-like structure", () => {
    const seed = coherentSeed(grid, COND.viableSeed, COND.blur, COND.amp);
    const n = countPersistentStructures(grid, VIABLE_PARAMS, seed);
    // eslint-disable-next-line no-console
    console.log(`AC4 viable (coherent): ${n} localized persistent structures`);
    expect(n).toBeGreaterThanOrEqual(1);
  });
});

describe("AC4 sterile control: a dead parameter set yields ZERO structures", () => {
  it("sterile params produce no persistent structures", () => {
    const seed = coherentSeed(grid, COND.viableSeed, COND.blur, COND.amp);
    const n = countPersistentStructures(grid, STERILE_PARAMS, seed);
    // eslint-disable-next-line no-console
    console.log(`AC4 sterile: ${n} structures`);
    expect(n).toBe(0);
  });
});

describe("AC4 locality control: scrambled seed yields strictly FEWER structures than coherent", () => {
  it("mean scrambled count < coherent count (averaged over scramble realizations)", () => {
    const seed = coherentSeed(grid, COND.viableSeed, COND.blur, COND.amp);
    const coherent = countPersistentStructures(grid, VIABLE_PARAMS, seed);
    const scrambleSeeds = [101, 202, 303];
    const scrambled = scrambleSeeds.map((ss) =>
      countPersistentStructures(grid, VIABLE_PARAMS, scramble(seed, ss)),
    );
    const meanScrambled = scrambled.reduce((a, b) => a + b, 0) / scrambled.length;
    // eslint-disable-next-line no-console
    console.log(`AC4 locality: coherent=${coherent}, scrambled=[${scrambled}] mean=${meanScrambled}`);
    expect(meanScrambled).toBeLessThan(coherent);
  });
});
