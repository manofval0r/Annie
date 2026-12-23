// From the approved mockup (docs/mobile/design/showcase/src), unchanged but for import paths.
// More 3D objects, for Autopilot and linked chats: a page Annie watches, a repeating clock, an
// hourglass, a paper plane and a speech bubble. Same rules as icons.js.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Stage, seg, inOut, outCubic, outBack, mix, clamp } from '../../living/stage.js';
import { setup, phys, shadowed, tex } from './icons.js';

const eyes = (parent, y, z, w = .30, gap = .36) => {
  const white = phys({ color: '#f7f9fb', roughness: .25, clearcoat: 1 }), black = phys({ color: '#0b0d12', roughness: .2, clearcoat: 1 });
  return [-1, 1].map((s) => { const g = new THREE.Group(); g.position.set(s * gap, y, z); parent.add(g); const a = new THREE.Mesh(new RoundedBoxGeometry(w * 1.3, w * 1.1, .07, 3, .03), white), p = new THREE.Mesh(new RoundedBoxGeometry(w * .52, w * .78, .05, 3, .02), black); p.position.set(0, -.04, .045); g.add(a, p); return { g, p }; });
};
const pop = (root, t, from = -1.3, to = -.34, size = .9) => { root.scale.setScalar(Math.max(.001, outBack(seg(t, 0, .85), 1.3) * size)); root.rotation.set(.10 + Math.sin(t * .9) * .03, mix(from, to, outCubic(seg(t, 0, 1.1))) + Math.sin(t * .65) * .08, .02); root.position.y = Math.sin(t * 1.3) * .03; };
const blinkAt = (t) => (t % 3.4 > 3.24 ? .12 : 1);

/** A web page with Annie's eyes reading it, line by line. */
export function Page(el, canvas) {
  const { root, pass } = setup(canvas); const body = shadowed(new THREE.Mesh(new RoundedBoxGeometry(2.5, 2.0, .26, 6, .13), phys({ color: '#eef1f6', roughness: .45, clearcoat: .4 }))); root.add(body);
  const bar = shadowed(new THREE.Mesh(new RoundedBoxGeometry(2.52, .46, .30, 6, .13), phys({ color: '#4d7cf0', roughness: .3, clearcoat: .8 }))); bar.position.y = .79; root.add(bar);
  ['#ff7b6b', '#ffd166', '#7ee0b0'].forEach((c, i) => { const d = new THREE.Mesh(new THREE.SphereGeometry(.068, 20, 14), phys({ color: c, roughness: .3, clearcoat: 1 })); d.position.set(-1.0 + i * .22, .79, .16); root.add(d); });
  const lines = [1.9, 1.5, 1.75].map((w, i) => { const m = new THREE.Mesh(new RoundedBoxGeometry(w, .11, .04, 2, .02), phys({ color: '#b9c3d4', roughness: .7 })); m.position.set(-.95 + w / 2, -.36 - i * .21, .14); root.add(m); return m; });
  const E = eyes(root, .20, .16), hot = new THREE.Color('#ffb02e'), cold = new THREE.Color('#b9c3d4');
  return new Stage(el, [pass], (t) => { pop(root, t); const u = t * .55, row = Math.floor(u) % 3, x = (u % 1) * 2 - 1; for (const { g, p } of E) { p.position.x = x * .075; p.position.y = -.05 - row * .012; g.scale.y = blinkAt(t) * outBack(seg(t, .5, .9), 1.5) || .001; } lines.forEach((m, i) => m.material.color.copy(cold).lerp(hot, i === row ? .85 * Math.sin((u % 1) * Math.PI) : 0)); });
}

/** A clock that spins round to the hour, with an arrow chasing around it: this repeats. */
export function Clock(el, canvas, hour = 8) {
  const { root, pass } = setup(canvas); const disc = new THREE.CylinderGeometry(.98, .98, .3, 72); disc.rotateX(Math.PI / 2);
  root.add(shadowed(new THREE.Mesh(disc, phys({ color: '#2fb58a', roughness: .3, clearcoat: .9 })))); const f = new THREE.CylinderGeometry(.80, .80, .05, 72); f.rotateX(Math.PI / 2); const face = shadowed(new THREE.Mesh(f, phys({ color: '#fffdf8', roughness: .6 }))); face.position.z = .15; root.add(face);
  const ink = phys({ color: '#1a1d26', roughness: .4 }); for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(new RoundedBoxGeometry(i % 3 ? .035 : .06, i % 3 ? .08 : .14, .03, 2, .012), ink), a = i / 12 * 6.2832; m.position.set(Math.sin(a) * .66, Math.cos(a) * .66, .19); m.rotation.z = -a; root.add(m); }
  const hand = (w, l, c, z) => { const p = new THREE.Group(), m = shadowed(new THREE.Mesh(new RoundedBoxGeometry(w, l, .05, 3, .02), c)); m.position.y = l / 2 - .06; p.add(m); p.position.z = z; root.add(p); return p; }; const H = hand(.10, .46, ink, .22), M = hand(.075, .64, phys({ color: '#ec5a48', roughness: .3, clearcoat: .8 }), .27); const hub = new THREE.Mesh(new THREE.SphereGeometry(.075, 20, 14), ink); hub.position.z = .29; root.add(hub);
  const arrow = new THREE.Group(), am = phys({ color: '#ffd166', roughness: .3, clearcoat: .7 }), arc = shadowed(new THREE.Mesh(new THREE.TorusGeometry(1.22, .055, 14, 60, 4.6), am)), tip = shadowed(new THREE.Mesh(new THREE.ConeGeometry(.15, .28, 24), am)); tip.position.set(1.22, -.10, 0); tip.rotation.z = Math.PI; arrow.add(arc, tip); root.add(arrow);
  return new Stage(el, [pass], (t) => { pop(root, t, -1.5, -.30, .80); const e = outCubic(seg(t, .2, 2.4)), tick = Math.floor(t), j = outBack(seg(t % 1, 0, .22), 2); M.rotation.z = -(1 - e) * -Math.PI * 8 - (t > 2.5 ? (tick - 3 + j) * Math.PI / 30 : 0); H.rotation.z = -hour / 12 * Math.PI * 2 + (1 - e) * Math.PI * 1.6; arrow.rotation.z = -t * .7 - inOut(seg(t, 0, 2)) * 4; });
}

/** Sand running out. left: 0..1 still to go. */
export function Hourglass(el, canvas, left = .4) {
  const { root, pass } = setup(canvas); const wood = phys({ color: '#8a5ad8', roughness: .3, clearcoat: .8 }), glass = new THREE.MeshPhysicalMaterial({ color: '#dfeaff', roughness: .06, metalness: 0, transparent: true, opacity: .26, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }), sand = phys({ color: '#ffc24d', roughness: .9 });
  for (const s of [-1, 1]) { const c = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(.86, .86, .17, 56), wood)); c.position.y = s * 1.12; root.add(c); } for (let i = 0; i < 3; i++) { const a = i / 3 * 6.2832 + .5, p = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 2.2, 14), wood)); p.position.set(Math.cos(a) * .74, 0, Math.sin(a) * .74); root.add(p); }
  const R = (y) => .06 + .50 * Math.sqrt(Math.max(0, Math.sin(clamp(Math.abs(y) / 1.02) * Math.PI * .62))), pts = []; for (let i = 0; i <= 50; i++) { const y = -1.03 + i / 50 * 2.06; pts.push(new THREE.Vector2(R(y), y)); } const g = new THREE.Mesh(new THREE.LatheGeometry(pts, 60), glass); g.renderOrder = 3; root.add(g);
  const pile = (a, b, peak) => { const p = [new THREE.Vector2(.001, a)]; for (let i = 0; i <= 18; i++) { const y = mix(a, b, i / 18); p.push(new THREE.Vector2(R(y) * .92, y)); } p.push(new THREE.Vector2(.001, b + peak)); return new THREE.LatheGeometry(p, 48); };
  const up = shadowed(new THREE.Mesh(pile(.02, .12 + left * .78, -.10), sand)), down = shadowed(new THREE.Mesh(pile(-1.0, -1.0 + (1 - left) * .66 + .05, .16), sand)), fall = new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, .9, 8), sand); fall.position.y = -.42; root.add(up, down, fall);
  return new Stage(el, [pass], (t) => { pop(root, t, -1.2, -.30, .84); root.rotation.z = (1 - inOut(seg(t, .4, 1.5))) * Math.PI + .03; fall.visible = t > 1.5; fall.scale.x = fall.scale.z = 1 + Math.sin(t * 18) * .25; });
}

export function Plane(el, canvas) {
  const { root, pass } = setup(canvas); const tri = (pts, m) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)); g.computeVertexNormals(); const x = shadowed(new THREE.Mesh(g, m)); body.add(x); }, body = new THREE.Group(); root.add(body);
  const a = phys({ color: '#f4fbff', roughness: .5, side: THREE.DoubleSide, flatShading: true }), b = phys({ color: '#9fd6ff', roughness: .5, side: THREE.DoubleSide, flatShading: true }), c = phys({ color: '#3aa0ee', roughness: .45, side: THREE.DoubleSide, flatShading: true });
  const N = [0, 0, 1.35], L = [-1.05, .12, -.95], Rr = [1.05, .12, -.95], IL = [-.17, .05, -.80], IR = [.17, .05, -.80], K = [0, -.48, -.72]; tri([N, L, IL], a); tri([N, IR, Rr], a); tri([N, IL, K], b); tri([N, K, IR], c);
  const trail = Array.from({ length: 5 }, (_, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(.05, 12, 8), new THREE.MeshBasicMaterial({ color: '#6cbcf7', transparent: true })); root.add(m); return m; });
  return new Stage(el, [pass], (t) => { const e = outCubic(seg(t, 0, 1.5)), loop = (1 - e) * 6.2832; root.scale.setScalar(Math.max(.001, outBack(seg(t, 0, .7), 1) * .98)); body.position.set(mix(-2.4, .05, e) + Math.sin(t * .9) * .05, Math.sin(loop) * .7 + Math.sin(t * 1.6) * .07, 0); body.rotation.set(-.50 - Math.sin(t * 1.6 + .8) * .08, .92, -.10 + Math.sin(t * 1.1) * .12 + loop * .2, 'YXZ'); trail.forEach((m, i) => { const k = (t * .55 + i / 5) % 1; m.position.set(body.position.x - .75 - k * .75, body.position.y - .42 - k * .5 + Math.sin(k * 5) * .07, -.6); m.material.opacity = Math.sin(k * Math.PI) * .9 * e; m.scale.setScalar(1 - k * .6); }); });
}

export function Bubble(el, canvas, color = '#6672f0') {
  const { root, pass } = setup(canvas); const m = phys({ color, roughness: .28, clearcoat: .9 }); const s = new THREE.Shape(), w = 1.16, h = .78, r = .40; s.moveTo(-w + r, -h); s.lineTo(-.62, -h); s.lineTo(-.82, -h - .44); s.lineTo(-.10, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(.92, h); s.lineTo(.80, h + .40); s.lineTo(.36, h); s.lineTo(-.36, h); s.lineTo(-.80, h + .40); s.lineTo(-.92, h); s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h);
  const b = shadowed(new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: .30, bevelEnabled: true, bevelSize: .06, bevelThickness: .06, bevelSegments: 6, curveSegments: 20 }), m)); b.position.z = -.15; root.add(b); const E = eyes(root, .04, .24, .34, .42);
  return new Stage(el, [pass], (t) => { pop(root, t, 1.2, .26, .86); const x = Math.sin(t * .8) > .3 ? 1 : Math.sin(t * .8) < -.5 ? -1 : 0; for (const { g, p } of E) { g.userData.x = mix(g.userData.x || 0, x * .10, .2); p.position.x = g.userData.x; g.scale.y = blinkAt(t + 1); } });
}
export { tex };
