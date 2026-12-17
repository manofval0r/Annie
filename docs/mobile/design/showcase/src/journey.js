// The splash and the onboarding are one shot over one hillside. The camera starts close on Annie with
// the sun coming up behind her, pulls back, and then every step lowers that same sun: noon, gold,
// sunset, dusk, night. She is lively at the start and asleep by the end.
import * as THREE from 'three';
import { Weather, palette, COL, groundY } from './weather.js';
import { still } from './stage.js';
import { Cat3D } from './annie3d.js';
import { MOVES, blend, clamp, mix, sm, seg } from './rig.js';

// Where the day stands at each step, and the colours and sun (or moon) that go with it.
export const DAY = [0, .17, .34, .51, .69, .86, 1];
const LOOK = [[-.3, 'dawn'], [0, 'day'], [.34, 'gold'], [.69, 'sunset'], [.86, 'dusk'], [1, 'night']];
const SUN = [[-.3, 0, 1.52, 1.22], [0, 1.02, 3.08, .84], [.17, 1.30, 2.95, .90], [.34, 1.28, 2.62, .96], [.51, 0, 2.15, 1.06], [.69, .42, 1.62, 1.18], [.86, .05, .72, 1.30], [.93, 0, -1.2, 1.3]];
const MOON = [[.90, .30, -.6, 1.0], [1, .62, 2.72, .98]];
const at = (rows, s) => { let i = 0; while (i < rows.length - 2 && s > rows[i + 1][0]) i++; const a = rows[i], b = rows[i + 1], k = clamp((s - a[0]) / (b[0] - a[0])); return [a, b, k]; };
const curve = (rows, s) => { const [a, b, k] = at(rows, s); return a.slice(1).map((v, i) => mix(v, b[i + 1], k)); };

// What she does at each step, where she stands and which way she faces. Each list loops.
const ACT = [
  { x: 0, f: -.20, do: [['glare', 2.6], ['bat', 1.3], ['sit', 1.6], ['crouch', 1.1], ['hop', .62], ['land', .5], ['pleased', 1.6], ['scratch', 2]] },
  { x: -.46, f: .34, do: [['sit', 3.2], ['bat', 1.3], ['glare', 3], ['groom', 5]] },
  { x: .44, f: -.42, do: [['glare', 4], ['groom', 5], ['sit', 2.4]] },
  { x: -.50, f: .62, do: [['glare', 4], ['pleased', 1.6], ['sit', 3]] },
  { x: .42, f: -.40, do: [['yawn', 1.8], ['sit', 2.6], ['groom', 5], ['sit', 1.6]] },
  { x: -.10, f: -.30, do: [['loaf', 9]] },
  { x: .02, f: -.10, do: [['sleep', 30]] },
];
const POKE = [['pleased', 1.6], ['pleased', 1.6], ['bat', 1.3], ['pleased', 1.6], ['yawn', 1.8], ['perk', 1.8], ['nod', 2.9]];

class Actor {
  constructor(cat, x, f) { Object.assign(this, { cat, x, f, q: [], t: 0, T: 0, p: null, was: null, loop: null, i: 0, show: 0, want: 0 }); }
  play(list, loop) { this.q = list; this.loop = loop; this.i = 0; this.next(); }
  next() { this.now = this.q.shift() || (this.loop ? this.loop.do[this.i++ % this.loop.do.length] : ['sit', 4]); this.t = 0; this.was = this.p; this.x0 = this.x; this.f0 = this.f; const o = this.now[2]; this.x1 = o?.x ?? (this.loop && !this.q.length ? this.loop.x : this.x); this.f1 = o?.f ?? (this.q.length || o ? this.f : this.loop?.f ?? this.f); }
  travel(to, loop, time = 1.7) { const d = to - this.x, side = d > 0 ? 1.12 : -1.12; this.play([['walk', Math.max(.9, Math.min(time, Math.abs(d) / .5)), { x: to, f: side }]], loop); }
  act(m, d) { const l = this.loop; this.q = [[m, d, { x: this.x, f: this.f }]]; this.loop = l; this.next(); }
  step(dt, look) {
    this.t += dt; this.T += dt; if (this.now && this.t >= this.now[1]) this.next(); const [m, d] = this.now, hop = m === 'hop';
    let p = MOVES[hop ? 'leap' : m](this.t, { t: this.T, look }); if (hop) { p = { ...p, pitch: p.pitch * .5 }; } const e = hop || m === 'land' ? .10 : .5; if (this.was && this.t < e) p = blend(this.was, p, sm(this.t / e)); this.p = p;
    this.x = mix(this.x0, this.x1, m === 'walk' ? mix(this.t / d, sm(this.t / d), .3) : sm(this.t / .5)); this.f = mix(this.f0, this.f1, sm(this.t / .55));
    this.show += (this.want - this.show) * Math.min(1, dt * 6); return p;
  }
}

export class Journey extends Weather {
  constructor(el) {
    super(el, { cond: 'day', pop: 0, catX: 0, intro: false, full: true });
    this.looks = Object.fromEntries(LOOK.map(([, n]) => [n, palette(n)])); this.s = -.3; this.sFrom = -.3; this.sTo = -.3; this.move = 1; this.span = 1; this.close = 1; this.pull = 0; this.rush = 0; this.cloudT = 20; this.page = -1; this.out = false;
    this.me = new Actor(this.cat, 0, -.10); this.me.want = this.me.show = 1; this.me.play([], { x: 0, f: -.10, do: [['idle', 60]] });
    this.ada = new Cat3D({ coat: '#c99f6a', mark: '#f3e3c8', iris: '#e2a63a' }); this.world.add(this.ada.root); this.ada.appear(0); this.her = new Actor(this.ada, 1.7, -1.1); this.her.play([], { x: 1.7, f: -1.1, do: [['sit', 5]] });
    this.eye = new THREE.Vector3();
  }
  /** Splash is over: pull back to the whole hillside. */
  reveal() { this.pull = 1; this.go(0, 1.9); }
  go(i, time = 1.9) {
    const back = i < this.page, first = this.page < 0; this.page = i; this.sFrom = this.s; this.sTo = DAY[i]; this.move = 0; this.span = time; const a = ACT[i];
    if (first) this.me.play([['idle', .01]], a); else if (i === 6 || (i === 5 && Math.abs(a.x - this.me.x) < .1)) this.me.play([], a); else if (i === 1 && !back) this.me.play([['crouch', .55, { x: this.me.x, f: -1.1 }], ['leap', .62, { x: a.x, f: -1.1 }], ['land', .45, { x: a.x, f: -1.1 }]], a); else this.me.travel(a.x, a);
    if (i === 3) { this.her.want = 1; this.her.x = 1.5; this.her.travel(.52, { x: .52, f: -.66, do: [['sit', 3.4], ['pleased', 1.6], ['groom', 5]] }, 2); } else if (this.her.want) { this.her.want = 0; this.her.travel(1.6, { x: 1.6, f: 1, do: [['sit', 5]] }, 2); }
    this.stage.drawn = false;
  }
  poke() { const [m, d] = POKE[Math.max(0, this.page)]; this.me.act(m, d); if (m === 'nod' || m === 'perk') this.me.was = this.me.p; this.stage.drawn = false; }
  /** Where a cat's middle is on screen, 0 to 1. */
  spot(who = this.me, h = .5) { const v = this.eye.set(who.x, groundY(who.x, 0) + h, 0).project(this.cam); return [v.x * .5 + .5, .5 - v.y * .5]; }

  /** With the sun behind her she is a dark shape with a burning edge and two bright eyes. */
  backlight(d) { const k = Math.max(sm(this.close * 1.5), clamp((this.s - .5) * 3) * clamp((.95 - this.s) * 8) * .55); if (k < .01) return; const u = d.u; d.dir.lerp(this.eye.set(.18, .62, -.78), k).normalize(); u.keyC.value.multiplyScalar(mix(1, .9, k)); u.sky.value.multiplyScalar(mix(1, .62, k)); u.gnd.value.multiplyScalar(mix(1, .45, k)); u.rimC.value.setRGB(1, .66, .38).multiplyScalar(mix(1.4, 9, k)); }

  update(t, dt) {
    if (still) { this.move = 1; this.close = this.pull ? 0 : 1; } const c = this.cur, u = this.u;
    this.move = Math.min(1, this.move + dt / this.span); const k = sm(this.move), before = this.s; this.s = mix(this.sFrom, this.sTo, k); if (this.pull) this.close = Math.max(0, this.close - dt / 1.7);
    // Time runs fast while the sun moves: clouds race and the wind picks up, then it all settles.
    this.rush += ((dt ? Math.min(1, Math.abs(this.s - before) / dt * 5) : 0) - this.rush) * Math.min(1, dt * 5); this.cloudT += dt * (1 + this.rush * 26);
    const [a, b, q] = at(LOOK, this.s), A = this.looks[a[1]], B = this.looks[b[1]]; for (const n in A) c[n] = A[n] instanceof THREE.Color ? c[n].copy(A[n]).lerp(B[n], q) : typeof A[n] === 'number' ? mix(A[n], B[n], q) : A[n]; c.moon = this.s > .915 ? 1 : 0; c.wind += this.rush * .9;
    this.tint(t);

    // One ball: the sun until it is under the hill, the moon when it comes back.
    const night = this.s > .915, [x, y, r] = curve(night ? MOON : SUN, this.s), e = sm(1 - this.close); this.orb.position.set(x, y - (night && this.aspect > .5 ? .55 : 0), -10); this.orb.scale.setScalar(r); this.ball.rotation.set(.08, night ? Math.PI : Math.sin(t * .3) * .1, 0); this.ou.edge.value = night ? -.5 : .5;
    this.rays.rotation.z = t * .16 + this.s * 4; this.rays.children.forEach((p, n) => { const v = night ? .001 : (1 + .09 * Math.sin(t * 2 + n * 1.9)) * clamp(1.1 - Math.max(0, this.s - .55) * 1.6) * mix(.001, 1, sm(1.6 - this.close * 1.6)); p.scale.setScalar(Math.max(.001, .55 + .45 * v)); p.children[0].scale.setScalar(Math.max(.001, v)); });

    // The camera: face to face for the splash, then back and up. It dips a little each time the sun does.
    const low = sm((this.s - .86) / .14) * (this.aspect > .5 ? .62 : .22), dip = Math.sin(clamp(this.move) * Math.PI) * (this.page > 0 ? 1 : 0); this.cam.position.set(mix(0, Math.sin(t * .12) * .05, e), mix(.80, 1.78, e) - dip * .10 - low * .8, mix(4.1, 8.7, e) + dip * .35); this.eye.set(0, mix(.80, 1.46, e) - dip * .05 - low, 0); this.cam.lookAt(this.eye); this.cam.updateMatrixWorld();
    const v = this.orb.position.clone().project(this.cam); u.sun.value.set(v.x * .5 + .5, v.y * .5 + .5);
    this.clouds.forEach((g, j) => { const span = 8.4, dx = ((g.userData.x + 4.2 + this.cloudT * .05 * (1 + j * .16)) % span) - 4.2; g.position.x = dx; g.position.y = [2.5, 1.95, 3.1, 2.2, 2.75][j] + Math.sin(t * .5 + j) * .04; g.scale.setScalar(Math.max(.001, g.userData.s * 1.05 * mix(1, .5, clamp((this.s - .86) * 8)) * clamp((4.2 - Math.abs(dx)) * 1.4) * mix(.001, 1, e))); });

    // Annie, the butterfly by day and fireflies by night, and Ada's Annie when the two are talking.
    const day = clamp((.45 - this.s) * 6) * e, w = t * .85, f = this.flyAt ||= new THREE.Vector3(.4, 1, .4); f.set(this.me.x + Math.sin(w) * .62, 1.02 + Math.sin(w * 2.3) * .14, .4); this.fly.visible = day > .02; this.fly.position.copy(f); this.fly.rotation.set(.5, Math.cos(w) * .9, -Math.cos(w) * .25); const fl = Math.sin(t * 21) * .95; this.wingL.rotation.y = -fl; this.wingR.rotation.y = fl; this.fly.scale.setScalar(day * 1.1 + .001);
    this.flies.material.uniforms.on.value = clamp((this.s - .78) * 6); this.flies.material.uniforms.px.value = this.stage ? this.stage.passes[1].canvas.width / 26 : 24; this.flies.position.z = .4;
    const talk = this.page === 3, look = this.close > .5 ? [0, 0] : talk ? [.30, .05] : day > .3 ? [clamp((f.x - this.me.x) * 1.1 - this.me.f * .6, -1, 1), .25] : [Math.sin(t * .5) * .35, .05], L = (d, o) => { const h = groundY(o.x, 0); d.root.position.set(o.x, h + .015 + o.p.y * d.size, 0); d.lines = this.stage ? this.stage.passes[1].canvas.height : 800; this.lightCat(d, c); this.backlight(d); d.pose(t, { p: o.p, yaw: o.f, blink: o.now[0] !== 'sleep' && o.now[0] !== 'nod' }); d.appear(o.show); };
    this.me.step(dt, look); L(this.cat, this.me); u.cat.value.set(this.me.x, 1 - clamp(this.me.p.y * 1.2) * .7, 0);
    this.her.step(dt, [-.28, .05]); if (this.her.show > .01) { L(this.ada, this.her); u.cat2.value.set(this.her.x, this.her.show, 0); } else { this.ada.appear(0); u.cat2.value.set(9, 0, 0); }
    this.umb.visible = this.rainM.visible = this.snowM.visible = false; this.flowers.visible = true;
  }
}
export { seg };
