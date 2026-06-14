// Continuous Lenia core: A ← clip(A + dt·G(K∗A), 0, 1) on a toroidal grid.
// Direct toroidal convolution (fine at test sizes). Pure, Node-importable.

import { makeKernel, type Kernel } from "./kernel";
import { growth } from "./growth";
import { makeRng } from "./rng";
import type { Field, Grid, LeniaParams, LeniaState } from "./types";

export interface LeniaCore extends LeniaState {
  kernel: Kernel;
  /** Offsets of nonzero kernel taps for a fast direct convolution. */
  taps: { dx: number; dy: number; w: number }[];
}

function buildTaps(kernel: Kernel): { dx: number; dy: number; w: number }[] {
  const { size, weights } = kernel;
  const R = (size - 1) / 2;
  const taps: { dx: number; dy: number; w: number }[] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const w = weights[y * size + x];
      if (w > 0) taps.push({ dx: x - R, dy: y - R, w });
    }
  }
  return taps;
}

export function makeLenia(grid: Grid, params: LeniaParams, field: Field): LeniaCore {
  const kernel = makeKernel(params.R, params.beta);
  return {
    grid,
    params,
    field: Float32Array.from(field),
    step: 0,
    kernel,
    taps: buildTaps(kernel),
  };
}

/** K∗A at every cell, toroidal — returns a fresh field. */
export function convolve(core: LeniaCore): Field {
  const { width: w, height: h } = core.grid;
  const a = core.field;
  const out = new Float32Array(w * h);
  const taps = core.taps;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let t = 0; t < taps.length; t++) {
        const tp = taps[t];
        // M4: toroidal wrap in the convolution — removing the mod breaks COM tracking.
        const sx = (x + tp.dx + w) % w;
        const sy = (y + tp.dy + h) % h;
        acc += a[sy * w + sx] * tp.w;
      }
      out[y * w + x] = acc;
    }
  }
  return out;
}

/** One Lenia step. If `disableGrowth`, applies G≡0 (rule-causality control, AC3). */
export function stepLenia(core: LeniaCore, disableGrowth = false): void {
  const { width: w, height: h } = core.grid;
  const { mu, sigma, dt } = core.params;
  const u = convolve(core);
  const a = core.field;
  for (let i = 0; i < w * h; i++) {
    const g = disableGrowth ? 0 : growth(u[i], mu, sigma);
    let v = a[i] + dt * g;
    if (v < 0) v = 0;
    else if (v > 1) v = 1;
    a[i] = v;
  }
  core.step++;
}

/** A seeded random field in [0,1] (uniform). */
export function randomField(grid: Grid, seed: number, lo = 0, hi = 1): Field {
  const rng = makeRng(seed);
  const f = new Float32Array(grid.width * grid.height);
  for (let i = 0; i < f.length; i++) f[i] = rng.range(lo, hi);
  return f;
}

/** Stamp a small pattern (w×h, values 0..1) into the field with its top-left at (px,py), toroidal. */
export function stamp(core: LeniaCore, pw: number, ph: number, cells: number[], px: number, py: number): void {
  const { width: w, height: h } = core.grid;
  for (let y = 0; y < ph; y++) {
    for (let x = 0; x < pw; x++) {
      const gx = (px + x + w) % w;
      const gy = (py + y + h) % h;
      core.field[gy * w + gx] = cells[y * pw + x];
    }
  }
}
