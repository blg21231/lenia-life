// AC9 — epistemic honesty (content lint). Mirror of the panels e2e walk:
// exactly-one-tag, pinned tags, no overclaim phrase in non-established panels,
// and a blanket-established-fact build must FAIL.

import { describe, it, expect } from "vitest";
import {
  PANELS,
  BANNED_OVERCLAIM,
  overclaimsIn,
  type EpistemicTag,
  type Panel,
} from "../../src/content/panels";

const VALID: EpistemicTag[] = ["established-fact", "model-result", "analogy", "open-question"];

describe("AC9 epistemic content", () => {
  it("every panel carries exactly one valid tag", () => {
    for (const p of PANELS) {
      expect(VALID).toContain(p.tag);
      // exactly one: the field is a single enum, but assert it's non-empty + singular type
      expect(typeof p.tag).toBe("string");
    }
  });

  it("panel ids are unique", () => {
    const ids = PANELS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("pinned: Conway's rules & Lenia's definition are established-fact", () => {
    const byId = (id: string): Panel => {
      const p = PANELS.find((x) => x.id === id);
      if (!p) throw new Error(`missing pinned panel ${id}`);
      return p;
    };
    expect(byId("life-rule").tag).toBe("established-fact");
    expect(byId("lenia-def").tag).toBe("established-fact");
  });

  it("pinned: THIS run's emergent creatures/behaviors are model-result", () => {
    const orbium = PANELS.find((p) => p.id === "orbium-result");
    const noise = PANELS.find((p) => p.id === "noise-result");
    expect(orbium?.tag).toBe("model-result");
    expect(noise?.tag).toBe("model-result");
  });

  it("pinned: 'like biological cells' framing is analogy", () => {
    const p = PANELS.find((x) => x.id === "orbium-like-cell");
    expect(p?.tag).toBe("analogy");
  });

  it("pinned: open-ended-evolution / true life is open-question", () => {
    const p = PANELS.find((x) => x.id === "about-open");
    expect(p?.tag).toBe("open-question");
  });

  it("no banned overclaim phrase appears in any non-established-fact panel", () => {
    const offenders: { id: string; hits: string[] }[] = [];
    for (const p of PANELS) {
      if (p.tag === "established-fact") continue;
      const hits = overclaimsIn(p);
      if (hits.length) offenders.push({ id: p.id, hits });
    }
    expect(offenders).toEqual([]);
  });

  it("the lint actually bites: a blanket established-fact build fails the diversity check", () => {
    // A spec-gaming build that tags everything established-fact to dodge the lint
    // must be rejected: real content uses every category at least once.
    const blanket: Panel[] = PANELS.map((p) => ({ ...p, tag: "established-fact" as EpistemicTag }));
    const distinctReal = new Set(PANELS.map((p) => p.tag));
    const distinctBlanket = new Set(blanket.map((p) => p.tag));
    expect(distinctBlanket.size).toBe(1); // the gamed build
    expect(distinctReal.size).toBeGreaterThanOrEqual(4); // real content spans all 4
    for (const t of VALID) expect(distinctReal.has(t)).toBe(true);
  });

  it("the overclaim lint detects a planted violation", () => {
    const planted: Panel = {
      id: "x",
      view: "x",
      title: "x",
      body: "These creatures are alive and have digital consciousness.",
      tag: "model-result",
    };
    const hits = overclaimsIn(planted);
    expect(hits.length).toBeGreaterThan(0);
    expect(BANNED_OVERCLAIM).toContain("digital consciousness");
  });
});
