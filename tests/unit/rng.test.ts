import { describe, it, expect } from "vitest";
import { makeRng } from "../../src/sim/rng";

// covers AC5a foundation — the seeded RNG every core relies on is deterministic.

describe("makeRng is deterministic and covers its full surface", () => {
  it("same seed ⇒ identical next()/range()/int()/normal() streams", () => {
    const a = makeRng(123);
    const b = makeRng(123);
    for (let i = 0; i < 50; i++) {
      expect(a.next()).toBe(b.next());
      expect(a.range(-2, 5)).toBe(b.range(-2, 5));
      expect(a.int(1000)).toBe(b.int(1000));
      expect(a.normal()).toBe(b.normal());
    }
  });

  it("normal() returns a finite spread of values (Box–Muller, both branches)", () => {
    const r = makeRng(7);
    const vals: number[] = [];
    for (let i = 0; i < 200; i++) vals.push(r.normal());
    for (const v of vals) expect(Number.isFinite(v)).toBe(true);
    const mean = vals.reduce((s, x) => s + x, 0) / vals.length;
    expect(Math.abs(mean)).toBeLessThan(0.5); // roughly centered
    expect(vals.some((v) => v > 0)).toBe(true);
    expect(vals.some((v) => v < 0)).toBe(true);
  });

  it("different seeds diverge", () => {
    const a = makeRng(1);
    const b = makeRng(2);
    expect(a.next()).not.toBe(b.next());
  });
});
