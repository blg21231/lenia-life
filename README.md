# Lenia — a living world from a local rule

**Live:** https://lenia-life.vercel.app

Watch *life* assemble itself. From nothing but a smooth local update rule — a ring-shaped kernel and a
bell-shaped growth function applied to a continuous field — self-propelled, self-maintaining,
life-*like* organisms emerge, glide, and persist. Nothing in the rule names an "organism"; the
organisms are what the rule *does*.

Part of a 5-app series on **emergence**: stop visualizing known structures, start growing them.

## The continuum (each claim validated against an exact anchor)

| | Emerges from | Anchor |
|---|---|---|
| **Conway's Game of Life** | the discrete B3/S23 neighbor rule | exact: glider translates (1,1)/4 gens, still lifes fixed, blinker period 2, random-soup gen-50 golden (general rule, not pattern-lookup) |
| **Orbium** (the famous Lenia soliton) | continuous kernel ∗ field → bell growth | it genuinely **glides** (net displacement, constant speed) — and with the growth rule disabled it does **not** move (locomotion is the rule, not a scripted shift) |
| **Order from noise** | the same rule on a random field | localized, organism-like structures **condense** — while a sterile parameter set yields none, and a spatially-scrambled start yields fewer (locality, not luck) |

Lenia is the continuous generalization of Conway's Life — the app walks you from the discrete ancestor to
continuous artificial life. Every framing is epistemically tagged
(`established-fact · model-result · analogy · open-question`): these are life-*like* dynamics, an
analogy, never a claim of biological life or consciousness.

## The render firewall (why this is real, not a video)

The pixels you see **are** the field the simulation computes. The renderer uploads the core's field to a
Three.js texture every frame, and an automated test proves it: the rendered canvas correlates ≥0.9
(Pearson) with the core field, and painting at a location raises exactly that region on screen. No
decorative overlay.

## Architecture

- **Pure sim cores** (`src/sim/**`) — dependency-free, Node-importable, seeded-deterministic; benchmarked
  against the anchors above.
- **WebGPU compute + CPU fallback** — a real `GPUComputePipeline` steps a ≥1024² field when a hardware
  adapter is present (reproducing the pure core within 1e-3/cell); otherwise it falls back to the
  identical CPU core, so it boots and renders everywhere (incl. headless CI).
- **Renderer** (`src/app/**`) — Three.js field view with a perceptual living colormap + bloom; live
  controls for μ, σ, dt, kernel radius, a paint brush, and a bestiary gallery.

## Develop

```bash
npm install
npm run dev            # http://localhost:5173
npm test               # unit + anchor benchmarks
npm run test:coverage  # sim cores ≥90%
npm run e2e            # builds + previews, runs Playwright
```

Stack: TypeScript · Vite · Three.js. Self-contained (zero runtime third-party requests). Usable at 390px
and 1440px.

## Rubric & provenance

Built test-first against a standalone PRD/rubric (`tasks/prds/lenia-life.md`): 10 acceptance criteria +
quality bar, red-teamed before building (the visible-canvas firewall and the rule-causality controls came
from that audit), and **mutation-tested 6/6** — every check provably bites.
