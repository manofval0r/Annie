// Ported from docs/mobile/design/showcase/src (the mockup). Same scene, same code, so the site and the design stay one thing.
// Annie's skeleton and everything she can do. Bones have fixed lengths, as a real cat's do: shoulder,
// elbow and wrist in front; hip, knee and raised hock behind. Paws are placed, and the joints between
// are solved. 3D Annie and 2D Annie are both drawn from this, so they always move alike.
// Units: she is about 1.5 tall when sitting. She faces +z; the ground is y = 0. Angles in radians.
export const PI = Math.PI;
const S = Math.sin, C = Math.cos;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a, b, k) => a + (b - a) * k;
export const seg = (t, a, b) => clamp((t - a) / (b - a));
export const sm = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
export const bump = (t, a, b) => S(seg(t, a, b) * PI);

export const LEN = { s1: .42, s2: .43, neck: .215, hum: .31, rad: .34, car: .10, fem: .33, tib: .35, met: .23, tail: 1.06 };

// pel: pelvis. s1, s2: spine directions [pitch, yaw]. nk: neck direction. paws: front L, R, hind L, R.
// foot: how steep each foot stands (1.45 on its toes, 0 flat). out: how far knees turn out.
// tail: [pitch, pitch per joint, yaw, yaw per joint], measured from straight back.
const P = {
  stand: { pel: [0, .80, -.42], s1: [.04, 0], s2: [-.06, 0], nk: [.80, 0], paws: [[-.080, 0, .385], [.080, 0, .385], [-.095, 0, -.47], [.095, 0, -.47]], foot: [1.5, 1.5, 1.42, 1.42], out: .10, tail: [-.55, .17, 0, .02] },
  sit: { pel: [0, .20, -.24], s1: [.74, 0], s2: [1.08, 0], nk: [1.30, 0], paws: [[-.088, 0, .385], [.088, 0, .385], [-.165, 0, .205], [.165, 0, .205]], foot: [1.5, 1.5, .05, .05], out: .16, tail: [-.30, .06, .55, .30] },
  crouch: { pel: [0, .44, -.44], s1: [-.10, 0], s2: [-.20, 0], nk: [.22, 0], paws: [[-.12, 0, .50], [.12, 0, .50], [-.15, 0, -.34], [.15, 0, -.34]], foot: [1.1, 1.1, .55, .55], out: .25, tail: [-.40, .09, 0, 0] },
  bow: { pel: [0, .82, -.46], s1: [-.50, 0], s2: [-.66, 0], nk: [.42, 0], paws: [[-.11, 0, 1.02], [.11, 0, 1.02], [-.11, 0, -.50], [.11, 0, -.50]], foot: [.22, .22, 1.35, 1.35], out: .10, tail: [1.0, .06, 0, .02] },
  reach: { pel: [0, .66, -.28], s1: [.10, 0], s2: [.16, 0], nk: [1.0, 0], paws: [[-.09, 0, .56], [.09, 0, .56], [-.10, 0, -.98], [.10, 0, -.62]], foot: [1.35, 1.35, 1.0, 1.3], out: .08, tail: [-.10, .05, 0, 0] },
  arch: { pel: [0, .80, -.32], s1: [.74, 0], s2: [-.74, 0], nk: [-.10, 0], paws: [[-.08, 0, .26], [.08, 0, .26], [-.09, 0, -.22], [.09, 0, -.22]], foot: [1.5, 1.5, 1.4, 1.4], out: .06, tail: [.80, .10, 0, .03] },
  loaf: { pel: [0, .23, -.38], s1: [.15, 0], s2: [.08, 0], nk: [.98, 0], paws: [[-.085, 0, .90], [.075, 0, .86], [-.185, 0, .02], [.185, 0, .02]], foot: [.10, .10, .05, .05], out: .22, tail: [-.55, .10, .80, .30] },
  sleep: { pel: [.30, .185, -.10], s1: [.02, -2.15], s2: [-.02, -.95], nk: [-.16, .62], paws: [[-.22, .0, .30], [-.10, .01, .36], [.26, .0, .26], [.14, .01, .32]], foot: [.15, .15, .10, .10], out: .25, tail: [-.06, .015, .25, -.36] },
  leap: { pel: [0, .72, -.44], s1: [.10, 0], s2: [.12, 0], nk: [.55, 0], paws: [[-.08, .56, 1.12], [.08, .48, 1.04], [-.09, .36, -1.20], [.09, .28, -1.10]], foot: [.35, .35, 1.9, 1.9], out: .06, tail: [.10, .06, 0, 0] },
  gather: { pel: [0, .74, -.22], s1: [.42, 0], s2: [-.34, 0], nk: [.50, 0], paws: [[-.08, .10, .10], [.08, .14, .22], [-.09, .08, .20], [.09, .10, .08]], foot: [1.7, 1.7, 1.2, 1.2], out: .10, tail: [.15, .03, 0, 0] },
  flop: { pel: [0, .62, -.42], s1: [.06, 0], s2: [-.10, 0], nk: [.30, 0], paws: [[-.14, .06, .42], [.14, .12, .56], [-.24, .06, -.28], [.24, .10, -.38]], foot: [.9, .9, .8, .8], out: .55, tail: [-.10, -.02, .30, .16] },
  dangle: { pel: [0, .42, .02], s1: [1.42, 0], s2: [1.50, 0], nk: [1.05, 0], paws: [[-.10, .62, .34], [.10, .62, .36], [-.11, -.16, .20], [.11, -.20, .16]], foot: [2.2, 2.2, 2.3, 2.3], out: .20, tail: [-1.5, .12, 0, .10] },
};
const FACE = { look: [0, 0], roll: 0, lid: .22, mouth: 0, ears: 0, pupil: .40, purr: 0, spin: 0, pitch: 0, y: 0, squash: 1, scale: 1 };
export const copy = (n, f = {}) => ({ ...structuredClone(P[n]), ...structuredClone(FACE), ...f });
export const blend = (a, b, k) => { if (typeof a === 'number') return mix(a, b, k); if (Array.isArray(a)) return a.map((v, i) => blend(v, b[i], k)); const o = {}; for (const n in a) o[n] = blend(a[n], b[n], k); return o; };

const flick = (p, t, k = 1) => { p.tail[0] += S(t * 1.3) * .05 * k; p.tail[1] += S(t * 1.3 - .9) * .035 * k; p.tail[3] += S(t * .9 - .5) * .05 * k; return p; };
const breathe = (p, t, k = 1) => { const b = S(t * 1.9) * .006 * k; p.pel[1] += b * .5; p.s1[0] += b * 1.5; p.nk[0] -= b; return p; };
const set = (p, o) => Object.assign(p, o);
const gait = (p, w, off, stride, lift, duty, z) => { p.paws.forEach((q, i) => { const u = ((w + off[i]) % 1 + 1) % 1, z0 = z[i < 2 ? 0 : 1], f = i < 2 ? 1.5 : 1.35; if (u < duty) { q[2] = z0 + mix(stride, -stride, u / duty); p.foot[i] = mix(f - .15, f + .42, sm((u / duty - .45) / .55)); } else { const v = (u - duty) / (1 - duty); q[2] = z0 + mix(-stride, stride, sm(v)); q[1] = S(v * PI) * lift; p.foot[i] = f + mix(.55, -.15, v) + S(v * PI) * .55; } }); };

// ---- jumping ----
// A jump is planned from where she stands to where she will land, then flown. The legs push for a
// moment, gravity does the rest, and paws that touch the ground stay exactly where they touched it.
const G = 20, HIND = -.34, FORE = .50, BACK = .42; // gravity in her units; where paws stand before and after
const herm = (a, va, b, vb, T, u) => { const u2 = u * u, u3 = u2 * u; return a * (2 * u3 - 3 * u2 + 1) + va * T * (u3 - 2 * u2 + u) + b * (3 * u2 - 2 * u3) + vb * T * (u3 - u2); };
const keys = (t, ts, vs) => { let i = 0; while (i < ts.length - 2 && t > ts[i + 1]) i++; const k = sm((t - ts[i]) / (ts[i + 1] - ts[i])), a = vs[i], b = vs[i + 1]; return Array.isArray(a) ? a.map((v, j) => mix(v, b[j], k)) : mix(a, b, k); };
/** D: how far, H: how much higher (or lower), both in her units. Everything else follows. */
export function jumpPlan(D, H = 0) {
  const h = Math.max(.30 + .13 * D, H + .28), x0 = Math.min(.46, D * .35), y0 = .10, x1 = D - Math.min(.20, D * .15), y1 = H + .05, vy = Math.sqrt(2 * G * h), T = (vy + Math.sqrt(vy * vy - 2 * G * (y1 - y0))) / G, vx = (x1 - x0) / T;
  const tc = .16, t0 = tc + clamp(2 * x0 / Math.max(vx, .1), .10, .18), t1 = t0 + T; return { D, H, x0, y0, x1, y1, vx, vy, T, tc, t0, t1, end: t1 + .46 };
}
/** Her pose and how far she has travelled, t seconds in. */
export function jumpAt(t, q) {
  const { D, H, tc, t0, t1, vx, vy, T, end } = q, p = copy('crouch'), f = clamp((t - t0) / T), w = clamp(t - t0, 0, T), S1 = end - t1; let X, Y;
  if (t < tc) { X = -.05 * sm(t / tc); Y = 0; } else if (t < t0) { const u = (t - tc) / (t0 - tc); X = herm(-.05, 0, q.x0, vx, t0 - tc, u); Y = herm(0, 0, q.y0, vy, t0 - tc, u); }
  else if (t < t1) { X = q.x0 + vx * w; Y = q.y0 + vy * w - G * w * w / 2; } else { const u = clamp((t - t1) / S1); X = herm(q.x1, vx, D, 0, S1, u); Y = H + (q.y1 - H) * (1 - sm(u * 4)); }
  // The body points along the path, less so as it levels out; the head stays level, as a cat's does.
  const ang = (v) => .56 * Math.atan2(v, Math.max(vx, 1.2)), th = t < t0 ? ang(vy) * sm((t - tc) / (t0 - tc)) : t < t1 ? ang(vy - G * w) : ang(vy - G * T) * (1 - sm((t - t1) / S1 * 1.8)), ts = [0, tc, t0, t0 + T * .48, t1, t1 + S1 * .36, end];
  const [py, pz, a, b, nk] = keys(t, ts, [[.44, -.44, -.10, -.20, .30], [.38, -.46, -.12, -.16, .34], [.74, -.38, .08, .10, .62], [.76, -.28, .30, -.26, .50], [.78, -.36, .02, -.06, .42], [.54, -.36, .04, -.24, .40], [.76, -.42, .04, -.08, .72]]), dy = py - .70;
  p.pel = [0, .70 + dy * C(th) + pz * S(th), pz * C(th) - dy * S(th)]; p.s1 = [a + th, 0]; p.s2 = [b + th, 0]; p.nk = [nk + th * .25, 0];
  // Paws: on the ground they are fixed to a spot in the world; in the air they follow the body.
  p.paws.forEach((o, i) => {
    const fore = i < 2, s = i % 2 ? 1 : -1, lag = s * .018, side = fore ? .085 : .105; let wz, wy, ft;
    if (fore) { const up = tc + .05 + lag, td = t1 + lag; if (t < up) { wz = FORE; wy = 0; ft = 1.1; } else if (t >= td) { wz = D + BACK + s * .04; wy = H; ft = 1.35; } else { const k = (t - up) / (td - up), air = sm(k / .34), dn = sm((k - .50) / .50), lz = X + mix(.40, .52, dn), ly = Y + mix(.40, .34, dn) + .12 * Math.max(0, th); wz = mix(mix(FORE, lz, air), D + BACK + s * .04, dn); wy = mix(mix(0, ly, air), H, dn); ft = mix(mix(1.1, 2.1, air), 1.05, dn); } }
    else { const up = t0 + lag * .5, td = t1 + .085 + lag; if (t < up) { wz = HIND; wy = 0; ft = mix(.55, 1.75, sm((t - tc) / (t0 - tc))); } else if (t >= td) { wz = D - .34 + s * .05; wy = H; ft = mix(.9, 1.35, sm((t - td) / .25)); } else { const k = (t - up) / (td - up), tr = sm(k / .30), tk = sm((k - .16) / .46), dn = sm((k - .62) / .38), lz = X + mix(-1.02, -.16, tk), ly = Y + mix(.06, .26, tk); wz = mix(mix(HIND, lz, tr), D - .34 + s * .05, dn); wy = mix(mix(0, ly, tr), H, dn); ft = mix(mix(1.75, 2.3, tr), .95, Math.max(tk * .8, dn)); } }
    p.paws[i] = [s * side, Math.max(0, wy - Math.min(0, H)) + Math.min(0, H) - Y, wz - X]; p.foot[i] = ft;
  });
  p.tail = [keys(t, ts, [-.40, -.30, -.45, .10, .42, .30, -.45]), keys(t, ts, [.09, .06, .02, -.03, -.05, .06, .15]), 0, 0]; p.y = Y; p.lid = .06; p.pupil = .85; p.look = [0, mix(.05, -.22, sm(f * 1.4)) * (1 - sm((t - t1) / S1))]; p.ears = .18 * sm(t / tc) * (1 - sm((t - t1) / S1));
  return { p, x: X };
}

const DEMO = jumpPlan(1.8);
/** How far one full step cycle carries her. MOVES.walk takes distance, not seconds, so her paws never slide. */
export const STRIDE = .90;
// ---- moves: (seconds into the move, { t, look }) -> pose ----
export const MOVES = {
  sit: (t, c) => { const p = copy('sit'); p.look = [...c.look]; p.roll = S(c.t * .7) * .03; p.ears = bump(c.t % 5.3, 4.6, 4.95) * .30; return flick(breathe(p, c.t), c.t); },
  glare: (t, c) => { const p = MOVES.sit(t, c); p.look = [c.look[0] * .25, -.04]; p.lid = mix(.22, .34, sm(t)); p.pupil = .30; p.nk[0] -= .10; return p; },
  pleased: (t, c) => { const p = MOVES.sit(t, c); p.lid = mix(.30, .86, sm(t / .5) * sm((1.6 - t) / .4)); p.look = [0, .16]; return p; },
  bat: (t, c) => { const p = MOVES.sit(t, c), k = Math.max(bump(t, .08, .60), bump(t, .62, 1.18)); p.paws[1] = blend(p.paws[1], [.16, .92 + S(t * 12) * .05, .78], k); p.foot[1] = mix(1.5, .55, k); p.s2[0] += k * .07; p.lid = mix(.30, .04, sm(t * 5)); p.pupil = .85; return p; },
  crouch: (t, c) => { const p = copy('crouch'), w = t > .35 ? S(t * 25) * .035 : 0; p.pel[0] += w; p.s1[1] -= w * 2; p.pel[1] -= sm(t / .3) * .03; p.look = [c.look[0] * .5, c.look[1] * .6 + .10]; p.lid = .08; p.pupil = .95; p.tail[3] += S(t * 13) * .10; return p; },
  jump: (t) => jumpAt(t, DEMO).p,
  stand: (t, c) => { const p = copy('stand'); p.look = [...c.look]; return flick(breathe(p, c.t), c.t); },
  bow: (t, c) => { const k = sm(t / .75) * sm((2.7 - t) / .5), p = blend(copy('stand'), copy('bow'), k), r = bump(t, .8, 2.2); p.paws[0][2] += r * .08; p.paws[1][2] += r * .08; p.pel[1] += r * .03; p.lid = mix(.30, 1, k); p.look = [0, .20 * k]; p.ears = k * .55; p.mouth = bump(t, 1.1, 2.2); return flick(p, c.t, .4); },
  reach: (t, c) => { const k = sm(t / .6) * sm((1.8 - t) / .45), p = blend(copy('stand'), copy('reach'), k); p.paws[2][2] -= bump(t, .5, 1.4) * .05; p.lid = mix(.30, .9, k); p.look = [0, .22 * k]; return flick(p, c.t, .5); },
  arch: (t, c) => { const k = sm(t / .65) * sm((2 - t) / .5), p = blend(copy('stand'), copy('arch'), k); p.lid = mix(.30, 1, k); p.look = [0, -.35 * k]; p.ears = k * .4; return flick(p, c.t, .4); },
  walk: (t, c) => { const p = copy('stand'), w = t / STRIDE; gait(p, w, [.25, .75, 0, .5], STRIDE * .32, .10, .64, [.37, -.40]); p.pel[1] += S(w * 4 * PI) * .012 - .025; p.s1[1] = S(w * 2 * PI) * .07; p.s2[1] = -S(w * 2 * PI + .5) * .08; p.s2[0] += S(w * 4 * PI + 1) * .02; p.nk[0] += S(w * 4 * PI) * .05 - .22; p.look = [c.look[0] * .2, -.05]; p.lid = .34; p.tail = [-.35 + S(w * 2 * PI) * .05, .16, S(w * 2 * PI) * .10, .03]; return p; },
  run: (t) => { const w = (t * 2.5) % 1, g = .5 + .5 * C(w * 2 * PI), p = blend(copy('leap'), copy('gather'), g); gait(p, w, [.0, .10, .52, .62], .52, .26, .34, [.30, -.30]); p.pel[1] = .70 + S(w * 4 * PI) * .035; p.pitch = S(w * 2 * PI) * .10; p.nk[0] = .40; p.ears = .35; p.lid = .12; p.pupil = .6; return p; },
  groom: (t, c) => { const p = copy('sit'), l = S(t * 6.8), k = sm(t / .5) * sm((5 - t) / .5), face = sm((t - 2.4) / .5) * sm((4.5 - t) / .4), sw = S((t - 2.4) * 4.6); p.nk[0] = mix(1.30, .98, k); p.paws[1] = blend(p.paws[1], blend([.045, .86 + l * .02, .60], [.12 + sw * .02, 1.06 + sw * .09, .54], face), k); p.foot[1] = mix(1.5, 1.15, k); p.look = [mix(.06, .22 + sw * .06, face) * k, mix(-.52 + l * .08, -.40, face) * k]; p.lid = mix(.30, .95, k); p.mouth = (1 - face) * k * .22 * (.5 + .5 * l); p.roll = face * .16 * k; return flick(p, c.t, .7); },
  scratch: (t, c) => { const p = copy('sit'), k = sm(t / .4) * sm((2 - t) / .4), s = S(t * 33) * .035 * k; p.paws[3] = blend(p.paws[3], [.24, .98 + s, .36 + s], k); p.foot[3] = mix(.06, .9, k); p.s1[1] = -.16 * k; p.s2[1] = -.28 * k; p.nk[1] = -.10 * k; p.roll = -.42 * k + s; p.lid = mix(.30, .9, k); p.ears = k * .4; return flick(p, c.t, .5); },
  yawn: (t, c) => { const p = MOVES.sit(t, c), k = sm(t / .55) * sm((1.8 - t) / .5); p.mouth = k; p.lid = mix(.30, 1, sm(t / .35) * sm((1.8 - t) / .35)); p.look = [0, .30 * k]; p.nk[0] += .12 * k; p.ears = k * .8; return p; },
  shake: (t) => { const k = bump(t, .05, .95), s = S(t * 44) * k, p = copy('stand'); p.roll = s * .42; p.look = [s * .18, 0]; p.pel[0] -= s * .02; p.s1[1] = s * .10; p.s2[1] = -s * .12; p.lid = mix(.30, 1, k); p.ears = k * .7; p.tail[3] += s * .25; return p; },
  loaf: (t, c) => { const p = copy('loaf'); p.look = [c.look[0] * .5, c.look[1] * .4]; p.lid = mix(.42, .78, sm((t - 1.5) / 2)) + S(t * .7) * .05; p.pupil = .18; return breathe(p, c.t, 1.6); },
  sleep: (t, c) => { const p = copy('sleep'), b = S(c.t * 1.4) * .008; p.pel[1] += b; p.s1[0] += b * 2; p.scale = 1 + b * 1.2; p.lid = 1; p.look = [.35, -.28]; p.roll = -.22; p.ears = .10 + bump(c.t % 5, 3, 3.25) * .5; p.tail[3] += bump(c.t % 4.5, 2, 2.8) * .03; return p; },
  roll: (t) => { const k = sm(t / .8) * sm((4.4 - t) / .8), p = blend(copy('loaf'), copy('flop'), sm(k * 1.6)), s = S(t * 5); p.spin = k * 2.75 + S(t * 1.7) * .16 * k; p.paws[0][1] -= k * .10 * s; p.paws[0][2] += k * .08 * s; p.paws[1][1] += k * .10 * s; p.paws[1][2] -= k * .06 * s; p.look = [-(.70 + S(t * 1.3) * .20) * k, -.10 * k]; p.nk[0] -= .80 * k; p.lid = mix(.42, .16, k); p.pupil = mix(.2, .9, k); return p; },
  // The resting pose she is known by, tail up and swaying. Used for the splash.
  idle: (t, c) => { const p = copy('sit'); p.look = [0, .02]; p.lid = mix(1, .16, sm((t - .28) / .35)); p.pupil = .62; p.tail = [.15, .20, .95 + S(t * 4.6) * .22, S(t * 4.6 - 1.1) * .13]; p.ears = bump(t, .75, 1.05) * .35; p.roll = S(t * 2.3) * .035; return breathe(p, c.t, 1.4); },
  perk: (t, c) => { const p = MOVES.loaf(9, c), k = sm(t / .3) * sm((1.8 - t) / .5); p.nk[0] += .22 * k; p.lid = mix(p.lid, .12, k); p.look = [.30, .10 * k]; p.ears = bump(t, .05, .3) * .3; return p; },
  // Half awake: one look, two small nods, and back to sleep.
  nod: (t, c) => { const p = MOVES.sleep(t, c), k = sm(t / .55) * sm((2.9 - t) / .7); p.nk = [mix(p.nk[0], .52, k), mix(p.nk[1], .30, k)]; p.lid = mix(1, .56, sm((t - .25) / .35) * sm((2.4 - t) / .4)); p.look = [mix(.35, .12, k), mix(-.28, .04, k) - (bump(t, .95, 1.35) + bump(t, 1.42, 1.85) * .8) * .55]; p.roll = mix(-.22, .05, k); p.ears = bump(t, .05, .4) * .5; p.pupil = .5; return p; },
  think: (t, c) => { const p = copy('sit'), k = sm(t / .5), tap = Math.max(0, S(t * 3.1)); p.paws[1] = blend(p.paws[1], [.05, .92 + tap * .03, .62], k); p.foot[1] = mix(1.5, 1.25, k); p.nk[0] -= .12 * k; p.look = [.35 * S(t * .8), .30]; p.roll = .14 * k; p.lid = .42; p.tail[3] += S(t * 5) * .08; return p; },
  type: (t) => { const p = copy('sit'), a = S(t * 17), b = S(t * 17 + 2.4 + S(t * 3) * .8); p.s2[0] -= .20; p.nk[0] = .86; p.paws[0] = [-.10, .16 + Math.max(0, a) * .10, .64]; p.paws[1] = [.10, .16 + Math.max(0, b) * .10, .64]; p.foot[0] = p.foot[1] = .55; p.look = [S(t * 2.2) * .22, -.20]; p.lid = .36; p.pupil = .5; p.ears = bump(t % 1.7, 1.2, 1.5) * .4; p.tail[3] += S(t * 6) * .07; return p; },
  dangle: (t, c) => { const p = copy('dangle'), w = c.swing || 0; p.paws.forEach((q, i) => { q[2] += S(t * 5 + i * 1.7) * .04; q[0] += S(t * 4 + i) * .015; q[1] += S(t * 6 + i * 2) * .02; }); p.tail[3] += S(t * 4) * .06; p.look = [0, -.08]; p.lid = .16; p.pupil = .8; p.ears = .75; p.roll = -w * .25; return p; },
};

// ---- routines: [move, seconds, x at the end, facing at the end]. They loop. Facing 0 is toward us. ----
export const SIZE = .66; // her size on a weather card
const F = { front: -.34, right: 1.16, left: -1.20, jl: -1.44, jr: 1.44 };
const ROUTINE = {
  play: [['glare', 4.2, 0, 'front'], ['bat', 1.3], ['sit', 1.4], ['walk', 1.9, .42, 'right'], ['crouch', 1.25, .42, 'jl'], ['jump', 0, -.74, 'jl'], ['stand', .9], ['walk', 3, 0, 'right'], ['sit', 1.2, 0, 'front'], ['groom', 5], ['glare', 3], ['shake', 1, 0, 'right'], ['walk', 2.4, -.62, 'left'], ['stand', .5, -.62, 'right'], ['crouch', 1.1, -.62, 'jr'], ['jump', 0, .48, 'jr'], ['stand', .7], ['walk', 2.2, 0, 'left'], ['scratch', 2, 0, 'front']],
  dawn: [['loaf', 4, 0, 'front'], ['yawn', 1.8], ['bow', 2.7, 0, 'left'], ['reach', 1.8], ['walk', 2.8, -.50, 'left'], ['sit', 1.6, -.50, 'front'], ['groom', 5], ['stand', .4, -.50, 'right'], ['walk', 2.8, 0, 'right'], ['glare', 4, 0, 'front'], ['arch', 2, 0, 'right']],
  night: [['glare', 5, 0, 'front'], ['yawn', 1.8], ['groom', 5], ['loaf', 5], ['sleep', 12], ['loaf', 1.6], ['bow', 2.7, 0, 'left'], ['walk', 2.4, -.45, 'left'], ['stand', .6], ['walk', 2.4, 0, 'right']],
  rain: [['glare', 5, 0, 'front'], ['shake', 1], ['sit', 1.5], ['groom', 5], ['yawn', 1.8], ['loaf', 7], ['scratch', 2]],
  snow: [['sit', 3.6, 0, 'front'], ['bat', 1.3], ['shake', 1], ['walk', 1.8, .40, 'right'], ['crouch', 1.2, .40, 'jl'], ['jump', 0, -.60, 'jl'], ['loaf', .9, -.60, 'front'], ['roll', 4.4], ['loaf', .8], ['stand', .5], ['walk', 2.4, 0, 'right'], ['glare', 4, 0, 'front']],
};
ROUTINE.rest = ROUTINE.dawn;
for (const k in ROUTINE) { let x = 0, f = 'front', at = 0; ROUTINE[k] = ROUTINE[k].map(([m, d, x2 = x, f2 = f]) => { const plan = m === 'jump' ? jumpPlan(Math.abs(x2 - x) / SIZE) : null, o = { m, d: d = plan ? plan.end : d, plan, at, x0: x, x1: x2, f0: F[f], f1: F[f2] }; x = x2; f = f2; at += d; return o; }); ROUTINE[k].len = at; }
const EASE = { jump: .10, crouch: .30, stand: .30 };
const walked = (s, u) => (s.m === 'walk' ? Math.abs(s.x1 - s.x0) / SIZE * mix(u / s.d, sm(u / s.d), .35) : u);
export function routineAt(name, t, look) {
  const r = ROUTINE[name]; t = ((t % r.len) + r.len) % r.len;
  const i = r.findIndex((s) => t < s.at + s.d), s = r[i], u = t - s.at, pr = r[(i + r.length - 1) % r.length], c = { t, look };
  const J = s.plan && jumpAt(u, s.plan); let p = J ? J.p : MOVES[s.m](walked(s, u), c); const e = EASE[s.m] || .5; if (u < e) p = blend(pr.plan ? jumpAt(pr.d, pr.plan).p : MOVES[pr.m](walked(pr, pr.d), { t, look }), p, sm(u / e));
  const go = s.m === 'walk' ? mix(u / s.d, sm(u / s.d), .35) : sm(u / .4);
  return { p, x: J ? s.x0 + Math.sign(s.x1 - s.x0) * J.x * SIZE : mix(s.x0, s.x1, go), yaw: mix(s.f0, s.f1, sm(u / (s.m === 'walk' ? .7 : .5))), move: s.m, u };
}

// ---- solving: pose -> bones ----
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(...a), norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dir = ([p, y]) => [S(y) * C(p), S(p), C(y) * C(p)];
/** Two bones from a to b. Returns the joint and the end, pulled in if b is out of reach. */
function reach2(a, b, l1, l2, pole) { let d = sub(b, a), L = len(d); const max = (l1 + l2) * .995, min = Math.abs(l1 - l2) + .02; d = norm(d); if (L > max) { b = add(a, d, max); L = max; } if (L < min) L = min; const k = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)), n = norm(add(pole, d, -dot(pole, d))); return [add(add(a, d, k), n, h), b]; }

/**
 * Bones as capsules: [from, to, radius, radius]. Groups: 0 torso, 1 to 4 legs, 5 tail.
 * big: 1 is a natural cat; above that the head grows, for the small 2D Annie.
 */
export function solve(p, { fat = 1, neck = 1 } = {}) {
  const q = p.scale, pel = p.pel, a1 = dir(p.s1), a2 = dir(p.s2), mid = add(pel, a1, LEN.s1), che = add(mid, a2, LEN.s2), side1 = norm(cross([0, 1, 0], [S(p.s1[1]), 0, C(p.s1[1])])), side2 = norm(cross([0, 1, 0], [S(p.s2[1]), 0, C(p.s2[1])]));
  const v1 = norm(cross(side1, a1)).map((x) => x), v2 = norm(cross(side2, a2)); // toward the belly
  const bel1 = v1[1] > 0 && Math.abs(a1[1]) < .9 ? v1.map((x) => -x) : v1, bel2 = v2[1] > 0 && Math.abs(a2[1]) < .9 ? v2.map((x) => -x) : v2;
  const nd = dir(p.nk), nb = add(add(che, a2, .10), bel2, -.045), hd = add(nb, nd, LEN.neck * neck), W = (r) => r * fat * q;
  const torso = [[add(pel, bel1, .01), add(mid, bel1, .02), W(.150), W(.162)], [add(mid, bel1, .02), add(che, bel2, .045), W(.162), W(.182)], [add(che, bel2, .04), add(add(che, a2, .13), bel2, .03), W(.170), W(.125)], [nb, add(hd, nd, -.04), W(.136), W(.100)]];
  const legs = []; const paw = [];
  for (let i = 0; i < 4; i++) {
    const f = i < 2, s = i % 2 ? 1 : -1, sd = f ? side2 : side1, a = f ? a2 : a1, b = f ? bel2 : bel1, fl = norm([a[0] * .0 + S(f ? p.s2[1] : p.s1[1]), 0, C(f ? p.s2[1] : p.s1[1])]);
    const A = f ? add(add(add(che, b, .115), a, .035), sd, s * .098) : add(add(add(pel, b, .035), a, .0), sd, s * .088), an = p.foot[i], T = p.paws[i], ground = [T[0], T[1] + .032, T[2]];
    // The foot rises backward from the toes by its angle; the two long bones are solved up to it.
    const L = f ? LEN.car : LEN.met, lift = add(ground, add([0, S(an), 0], fl, -C(an)), L), lowd = f ? clamp((.46 - A[1]) / .2) * (p.spin ? 0 : 1) : 0, pole = f ? add(add(add(b.map((x) => x * (1 - lowd)), a, -1.1), sd, s * (.16 + lowd * .35)), [0, 1, 0], lowd * .25) : add(add(fl, sd, s * p.out * 2.4), [0, 1, 0], .30 + p.out * .9);
    const [J, E] = reach2(A, lift, f ? LEN.hum : LEN.fem, f ? LEN.rad : LEN.tib, pole), toe = add(E, sub(ground, lift));
    const tip = add(toe, norm(add(fl, [0, an > 1.6 ? -(an - 1.6) * 1.4 : 0, 0])), .062);
    if (f) legs.push([add(add(che, b, -.035), sd, s * .066), A, W(.100), W(.108)], [A, J, W(.100), W(.070)], [J, E, W(.061), W(.037)], [E, toe, W(.037), W(.037)], [toe, add(toe, sub(tip, toe), .3), W(.036), W(.034)]);
    else legs.push([add(add(A, a, -.03), b, .01), add(A, sub(J, A), .55), W(.138), W(.140)], [A, J, W(.134), W(.088)], [J, E, W(.084), W(.040)], [E, toe, W(.037), W(.039)], [toe, add(toe, sub(tip, toe), .3), W(.036), W(.034)]);
    { const fw = norm(sub(tip, toe)), sdx = norm(sub(sd, [fw[0] * dot(sd, fw), fw[1] * dot(sd, fw), fw[2] * dot(sd, fw)])); paw.push({ at: toe, fwd: fw, side: sdx }); }
  }
  const tail = []; { const n = 8, l = LEN.tail / n; let b = add(add(pel, a1, -.09), bel1, -.035), pt = p.tail[0], yw = p.tail[2], back = Math.atan2(-Math.sin(p.s1[1]), -Math.cos(p.s1[1])); for (let i = 0; i < n; i++) { const d = [S(back + yw) * C(pt), S(pt), C(back + yw) * C(pt)], e = add(b, d, l); if (e[1] < .045 && p.y < .05 && !p.spin && p.pel[1] < 1.2 && p.foot[0] < 2) e[1] = .045; tail.push([b, e, W(mix(.052, .030, i / n)), W(mix(.052, .030, (i + 1) / n))]); b = e; pt += p.tail[1]; yw += p.tail[3]; } }
  return { torso, legs, tail, hd, side1, side2, paw };
}
