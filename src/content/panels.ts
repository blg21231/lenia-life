// Epistemic content (AC9). Every explanatory panel carries EXACTLY ONE tag.
// Pinned: Conway's rules & Lenia's definition = established-fact; THIS run's
// emergent creatures/behaviors = model-result; "alive/conscious/like cells" =
// analogy; "can open-ended evolution / true life arise" = open-question.
// A content lint (tests/unit/content.test.ts) enforces no overclaim phrase
// leaks into a model-result/analogy/open-question panel, and that not every
// panel is blanket-tagged established-fact.

export type EpistemicTag = "established-fact" | "model-result" | "analogy" | "open-question";

export interface Panel {
  id: string;
  /** The view this panel belongs to (matches a route id). */
  view: string;
  title: string;
  body: string;
  tag: EpistemicTag;
}

/** Human-readable label per tag, for the rendered badge. */
export const TAG_LABEL: Record<EpistemicTag, string> = {
  "established-fact": "Established fact",
  "model-result": "Model result (this run)",
  analogy: "Analogy",
  "open-question": "Open question",
};

/** Tag color, for the rendered badge. */
export const TAG_COLOR: Record<EpistemicTag, string> = {
  "established-fact": "#4ade80",
  "model-result": "#60a5fa",
  analogy: "#f59e0b",
  "open-question": "#a78bfa",
};

// Phrases that overclaim biological life / sentience. The lint forbids these in
// any non-established-fact panel — the app describes life-LIKE dynamics only (AC9, C2).
export const BANNED_OVERCLAIM: string[] = [
  "this is alive",
  "they are alive",
  "it is alive",
  "is truly alive",
  "digital consciousness",
  "these organisms think",
  "they think",
  "it thinks",
  "is conscious",
  "are conscious",
  "real life",
  "actually alive",
  "sentient",
  "has feelings",
];

export const PANELS: Panel[] = [
  // ── Life sandbox ───────────────────────────────────────────────────────
  {
    id: "life-rule",
    view: "life",
    title: "Conway's Game of Life — the rule",
    body:
      "A cell is born if it has exactly three living neighbours (B3) and survives " +
      "with two or three (S23); otherwise it dies. That single rule, applied to " +
      "every cell at once on a grid, is Conway's Game of Life (1970).",
    tag: "established-fact",
  },
  {
    id: "life-universal",
    view: "life",
    title: "Why start here",
    body:
      "Life is the discrete special case of what follows: cells are 0 or 1, time " +
      "ticks in whole steps, neighbourhoods are a 3×3 box. Gliders, blinkers and " +
      "still lifes are exact, checkable facts — our anchor before we let space, " +
      "time and state become continuous.",
    tag: "established-fact",
  },

  // ── Lenia sandbox ──────────────────────────────────────────────────────
  {
    id: "lenia-def",
    view: "lenia",
    title: "Lenia — the definition",
    body:
      "Lenia (Chan, 2018) makes Life continuous. The field A holds real values in " +
      "[0,1]. A radial ring kernel K is convolved with A, a bell-shaped growth " +
      "function G (centred at μ, width σ) maps the result, and the field updates as " +
      "A ← clip(A + dt·G(K∗A), 0, 1). Nothing in this rule names an organism.",
    tag: "established-fact",
  },
  {
    id: "lenia-continuum",
    view: "lenia",
    title: "From discrete to continuous",
    body:
      "Take Life's box neighbourhood and smooth it into a ring; take its birth/" +
      "survival counts and smooth them into a bell. As the rule becomes smooth, the " +
      "patterns it supports become smooth too — and start to look like things that " +
      "move and hold together.",
    tag: "established-fact",
  },

  // ── Orbium / creatures ─────────────────────────────────────────────────
  {
    id: "orbium-result",
    view: "creatures",
    title: "Orbium — measured this run",
    body:
      "Loaded with Chan's canonical parameters (R=13, μ=0.15, σ=0.017, dt=0.1), " +
      "Orbium keeps its mass within a tight band and its centre of mass travels in " +
      "a near-straight line at roughly constant speed — a self-propelled soliton, " +
      "computed live, not scripted. Disable the growth rule and the motion stops.",
    tag: "model-result",
  },
  {
    id: "orbium-like-cell",
    view: "creatures",
    title: "Is it a cell?",
    body:
      "Orbium behaves LIKE a single-celled organism: a bounded, self-maintaining, " +
      "motile blob. The resemblance is an analogy — useful for intuition, not a " +
      "claim that anything here is biological life or has an inner experience.",
    tag: "analogy",
  },

  // ── Noise → order ──────────────────────────────────────────────────────
  {
    id: "noise-result",
    view: "noise",
    title: "Condensation from noise — measured this run",
    body:
      "Seed the field with smooth random noise at viable parameters and localized, " +
      "persistent structures condense out of the disorder over the transient; a " +
      "sterile parameter set leaves nothing, and a spatially-scrambled seed yields " +
      "fewer survivors — so it is local interaction, not parameter luck.",
    tag: "model-result",
  },
  {
    id: "noise-selforg",
    view: "noise",
    title: "Self-organization",
    body:
      "No structure is placed by hand here. Order appearing from a homogeneous rule " +
      "applied to disorder is the behaviour that makes Lenia feel LIKE a living " +
      "medium — an analogy to how organisms self-assemble, not an equivalence.",
    tag: "analogy",
  },

  // ── Gallery ────────────────────────────────────────────────────────────
  {
    id: "gallery-result",
    view: "gallery",
    title: "The bestiary",
    body:
      "Each card loads a named lifeform and runs it under the rule. The Conway " +
      "patterns are exact, established facts; the Lenia creatures are model results " +
      "of this run — they each become non-empty and visibly animate when loaded.",
    tag: "model-result",
  },

  // ── About / continuum ──────────────────────────────────────────────────
  {
    id: "about-continuum",
    view: "about",
    title: "The continuum: Life → Lenia → artificial life",
    body:
      "Conway's Life proved that simple local rules can support structures that " +
      "move and persist. Lenia smooths that rule into continuous space, time and " +
      "state, and the structures become organism-like. This is the studied field " +
      "of artificial life: lifelike organization from local computation.",
    tag: "established-fact",
  },
  {
    id: "about-open",
    view: "about",
    title: "The open question",
    body:
      "Can open-ended evolution — an unbounded sequence of genuinely novel, more " +
      "complex lifeforms — arise in systems like this, and would such a process " +
      "count as true artificial life? That remains an open research question; this " +
      "app demonstrates lifelike dynamics, it does not claim to have answered it.",
    tag: "open-question",
  },
];

/** Find the overclaim phrases present in a panel's text (case-insensitive). */
export function overclaimsIn(panel: Panel): string[] {
  const hay = (panel.title + " " + panel.body).toLowerCase();
  return BANNED_OVERCLAIM.filter((p) => hay.includes(p));
}

export function panelsForView(view: string): Panel[] {
  return PANELS.filter((p) => p.view === view);
}
