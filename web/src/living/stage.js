// Ported from artifacts/mockups/showcase/src (the mockup). Same scene, same code, so the site and the design stay one thing.
// One WebGL context for the whole page. Each card owns plain 2D canvases that the shared renderer
// paints into, and only cards on screen are drawn. If the GPU drops out, the last frame stays up.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const MAX_W = 1080, MAX_H = 1560;
export const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const hub = { quality: 1, stages: [], dead: false, frozen: null, paused: false };

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(MAX_W, MAX_H, false);
renderer.autoClear = false;
renderer.setScissorTest(true);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); hub.dead = true; });
renderer.domElement.addEventListener('webglcontextrestored', () => { hub.dead = false; });

const pmrem = new THREE.PMREMGenerator(renderer);
export const studio = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;

/** Draw a small scene straight into a 2D canvas. */
export function snap(scene, camera, ctx, w, h) {
  if (hub.dead) return; renderer.setViewport(0, 0, w, h); renderer.setScissor(0, 0, w, h); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, camera);
  ctx.imageSmoothingEnabled = false; ctx.globalCompositeOperation = 'copy'; ctx.drawImage(renderer.domElement, 0, MAX_H - h, w, h, 0, 0, w, h);
}

/** passes: [{ canvas, scene, camera }] ; update(t, dt) is given seconds since the card was first seen. */
export class Stage {
  constructor(el, passes, update, { length = 5, max = 2.25 } = {}) {
    Object.assign(this, { el, passes, update, length, max, seen: 0, start: null, last: 0, drawn: false });
    this.measure();
    this.ro = new ResizeObserver(() => this.measure()); this.ro.observe(el);
    this.io = new IntersectionObserver((es) => { this.seen = es[es.length - 1].intersectionRatio; }, { threshold: [0, .05, .2, .35, .5, .75, 1] }); this.io.observe(el);
    hub.stages.push(this);
  }
  measure() {
    const dpr = Math.min(Math.max(devicePixelRatio || 1, 2), this.max || 2.25) * hub.quality;
    for (const p of this.passes) {
      const w = p.canvas.clientWidth, h = p.canvas.clientHeight;
      if (!w || !h) continue;
      const k = Math.min(dpr, MAX_W / w, MAX_H / h);
      p.canvas.width = Math.round(w * k); p.canvas.height = Math.round(h * k);
      p.ctx ||= p.canvas.getContext('2d');
      p.resize?.(w, h);
    }
    this.drawn = false;
  }
  /** The card left the page: stop drawing it and let go of what it watches. */
  dispose() { this.ro.disconnect(); this.io.disconnect(); hub.stages = hub.stages.filter((s) => s !== this); }
  replay() { this.start = null; this.drawn = false; }
  frame(now) {
    if (this.start === null) { if (this.seen < .3 && hub.frozen === null) { if (this.seen <= 0) return; } else this.start = now; }
    let t = this.start === null ? 0 : (now - this.start) / 1000;
    if (hub.frozen !== null) t = hub.frozen; else if (still) t = this.length;
    const dt = Math.min(.05, Math.max(0, t - this.last)); this.last = t;
    this.update(t, dt);
    this.n = (this.n || 0) + 1;
    for (const p of this.passes) {
      if (p.every && this.drawn && hub.frozen === null && this.n % p.every) continue;
      const { width: w, height: h } = p.canvas;
      if (!w || !h || !p.ctx) continue;
      renderer.setViewport(0, 0, w, h); renderer.setScissor(0, 0, w, h);
      renderer.setClearColor(0x000000, 0); renderer.clear();
      renderer.render(p.scene, p.camera);
      p.ctx.globalCompositeOperation = 'copy';
      p.ctx.drawImage(renderer.domElement, 0, MAX_H - h, w, h, 0, 0, w, h);
    }
    this.drawn = true;
  }
}

let running = false;
/** Starts the one drawing loop. Calling it again does nothing, so every scene can ask for it. */
export function run(before) {
  if (running) return;
  running = true;
  let lost = 0, prev = 0, last = 0, gaps = [];
  const loop = (real) => {
    requestAnimationFrame(loop);
    // Phones refreshing at 120 times a second would draw every scene twice as often as anyone can
    // tell apart, so every other frame is skipped there.
    if (hub.dead || document.hidden || real - last < 10) return;
    if (hub.paused) lost += real - prev; prev = real; const now = real - lost;
    // Under about 40 a second for a while, not just a hiccup? Draw fewer pixels, one step at a time, never below 60%.
    const gap = real - last; last = real; if (gap < 200 && hub.frozen === null && !hub.paused) { gaps.push(gap); if (gaps.length === 45) { const mid = gaps.sort((a, b) => a - b)[22]; if (mid > 24 && hub.quality > .6) { hub.quality = Math.max(.6, hub.quality - .13); hub.stages.forEach((s) => s.measure()); } gaps = []; } }
    before?.(now);
    for (const s of hub.stages) if ((s.seen > 0 || hub.frozen !== null) && s.el.offsetParent) if (!(still && s.drawn)) s.frame(now);
  };
  requestAnimationFrame(loop);
}

// ---- easing, all pure functions of time so any frame can be asked for ----
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const seg = (t, a, b) => clamp((t - a) / (b - a));
export const outCubic = (x) => 1 - (1 - x) ** 3;
export const inOut = (x) => (x < .5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
export const outBack = (x, s = 1.5) => 1 + (s + 1) * (x - 1) ** 3 + s * (x - 1) ** 2;
export const mix = (a, b, k) => a + (b - a) * k;
