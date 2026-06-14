# Build seams & workstreams — `lenia-life`

Orchestrator owns `src/sim/types.ts` (contract + pinned ORBIUM params) + `src/sim/rng.ts` + build/CI config.

## Invariants
- `src/sim/**` pure, Node-importable (no DOM/WebGPU/WebGL). GPU path + renderer consume cores.
- **Visible-canvas firewall (AC7):** the renderer draws the core's field; it exposes `coreField(n)` via the
  `__LENIA__` hook so e2e proves rendered pixels correlate ≥0.9 with the core. No decorative overlay.
- Seeded-deterministic (makeRng); same seed ⇒ bit-identical field trajectory.

## Workstreams
### A — Core (Round 1, foundational)
- `src/sim/life.ts` (Conway B3/S23), `src/sim/kernel.ts` (normalized ring kernel), `src/sim/growth.ts`
  (bell), `src/sim/lenia.ts` (continuous core: `A ← clip(A + dt·G(K∗A),0,1)`), `src/sim/metrics.ts`
  (mass, toroidal COM, structure detection), `src/sim/bestiary.ts` (creatures incl. pinned Orbium).
- ACs: AC1 (Conway exact + random-soup gen-50 golden), AC2 (kernel/growth), AC3 (Orbium persist+glide
  + G≡0 control), AC4 (self-organization + sterile + scramble controls), AC5(a) determinism, AC8 schema.
- Tests: `tests/unit/{life,kernel,growth,orbium,condensation,determinism,bestiary}.test.ts`.

### B — GPU compute + parity (Round 2)
- `src/sim/gpu/webgpu-lenia.ts` (a real `GPUComputePipeline` stepping a ≥1024² field, reproducing the
  core ≤1e-3/cell), `src/sim/gpu/index.ts` (`createDriver` detect+fallback to the pure core; perf.json).
- ACs: AC5(b) GPU↔core parity, AC6 (compute pipeline + perf.json liveness + WebGPU-off boot).
- Tests: `tests/unit/gpu-parity.test.ts`, `tests/e2e/gpu.spec.ts` (skips-with-log w/o hardware GPU).

### C — Renderer + content + e2e (Round 2)
- `src/app/{main,render,controls,routes,hook}.ts`, `src/content/{panels,emergence}.ts`, gallery.
  `render.ts` MUST draw the core field (firewall); `hook.ts` installs `window.__LENIA__`.
- ACs: AC7 (render firewall + freeze/resume + μ/σ-kernel/dt causality), AC9 (epistemic tags), AC10 (ship).
- Tests: `tests/e2e/{causality,journey,gallery,panels}.spec.ts` (causality includes `--grep firewall` and
  `--grep mu`), `tests/unit/content.test.ts`.

## Order: scaffold (done) → A → integrate+mutation → B+C parallel → integrate → evaluator → CI → Vercel → smoke.
