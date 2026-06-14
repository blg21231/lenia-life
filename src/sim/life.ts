// Conway's Game of Life — a GENERAL B3/S23 rule (toroidal).
// Update is a neighbor-count over the whole grid, NOT a pattern-lookup table.

import { makeRng } from "./rng";
import type { LifeState } from "./types";

export function makeLife(width: number, height: number, cells?: Uint8Array): LifeState {
  const c = cells ? Uint8Array.from(cells) : new Uint8Array(width * height);
  return { grid: { width, height }, cells: c, gen: 0 };
}

// Birth/survival sets (B3/S23). General rule: the M1 mutation flips BIRTH below.
const BIRTH = new Set([3]); // M1: Life birth rule — B3 (mutate 3 -> e.g. 3,6)
const SURVIVE = new Set([2, 3]);

export function step(state: LifeState): void {
  const { width: w, height: h } = state.grid;
  const src = state.cells;
  const dst = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const yU = (y - 1 + h) % h;
    const yD = (y + 1) % h;
    for (let x = 0; x < w; x++) {
      const xL = (x - 1 + w) % w; // M4-analogue: toroidal wrap on neighbors
      const xR = (x + 1) % w;
      const n =
        src[yU * w + xL] +
        src[yU * w + x] +
        src[yU * w + xR] +
        src[y * w + xL] +
        src[y * w + xR] +
        src[yD * w + xL] +
        src[yD * w + x] +
        src[yD * w + xR];
      const alive = src[y * w + x] === 1;
      dst[y * w + x] = alive ? (SURVIVE.has(n) ? 1 : 0) : BIRTH.has(n) ? 1 : 0;
    }
  }
  state.cells = dst;
  state.gen++;
}

export function liveCount(cells: Uint8Array): number {
  let c = 0;
  for (let i = 0; i < cells.length; i++) c += cells[i];
  return c;
}

// FNV-1a over the cell bytes — a bit-hash that detects any difference.
export function hashCells(cells: Uint8Array): number {
  let hsh = 0x811c9dc5;
  for (let i = 0; i < cells.length; i++) {
    hsh ^= cells[i];
    hsh = Math.imul(hsh, 0x01000193);
  }
  return hsh >>> 0;
}

export function randomSoup(width: number, height: number, seed: number, density: number): Uint8Array {
  const rng = makeRng(seed);
  const cells = new Uint8Array(width * height);
  for (let i = 0; i < cells.length; i++) cells[i] = rng.next() < density ? 1 : 0;
  return cells;
}
