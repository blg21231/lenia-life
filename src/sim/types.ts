// ─────────────────────────────────────────────────────────────────────────
// SHARED SEAM — canonical contract every workstream honors (orchestrator-owned).
// Pure sim cores in src/sim/** are dependency-free, Node-importable (no DOM/WebGPU/WebGL).
// The GPU path (src/sim/gpu/**) and renderer (src/app/**) CONSUME the cores; never the reverse.
// The VISIBLE-CANVAS FIREWALL (PRD AC7): the renderer must draw the field the core computes —
// it exposes the core field (downsampled) via the hook so e2e can prove pixels ↔ core correlate.
// ─────────────────────────────────────────────────────────────────────────

/** A continuous field on a toroidal W×H grid, row-major, values in [0,1]. */
export type Field = Float32Array;

/** Canonical Orbium parameters (Chan), pinned in the PRD Conventions. */
export const ORBIUM = { R: 13, mu: 0.15, sigma: 0.017, dt: 0.1, beta: [1] as number[] } as const;

export interface LeniaParams {
  /** Kernel radius (cells). */
  R: number;
  /** Growth center. */
  mu: number;
  /** Growth width. */
  sigma: number;
  /** Time step. */
  dt: number;
  /** Kernel shell peak weights (ring/shell structure); length = #shells. */
  beta: number[];
}

export interface Grid {
  width: number;
  height: number;
}

/** Continuous Lenia core state. */
export interface LeniaState {
  grid: Grid;
  params: LeniaParams;
  field: Field;
  step: number;
}

/** Discrete Conway state (B3/S23). */
export interface LifeState {
  grid: Grid;
  cells: Uint8Array; // 0|1, row-major
  gen: number;
}

/** A named lifeform in the bestiary. */
export interface Creature {
  id: string;
  name: string;
  kind: "conway" | "lenia";
  description: string;
  /** Epistemic tag for the gallery card. */
  tag: "established-fact" | "model-result" | "analogy" | "open-question";
  /** Measured behavior (AC8). */
  behavior: "persists" | "glides" | "oscillates";
  /** Lenia params (for kind="lenia"). */
  params?: LeniaParams;
  /** Initial pattern as a compact RLE or coordinate list (renderer/core expand it). */
  pattern: { w: number; h: number; cells: number[] }; // cells = flat values (0|1 conway, 0..1 lenia)
}

/** The unified driver the renderer consumes; GPU when available, else the pure CPU core. */
export interface SimDriver {
  backend: "webgpu" | "cpu";
  /** Advance one step. */
  step(): void;
  /** Total field mass (∑ field). */
  mass(): number;
  /** Center of mass [x,y] (toroidal-aware). */
  com(): [number, number];
  /** The current field, downsampled to `n`×`n` for the render-firewall correlation (AC7). */
  coreFieldDownsampled(n: number): Float32Array;
  /** The full current field (row-major, [0,1]) — the renderer draws THIS (firewall source). */
  field(): Field;
  /** Completed step count. */
  ticks(): number;
  /** Grid dims actually simulated. */
  grid(): Grid;
  // ── live interaction (the hook/controls reach the sim through these) ──
  /** Paint at grid (x,y) with radius+amplitude (brush). */
  brush(x: number, y: number, radius: number, amp: number): void;
  /** Set a live Lenia parameter (mu/sigma/dt/kernelRadius). */
  setParam(name: ParamName, value: number): void;
  /** Load a creature into the field (resets to its pattern). */
  load(creature: Creature): void;
  /** Reset to a seeded random field (order-from-noise demo). */
  reset(seed: number): void;
  dispose(): void;
}

export interface DriverOptions {
  backend?: "webgpu" | "cpu" | "auto";
  /** Target grid edge (e.g. 1024 on GPU); CPU fallback may use less. */
  size?: number;
}

/** window.__LENIA__ testability hook (AC7). */
export interface LeniaHook {
  setPaused(p: boolean): void;
  isPaused(): boolean;
  /** Mass + COM as the charts/labels render them. */
  mass(): number;
  com(): [number, number];
  /** Core field downsampled to n×n — the render firewall compares this to the canvas (AC7). */
  coreField(n: number): number[];
  /** Live setters (causality e2e): mu, sigma, dt, kernelRadius. */
  setParam(name: ParamName, value: number): void;
  /** Paint field at grid (x,y) with radius+amplitude (brush causality + firewall). */
  brush(x: number, y: number, radius: number, amp: number): void;
  /** Load a bestiary creature by id. */
  load(id: string): void;
  ticks(): number;
  backend(): "webgpu" | "cpu";
}

export type ParamName = "mu" | "sigma" | "dt" | "kernelRadius";
