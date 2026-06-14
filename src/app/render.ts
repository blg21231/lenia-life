// Three.js field renderer — the VISIBLE-CANVAS FIREWALL (AC7, AC10).
//
// The pixels the user sees ARE the field the driver computes: every frame we
// copy driver.field() into a DataTexture and draw it on a fullscreen plane with
// a deliberate "living" colormap (deep void → magenta membrane → cyan core →
// hot white nucleus) plus a soft bloom. three is load-bearing: remove the
// DataTexture upload and the canvas goes dark.
//
// Mutation M6 targets this file: making the canvas draw a decorative field
// decoupled from the core must break the rendered↔core ≥0.9 correlation.

import * as THREE from "three";
import type { Field, Grid } from "../sim/types";

/** The renderer only needs the field + its dims — both the Lenia driver and the
 *  Conway adapter satisfy this, so the firewall covers every view. */
export interface FieldSource {
  field(): Field;
  grid(): Grid;
}

export interface FieldRenderer {
  /** Upload the driver's current field to the texture and render one frame. */
  draw(): void;
  /** Resize the canvas/renderer to its container. */
  resize(): void;
  dispose(): void;
  readonly canvas: HTMLCanvasElement;
}

// Colormap as GLSL — a perceptual ramp tuned so a membrane/core read as a living
// organism rather than a heatmap. Kept in-shader so it runs per-pixel on the GPU.
const FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uField;
  uniform float uTime;

  vec3 palette(float t) {
    t = clamp(t, 0.0, 1.0);
    // anchors: void, deep indigo, magenta membrane, cyan, hot white nucleus
    vec3 c0 = vec3(0.02, 0.01, 0.06);
    vec3 c1 = vec3(0.18, 0.05, 0.35);
    vec3 c2 = vec3(0.85, 0.15, 0.55);
    vec3 c3 = vec3(0.20, 0.85, 0.90);
    vec3 c4 = vec3(1.00, 1.00, 0.96);
    vec3 c;
    if (t < 0.25)      c = mix(c0, c1, t / 0.25);
    else if (t < 0.5)  c = mix(c1, c2, (t - 0.25) / 0.25);
    else if (t < 0.78) c = mix(c2, c3, (t - 0.5) / 0.28);
    else               c = mix(c3, c4, (t - 0.78) / 0.22);
    return c;
  }

  void main() {
    float v = texture2D(uField, vUv).r;
    vec3 col = palette(v);
    // cheap bloom: lift the bright cores, gamma the lows so membranes glow
    col += pow(v, 3.0) * 0.6;
    col = pow(col, vec3(0.85));
    gl_FragColor = vec4(col, 1.0);
  }
`;

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    // flip V so the field's row 0 (grid top) renders at the TOP of the screen —
    // the canvas readback then aligns row-for-row with coreField (firewall).
    vUv = vec2(uv.x, 1.0 - uv.y);
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export function createRenderer(container: HTMLElement, driver: FieldSource): FieldRenderer {
  const grid = driver.grid();
  const canvas = document.createElement("canvas");
  canvas.className = "field-canvas";
  container.appendChild(canvas);

  // preserveDrawingBuffer: the canvas stays readable between frames so the e2e
  // firewall can drawImage()/readPixels() it any time (and screenshots are stable).
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  // R8 luminance texture carrying the field, row-major. Flip so grid y matches
  // screen y (texture origin is bottom-left).
  const tex = new THREE.DataTexture(
    new Uint8Array(grid.width * grid.height),
    grid.width,
    grid.height,
    THREE.RedFormat,
    THREE.UnsignedByteType,
  );
  // flipY=false keeps the texture row order identical to the core field's row
  // order, so coreField(n) and the canvas downsample align (firewall correlation).
  tex.flipY = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;

  const material = new THREE.ShaderMaterial({
    uniforms: { uField: { value: tex }, uTime: { value: 0 } },
    vertexShader: VERT,
    fragmentShader: FRAG,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  scene.add(quad);

  // Scratch byte buffer reused each frame (avoid per-frame allocation).
  const bytes = tex.image.data as Uint8Array;

  const resize = (): void => {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    renderer.setSize(w, h, false);
  };

  const draw = (): void => {
    // ── FIREWALL: the rendered pixels come from the driver's computed field. ──
    const field = driver.field();
    const n = Math.min(field.length, bytes.length);
    for (let i = 0; i < n; i++) {
      let v = field[i];
      if (v < 0) v = 0;
      else if (v > 1) v = 1;
      bytes[i] = (v * 255) | 0;
    }
    tex.needsUpdate = true;
    material.uniforms.uTime.value = performance.now() * 0.001;
    renderer.render(scene, camera);
  };

  resize();

  return {
    canvas,
    draw,
    resize,
    dispose() {
      tex.dispose();
      material.dispose();
      quad.geometry.dispose();
      renderer.dispose();
      if (canvas.parentElement) canvas.parentElement.removeChild(canvas);
    },
  };
}
