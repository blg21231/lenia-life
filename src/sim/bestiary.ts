// Bestiary ledger — named lifeforms (Conway patterns + Lenia creatures).
// Each entry genuinely lives under the rule: the Conway patterns are exact,
// the Lenia creatures all run on the validated Orbium kernel/growth (AC8).

import { ORBIUM, type Creature, type LeniaParams } from "./types";
import {
  ORBIUM_PATTERN,
  ORBIUM_R90_PATTERN,
  ORBIUM_R180_PATTERN,
  ORBIUM_R270_PATTERN,
} from "./patterns";

const orbiumParams: LeniaParams = {
  R: ORBIUM.R,
  mu: ORBIUM.mu,
  sigma: ORBIUM.sigma,
  dt: ORBIUM.dt,
  beta: [...ORBIUM.beta],
};

// Conway patterns as 0/1 grids (top-left dense; renderer/core stamp them).
const GLIDER = { w: 3, h: 3, cells: [0, 1, 0, 0, 0, 1, 1, 1, 1] };
const BLINKER = { w: 3, h: 3, cells: [0, 0, 0, 1, 1, 1, 0, 0, 0] };
const BLOCK = { w: 2, h: 2, cells: [1, 1, 1, 1] };

export const BESTIARY: Creature[] = [
  {
    id: "glider",
    name: "Glider",
    kind: "conway",
    description: "The five-cell Conway spaceship that walks diagonally forever.",
    tag: "established-fact",
    behavior: "glides",
    pattern: GLIDER,
  },
  {
    id: "blinker",
    name: "Blinker",
    kind: "conway",
    description: "The simplest Conway oscillator — three cells flipping with period 2.",
    tag: "established-fact",
    behavior: "oscillates",
    pattern: BLINKER,
  },
  {
    id: "block",
    name: "Block",
    kind: "conway",
    description: "A Conway still life: four cells that never change.",
    tag: "established-fact",
    behavior: "persists",
    pattern: BLOCK,
  },
  {
    id: "orbium",
    name: "Orbium",
    kind: "lenia",
    description: "Lenia's canonical self-propelling soliton (Chan), gliding under a smooth rule.",
    tag: "model-result",
    behavior: "glides",
    params: orbiumParams,
    pattern: { w: 20, h: 20, cells: ORBIUM_PATTERN },
  },
  {
    id: "orbium-east",
    name: "Orbium (east-bound)",
    kind: "lenia",
    description: "The same Orbium soliton rotated a quarter turn — it glides east.",
    tag: "model-result",
    behavior: "glides",
    params: orbiumParams,
    pattern: { w: 20, h: 20, cells: ORBIUM_R90_PATTERN },
  },
  {
    id: "orbium-south",
    name: "Orbium (south-bound)",
    kind: "lenia",
    description: "Orbium rotated a half turn — the same creature gliding the opposite way.",
    tag: "model-result",
    behavior: "glides",
    params: orbiumParams,
    pattern: { w: 20, h: 20, cells: ORBIUM_R180_PATTERN },
  },
  {
    id: "orbium-west",
    name: "Orbium (west-bound)",
    kind: "lenia",
    description: "Orbium rotated three-quarters — a soliton gliding west under the identical rule.",
    tag: "model-result",
    behavior: "glides",
    params: orbiumParams,
    pattern: { w: 20, h: 20, cells: ORBIUM_R270_PATTERN },
  },
];

export function getCreature(id: string): Creature | undefined {
  return BESTIARY.find((c) => c.id === id);
}
