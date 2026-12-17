// Annie in 3D, sculpted rather than stacked from blocks: soft shapes melted together, then meshed once.
// Her markings come from the mascot: near-black fur, gunmetal edge light, silver ear tips, the silver
// stripe between the ears, silver nose and tail tip, and the half-lidded white eyes.
import * as THREE from 'three';
import { clamp, seg, inOut, mix } from './stage.js';

const len = Math.hypot;
const ball = (p, c, r) => len(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - r;
const egg = (p, c, r) => { const x = (p[0] - c[0]) / r[0], y = (p[1] - c[1]) / r[1], z = (p[2] - c[2]) / r[2], k = len(x, y, z), g = len(x / r[0], y / r[1], z / r[2]); return g < 1e-6 ? -Math.min(...r) : k * (k - 1) / g; };
const limb = (p, a, b, ra, rb) => { const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], h = clamp((ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2)); return len(ap[0] - ab[0] * h, ap[1] - ab[1] * h, ap[2] - ab[2] * h) - mix(ra, rb, h); };
const melt = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };

const bodyField = (q) => {
  const p = [Math.abs(q[0]), q[1], q[2]];
  let d = egg(p, [0, .40, -.10], [.40, .39, .42]);
  d = melt(d, egg(p, [0, .78, .05], [.275, .36, .27]), .22);
  d = melt(d, egg(p, [.27, .24, .02], [.20, .25, .30]), .10);
  d = melt(d, limb(p, [.135, .62, .18], [.125, .07, .29], .105, .080), .07);
  d = melt(d, egg(p, [.125, .055, .345], [.092, .062, .125]), .04);
  d = melt(d, egg(p, [.315, .05, .27], [.095, .058, .155]), .05);
  return d;
};
const headField = (q) => {
  const p = [Math.abs(q[0]), q[1], q[2]];
  let d = egg(p, [0, 0, 0], [.405, .335, .345]);
  d = melt(d, egg(p, [.20, -.10, .10], [.20, .17, .20]), .12);
  d = melt(d, egg(p, [.062, -.125, .300], [.088, .068, .075]), .05);
  d = melt(d, egg(p, [0, -.20, .24], [.09, .06, .07]), .06);
  // Ears: tapering, flattened front to back, with a hollow.
  const e = [p[0] - .255, p[1] - .22, (p[2] - .0) * 1.9], ear = limb(e, [0, 0, 0], [.070, .300, -.02], .150, .020);
  d = melt(d, ear * .72, .07);
  const hollow = limb([p[0] - .258, p[1] - .25, (p[2] - .105) * 1.5], [0, 0, 0], [.050, .200, -.02], .080, .012) * .75;
  d = -melt(-d, hollow, .035);
  return d;
};

/** Surface nets: one smooth quad mesh from a distance field. */
function mesh(field, lo, hi, step, paint) {
  const n = lo.map((v, i) => Math.ceil((hi[i] - v) / step) + 1), [X, Y, Z] = n, at = (x, y, z) => x + X * (y + Y * z), D = new Float32Array(X * Y * Z);
  for (let z = 0; z < Z; z++) for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) D[at(x, y, z)] = field([lo[0] + x * step, lo[1] + y * step, lo[2] + z * step]);
  const id = new Int32Array(X * Y * Z).fill(-1), pos = [], idx = [], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let z = 0; z < Z - 1; z++) for (let y = 0; y < Y - 1; y++) for (let x = 0; x < X - 1; x++) {
    let c = 0, sx = 0, sy = 0, sz = 0; const v = []; for (let i = 0; i < 8; i++) v.push(D[at(x + (i & 1), y + (i >> 1 & 1), z + (i >> 2))]);
    for (const [a, b] of E) if ((v[a] < 0) !== (v[b] < 0)) { const t = v[a] / (v[a] - v[b]); sx += mix(a & 1, b & 1, t); sy += mix(a >> 1 & 1, b >> 1 & 1, t); sz += mix(a >> 2, b >> 2, t); c++; }
    if (c) { id[at(x, y, z)] = pos.length / 3; pos.push(lo[0] + (x + sx / c) * step, lo[1] + (y + sy / c) * step, lo[2] + (z + sz / c) * step); }
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
  for (let z = 1; z < Z - 1; z++) for (let y = 1; y < Y - 1; y++) for (let x = 1; x < X - 1; x++) {
    const s = D[at(x, y, z)] < 0;
    if (s !== D[at(x + 1, y, z)] < 0) quad(id[at(x, y - 1, z - 1)], id[at(x, y, z - 1)], id[at(x, y, z)], id[at(x, y - 1, z)], !s);
    if (s !== D[at(x, y + 1, z)] < 0) quad(id[at(x - 1, y, z - 1)], id[at(x, y, z - 1)], id[at(x, y, z)], id[at(x - 1, y, z)], s);
    if (s !== D[at(x, y, z + 1)] < 0) quad(id[at(x - 1, y - 1, z)], id[at(x, y - 1, z)], id[at(x, y, z)], id[at(x - 1, y, z)], !s);
  }
  const g = new THREE.BufferGeometry(), nor = new Float32Array(pos.length), col = new Float32Array(pos.length), e = step * .6, C = new THREE.Color();
  for (let i = 0; i < pos.length; i += 3) { const p = [pos[i], pos[i + 1], pos[i + 2]], g3 = [0, 1, 2].map((k) => { const a = [...p], b = [...p]; a[k] += e; b[k] -= e; return field(a) - field(b); }), l = len(...g3) || 1; nor.set(g3.map((v) => v / l), i); C.copy(paint(p, g3.map((v) => v / l))); col.set([C.r, C.g, C.b], i); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx); return g;
}

const FUR = new THREE.Color('#1c1f29'), DEEP = new THREE.Color('#12141b'), SILVER = new THREE.Color('#b9c3d2'), INNER = new THREE.Color('#59637a'), tmp = new THREE.Color();
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const paintBody = ([x, y, z], n) => { tmp.copy(FUR).lerp(DEEP, smooth(.25, .0, y) * .6); return tmp.lerp(SILVER, smooth(.07, .03, y) * smooth(.30, .40, z) * .55); };
const paintHead = ([x, y, z], n) => {
  const ax = Math.abs(x); tmp.copy(FUR);
  tmp.lerp(INNER, smooth(.02, .07, z) * smooth(.27, .31, y) * smooth(.46, .40, ax) * smooth(.19, .23, ax) * .9);  // inside the ears
  tmp.lerp(SILVER, smooth(.455, .50, y));                                                                             // ear tips
  tmp.lerp(SILVER, smooth(.145, .105, ax) * smooth(.215, .245, y) * smooth(.335, .305, y) * smooth(.0, .12, z) * .95);// stripe
  return tmp;
};
let shared;
const build = () => shared ||= {
  body: mesh(bodyField, [-.56, -.05, -.62], [.56, 1.2, .56], .026, paintBody),
  head: mesh(headField, [-.52, -.42, -.42], [.52, .64, .48], .021, paintHead),
};

export class Cat3D {
  constructor() {
    const geo = build(), fur = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .78, sheen: 1, sheenRoughness: .38, sheenColor: new THREE.Color('#7f93b8'), envMapIntensity: .7 });
    const on = (m) => { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; return m; };
    this.root = new THREE.Group(); this.art = new THREE.Group(); this.root.add(this.art);
    this.art.add(on(new THREE.Mesh(geo.body, fur)));
    this.head = new THREE.Group(); this.head.position.set(0, 1.22, .10); this.art.add(this.head); this.head.add(on(new THREE.Mesh(geo.head, fur)));

    // Eyes: white, a little bored, with lids that close over them.
    const white = new THREE.MeshPhysicalMaterial({ color: '#f7f9fb', roughness: .18, clearcoat: 1, emissive: '#aeb9cc', emissiveIntensity: .28 }), black = new THREE.MeshPhysicalMaterial({ color: '#07080b', roughness: .12, clearcoat: 1 }), lidM = new THREE.MeshPhysicalMaterial({ color: '#171a23', roughness: .8, sheen: 1, sheenColor: new THREE.Color('#7f93b8'), side: THREE.DoubleSide }), glint = new THREE.MeshBasicMaterial({ color: '#fff' });
    this.eyes = [-1, 1].map((s) => {
      const g = new THREE.Group(); g.position.set(s * .165, .012, .278); g.rotation.set(-.04, s * .40, 0); g.scale.set(1, .92, .55); this.head.add(g);
      const open = new THREE.Group(); g.add(open); open.add(new THREE.Mesh(new THREE.SphereGeometry(.112, 36, 26), white));
      const pupil = new THREE.Group(); open.add(pupil); const p = new THREE.Mesh(new THREE.SphereGeometry(.062, 28, 20), black); p.scale.set(.82, 1.12, .5); p.position.z = .092; const h = new THREE.Mesh(new THREE.SphereGeometry(.015, 12, 10), glint); h.position.set(-.020, .032, .125); pupil.add(p, h);
      const lid = new THREE.Mesh(new THREE.SphereGeometry(.119, 36, 16, 0, Math.PI * 2, 0, Math.PI / 2), lidM); open.add(lid);
      const smile = new THREE.Mesh(new THREE.TorusGeometry(.078, .017, 12, 30, Math.PI), new THREE.MeshBasicMaterial({ color: '#f4f6f8' })); smile.position.set(0, -.035, .13); g.add(smile);
      return { g, open, pupil, lid, smile };
    });
    const silver = new THREE.MeshPhysicalMaterial({ color: '#b4bfd0', roughness: .35, clearcoat: .6 }), nose = new THREE.Mesh(new THREE.SphereGeometry(.033, 20, 14), silver); nose.scale.set(1.25, .8, .8); nose.position.set(0, -.083, .372); this.head.add(nose);
    const wm = new THREE.MeshBasicMaterial({ color: '#c8d1de', transparent: true, opacity: .75 });
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(s * .13, -.125 - i * .018, .345), new THREE.Vector3(s * .34, -.10 - i * .045, .38), new THREE.Vector3(s * .56, -.10 - i * .085, .28)); this.head.add(new THREE.Mesh(new THREE.TubeGeometry(c, 14, .0042, 5), wm)); }
    // Tail: a tube rebuilt along a moving curve.
    this.tail = on(new THREE.Mesh(new THREE.BufferGeometry(), fur)); this.art.add(this.tail); this.rows = 34; this.ring = 12; this.tailPts = Array.from({ length: 6 }, () => new THREE.Vector3()); this.curve = new THREE.CatmullRomCurve3(this.tailPts);
    const N = (this.rows + 1) * this.ring, g = this.tail.geometry, idx = [], col = []; for (const k of ['position', 'normal']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    for (let i = 0; i <= this.rows; i++) for (let j = 0; j < this.ring; j++) { tmp.copy(FUR).lerp(SILVER, smooth(.80, .86, i / this.rows)); col.push(tmp.r, tmp.g, tmp.b); if (i < this.rows) { const a = i * this.ring + j, b = i * this.ring + (j + 1) % this.ring; idx.push(a, b, a + this.ring, b, b + this.ring, a + this.ring); } }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    this.size = .57; this.root.scale.setScalar(this.size); this.v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  }
  swish(t, k, up) {
    const w = t * 1.9 * k, P = this.tailPts, s = (i) => Math.sin(w - i * .75) * .11 * i * .42;
    P[0].set(.16, .16, -.40); P[1].set(.44, .13, -.46); P[2].set(.66 + s(1) * .4, .30 + up * .1, -.42); P[3].set(.70 + s(2), .58 + up * .15, -.38); P[4].set(.62 + s(3.2), .86 + up * .2, -.36); P[5].set(.76 + s(4.6) * 1.2, 1.06 + up * .25, -.34);
    const { position, normal } = this.tail.geometry.attributes, [c, T, A, B] = this.v;
    for (let i = 0; i <= this.rows; i++) { const u = i / this.rows; this.curve.getPoint(u, c); this.curve.getTangent(u, T); A.set(0, 0, 1).cross(T).normalize(); B.copy(T).cross(A); const r = .068 * (i === this.rows ? .02 : 1) * (1 - .22 * u) * (u > .94 ? Math.sqrt(Math.max(.0004, 1 - ((u - .94) / .06) ** 2)) : 1); for (let j = 0; j < this.ring; j++) { const a = j / this.ring * 6.28318, x = Math.cos(a), y = Math.sin(a), n = i * this.ring + j; const nx = A.x * x + B.x * y, ny = A.y * x + B.y * y, nz = A.z * x + B.z * y; position.setXYZ(n, c.x + nx * r, c.y + ny * r, c.z + nz * r); normal.setXYZ(n, nx, ny, nz); } }
    position.needsUpdate = normal.needsUpdate = true;
  }
  /** look: {x,y} in -1..1. hop: seconds into a pounce, or -1. Everything follows from t. */
  pose(t, { look = { x: 0, y: 0 }, hop = -1, happy = false, wag = 1, lids = .34 } = {}) {
    const b = Math.min((t % 3.9) / .16, 1), b2 = Math.min(((t + 1.3) % 9.1) / .16, 1), blink = Math.max(b < 1 && t > 1 ? Math.sin(b * Math.PI) : 0, b2 < 1 ? Math.sin(b2 * Math.PI) : 0), eager = hop >= 0 && hop < .8;
    const L = Math.max(blink, eager ? .06 : lids);
    for (const e of this.eyes) { e.smile.visible = happy; e.open.visible = !happy; e.lid.rotation.x = mix(-1.35, .62, L) + .35; e.pupil.rotation.set(-look.y * .32 + .10, look.x * .42, 0); const s = eager ? 1.18 : 1; e.pupil.scale.setScalar(s); }
    let sy = 1 + Math.sin(t * 2.1) * .012, y = 0, rz = 0, dx = 0, pitch = 0;
    if (hop >= 0 && hop < 1.1) { const crouch = Math.sin(seg(hop, 0, .30) * Math.PI) * .20, air = seg(hop, .24, .78), land = Math.sin(seg(hop, .78, 1.1) * Math.PI) * .15; y = Math.sin(air * Math.PI) * .52; sy *= 1 - crouch - land + Math.sin(air * Math.PI) * .10; rz = Math.sin(air * Math.PI * 2) * -.12; dx = Math.sin(air * Math.PI) * .10; pitch = -Math.sin(air * Math.PI) * .22; }
    this.art.position.set(dx, y, 0); this.art.scale.set(1 + (1 - sy) * .55, sy, 1 + (1 - sy) * .55); this.art.rotation.set(pitch, 0, rz);
    this.head.rotation.set(-look.y * .42 + Math.sin(t * 2.1 - .5) * .015, look.x * .62, -look.x * .12 + Math.sin(t * .9) * .035);
    this.swish(t, wag, y * 1.2); this.lift = y;
  }
  appear(k) { this.root.scale.setScalar(this.size * Math.max(.0001, inOut(clamp(k)))); this.root.visible = k > .01; }
}
