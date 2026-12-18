// Ported from docs/mobile/design/showcase/src (the mockup). Same scene, same code, so the site and the design stay one thing.
// Horizons. Each place is a handful of flat shapes standing between the two ranges of hills: enough to
// say where you are, quiet enough to stay behind the text. Add a city by adding a function.
import * as THREE from 'three';

function kit() {
  const pos = [], lit = [], idx = [];
  const poly = (pts, z, l) => { const o = pos.length / 3; for (const [x, y] of pts) { pos.push(x, y, z); lit.push(l); } for (const t of THREE.ShapeUtils.triangulateShape(pts.map((p) => new THREE.Vector2(...p)), [])) idx.push(o + t[0], o + t[1], o + t[2]); };
  const box = (x, y, w, h, z, l = 2) => poly([[x - w / 2, y], [x + w / 2, y], [x + w / 2, y + h], [x - w / 2, y + h]], z, l);
  const line = (x0, y0, x1, y1, w, z, l = 1) => { const d = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / d * w / 2, ny = (x1 - x0) / d * w / 2; poly([[x0 - nx, y0 - ny], [x1 - nx, y1 - ny], [x1 + nx, y1 + ny], [x0 + nx, y0 + ny]], z, l); };
  const done = (material) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('lit', new THREE.Float32BufferAttribute(lit, 1)); g.setIndex(idx); const m = new THREE.Mesh(g, material); m.frustumCulled = false; return m; };
  return { poly, box, line, done };
}
const Z = -8.1, TREE = -5.2;

const palm = (k, x, y, h, lean) => {
  let px = x, py = y; const n = 7; for (let i = 1; i <= n; i++) { const u = i / n, qx = x + lean * u * u, qy = y + h * u; k.line(px, py, qx, qy, .055 - .022 * u, TREE, 0); px = qx; py = qy; }
  for (let i = 0; i < 9; i++) { const a = Math.PI * (-.12 + i / 8 * 1.24), L = h * .46, droop = .30 + .30 * Math.abs(Math.cos(a)); const tip = [px + Math.cos(a) * L, py + Math.sin(a) * L * .62 - droop * L * .55], mid = [px + Math.cos(a) * L * .55, py + Math.sin(a) * L * .62 + .02]; k.poly([[px, py + .015], [mid[0], mid[1] + .045], tip, [mid[0], mid[1] - .03]], TREE, 0); }
};
const pine = (k, x, y, h) => { for (let i = 0; i < 3; i++) { const w = h * (.24 - i * .055), b = y + h * (.14 + i * .25); k.poly([[x - w, b], [x + w, b], [x, b + h * .38]], TREE, 0); } };

const PLACES = {
  // The Lekki-Ikoyi bridge with its single pylon and fan of cables, the Marina towers, and palms.
  lagos(k) {
    const deck = .92, px = -.15, top = 2.30; k.line(-4.6, deck - .04, 3.2, deck + .04, .055, Z);
    k.poly([[px - .085, .5], [px - .035, top], [px + .035, top], [px + .085, .5]], Z, 1);
    for (let i = 1; i <= 8; i++) for (const s of [-1, 1]) k.line(px, top - .12 - i * .055, px + s * i * .235, deck, .0105, Z - .01);
    for (let x = -4.2; x < 3; x += .62) k.line(x, .4, x, deck, .035, Z);
    for (const [x, w, h] of [[2.05, .30, 1.05], [2.36, .22, 1.32], [2.66, .34, .92], [2.98, .24, 1.50], [3.28, .30, 1.12], [3.62, .36, .90], [-2.85, .28, .98], [-3.2, .24, 1.20], [-3.52, .34, .86]]) k.box(x, .55, w, h, Z - .05);
    k.poly([[2.94, 2.05], [3.02, 2.05], [2.98, 2.34]], Z - .05, 1); k.box(2.36, 1.87, .10, .10, Z - .05, 1);
    palm(k, -1.95, .20, 1.12, .22); palm(k, -1.62, .16, .82, -.12); palm(k, 2.12, .16, .98, -.20);
  },
  // The CN Tower, downtown blocks and pines.
  toronto(k) {
    const x = -.3; k.poly([[x - .075, .5], [x - .022, 2.02], [x + .022, 2.02], [x + .075, .5]], Z, 1); k.poly([[x - .13, 1.98], [x + .13, 1.98], [x + .10, 2.11], [x - .10, 2.11]], Z, 1); k.box(x, 2.11, .05, .22, Z, 1); k.box(x, 2.33, .016, .34, Z, 1);
    for (const [bx, w, h] of [[.22, .26, .98], [.52, .22, 1.24], [.80, .28, 1.42], [1.12, .24, 1.10], [1.42, .30, 1.28], [-.78, .30, .84], [-1.10, .24, 1.04], [-1.42, .30, .78], [1.78, .34, .86]]) k.box(bx, .55, w, h, Z - .05);
    for (const [px, h] of [[-1.9, .86], [-1.62, .62], [-2.2, .70], [2.05, .78], [2.3, .58]]) pine(k, px, .18, h);
  },
};
export function skyline(name, material) { const k = kit(); (PLACES[name] || PLACES.lagos)(k); const m = k.done(material); m.name = name; return m; }
