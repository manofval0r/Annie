// The splash and the onboarding are one shot over one hillside. The camera starts close on Annie with
// the sun (or the moon) behind her, pulls back, and then every step moves the hour on. By day the sun
// goes down and she gets sleepy. After 7 in the evening the moon goes down, the sun comes up and she wakes.
import * as THREE from 'three';
import { Weather, palette, COL, groundY } from '../../src/living/weather.js';
import { still } from '../../src/living/stage.js';
import { Cat3D, FRIEND } from '../../src/living/cat.js';
import { MOVES, jumpPlan, jumpAt, blend, clamp, mix, sm } from '../../src/living/rig.js';

// Two versions of the same shot. `set` runs from day to night, `rise` from night to morning; the phone's
// clock picks one. For each: where the day stands at every step, the colours, the sun's and the moon's
// way across the sky [when, x, y, size], and what she does: where, facing which way, on a loop.
const CALM = { dawn: .42, sunset: .42, dusk: .34 }, EASY = .24; // how much colour is taken out of the painted palettes
const FLOW = {
  set: {
    stops: [0, .17, .34, .51, .69, .86, 1], turn: .915, dark: .86,
    look: [[-.3, 'dawn'], [0, 'clear'], [.34, 'gold'], [.69, 'sunset'], [.86, 'dusk'], [1, 'night']],
    sun: [[-.3, 0, 1.52, 1.22], [0, 1.02, 3.08, .84], [.17, 1.30, 2.95, .90], [.34, 1.28, 2.62, .96], [.51, 0, 2.15, 1.06], [.69, .42, 1.62, 1.18], [.86, .05, .72, 1.30], [.93, 0, -1.2, 1.3]],
    moon: [[.90, .30, -.6, 1.0], [1, .62, 2.72, .98]],
    act: [
      { x: 0, f: -.20, do: [['glare', 2.6], ['bat', 1.3], ['sit', 1.2], ['walk', 1.5, { x: .46, f: 1.1 }], ['crouch', 1, { x: .46, f: -1.44 }], ['jump', 0, { x: -.42, f: -1.44 }], ['sit', 1.4, { x: -.42, f: .2 }], ['groom', 5, { x: -.42, f: .2 }], ['walk', 1.6, { x: 0, f: 1.1 }]] },
      { x: -.50, f: .34, do: [['sit', 3.2], ['bat', 1.3], ['glare', 3], ['groom', 5]] },
      { x: .46, f: -.42, do: [['glare', 4], ['groom', 5], ['sit', 2.4]] },
      { x: -.50, f: .62, do: [['glare', 4], ['pleased', 1.6], ['sit', 3]] },
      { x: .42, f: -.40, do: [['yawn', 1.8], ['sit', 2.6], ['groom', 5], ['sit', 1.6]] },
      { x: -.10, f: -.30, do: [['loaf', 9]] },
      { x: .02, f: -.10, do: [['sleep', 30]] },
    ],
    how: ['', 'jump', 'jump', 'walk', 'walk', 'walk', 'walk'],
    poke: [['pleased', 1.6], ['pleased', 1.6], ['bat', 1.3], ['pleased', 1.6], ['yawn', 1.8], ['perk', 1.8], ['nod', 2.9]],
  },
  rise: {
    stops: [0, .17, .34, .51, .69, .86, 1], turn: .56, dark: .30,
    look: [[-.3, 'deep'], [.17, 'deep'], [.34, 'night'], [.51, 'blue'], [.69, 'first'], [.86, 'gold'], [1, 'clear']],
    moon: [[-.3, 0, 1.52, 1.22], [0, .62, 2.30, .84], [.17, .10, 2.20, .90], [.34, -.45, 1.70, .98], [.51, -.80, .62, 1.1], [.56, -.85, -1.2, 1.1]],
    sun: [[.56, .35, -1.2, 1.25], [.69, .40, .80, 1.25], [.86, .70, 1.75, 1.06], [1, .92, 2.30, .84]],
    act: [
      { x: .02, f: -.10, do: [['sleep', 30]] },
      { x: .02, f: -.10, do: [['sleep', 4.5], ['nod', 2.9]] },
      { x: -.08, f: -.30, do: [['loaf', 5], ['perk', 1.8]] },
      { x: -.50, f: .62, do: [['yawn', 1.8], ['sit', 3], ['pleased', 1.6], ['glare', 3]] },
      { x: .44, f: -.40, do: [['groom', 5], ['sit', 2.6], ['glare', 3]] },
      { x: -.48, f: .34, do: [['glare', 3.2], ['bat', 1.3], ['sit', 2.4]] },
      { x: .02, f: -.20, do: [['glare', 3.4], ['walk', 1.5, { x: -.46, f: -1.1 }], ['crouch', 1, { x: -.46, f: 1.44 }], ['jump', 0, { x: .42, f: 1.44 }], ['sit', 1.6, { x: .42, f: -.3 }], ['pleased', 1.6, { x: .42, f: -.3 }], ['walk', 1.6, { x: .02, f: -1.1 }]] },
    ],
    how: ['rest', 'rest', 'rest', 'wake', 'walk', 'jump', 'walk'],
    poke: [['nod', 2.9], ['nod', 2.9], ['perk', 1.8], ['pleased', 1.6], ['yawn', 1.8], ['bat', 1.3], ['pleased', 1.6]],
  },
};
/** After 7 in the evening (and until 5) she starts at night. */
export const flowFor = (h = new Date().getHours()) => (h >= 19 || h < 5 ? 'rise' : 'set');
const at = (rows, s) => { let i = 0; while (i < rows.length - 2 && s > rows[i + 1][0]) i++; const a = rows[i], b = rows[i + 1], k = clamp((s - a[0]) / (b[0] - a[0])); return [a, b, k]; };
const curve = (rows, s) => { const [a, b, k] = at(rows, s); return a.slice(1).map((v, i) => mix(v, b[i + 1], k)); };

export class Actor {
  constructor(cat, x, f) { Object.assign(this, { cat, x, f, q: [], t: 0, T: 0, p: null, was: null, loop: null, i: 0, show: 0, want: 0 }); }
  play(list, loop) { this.q = list; this.loop = loop; this.i = 0; this.next(); }
  next() { this.now = this.q.shift() || (this.loop ? this.loop.do[this.i++ % this.loop.do.length] : ['sit', 4]); this.t = 0; this.was = this.p; this.x0 = this.x; this.f0 = this.f; const o = this.now[2]; this.x1 = o?.x ?? (this.loop && !this.q.length ? this.loop.x : this.x); this.f1 = o?.f ?? (this.q.length || o ? this.f : this.loop?.f ?? this.f); this.plan = null; if (this.now[0] === 'jump') { this.plan = jumpPlan(Math.abs(this.x1 - this.x) / this.cat.size); this.now = ['jump', this.plan.end, o]; } }
  /** A real jump: turn, crouch, then fly to the spot and land on it. */
  leapTo(to, loop, wiggle = .75) { const f = to > this.x ? 1.44 : -1.44; if (Math.abs(to - this.x) < .30) return this.travel(to, loop); this.play([['crouch', wiggle, { x: this.x, f }], ['jump', 0, { x: to, f }]], loop); }
  travel(to, loop, time = 1.7) { const d = to - this.x, side = d > 0 ? 1.12 : -1.12; this.play([['walk', Math.max(.9, Math.min(time, Math.abs(d) / .5)), { x: to, f: side }]], loop); }
  act(m, d) { if (this.plan) return; const l = this.loop; this.q = [[m, d, { x: this.x, f: this.f }]]; this.loop = l; this.next(); }
  step(dt, look) {
    this.t += dt; this.T += dt; if (this.now && this.t >= this.now[1]) this.next(); const [m, d] = this.now, J = this.plan && jumpAt(this.t, this.plan);
    let p = J ? J.p : MOVES[m](m === 'walk' ? Math.abs(this.x - this.x0) / this.cat.size : this.t, { t: this.T, look }); const e = J ? .10 : m === 'crouch' ? .30 : .5; if (this.was && this.t < e) p = blend(this.was, p, sm(this.t / e)); this.p = p;
    this.x = J ? this.x0 + Math.sign(this.x1 - this.x0) * J.x * this.cat.size : mix(this.x0, this.x1, m === 'walk' ? mix(this.t / d, sm(this.t / d), .3) : sm(this.t / .5)); this.f = mix(this.f0, this.f1, sm(this.t / .55));
    this.show += (this.want - this.show) * Math.min(1, dt * 6); return p;
  }
}

export class Journey extends Weather {
  constructor(el) {
    super(el, { cond: 'day', pop: 0, catX: 0, intro: false, full: true });
    this.looks = {}; for (const f of Object.values(FLOW)) for (const [, n] of f.look) this.looks[n] ||= palette(n, n === 'clear' || n === 'deep' || n === 'blue' || n === 'first' ? 0 : CALM[n] ?? EASY); this.use('set'); this.rays.visible = false; this.wingL.material.color.set('#e9e2d2'); this.wingL.material.emissive.set('#6b6250'); this.s = -.3; this.sFrom = -.3; this.sTo = -.3; this.move = 1; this.span = 1; this.close = 1; this.pull = 0; this.rush = 0; this.cloudT = 20; this.page = -1; this.out = false;
    this.me = new Actor(this.cat, 0, -.10); this.me.want = this.me.show = 1; this.me.play([], { x: 0, f: -.10, do: [['idle', 60]] });
    this.ada = new Cat3D(FRIEND); this.world.add(this.ada.root); this.ada.appear(0); this.her = new Actor(this.ada, 1.7, -1.1); this.her.play([], { x: 1.7, f: -1.1, do: [['sit', 5]] });
    this.eye = new THREE.Vector3();
  }
  /** Which version to play: 'set' or 'rise'. */
  use(name) { this.name = name; this.flow = FLOW[name]; }
  /** Is the moon the light in the sky right now? */
  get night() { return (this.s > this.flow.turn) === (this.name === 'set'); }
  /** Splash is over: pull back to the whole hillside. */
  reveal() { this.pull = 1; this.go(0, 1.9); }
  go(i, time = 1.9) {
    const back = i < this.page, first = this.page < 0; this.page = i; this.sFrom = this.s; this.sTo = this.flow.stops[i]; this.move = 0; this.span = time; const a = this.flow.act[i], how = back ? 'walk' : this.flow.how[i];
    if (first) this.me.play(how === 'rest' ? [['yawn', 1.8], ['loaf', 1.6]] : [['idle', .01]], a); else if (Math.abs(a.x - this.me.x) < .14) this.me.play([], a); else if (how === 'jump') this.me.leapTo(a.x, a); else if (how === 'wake') this.me.play([['bow', 2.4, { x: this.me.x, f: -1.1 }], ['walk', 1.1, { x: a.x, f: -1.12 }]], a); else this.me.travel(a.x, a);
    if (i === 3) { this.her.want = 1; this.her.x = 1.62; this.her.leapTo(.52, { x: .52, f: -.66, do: [['sit', 3.4], ['pleased', 1.6], ['groom', 5]] }, 2); } else if (this.her.want) { this.her.want = 0; this.her.travel(1.6, { x: 1.6, f: 1, do: [['sit', 5]] }, 2); }
    this.stage.drawn = false;
  }
  poke() { const [m, d] = this.flow.poke[Math.max(0, this.page)]; this.me.act(m, d); if (m === 'nod' || m === 'perk') this.me.was = this.me.p; this.stage.drawn = false; }
  /** Where a cat's middle is on screen, 0 to 1. */
  spot(who = this.me, h = .5) { const v = this.eye.set(who.x, groundY(who.x, 0) + h, 0).project(this.cam); return [v.x * .5 + .5, .5 - v.y * .5]; }

  /** With the sun behind her she is a dark shape with a burning edge and two bright eyes. */
  backlight(d) { const k = Math.max(sm(this.close * 1.5), (this.night ? 0 : clamp(1.4 - Math.abs(this.orb.position.y - 1) * .9)) * .55); if (k < .01) return; const u = d.u; d.dir.lerp(this.eye.set(.18, .62, -.78), k).normalize(); u.keyC.value.multiplyScalar(mix(1, .9, k)); u.sky.value.multiplyScalar(mix(1, .62, k)); u.gnd.value.multiplyScalar(mix(1, .45, k)); (this.night ? u.rimC.value.setRGB(.50, .64, 1) : u.rimC.value.setRGB(1, .70, .46)).multiplyScalar(mix(1.4, 9, k)); }

  update(t, dt) {
    if (still) { this.move = 1; this.close = this.pull ? 0 : 1; } const c = this.cur, u = this.u;
    this.move = Math.min(1, this.move + dt / this.span); const k = sm(this.move), before = this.s; this.s = mix(this.sFrom, this.sTo, k); if (this.pull) this.close = Math.max(0, this.close - dt / 1.7);
    // Time runs fast while the sun moves: clouds race and the wind picks up, then it all settles.
    this.rush += ((dt ? Math.min(1, Math.abs(this.s - before) / dt * 5) : 0) - this.rush) * Math.min(1, dt * 5); this.cloudT += dt * (1 + this.rush * 26);
    const [a, b, q] = at(this.flow.look, this.s), A = this.looks[a[1]], B = this.looks[b[1]]; for (const n in A) c[n] = A[n] instanceof THREE.Color ? c[n].copy(A[n]).lerp(B[n], q) : typeof A[n] === 'number' ? mix(A[n], B[n], q) : A[n]; c.moon = this.night ? 1 : 0; c.wind += this.rush * .9;
    this.tint(t);

    // One ball: the sun until it is under the hill, the moon when it comes back.
    const night = this.night, [x, y, r] = curve(night ? this.flow.moon : this.flow.sun, this.s), e = sm(1 - this.close); this.orb.position.set(x, y - (night && this.aspect > .5 ? .55 : 0), -10); this.orb.scale.setScalar(r); this.ball.rotation.set(.08, night ? Math.PI : Math.sin(t * .3) * .1, 0); this.ou.edge.value = night ? -.5 : .5;
    this.halo.visible = true; this.halo.scale.setScalar(5); this.halo.material.uniforms.c.value.copy(c.key); this.halo.material.uniforms.a.value = night ? .22 : .34;

    const wide = this.me.plan || this.me.now[0] === 'crouch' || (this.her.want && this.her.plan) ? 1 : 0; this.zoom = (this.zoom || 0) + (wide - (this.zoom || 0)) * Math.min(1, dt * 3.2);
    // The camera steps back to give a jump room. Otherwise: face to face for the splash, then back and up. It dips a little each time the sun does.
    const low = sm((this.name === 'set' ? this.s - .86 : .14 - this.s) / .14) * e * (this.aspect > .5 ? .62 : .22), dip = Math.sin(clamp(this.move) * Math.PI) * (this.page > 0 ? 1 : 0); this.cam.position.set(mix(0, Math.sin(t * .12) * .05, e), mix(.80, 1.78, e) - dip * .10 - low * .8, mix(4.1, 8.7, e) + dip * .35 + this.zoom * 2.1 * e); this.eye.set(0, mix(.80, 1.46, e) - dip * .05 - low, 0); this.cam.lookAt(this.eye); this.cam.updateMatrixWorld();
    const v = this.orb.position.clone().project(this.cam); u.sun.value.set(v.x * .5 + .5, v.y * .5 + .5);
    this.clouds.forEach((g, j) => { const span = 8.4, dx = ((g.userData.x + 4.2 + this.cloudT * .05 * (1 + j * .16)) % span) - 4.2; g.position.x = dx; g.position.y = [2.5, 1.95, 3.1, 2.2, 2.75][j] + Math.sin(t * .5 + j) * .04; g.scale.setScalar(Math.max(.001, g.userData.s * 1.05 * mix(1, .5, night ? .8 : 0) * clamp((4.2 - Math.abs(dx)) * 1.4) * mix(.001, 1, e))); });

    // Annie, the butterfly by day and fireflies by night, and Ada's Annie when the two are talking.
    const day = clamp((this.name === 'set' ? .45 - this.s : this.s - .78) * 6) * e, w = t * .85, f = this.flyAt ||= new THREE.Vector3(.4, 1, .4); f.set(this.me.x + Math.sin(w) * .62, 1.34 + Math.sin(w * 2.3) * .12, .3); this.fly.visible = day > .02; this.fly.position.copy(f); this.fly.rotation.set(.5, Math.cos(w) * .9, -Math.cos(w) * .25); const fl = Math.sin(t * 21) * .95; this.wingL.rotation.y = -fl; this.wingR.rotation.y = fl; this.fly.scale.setScalar(day * 1.1 + .001);
    this.flies.material.uniforms.on.value = clamp((this.name === 'set' ? this.s - .78 : .40 - this.s) * 6) * e; this.flies.material.uniforms.px.value = this.stage ? this.stage.passes[1].canvas.width / 26 : 24; this.flies.position.z = .4;
    const talk = this.page === 3, look = this.close > .5 ? [0, 0] : talk ? [.30, .05] : day > .3 ? [clamp((f.x - this.me.x) * 1.1 - this.me.f * .6, -1, 1), .25] : [Math.sin(t * .5) * .35, .05], L = (d, o) => { const h = groundY(o.x, 0); d.root.position.set(o.x, h + .015 + o.p.y * d.size, 0); d.lines = this.stage ? this.stage.passes[1].canvas.height : 800; this.lightCat(d, c); this.backlight(d); d.pose(t, { p: o.p, yaw: o.f, blink: o.now[0] !== 'sleep' && o.now[0] !== 'nod' }); d.appear(o.show); };
    this.me.step(dt, look); L(this.cat, this.me); u.cat.value.set(this.me.x, 1 - clamp(this.me.p.y * 1.2) * .7, 0);
    this.her.step(dt, [-.28, .05]); if (this.her.show > .01) { L(this.ada, this.her); u.cat2.value.set(this.her.x, this.her.show, 0); } else { this.ada.appear(0); u.cat2.value.set(9, 0, 0); }
    this.umb.visible = this.rainM.visible = this.snowM.visible = false; this.flowers.visible = true;
  }
}
