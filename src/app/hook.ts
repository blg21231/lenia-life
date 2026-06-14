// window.__LENIA__ testability hook (AC7 seam). It exposes the REAL core/driver
// state the renderer draws — coreField(n) is the literal downsampled field the
// firewall correlates against the canvas. No invisible scene, no gamed state.

import type { LeniaHook, ParamName, SimDriver } from "../sim/types";
import type { SimControls } from "./controls";

declare global {
  interface Window {
    __LENIA__?: LeniaHook;
  }
}

export function installHook(driver: SimDriver, controls: SimControls): LeniaHook {
  const hook: LeniaHook = {
    setPaused(p) {
      controls.setPaused(p);
    },
    isPaused() {
      return controls.isPaused();
    },
    mass() {
      return driver.mass();
    },
    com() {
      return driver.com();
    },
    coreField(n) {
      return Array.from(driver.coreFieldDownsampled(n));
    },
    setParam(name: ParamName, value: number) {
      controls.setParam(name, value);
    },
    brush(x, y, radius, amp) {
      controls.brush(x, y, radius, amp);
    },
    load(id) {
      controls.loadById(id);
    },
    ticks() {
      return driver.ticks();
    },
    backend() {
      return driver.backend;
    },
  };
  window.__LENIA__ = hook;
  return hook;
}
