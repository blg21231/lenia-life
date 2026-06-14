// Order-from-noise harness (AC4): seeded initial fields + a window-tracked
// detector that counts LOCALIZED, PERSISTENT, organism-like structures that
// condense out of the disorder. Pure, Node-importable.

import { makeLenia, stepLenia } from "./lenia";
import { detectStructures, type Component } from "./metrics";
import { makeRng } from "./rng";
import type { Field, Grid, LeniaParams } from "./types";

// Pinned parameter sets so "viable" / "sterile" are gradeable (AC4).
export const VIABLE_PARAMS: LeniaParams = { R: 13, mu: 0.15, sigma: 0.017, dt: 0.1, beta: [1] };
// A dead parameter: μ far above the viable band → growth never fires → field decays.
export const STERILE_PARAMS: LeniaParams = { R: 13, mu: 0.3, sigma: 0.017, dt: 0.1, beta: [1] };

// Pinned condensation run config.
export const COND = {
  N: 64,
  steps: 1000,
  measureStart: 667,
  measureEnd: 1000,
  snapshots: 8,
  threshold: 0.15,
  blur: 5,
  amp: 1.0,
  viableSeed: 11,
} as const;

/** A spatially-coherent seed: white noise box-blurred `blur` times (toroidal), normalized to [0,amp]. */
export function coherentSeed(grid: Grid, seed: number, blur: number, amp: number): Field {
  const { width: w, height: h } = grid;
  let cur = new Float32Array(w * h);
  const rng = makeRng(seed);
  for (let i = 0; i < cur.length; i++) cur[i] = rng.next();
  for (let p = 0; p < blur; p++) {
    const nxt = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let acc = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            acc += cur[((y + dy + h) % h) * w + ((x + dx + w) % w)];
          }
        }
        nxt[y * w + x] = acc / 9;
      }
    }
    cur = nxt;
  }
  let mn = Infinity;
  let mx = -Infinity;
  for (const v of cur) {
    if (v < mn) mn = v;
    if (v > mx) mx = v;
  }
  const range = mx - mn || 1;
  const f = new Float32Array(w * h);
  for (let i = 0; i < f.length; i++) f[i] = (amp * (cur[i] - mn)) / range;
  return f;
}

/** Fisher–Yates shuffle of the field pixels — destroys spatial structure, preserves the histogram. */
export function scramble(field: Field, seed: number): Field {
  const a = Float32Array.from(field);
  const rng = makeRng(seed);
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    const t = a[i];
    a[i] = a[j];
    a[j] = t;
  }
  return a;
}

function torusDist(a: number, b: number, L: number): number {
  const d = Math.abs(a - b) % L;
  return Math.min(d, L - d);
}

function localized(c: Component): boolean {
  return c.extentFrac <= 0.25 && c.cellCount >= 15;
}

/**
 * Count localized structures that PERSIST across the measured window: a component
 * trackable (bounded COM drift, bounded mass) through every snapshot. These are
 * the organism-like solitons of AC4 (persistent + localized + motile/shape-stable).
 */
export function countPersistentStructures(
  grid: Grid,
  params: LeniaParams,
  field0: Field,
  cfg: typeof COND = COND,
): number {
  const core = makeLenia(grid, params, field0);
  for (let s = 1; s < cfg.measureStart; s++) stepLenia(core);
  const interval = Math.floor((cfg.measureEnd - cfg.measureStart) / (cfg.snapshots - 1));
  const frames: Component[][] = [];
  for (let k = 0; k < cfg.snapshots; k++) {
    if (k > 0) for (let s = 0; s < interval; s++) stepLenia(core);
    frames.push(detectStructures(core.field, grid, cfg.threshold).components.filter(localized));
  }
  const N = grid.width;
  let count = 0;
  for (const c0 of frames[0]) {
    let com = c0.com;
    let m = c0.mass;
    let ok = true;
    for (let k = 1; k < frames.length; k++) {
      let best: Component | null = null;
      let bd = Infinity;
      for (const ec of frames[k]) {
        const d = Math.hypot(torusDist(com[0], ec.com[0], N), torusDist(com[1], ec.com[1], N));
        if (d < bd) {
          bd = d;
          best = ec;
        }
      }
      if (!best || bd > 15 || best.mass / m < 0.4 || best.mass / m > 2.5) {
        ok = false;
        break;
      }
      com = best.com;
      m = best.mass;
    }
    if (ok) count++;
  }
  return count;
}
