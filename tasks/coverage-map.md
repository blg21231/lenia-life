# Coverage map — `lenia-life` (Workstream A: sim core)

Each acceptance criterion → the test file(s) that assert it. (AC5b/AC6–AC10 belong to
the GPU and renderer/e2e workstreams; rows below cover the pure-core ACs.)

| AC | What it proves | Asserting test file(s) | Source under test |
|----|----------------|------------------------|-------------------|
| **AC1** | Conway B3/S23 exact (glider (1,1)/4gen, block invariant, blinker period-2) + general-rule random-soup gen-50 golden (anti-pattern-lookup) | `tests/unit/life.test.ts` | `src/sim/life.ts` |
| **AC2** | Kernel ∑K=1±1e-6, ring-shaped (peak r>0, ~0 center & beyond R), multi-shell | `tests/unit/kernel.test.ts` | `src/sim/kernel.ts` |
| **AC2** | Growth G(μ)=+1, symmetric, → −1 far from μ, monotone | `tests/unit/growth.test.ts` | `src/sim/growth.ts` |
| **AC3** | Orbium params == pinned ORBIUM; persists (mass ±25%); glides (net COM ≥10 cells, speed CV ≤25% / 5+ segments); field ∈ [0,1]; **G≡0 control < 1 cell** | `tests/unit/orbium.test.ts` | `src/sim/lenia.ts`, `src/sim/bestiary.ts`, `src/sim/metrics.ts` |
| **AC4** | Order from noise: viable → ≥1 localized persistent organism-like structure; **sterile → 0**; **scrambled < coherent** (locality control) | `tests/unit/condensation.test.ts` | `src/sim/condensation.ts`, `src/sim/lenia.ts`, `src/sim/metrics.ts` |
| **AC5(a)** | Seeded-determinism: same seed ⇒ bit-identical field/cell trajectory (Lenia + Conway); different seed diverges | `tests/unit/determinism.test.ts`, `tests/unit/rng.test.ts` | `src/sim/lenia.ts`, `src/sim/life.ts`, `src/sim/rng.ts` |
| **AC8** | Bestiary schema: ≥6 creatures (≥2 Conway, ≥4 Lenia incl. Orbium at pinned params), valid kind/tag/behavior, non-empty patterns | `tests/unit/bestiary.test.ts` | `src/sim/bestiary.ts`, `src/sim/patterns.ts` |
| (support) | mass, toroidal COM (seam-aware), connected-component structure detection | `tests/unit/metrics.test.ts` | `src/sim/metrics.ts` |
| **AC7** | Visible-canvas firewall (brush→canvas luminance; rendered↔core Pearson ≥0.9), freeze/resume, μ-kills-Orbium, σ-kills/transforms, dt-set {0.05,0.1,0.2} strictly-increasing \|ΔA\| — all via `window.__LENIA__` + canvas readback | `tests/e2e/causality.spec.ts` | `src/app/render.ts`, `src/app/controls.ts`, `src/app/hook.ts`, `src/app/routes.ts` |
| **AC8** (render limb) | Gallery shows ≥6 creatures; clicking each loads + runs it; non-empty (>0.5% canvas cells >0.1) AND animates (≥1% cells change /10 steps) | `tests/e2e/gallery.spec.ts` | `src/app/routes.ts`, `src/app/render.ts`, `src/sim/bestiary.ts` |
| **AC9** | Every panel exactly one valid tag; pinned tags hold (Conway rule + Lenia def = established-fact; emergent = model-result; analogy; open-question); no banned overclaim in non-established panels; blanket-established fails | `tests/e2e/panels.spec.ts`, `tests/unit/content.test.ts` | `src/content/panels.ts`, `src/app/routes.ts` |
| **AC10** | Journey across all views: 0 console errors + 0 cross-origin (origin-relative); WebGPU-OFF (CPU) boots+renders+animates; air-gapped boot renders; 390px & 1440px no overflow + nav reachable | `tests/e2e/journey.spec.ts` | `src/app/main.ts`, `src/app/routes.ts`, `src/app/render.ts`, `src/app/styles.ts` |

Coverage (E3, `src/sim/**` ≥90% lines): **97.3% lines / 95.8% branches** overall; every owned
file at 100% lines (rng.ts is the orchestrator-owned seam).

## Pinned mutation points (for `tasks/prds/mutate.py`)
- **M1** (AC1) — Life birth rule: `src/sim/life.ts` line `const BIRTH = new Set([3]);` → flip to `[3, 6]`. Kills `life.test.ts` (random-soup golden).
- **M2** (AC2) — kernel normalization: `src/sim/kernel.ts` line `for (let i = 0; i < weights.length; i++) weights[i] /= sum;` → remove. Kills `kernel.test.ts`.
- **M3** (AC3) — growth center μ: `src/sim/growth.ts` line `const d = x - mu;` → `const d = x - (mu + 0.1);`. Kills `orbium.test.ts`.
- **M4** (AC3) — toroidal wrap: `src/sim/lenia.ts` lines `const sx = (x + tp.dx + w) % w;` / `const sy = (y + tp.dy + h) % h;` → drop the `% w` / `% h`. Kills `orbium.test.ts`.
- **M5** (AC7) — decouple the μ slider: `src/app/controls.ts` line `if (name === "mu") driver.setParam("mu", value);` → make it a no-op (`if (name === "mu") { }`). Kills `causality.spec.ts --grep mu` (loaded Orbium never dies outside the band).
- **M6** (AC7) — decorative render: `src/app/render.ts` line `bytes[i] = (v * 255) | 0;` → `bytes[i] = (Math.random() * 255) | 0;`. Kills `causality.spec.ts --grep firewall` (rendered↔core Pearson collapses to ~0.08).

All six spot-checked: each flips its targeted test(s) to FAIL, then restored. M5/M6 verified via the
pinned grep selectors (`--grep mu` → 1 test, `--grep firewall` → 3 tests).
