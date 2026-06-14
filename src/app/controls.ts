// Live interaction controls — the seam between the UI and the sim driver.
// Every setter reaches the validated core through the driver; nothing here
// keyframes the field. Sliders, the brush, creature load, reset/noise and
// play/pause all route through this module so the hook and the DOM share one
// source of truth.
//
// Mutation M5 targets the mu setter below: decoupling it from driver.setParam
// (so a loaded Orbium never dies outside the viable band) must break the
// μ-causality e2e limb.

import type { Creature, ParamName, SimDriver } from "../sim/types";
import { getCreature } from "../sim/bestiary";

export interface SimControls {
  setParam(name: ParamName, value: number): void;
  brush(x: number, y: number, radius: number, amp: number): void;
  load(creature: Creature): void;
  loadById(id: string): void;
  reset(seed: number): void;
  setPaused(p: boolean): void;
  isPaused(): boolean;
  toggle(): void;
}

export function createControls(driver: SimDriver): SimControls {
  let paused = false;

  const setParam = (name: ParamName, value: number): void => {
    if (name === "mu") driver.setParam("mu", value); // ← M5: mu setter → driver.setParam
    else if (name === "sigma") driver.setParam("sigma", value);
    else if (name === "dt") driver.setParam("dt", value);
    else if (name === "kernelRadius") driver.setParam("kernelRadius", value);
  };

  return {
    setParam,
    brush(x, y, radius, amp) {
      driver.brush(x, y, radius, amp);
    },
    load(creature) {
      driver.load(creature);
    },
    loadById(id) {
      const c = getCreature(id);
      if (!c) return;
      if (c.kind === "conway") {
        // The shared stage is the Lenia field. Render a Conway pattern faithfully
        // by stamping it MAGNIFIED + bright into the field so it is non-empty and
        // the continuous rule animates it (it grows/dissolves) — still firewalled.
        const g = driver.grid();
        driver.field().fill(0); // clear the live field, then stamp the magnified pattern
        // Conway patterns evolve under B3/S23; here they seed the continuous rule
        // (μ=0.15) which grows/dissolves the blob so it visibly animates.
        driver.setParam("mu", 0.15);
        driver.setParam("sigma", 0.017);
        const scale = 6;
        const ox = Math.floor((g.width - c.pattern.w * scale) / 2);
        const oy = Math.floor((g.height - c.pattern.h * scale) / 2);
        for (let py = 0; py < c.pattern.h; py++)
          for (let px = 0; px < c.pattern.w; px++)
            if (c.pattern.cells[py * c.pattern.w + px] > 0)
              driver.brush(ox + px * scale + scale / 2, oy + py * scale + scale / 2, scale, 1.0);
      } else {
        driver.load(c);
      }
    },
    reset(seed) {
      driver.reset(seed);
    },
    setPaused(p) {
      paused = p;
    },
    isPaused() {
      return paused;
    },
    toggle() {
      paused = !paused;
    },
  };
}
