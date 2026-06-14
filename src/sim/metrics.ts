// Field metrics: mass, toroidal-aware center of mass, and connected-component
// structure detection (AC4). Pure, Node-importable.

import type { Field, Grid } from "./types";

export function mass(field: Field): number {
  let m = 0;
  for (let i = 0; i < field.length; i++) m += field[i];
  return m;
}

// Toroidal COM via the circular-mean trick: map each axis to a circle, average
// the unit vectors weighted by field value, map the resulting angle back.
export function centerOfMass(field: Field, grid: Grid): [number, number] {
  const { width: w, height: h } = grid;
  let cosX = 0;
  let sinX = 0;
  let cosY = 0;
  let sinY = 0;
  let total = 0;
  const tx = (2 * Math.PI) / w;
  const ty = (2 * Math.PI) / h;
  for (let y = 0; y < h; y++) {
    const ay = y * ty;
    const cy = Math.cos(ay);
    const sy = Math.sin(ay);
    for (let x = 0; x < w; x++) {
      const v = field[y * w + x];
      if (v === 0) continue;
      const ax = x * tx;
      cosX += Math.cos(ax) * v;
      sinX += Math.sin(ax) * v;
      cosY += cy * v;
      sinY += sy * v;
      total += v;
    }
  }
  if (total === 0) return [0, 0];
  const cx = (((Math.atan2(sinX, cosX) / tx) % w) + w) % w;
  const cyy = (((Math.atan2(sinY, cosY) / ty) % h) + h) % h;
  return [cx, cyy];
}

export interface Component {
  cellCount: number;
  mass: number;
  /** Toroidal-aware bounding extent as a fraction of total grid cells. */
  extentFrac: number;
  com: [number, number];
}

export interface Structures {
  count: number;
  components: Component[];
}

// Connected components (4-neighbourhood, toroidal) of cells above `threshold`.
export function detectStructures(field: Field, grid: Grid, threshold: number): Structures {
  const { width: w, height: h } = grid;
  const n = w * h;
  const visited = new Uint8Array(n);
  const components: Component[] = [];
  const stack: number[] = [];
  for (let start = 0; start < n; start++) {
    if (visited[start] || field[start] <= threshold) continue;
    stack.length = 0;
    stack.push(start);
    visited[start] = 1;
    const idxs: number[] = [];
    while (stack.length) {
      const i = stack.pop() as number;
      idxs.push(i);
      const x = i % w;
      const y = (i / w) | 0;
      const nbrs = [
        ((x + 1) % w) + y * w,
        ((x - 1 + w) % w) + y * w,
        x + ((y + 1) % h) * w,
        x + ((y - 1 + h) % h) * w,
      ];
      for (const j of nbrs) {
        if (!visited[j] && field[j] > threshold) {
          visited[j] = 1;
          stack.push(j);
        }
      }
    }
    components.push(summarize(idxs, field, grid));
  }
  components.sort((a, b) => b.mass - a.mass);
  return { count: components.length, components };
}

function summarize(idxs: number[], field: Field, grid: Grid): Component {
  const { width: w, height: h } = grid;
  // toroidal extent: span along each axis = total - largest gap between
  // occupied coords (handles wrap-around).
  const sub = new Float32Array(w * h);
  let m = 0;
  for (const i of idxs) {
    sub[i] = field[i];
    m += field[i];
  }
  const xs = new Uint8Array(w);
  const ys = new Uint8Array(h);
  for (const i of idxs) {
    xs[i % w] = 1;
    ys[(i / w) | 0] = 1;
  }
  const spanX = circularSpan(xs, w);
  const spanY = circularSpan(ys, h);
  const extentFrac = (spanX * spanY) / (w * h);
  return { cellCount: idxs.length, mass: m, extentFrac, com: centerOfMass(sub, grid) };
}

// Smallest contiguous arc (toroidal) covering all occupied slots on an axis.
function circularSpan(occ: Uint8Array, len: number): number {
  const occupied: number[] = [];
  for (let i = 0; i < len; i++) if (occ[i]) occupied.push(i);
  if (occupied.length === 0) return 0;
  if (occupied.length === 1) return 1;
  let maxGap = 0;
  for (let k = 0; k < occupied.length; k++) {
    const cur = occupied[k];
    const nxt = occupied[(k + 1) % occupied.length];
    const gap = (nxt - cur + len) % len;
    if (gap > maxGap) maxGap = gap;
  }
  // span = full circle minus the biggest empty gap, +1 for inclusive count
  return len - maxGap + 1 > len ? len : len - maxGap + 1;
}
