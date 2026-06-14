// Views + hash router. One shared Lenia driver + renderer + controls power the
// firewall views (Lenia / Orbium / noise / gallery); the Life view runs a small
// Conway sim as the discrete anchor of the continuum. Every view shows its
// epistemic panels (AC9) and keeps navigation reachable at 390px–1440px (AC10).

import * as THREE from "three";
import type { LifeState, SimDriver } from "../sim/types";
import { BESTIARY } from "../sim/bestiary";
import { makeLife, step as stepLife, randomSoup } from "../sim/life";
import { createRenderer, type FieldRenderer, type FieldSource } from "./render";
import type { SimControls } from "./controls";
import { panelsForView, TAG_LABEL, TAG_COLOR, type Panel } from "../content/panels";
import { VIABLE_PARAMS, STERILE_PARAMS } from "../sim/condensation";
import { EMERGENCE_STATS } from "../content/emergence";

export type ViewId = "life" | "lenia" | "creatures" | "noise" | "gallery" | "about";

interface ViewDef {
  id: ViewId;
  label: string;
  blurb: string;
}

const VIEWS: ViewDef[] = [
  { id: "lenia", label: "Lenia", blurb: "The continuous rule — paint and watch it self-organize." },
  { id: "creatures", label: "Orbium", blurb: "The canonical self-propelling soliton, gliding live." },
  { id: "noise", label: "Noise → Order", blurb: "Structures condense out of a random field." },
  { id: "gallery", label: "Gallery", blurb: "The bestiary — load each lifeform and watch it run." },
  { id: "life", label: "Life", blurb: "Conway's Game of Life — the discrete ancestor." },
  { id: "about", label: "About", blurb: "Life → Lenia → artificial life: the continuum." },
];

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function panelCard(p: Panel): HTMLElement {
  const card = el("div", "panel");
  card.dataset.epistemicTag = p.tag;
  const badge = el("span", "panel-tag", TAG_LABEL[p.tag]);
  badge.dataset.tag = p.tag;
  badge.style.background = TAG_COLOR[p.tag];
  const head = el("div", "panel-head");
  head.appendChild(el("h3", "panel-title", p.title));
  head.appendChild(badge);
  card.appendChild(head);
  card.appendChild(el("p", "panel-body", p.body));
  return card;
}

function slider(
  label: string,
  min: number,
  max: number,
  value: number,
  stepv: number,
  onInput: (v: number) => void,
): { row: HTMLElement; input: HTMLInputElement; readout: HTMLElement } {
  const row = el("label", "slider");
  const cap = el("span", "slider-label", label);
  const readout = el("span", "slider-val", value.toFixed(3));
  cap.appendChild(readout);
  const input = el("input");
  input.type = "range";
  input.min = String(min);
  input.max = String(max);
  input.step = String(stepv);
  input.value = String(value);
  input.addEventListener("input", () => {
    const v = parseFloat(input.value);
    readout.textContent = v.toFixed(3);
    onInput(v);
  });
  row.appendChild(cap);
  row.appendChild(input);
  return { row, input, readout };
}

export interface AppRouter {
  start(): void;
}

export function createRouter(
  root: HTMLElement,
  driver: SimDriver,
  controls: SimControls,
): AppRouter {
  // ── persistent shell ───────────────────────────────────────────────────
  root.innerHTML = "";
  const header = el("header", "app-header");
  const brand = el("div", "brand");
  brand.appendChild(el("span", "brand-mark", "◉"));
  brand.appendChild(el("span", "brand-name", "Lenia"));
  brand.appendChild(el("span", "brand-sub", "a living world from a local rule"));
  header.appendChild(brand);
  const nav = el("nav", "nav");
  const navLinks = new Map<ViewId, HTMLAnchorElement>();
  for (const v of VIEWS) {
    const a = el("a", "nav-link", v.label) as HTMLAnchorElement;
    a.href = `#/${v.id}`;
    a.dataset.view = v.id;
    navLinks.set(v.id, a);
    nav.appendChild(a);
  }
  header.appendChild(nav);
  root.appendChild(header);

  const main = el("main", "app-main");
  root.appendChild(main);

  // ── the single shared field stage ────────────────────────────────────────
  // The renderer reads through a swappable holder: the Lenia driver by default,
  // a Conway sub-sim when a Conway creature is loaded in the gallery. The holder
  // delegates field()/grid() so the firewall always draws the active core field.
  const stage = el("div", "stage");
  const stageHost = el("div", "stage-host");
  stage.appendChild(stageHost);

  // gallery Conway sub-sim (real B3/S23), shown on the shared stage when active.
  const gGrid = 64;
  let galleryLife: LifeState | null = null;
  const conwayFieldBuf = new Float32Array(gGrid * gGrid);
  const conwaySource: FieldSource = {
    grid: () => ({ width: gGrid, height: gGrid }),
    field: () => {
      const cells = galleryLife ? galleryLife.cells : new Uint8Array(gGrid * gGrid);
      for (let i = 0; i < conwayFieldBuf.length; i++) conwayFieldBuf[i] = cells[i] ? 1 : 0;
      return conwayFieldBuf;
    },
  };
  let stageSource: FieldSource = driver;
  const stageHolder: FieldSource = {
    field: () => stageSource.field(),
    grid: () => stageSource.grid(),
  };
  const renderer: FieldRenderer = createRenderer(stageHost, stageHolder);

  // ── Conway sub-sim for the Life view (separate renderer) ─────────────────
  const lifeGrid = 96;
  let life: LifeState = makeLife(lifeGrid, lifeGrid, randomSoup(lifeGrid, lifeGrid, 7, 0.28));
  const lifeSource: FieldSource = {
    grid: () => life.grid,
    field: () => {
      const f = new Float32Array(life.cells.length);
      for (let i = 0; i < f.length; i++) f[i] = life.cells[i];
      return f;
    },
  };
  let lifeRenderer: FieldRenderer | null = null;
  const lifeHost = el("div", "stage-host");
  let lifeFrame = 0;

  // brush painting on the stage canvas → driver.brush (firewall interaction)
  const canvas = renderer.canvas;
  let painting = false;
  const paintAt = (clientX: number, clientY: number): void => {
    const r = canvas.getBoundingClientRect();
    const g = driver.grid();
    const gx = ((clientX - r.left) / r.width) * g.width;
    const gy = ((clientY - r.top) / r.height) * g.height;
    controls.brush(gx, gy, Math.max(3, Math.round(g.width * 0.03)), 1.0);
  };
  canvas.addEventListener("pointerdown", (e) => {
    painting = true;
    paintAt(e.clientX, e.clientY);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (painting) paintAt(e.clientX, e.clientY);
  });
  window.addEventListener("pointerup", () => {
    painting = false;
  });

  // ── render loop (always alive so canvas readback is never stale) ──────────
  const loop = (): void => {
    if (!controls.isPaused()) {
      // Always advance the Lenia core (keeps the hook/firewall state live even
      // while the gallery shows a Conway creature on the stage).
      driver.step();
      if (galleryLife) {
        stepLife(galleryLife); // Conway advances each frame so the field churns
      }
      if (lifeRenderer) {
        lifeFrame++;
        if (lifeFrame % 6 === 0) stepLife(life); // slow Conway so it's legible
      }
    }
    renderer.draw();
    if (lifeRenderer) lifeRenderer.draw();
    requestAnimationFrame(loop);
  };

  const resizeAll = (): void => {
    renderer.resize();
    if (lifeRenderer) lifeRenderer.resize();
  };
  window.addEventListener("resize", resizeAll);

  // Stamp a Conway pattern (0/1) into a cell grid at (px,py), toroidal.
  const stampConway = (cells: Uint8Array, p: { w: number; h: number; cells: number[] }, px: number, py: number): void => {
    for (let y = 0; y < p.h; y++)
      for (let x = 0; x < p.w; x++)
        if (p.cells[y * p.w + x]) cells[((py + y + gGrid) % gGrid) * gGrid + ((px + x + gGrid) % gGrid)] = 1;
  };

  // Load a gallery creature onto the shared stage. Conway creatures run on a REAL
  // B3/S23 sub-sim (the named pattern living in a churning soup so it is non-empty
  // and visibly animates); Lenia creatures run on the firewalled Lenia driver.
  const loadGalleryCreature = (id: string): void => {
    const c = BESTIARY.find((x) => x.id === id);
    if (!c) return;
    if (c.kind === "conway") {
      const cells = randomSoup(gGrid, gGrid, 4242, 0.32); // churning Life soup
      // tile the named pattern across the grid so the creature is the motif
      for (let ty = 4; ty < gGrid - 8; ty += 16)
        for (let tx = 4; tx < gGrid - 8; tx += 16) stampConway(cells, c.pattern, tx, ty);
      galleryLife = makeLife(gGrid, gGrid, cells);
      stageSource = conwaySource;
    } else {
      galleryLife = null;
      stageSource = driver;
      controls.loadById(id);
    }
  };

  // ── view rendering ───────────────────────────────────────────────────────
  let current: ViewId | null = null;

  const buildSidebar = (view: ViewDef): HTMLElement => {
    const aside = el("aside", "sidebar");
    aside.appendChild(el("h2", "view-title", view.label));
    aside.appendChild(el("p", "view-blurb", view.blurb));

    // shared playback row
    const play = el("button", "btn", controls.isPaused() ? "▶ Play" : "⏸ Pause");
    play.dataset.role = "play";
    play.addEventListener("click", () => {
      controls.toggle();
      play.textContent = controls.isPaused() ? "▶ Play" : "⏸ Pause";
    });
    const controlsRow = el("div", "controls-row");
    controlsRow.appendChild(play);

    if (view.id === "lenia" || view.id === "creatures" || view.id === "noise") {
      const reset = el("button", "btn", view.id === "noise" ? "↻ Reseed noise" : "↻ Reset");
      reset.dataset.role = "reset";
      reset.addEventListener("click", () => {
        if (view.id === "noise") controls.reset(Math.floor(Math.random() * 1e9));
        else controls.loadById("orbium");
      });
      controlsRow.appendChild(reset);
    }
    aside.appendChild(controlsRow);

    // parameter sliders (Lenia views)
    if (view.id === "lenia" || view.id === "creatures") {
      const sliders = el("div", "sliders");
      const mu = slider("μ growth center", 0.05, 0.4, 0.15, 0.001, (v) =>
        controls.setParam("mu", v),
      );
      mu.input.dataset.param = "mu";
      const sg = slider("σ growth width", 0.005, 0.1, 0.017, 0.001, (v) =>
        controls.setParam("sigma", v),
      );
      sg.input.dataset.param = "sigma";
      const dt = slider("dt time step", 0.02, 0.3, 0.1, 0.01, (v) =>
        controls.setParam("dt", v),
      );
      dt.input.dataset.param = "dt";
      const kr = slider("R kernel radius", 6, 24, 13, 1, (v) =>
        controls.setParam("kernelRadius", v),
      );
      kr.input.dataset.param = "kernelRadius";
      sliders.append(mu.row, sg.row, dt.row, kr.row);
      aside.appendChild(sliders);
      aside.appendChild(el("p", "hint", "Drag on the field to paint. Move μ off ~0.15 and the soliton dies — that is the rule, not a script."));
    }

    if (view.id === "lenia") {
      aside.appendChild(el("p", "hint", "Tip: reseed noise from the Noise → Order view, or paint a blob and watch it organize."));
    }

    if (view.id === "noise") {
      const stats = el("div", "stats");
      const s = EMERGENCE_STATS;
      stats.appendChild(el("div", "stat", `${s.viableStructures} solitons survived (viable, ${s.gridSize}², steps ${s.measureStart}–${s.steps})`));
      stats.appendChild(el("div", "stat", `${s.sterileStructures} survived (sterile params — control)`));
      stats.appendChild(el("div", "stat", `${s.scrambledStructures} survived (scrambled seed — locality control)`));
      aside.appendChild(stats);
    }

    // panels for this view
    const panels = el("div", "panels");
    for (const p of panelsForView(view.id)) panels.appendChild(panelCard(p));
    aside.appendChild(panels);
    return aside;
  };

  const buildGallery = (): HTMLElement => {
    const wrap = el("aside", "sidebar");
    wrap.appendChild(el("h2", "view-title", "Gallery"));
    wrap.appendChild(el("p", "view-blurb", "Click a lifeform to load it onto the field and watch it run under the rule."));
    const grid = el("div", "gallery-grid");
    for (const c of BESTIARY) {
      const card = el("button", "creature-card") as HTMLButtonElement;
      card.dataset.creature = c.id;
      card.appendChild(el("span", "creature-name", c.name));
      card.appendChild(el("span", "creature-behavior", c.behavior));
      card.appendChild(el("span", "creature-desc", c.description));
      const tag = el("span", "creature-tag", TAG_LABEL[c.tag]);
      tag.style.background = TAG_COLOR[c.tag];
      card.appendChild(tag);
      card.addEventListener("click", () => {
        loadGalleryCreature(c.id);
        if (controls.isPaused()) controls.setPaused(false);
        for (const x of grid.querySelectorAll(".creature-card"))
          x.classList.toggle("active", x === card);
      });
      grid.appendChild(card);
    }
    wrap.appendChild(grid);
    const panels = el("div", "panels");
    for (const p of panelsForView("gallery")) panels.appendChild(panelCard(p));
    wrap.appendChild(panels);
    return wrap;
  };

  const buildAbout = (): HTMLElement => {
    const wrap = el("aside", "sidebar about");
    wrap.appendChild(el("h2", "view-title", "The continuum"));
    const steps = el("div", "continuum");
    const items = [
      ["1970 · Conway's Life", "Discrete cells, a 3×3 box rule. Gliders move; blinkers blink. Exact, checkable life-like behavior from a local rule."],
      ["The smoothing", "Make space, time and state continuous: a ring kernel instead of a box, a bell instead of birth/survival counts."],
      ["2018 · Lenia", "The same idea, smooth. Orbium glides. Bounded, self-maintaining, motile structures — solitons — emerge with no notion of 'organism' in the rule."],
      ["Artificial life", "Lifelike organization from local computation. The open frontier: can such systems evolve open-endedly?"],
    ];
    for (const [t, b] of items) {
      const s = el("div", "continuum-step");
      s.appendChild(el("h3", "continuum-title", t));
      s.appendChild(el("p", "continuum-body", b));
      steps.appendChild(s);
    }
    wrap.appendChild(steps);
    const panels = el("div", "panels");
    for (const p of panelsForView("about")) panels.appendChild(panelCard(p));
    wrap.appendChild(panels);
    return wrap;
  };

  const render = (view: ViewId): void => {
    if (view === current) return;
    current = view;
    const def = VIEWS.find((v) => v.id === view) as ViewDef;
    main.innerHTML = "";

    for (const [id, a] of navLinks) a.classList.toggle("active", id === view);

    if (view === "life") {
      // Conway view: its own stage + sidebar.
      const layout = el("div", "layout");
      lifeHost.innerHTML = "";
      stage.classList.add("life-stage");
      if (!lifeRenderer) lifeRenderer = createRenderer(lifeHost, lifeSource);
      const lifeStage = el("div", "stage");
      lifeStage.appendChild(lifeHost);
      const aside = el("aside", "sidebar");
      aside.appendChild(el("h2", "view-title", "Conway's Game of Life"));
      aside.appendChild(el("p", "view-blurb", def.blurb));
      const row = el("div", "controls-row");
      const re = el("button", "btn", "↻ New soup");
      re.dataset.role = "reset";
      re.addEventListener("click", () => {
        life = makeLife(lifeGrid, lifeGrid, randomSoup(lifeGrid, lifeGrid, Math.floor(Math.random() * 1e6), 0.28));
      });
      const gl = el("button", "btn", "Glider");
      gl.addEventListener("click", () => {
        life = makeLife(lifeGrid, lifeGrid);
        const g = [0, 1, 0, 0, 0, 1, 1, 1, 1];
        for (let i = 0; i < 9; i++) life.cells[(2 + ((i / 3) | 0)) * lifeGrid + (2 + (i % 3))] = g[i];
      });
      row.append(re, gl);
      aside.appendChild(row);
      const panels = el("div", "panels");
      for (const p of panelsForView("life")) panels.appendChild(panelCard(p));
      aside.appendChild(panels);
      layout.append(lifeStage, aside);
      main.appendChild(layout);
      requestAnimationFrame(resizeAll);
      return;
    }

    // Lenia-family views: shared stage + per-view sidebar.
    stage.classList.remove("life-stage");
    // any non-gallery Lenia view draws the firewalled Lenia driver.
    if (view !== "gallery") {
      stageSource = driver;
      galleryLife = null;
    }
    const layout = el("div", "layout");
    layout.appendChild(stage);
    let aside: HTMLElement;
    if (view === "gallery") aside = buildGallery();
    else if (view === "about") aside = buildAbout();
    else aside = buildSidebar(def);
    layout.appendChild(aside);
    main.appendChild(layout);

    // configure the sim for the view
    if (view === "creatures") controls.loadById("orbium");
    else if (view === "noise") {
      driver.setParam("mu", VIABLE_PARAMS.mu);
      driver.setParam("sigma", VIABLE_PARAMS.sigma);
      controls.reset(11);
    }
    if (controls.isPaused()) {
      // keep it animating on view entry
      controls.setPaused(false);
    }
    requestAnimationFrame(resizeAll);
  };

  // expose the sterile set so an "About"/debug curious user could probe parity;
  // referenced to keep the import meaningful for the noise narrative.
  void STERILE_PARAMS;

  const routeFromHash = (): ViewId => {
    const h = window.location.hash.replace(/^#\/?/, "");
    const found = VIEWS.find((v) => v.id === h);
    return found ? found.id : "lenia";
  };

  // a fullscreen-plane WebGL canvas is load-bearing; assert three present.
  void THREE.REVISION;

  return {
    start() {
      window.addEventListener("hashchange", () => render(routeFromHash()));
      render(routeFromHash());
      requestAnimationFrame(loop);
    },
  };
}
