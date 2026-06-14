import { describe, it, expect } from "vitest";
import { BESTIARY, getCreature } from "../../src/sim/bestiary";
import { ORBIUM } from "../../src/sim/types";

// covers AC8 — bestiary ledger schema.

const KINDS = new Set(["conway", "lenia"]);
const TAGS = new Set(["established-fact", "model-result", "analogy", "open-question"]);
const BEHAVIORS = new Set(["persists", "glides", "oscillates"]);

describe("AC8 bestiary has >=6 creatures (>=2 Conway, >=4 Lenia incl. Orbium)", () => {
  it("has at least 6 entries", () => {
    expect(BESTIARY.length).toBeGreaterThanOrEqual(6);
  });

  it("has >=2 Conway patterns and >=4 Lenia creatures", () => {
    const conway = BESTIARY.filter((c) => c.kind === "conway");
    const lenia = BESTIARY.filter((c) => c.kind === "lenia");
    expect(conway.length).toBeGreaterThanOrEqual(2);
    expect(lenia.length).toBeGreaterThanOrEqual(4);
  });

  it("includes Orbium at the EXACT pinned params", () => {
    const orb = getCreature("orbium");
    expect(orb).toBeTruthy();
    expect(orb!.kind).toBe("lenia");
    expect(orb!.params).toEqual({
      R: ORBIUM.R,
      mu: ORBIUM.mu,
      sigma: ORBIUM.sigma,
      dt: ORBIUM.dt,
      beta: [...ORBIUM.beta],
    });
  });
});

describe("AC8 every creature is well-formed", () => {
  it("has valid kind/tag/behavior, unique non-empty id/name, non-empty pattern", () => {
    const ids = new Set<string>();
    for (const c of BESTIARY) {
      expect(c.id.length).toBeGreaterThan(0);
      expect(ids.has(c.id)).toBe(false);
      ids.add(c.id);
      expect(c.name.length).toBeGreaterThan(0);
      expect(c.description.length).toBeGreaterThan(0);
      expect(KINDS.has(c.kind)).toBe(true);
      expect(TAGS.has(c.tag)).toBe(true);
      expect(BEHAVIORS.has(c.behavior)).toBe(true);
      // pattern non-empty: dims match cell count and at least one live cell
      expect(c.pattern.w).toBeGreaterThan(0);
      expect(c.pattern.h).toBeGreaterThan(0);
      expect(c.pattern.cells.length).toBe(c.pattern.w * c.pattern.h);
      const sum = c.pattern.cells.reduce((a, b) => a + b, 0);
      expect(sum).toBeGreaterThan(0);
      // Lenia creatures carry params; Conway do not need them
      if (c.kind === "lenia") expect(c.params).toBeTruthy();
    }
  });
});
