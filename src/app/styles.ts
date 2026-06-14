// App styles, injected at boot. Kept in TS so the build is self-contained (no
// external stylesheet request). Dark, generative-art aesthetic; the field is the
// hero. Responsive: the layout collapses to a single column below 760px so there
// is no horizontal overflow at 390px, and nav wraps to stay in-viewport (AC10).

export const STYLES = `
:root {
  --bg: #07060d;
  --panel: rgba(20, 16, 34, 0.72);
  --panel-line: rgba(140, 110, 220, 0.22);
  --ink: #ece8ff;
  --ink-dim: #a99fce;
  --accent: #c84bd6;
}
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body {
  background: var(--bg);
  color: var(--ink);
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  -webkit-font-smoothing: antialiased;
  overflow-x: hidden;
}
#app { min-height: 100vh; display: flex; flex-direction: column; }

.app-header {
  display: flex; align-items: center; justify-content: space-between;
  gap: 1rem; padding: 0.7rem 1.2rem; flex-wrap: wrap;
  border-bottom: 1px solid var(--panel-line);
  background: linear-gradient(180deg, rgba(15,10,28,0.95), rgba(7,6,13,0.6));
  position: sticky; top: 0; z-index: 10;
}
.brand { display: flex; align-items: baseline; gap: 0.5rem; }
.brand-mark { color: var(--accent); font-size: 1.4rem; text-shadow: 0 0 12px var(--accent); }
.brand-name { font-weight: 700; font-size: 1.2rem; letter-spacing: 0.02em; }
.brand-sub { color: var(--ink-dim); font-size: 0.8rem; }
.nav { display: flex; gap: 0.3rem; flex-wrap: wrap; }
.nav-link {
  color: var(--ink-dim); text-decoration: none; padding: 0.35rem 0.7rem;
  border-radius: 999px; font-size: 0.85rem; border: 1px solid transparent;
  white-space: nowrap;
}
.nav-link:hover { color: var(--ink); border-color: var(--panel-line); }
.nav-link.active { color: #fff; background: rgba(200,75,214,0.18); border-color: var(--accent); }

.app-main { flex: 1; padding: 1rem; }
.layout {
  display: grid; grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr);
  gap: 1rem; align-items: stretch; max-width: 1400px; margin: 0 auto;
}
.stage {
  position: relative; border-radius: 14px; overflow: hidden;
  border: 1px solid var(--panel-line);
  box-shadow: 0 0 60px rgba(120,40,160,0.25), inset 0 0 80px rgba(0,0,0,0.6);
  min-height: 420px; background: #050309;
}
.stage-host { position: absolute; inset: 0; }
.field-canvas { width: 100%; height: 100%; display: block; cursor: crosshair; }

.sidebar {
  background: var(--panel); border: 1px solid var(--panel-line);
  border-radius: 14px; padding: 1rem; backdrop-filter: blur(8px);
  display: flex; flex-direction: column; gap: 0.8rem; min-width: 0;
}
.view-title { margin: 0; font-size: 1.25rem; }
.view-blurb { margin: 0; color: var(--ink-dim); font-size: 0.9rem; }
.controls-row { display: flex; gap: 0.5rem; flex-wrap: wrap; }
.btn {
  background: rgba(200,75,214,0.15); color: var(--ink); border: 1px solid var(--accent);
  border-radius: 8px; padding: 0.45rem 0.8rem; cursor: pointer; font-size: 0.85rem;
}
.btn:hover { background: rgba(200,75,214,0.3); }

.sliders { display: flex; flex-direction: column; gap: 0.6rem; }
.slider { display: flex; flex-direction: column; gap: 0.25rem; font-size: 0.82rem; color: var(--ink-dim); }
.slider-label { display: flex; justify-content: space-between; }
.slider-val { color: var(--accent); font-variant-numeric: tabular-nums; }
.slider input[type=range] { width: 100%; accent-color: var(--accent); }
.hint { font-size: 0.78rem; color: var(--ink-dim); margin: 0; line-height: 1.4; }

.stats { display: flex; flex-direction: column; gap: 0.3rem; }
.stat { font-size: 0.8rem; color: var(--ink); background: rgba(8,6,16,0.5); border: 1px solid var(--panel-line); border-radius: 8px; padding: 0.35rem 0.6rem; }

.panels { display: flex; flex-direction: column; gap: 0.6rem; }
.panel {
  background: rgba(8,6,16,0.55); border: 1px solid var(--panel-line);
  border-radius: 10px; padding: 0.7rem 0.8rem;
}
.panel-head { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
.panel-title { margin: 0; font-size: 0.92rem; }
.panel-tag {
  font-size: 0.66rem; font-weight: 700; color: #0a0712; padding: 0.12rem 0.5rem;
  border-radius: 999px; white-space: nowrap; text-transform: uppercase; letter-spacing: 0.03em;
}
.panel-body { margin: 0.4rem 0 0; font-size: 0.82rem; color: var(--ink-dim); line-height: 1.5; }

.gallery-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 0.6rem; }
.creature-card {
  display: flex; flex-direction: column; gap: 0.25rem; text-align: left;
  background: rgba(8,6,16,0.6); border: 1px solid var(--panel-line); color: var(--ink);
  border-radius: 10px; padding: 0.6rem; cursor: pointer;
}
.creature-card:hover, .creature-card.active { border-color: var(--accent); background: rgba(200,75,214,0.12); }
.creature-name { font-weight: 600; font-size: 0.9rem; }
.creature-behavior { font-size: 0.7rem; color: var(--accent); text-transform: uppercase; letter-spacing: 0.04em; }
.creature-desc { font-size: 0.74rem; color: var(--ink-dim); line-height: 1.35; }
.creature-tag { font-size: 0.6rem; color: #0a0712; padding: 0.1rem 0.4rem; border-radius: 999px; align-self: flex-start; font-weight: 700; }

.continuum { display: flex; flex-direction: column; gap: 0.7rem; }
.continuum-step { border-left: 2px solid var(--accent); padding-left: 0.7rem; }
.continuum-title { margin: 0 0 0.2rem; font-size: 0.95rem; }
.continuum-body { margin: 0; font-size: 0.82rem; color: var(--ink-dim); line-height: 1.5; }

@media (max-width: 760px) {
  .layout { grid-template-columns: 1fr; }
  .stage { min-height: 320px; }
  .brand-sub { display: none; }
  .app-main { padding: 0.6rem; }
}
`;

export function injectStyles(): void {
  const s = document.createElement("style");
  s.textContent = STYLES;
  document.head.appendChild(s);
}
