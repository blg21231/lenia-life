import { describe, it, expect } from "vitest";
import { makeLife, step, liveCount, hashCells, randomSoup } from "../../src/sim/life";

// covers AC1 — Conway's Life is exact (general B3/S23 rule, not pattern-lookup).

// The canonical glider, top-left at (1,1) in a small clear area.
function gliderBoard(w: number, h: number): Uint8Array {
  const cells = new Uint8Array(w * h);
  // glider cells (x,y): (2,1)(3,2)(1,3)(2,3)(3,3)  — moves toward (+1,+1)
  const set = (x: number, y: number) => {
    cells[y * w + x] = 1;
  };
  set(2, 1);
  set(3, 2);
  set(1, 3);
  set(2, 3);
  set(3, 3);
  return cells;
}

function liveSet(cells: Uint8Array, w: number): Set<string> {
  const s = new Set<string>();
  for (let i = 0; i < cells.length; i++) {
    if (cells[i]) {
      const x = i % w;
      const y = Math.floor(i / w);
      s.add(`${x},${y}`);
    }
  }
  return s;
}

function shift(s: Set<string>, dx: number, dy: number): Set<string> {
  const out = new Set<string>();
  for (const k of s) {
    const [x, y] = k.split(",").map(Number);
    out.add(`${x + dx},${y + dy}`);
  }
  return out;
}

function setEq(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false;
  for (const k of a) if (!b.has(k)) return false;
  return true;
}

describe("AC1 Conway glider translates by (1,1) every 4 generations, shape preserved", () => {
  it("glides exactly for >=8 generations", () => {
    const w = 40;
    const h = 40;
    const s = makeLife(w, h, gliderBoard(w, h));
    const initial = liveSet(s.cells, w);
    expect(initial.size).toBe(5);
    for (let g = 1; g <= 8; g++) {
      step(s);
      if (g % 4 === 0) {
        const k = g / 4;
        const now = liveSet(s.cells, w);
        expect(now.size).toBe(5);
        expect(setEq(now, shift(initial, k, k))).toBe(true);
      }
    }
  });
});

describe("AC1 still life: the block is invariant", () => {
  it("block unchanged over 6 generations", () => {
    const w = 12;
    const h = 12;
    const cells = new Uint8Array(w * h);
    const set = (x: number, y: number) => {
      cells[y * w + x] = 1;
    };
    set(4, 4);
    set(5, 4);
    set(4, 5);
    set(5, 5);
    const s = makeLife(w, h, cells);
    const before = hashCells(s.cells);
    for (let g = 0; g < 6; g++) step(s);
    expect(hashCells(s.cells)).toBe(before);
    expect(liveCount(s.cells)).toBe(4);
  });
});

describe("AC1 oscillator: the blinker has period 2", () => {
  it("returns to itself every 2 generations and differs at odd gens", () => {
    const w = 12;
    const h = 12;
    const cells = new Uint8Array(w * h);
    // horizontal blinker
    cells[5 * w + 4] = 1;
    cells[5 * w + 5] = 1;
    cells[5 * w + 6] = 1;
    const s = makeLife(w, h, cells);
    const h0 = hashCells(s.cells);
    step(s);
    const h1 = hashCells(s.cells);
    expect(h1).not.toBe(h0); // phase differs
    step(s);
    expect(hashCells(s.cells)).toBe(h0); // period 2
    expect(liveCount(s.cells)).toBe(3);
  });
});

describe("AC1 general-rule fixture (anti-pattern-lookup): random soup gen-50 golden", () => {
  it("matches pinned population AND bit-hash at generation 50", () => {
    const w = 32;
    const h = 32;
    const s = makeLife(w, h, randomSoup(w, h, 12345, 0.35));
    for (let g = 0; g < 50; g++) step(s);
    // GOLDEN — computed once from the B3/S23 rule, pinned. A B3->B36 mutation
    // (or any pattern-lookup hack) produces different values and fails here.
    expect(liveCount(s.cells)).toBe(GOLDEN_POP);
    expect(hashCells(s.cells)).toBe(GOLDEN_HASH);
  });
});

// Pinned once from the B3/S23 rule (seed=12345, density=0.35, 32x32, gen 50).
const GOLDEN_POP = 117;
const GOLDEN_HASH = 1940089728;
