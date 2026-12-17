// Annie in 3D. A skeleton (hips, spine, chest, head, four legs with knees, tail) drawn as one soft
// surface by a shader, so every pose melts into the next. Moves match the 2D mascot's: sit, walk,
// crouch and wiggle, pounce, land, stretch, arch, groom, scratch, loaf, sleep, yawn, shake, roll.
// Everything is a pure function of time: ask for second 12.4 and you always get the same frame.
import * as THREE from 'three';
import { clamp, seg, inOut, outCubic, mix } from './stage.js';

const S = Math.sin, PI = Math.PI;
const sm = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const bump = (t, a, b) => S(seg(t, a, b) * PI);

// ---- poses: where each part is, in Annie's own space (she faces +z, the ground is y = 0) ----
// paws: front left, front right, hind left, hind right. tail: five points after the root, from the hips.
const P = {
  sit: { hip: [0, .35, -.14], mid: [0, .56, -.07], chest: [0, .78, .07], head: [0, 1.23, .14], r: [.355, .265], paws: [[-.125, .05, .31], [.125, .05, .31], [-.31, .05, .19], [.31, .05, .19]], tail: [[.30, -.20, -.26], [.52, -.10, -.22], [.62, .16, -.20], [.56, .44, -.18], [.66, .66, -.16]] },
  stand: { hip: [0, .61, -.40], mid: [0, .64, -.08], chest: [0, .63, .24], head: [0, 1.02, .52], r: [.255, .255], paws: [[-.14, .05, .30], [.14, .05, .30], [-.15, .05, -.42], [.15, .05, -.42]], tail: [[0, .12, -.26], [0, .34, -.38], [.02, .58, -.36], [.05, .80, -.26], [.06, .96, -.12]] },
  crouch: { hip: [0, .45, -.40], mid: [0, .38, -.08], chest: [0, .30, .24], head: [0, .55, .56], r: [.27, .245], paws: [[-.17, .05, .44], [.17, .05, .44], [-.22, .05, -.28], [.22, .05, -.28]], tail: [[0, .04, -.28], [.04, .02, -.50], [.10, .04, -.70], [.16, .10, -.88], [.18, .20, -1.02]] },
  bow: { hip: [0, .74, -.46], mid: [0, .47, -.12], chest: [0, .27, .24], head: [0, .50, .60], r: [.25, .235], paws: [[-.16, .045, .88], [.16, .045, .88], [-.16, .05, -.50], [.16, .05, -.50]], tail: [[0, .22, -.14], [0, .46, -.16], [.02, .70, -.08], [.05, .90, .04], [.06, 1.02, .20]] },
  reach: { hip: [0, .52, -.34], mid: [0, .60, .02], chest: [0, .68, .34], head: [0, 1.12, .58], r: [.245, .25], paws: [[-.14, .05, .42], [.14, .05, .42], [-.15, .06, -.96], [.15, .05, -.62]], tail: [[0, .06, -.28], [0, .06, -.52], [0, .12, -.76], [.02, .22, -.96], [.02, .36, -1.10]] },
  arch: { hip: [0, .64, -.24], mid: [0, 1.0, -.02], chest: [0, .66, .20], head: [0, .74, .52], r: [.235, .235], paws: [[-.13, .05, .16], [.13, .05, .16], [-.14, .05, -.24], [.14, .05, -.24]], tail: [[0, .14, -.20], [0, .40, -.26], [.02, .66, -.20], [.04, .88, -.08], [.06, 1.04, .08]] },
  loaf: { hip: [0, .31, -.28], mid: [0, .36, -.02], chest: [0, .35, .20], head: [0, .76, .38], r: [.32, .285], paws: [[-.10, .06, .40], [.10, .06, .40], [-.27, .06, -.04], [.27, .06, -.04]], tail: [[.26, -.20, -.14], [.44, -.23, .06], [.47, -.23, .30], [.38, -.23, .50], [.24, -.23, .62]] },
  sleep: { hip: [.30, .27, -.08], mid: [.02, .28, -.32], chest: [-.28, .25, -.08], head: [-.15, .33, .30], r: [.295, .25], paws: [[.08, .06, .30], [.20, .07, .34], [.40, .07, .26], [.30, .06, .36]], tail: [[.20, -.17, .18], [.14, -.18, .44], [-.06, -.18, .60], [-.28, -.17, .66], [-.48, -.16, .60]] },
  leap: { hip: [0, .62, -.42], mid: [0, .72, -.06], chest: [0, .76, .32], head: [0, 1.10, .62], r: [.245, .245], paws: [[-.12, .66, .92], [.12, .58, .86], [-.13, .36, -.98], [.13, .28, -.90]], tail: [[0, .06, -.26], [0, .16, -.50], [.02, .30, -.70], [.03, .46, -.86], [.03, .62, -.98]] },
  back: { hip: [0, .38, -.30], mid: [0, .32, 0], chest: [0, .34, .26], head: [0, .44, .66], r: [.30, .27], paws: [[-.17, .80, .42], [.19, .84, .34], [-.24, .78, -.36], [.24, .74, -.42]], tail: [[.12, -.28, -.26], [.32, -.30, -.44], [.54, -.30, -.52], [.74, -.28, -.48], [.90, -.24, -.36]] },
};
const FACE = { look: [0, 0], roll: 0, lid: .34, happy: 0, mouth: 0, ears: 0, wide: 0, paw: 0, spin: 0, y: 0, squash: 1, pitch: 0 };
const copy = (n, f = {}) => ({ ...structuredClone(P[n]), ...structuredClone(FACE), ...f });
const blend = (a, b, k) => (typeof a === 'number' ? mix(a, b, k) : Array.isArray(a) ? a.map((v, i) => blend(v, b[i], k)) : Object.fromEntries(Object.keys(a).map((n) => [n, blend(a[n], b[n], k)])));

// ---- moves: (seconds into the move, context) -> pose ----
const swish = (p, t, s = 1, k = 1) => { p.tail.forEach((q, i) => { const w = S(t * 2.1 * s - i * .7) * .045 * (i + 1) * k; q[0] += w; q[2] += w * .25; }); return p; };
const breathe = (p, t, k = 1) => { const b = S(t * 2) * .009 * k; p.chest[1] += b; p.mid[1] += b; p.head[1] += b * 1.4; return p; };
const MOVES = {
  sit: (t, c) => { const p = copy('sit'); p.look = c.look; p.roll = S(t * .8) * .04; return swish(breathe(p, c.t), c.t); },
  happy: (t, c) => { const p = MOVES.sit(t, c); p.happy = 1; p.roll = S(t * 3) * .09; p.look = [0, .1]; return p; },
  bat: (t, c) => { const p = MOVES.sit(t, c), k = bump(t, .1, .62) + bump(t, .62, 1.15), s = S(t * 11) * .08; p.paws[1] = blend(p.paws[1], [.22 + s, 1.16, .60], k); p.chest[1] += k * .05; p.chest[0] -= k * .05; p.head[0] -= k * .05; p.lid = mix(.34, .04, sm(t * 4)); p.wide = 1; return p; },
  crouch: (t, c) => { const p = copy('crouch'), w = t > .35 ? S(t * 27) * .05 : 0; p.hip[0] += w; p.mid[0] += w * .4; p.look = [c.look[0] * .6, c.look[1] + .25]; p.lid = .03; p.wide = 1; p.tail.forEach((q, i) => { q[0] += S(t * 15 - i) * .05 * i; }); return p; },
  leap: (t) => { const u = clamp(t / .62), p = blend(copy('leap'), copy('stand'), sm((u - .72) / .28)); p.y = S(u * PI) * .44; p.pitch = mix(-.42, .38, u); p.lid = .02; p.wide = 1; p.look = [0, .1]; if (u > .45) { const k = sm((u - .45) / .4); p.paws[2] = blend(p.paws[2], [-.13, .22, -.30], k); p.paws[3] = blend(p.paws[3], [.13, .18, -.26], k); } return p; },
  land: (t) => { const p = blend(copy('crouch'), copy('stand'), sm((t - .12) / .3)); p.squash = 1 - bump(t, 0, .26) * .16; p.lid = .1; return p; },
  bow: (t, c) => { const k = sm(t / .7) * sm((2.5 - t) / .4), p = blend(copy('stand'), copy('bow'), k); const reach = bump(t, .7, 2.1); p.paws[0][2] += reach * .07; p.paws[1][2] += reach * .07; p.hip[1] += reach * .05; p.chest[1] -= reach * .03; p.lid = mix(.34, 1, k); p.look = [0, .35 * k]; p.ears = k * .5; p.mouth = bump(t, 1.0, 2.1) * .9; return swish(p, c.t, 3, .35); },
  reach: (t, c) => { const k = sm(t / .55) * sm((1.7 - t) / .4), p = blend(copy('stand'), copy('reach'), k); p.paws[2][1] += S(t * 24) * .012 * k; p.lid = mix(.34, .85, k); p.look = [0, .25 * k]; return swish(p, c.t, 1, .5); },
  arch: (t, c) => { const k = sm(t / .6) * sm((1.9 - t) / .45), p = blend(copy('stand'), copy('arch'), k); p.squash = 1 + bump(t, .5, 1.5) * .05; p.lid = mix(.34, 1, k); p.look = [0, -.35 * k]; return swish(p, c.t, 1, .4); },
  stand: (t, c) => { const p = copy('stand'); p.look = c.look; return swish(breathe(p, c.t), c.t); },
  walk: (t, c) => { const p = copy('stand'), w = t * 1.55, off = [.25, .75, 0, .5]; p.paws.forEach((q, i) => { const u = (w + off[i]) % 1, st = .62, z0 = i < 2 ? .28 : -.42; if (u < st) q[2] = z0 + mix(.19, -.19, u / st); else { const v = (u - st) / (1 - st); q[2] = z0 + mix(-.19, .19, sm(v)); q[1] += S(v * PI) * .12; } q[0] *= .86; });
    const b = S(w * 4 * PI); p.hip[1] += b * .014; p.chest[1] -= b * .012; p.head[1] += S(w * 4 * PI - .9) * .016; p.hip[0] += S(w * 2 * PI) * .030; p.mid[0] += S(w * 2 * PI + .6) * .012; p.chest[0] -= S(w * 2 * PI) * .022; p.look = [c.look[0] * .25, 0]; return swish(p, c.t, 1.5); },
  groom: (t, c) => { const p = copy('sit'), l = S(t * 7.2), face = sm((t - 2.4) / .5) * sm((4.6 - t) / .4), sw = S((t - 2.4) * 5); const k = sm(t / .4) * sm((5 - t) / .4);
    p.paws[1] = blend(p.paws[1], blend([.07, 1.03 + l * .035, .50], [.20 + sw * .05, 1.24 + sw * .13, .46], face), k); p.look = [mix(.10, .25 + sw * .1, face) * k, mix(-.42 + l * .10, -.25, face) * k]; p.head[2] += .03 * k; p.lid = mix(.34, 1, k); p.mouth = (1 - face) * k * .38 * (.5 + .5 * l); p.roll = face * .18 * k; return swish(p, c.t, .6); },
  scratch: (t, c) => { const p = copy('sit'), k = sm(t / .35) * sm((2 - t) / .35), s = S(t * 34) * .05 * k; p.paws[3] = blend(p.paws[3], [.40, 1.00 + s, .20 + s], k); p.hip[0] -= .06 * k; p.chest[0] -= .10 * k; p.head[0] -= .04 * k; p.head[1] -= .04 * k; p.roll = -.36 * k + s * .4; p.lid = mix(.34, .9, k); p.ears = k * .3; return swish(p, c.t, .5); },
  yawn: (t, c) => { const p = MOVES.sit(t, c), k = sm(t / .5) * sm((1.7 - t) / .45); p.mouth = k; p.lid = mix(.34, 1, sm(t / .3) * sm((1.7 - t) / .3)); p.look = [0, .5 * k]; p.ears = k * .7; return p; },
  shake: (t, c) => { const k = bump(t, .05, .95), s = S(t * 46) * k, p = copy('stand'); p.roll = s * .34; p.look = [s * .25, 0]; p.chest[0] += s * .03; p.hip[0] -= s * .03; p.mid[0] += s * .04; p.lid = mix(.34, 1, k); p.ears = k * .6; p.tail.forEach((q, i) => { q[0] += S(t * 46 - i) * .04 * i * k; }); return p; },
  loaf: (t, c) => { const p = copy('loaf'); p.look = [c.look[0] * .6, c.look[1] * .5]; p.lid = mix(.45, .80, sm((t - 1.5) / 2)) + S(t * .7) * .05; return breathe(p, c.t, 1.5); },
  sleep: (t, c) => { const p = copy('sleep'), b = S(c.t * 1.5) * .018; p.mid[1] += b; p.hip[1] += b; p.r = [p.r[0] + b * .5, p.r[1] + b * .3]; p.lid = 1; p.roll = -.42; p.look = [.30, -.30]; p.ears = .15 + bump(t % 5, 3, 3.3) * .4; p.tail[4][1] += bump(t % 4, 2, 2.7) * .09; return p; },
  roll: (t, c) => { const k = sm(t / .5) * sm((3.6 - t) / .5), p = blend(copy('loaf'), copy('back'), k), s = S(t * 6) * k; p.spin = k * .62 + S(t * 2.4) * .12 * k; p.paws[0] = blend(p.paws[0], [-.18, .96, .52], k * (.5 + .5 * s)); p.paws[1] = blend(p.paws[1], [.18, .96, .50], k * (.5 - .5 * s)); p.happy = k > .6 && t % 1.6 > .9 ? 1 : 0; p.wide = k; p.lid = .12; p.look = [.2 * s, .35 * k]; return p; },
};

// ---- routines: [move, seconds, x at the end, facing at the end]. Each loops. Facing: 0 is toward us. ----
const R = { front: -.28, right: 1.12, left: -1.18 };
const ROUTINE = {
  play: [['sit', 4.2, 0, 'front'], ['bat', 1.3], ['sit', 1.2], ['crouch', 1.15, 0, 'left'], ['leap', .62, -.62, 'left'], ['land', .45, -.62, 'left'], ['stand', .5], ['bow', 2.5, -.62, 'left'], ['reach', 1.7], ['walk', 2.1, 0, 'right'], ['sit', 1, 0, 'front'], ['happy', 1.5], ['groom', 5], ['yawn', 1.7], ['loaf', 4.6], ['arch', 1.9, 0, 'right'], ['sit', 1.2, 0, 'front'], ['scratch', 2]],
  night: [['sit', 4.8, 0, 'front'], ['yawn', 1.7], ['groom', 5], ['stand', .4, 0, 'left'], ['bow', 2.5], ['walk', 1.9, -.55, 'left'], ['stand', .7], ['walk', 1.9, 0, 'right'], ['loaf', 4.4, 0, 'front'], ['sleep', 9], ['loaf', 1.2], ['arch', 1.9, 0, 'right'], ['shake', 1]],
  rain: [['sit', 4.5, 0, 'front'], ['shake', 1], ['sit', 1.4], ['groom', 5], ['yawn', 1.7], ['loaf', 6], ['scratch', 2]],
  snow: [['sit', 4, 0, 'front'], ['bat', 1.3], ['shake', 1], ['crouch', 1.15, 0, 'left'], ['leap', .62, -.5, 'left'], ['land', .45], ['roll', 3.6, -.5, 'front'], ['stand', .4], ['walk', 1.9, 0, 'right'], ['sit', 1, 0, 'front'], ['happy', 1.5], ['loaf', 4]],
  rest: [['loaf', 5, 0, 'front'], ['yawn', 1.7], ['bow', 2.5, 0, 'right'], ['reach', 1.7], ['walk', 2.4, .62, 'right'], ['sit', 1, .62, 'front'], ['groom', 5], ['stand', .3, .62, 'left'], ['walk', 2.4, 0, 'left'], ['sit', 3, 0, 'front'], ['sleep', 8]],
};
for (const k in ROUTINE) { let x = 0, f = 'front', at = 0; ROUTINE[k] = ROUTINE[k].map(([m, d, x2 = x, f2 = f]) => { const o = { m, d, at, x0: x, x1: x2, f0: R[f], f1: R[f2] }; x = x2; f = f2; at += d; return o; }); ROUTINE[k].len = at; }

export function routineAt(name, t, look) {
  const r = ROUTINE[name]; t = ((t % r.len) + r.len) % r.len;
  const i = r.findIndex((s) => t < s.at + s.d), s = r[i], u = t - s.at, pr = r[(i + r.length - 1) % r.length], c = { t, look };
  let p = MOVES[s.m](u, c); const ease = s.m === 'leap' ? .12 : s.m === 'land' ? .08 : .42;
  if (u < ease) p = blend(MOVES[pr.m](pr.d + u * .001, c), p, sm(u / ease));
  const go = s.m === 'walk' || s.m === 'leap' ? u / s.d : sm(u / .4), turn = sm(u / (s.m === 'walk' ? .5 : .45));
  return { p, x: mix(s.x0, s.x1, go), yaw: mix(s.f0, s.f1, turn), move: s.m, u };
}

// ---- drawing ----
const knee = (a, b, l1, l2, dir) => { const d = new THREE.Vector3().subVectors(b, a), L = Math.max(.001, Math.min(d.length(), (l1 + l2) * .999)); d.normalize(); const k = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)), n = dir.clone().addScaledVector(d, -dir.dot(d)).normalize(); return a.clone().addScaledVector(d, k).addScaledVector(n, h); };

const FRAG = `precision highp float;
uniform vec3 lo,hi;uniform float tailR;uniform vec3 hip,mid,chest,hd;uniform vec2 rad;uniform mat3 headInv;uniform vec3 up[4],kn[4],pw[4];uniform vec3 tail[6];
uniform mat4 inv,toClip;uniform vec3 cam,key,keyC,sky,gnd,rimC;uniform vec4 face;/*lid,happy,mouth,ears*/uniform vec3 gaze;/*x,y,wide*/uniform float px,fade,t;
varying vec3 wp;
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float limb(vec3 p,vec3 a,vec3 b,float ra,float rb){vec3 d=b-a,q=p-a;float h=clamp(dot(q,d)/max(dot(d,d),1e-5),0.,1.);return length(q-d*h)-mix(ra,rb,h);}
float egg(vec3 p,vec3 r){float k=length(p/r),g=length(p/(r*r));return k*(k-1.)/max(g,1e-4);}
float hash(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float headD(vec3 q){vec3 p=vec3(abs(q.x),q.yz);
  float d=egg(p,vec3(.405,.335,.345));d=smin(d,egg(p-vec3(.20,-.10,.10),vec3(.20,.17,.20)),.12);
  float jaw=face.z*.10;d=smin(d,egg(p-vec3(.062,-.118,.300),vec3(.088,.064,.075)),.05);d=smin(d,egg(p-vec3(0.,-.20-jaw,.235),vec3(.095,.060,.085)),.05);
  vec3 tip=mix(vec3(.070,.300,-.02),vec3(.23,.12,-.30),face.w);vec3 e=p-vec3(.255,.22,0.);e.z*=1.9;tip.z*=1.9;d=smin(d,limb(e,vec3(0),tip,.150,.020)*.72,.07);
  vec3 h=p-vec3(.258,.25,.105);h.z*=1.5;float ho=limb(h,vec3(0),tip*.68,.080,.012)*.75;d=-smin(-d,ho,.035);
  if(face.z>.02){float m=egg(p-vec3(0.,-.175-jaw*.35,.335),vec3(.072,.012+.085*face.z,.10));d=-smin(-d,m,.02);}
  return d;}
float tailD(vec3 p,out float k){float d=1e3;k=0.;for(int i=0;i<5;i++){vec3 a=tail[i],b=tail[i+1]-a,q=p-a;float h=clamp(dot(q,b)/max(dot(b,b),1e-5),0.,1.),f=(float(i)+h)/5.,c=length(q-b*h)-mix(.072,.052,f);if(c<d)k=f;d=smin(d,c,.06);}return d;}
float bodyD(vec3 p){float d=limb(p,hip,mid,rad.x,mix(rad.x,rad.y,.5)*.96);d=smin(d,limb(p,mid,chest,mix(rad.x,rad.y,.5)*.96,rad.y),.16);
  d=smin(d,limb(p,chest,hd,rad.y*.80,.15),.16);
  for(int i=0;i<4;i++){bool f=i<2;vec3 m=(up[i]+pw[i])*.5;float far=length(p-m)-length(up[i]-pw[i])*.5-.30;if(far>.12){d=min(d,far);continue;}float a=limb(p,up[i],kn[i],f?.125:.185,f?.088:.118);a=smin(a,limb(p,kn[i],pw[i]+vec3(0.,.035,0.),f?.086:.088,.066),.06);vec3 q=p-pw[i]-vec3(0.,.004,.045);a=smin(a,egg(q,vec3(.088,.058,.108)),.05);d=smin(d,a,f?.075:.10);}
  return d;}
float map(vec3 p){float b=length(p-hd)-.72;float d=bodyD(p);float k;float tb=length(p-(tail[0]+tail[5])*.5)-tailR;if(tb<.12)d=smin(d,tailD(p,k),.07);else d=min(d,tb);if(b<.15)d=smin(d,headD(headInv*(p-hd)),.085);else d=min(d,b);return d;}
void main(){
  vec3 ro=(inv*vec4(cam,1.)).xyz,far=(inv*vec4(wp,1.)).xyz,rd=normalize(far-ro);
  vec3 A=(lo-ro)/rd,B=(hi-ro)/rd,mn=min(A,B),mx=max(A,B);float tn=max(max(mn.x,mn.y),mn.z),tf=min(min(mx.x,mx.y),mx.z);if(tn>tf)discard;
  float s=max(tn,0.),d=1.,best=1e3,bs=s;for(int i=0;i<56;i++){d=map(ro+rd*s);float c=d/(px*s);if(c<best){best=c;bs=s;}if(d<.0015||s>tf)break;s+=d*.90;}
  float cover=1.;if(d>.0035){cover=clamp(.5-(best-.5),0.,1.);s=bs;if(cover<.02)discard;}
  vec3 p=ro+rd*s;vec2 e=vec2(1.,-1.)*.0022;vec3 n=normalize(e.xyy*map(p+e.xyy)+e.yyx*map(p+e.yyx)+e.yxy*map(p+e.yxy)+e.xxx*map(p+e.xxx));
  vec3 q=headInv*(p-hd);float dh=headD(q),tk,dt=tailD(p,tk),db=bodyD(p);
  vec3 fur=vec3(.0062,.0074,.0130),silver=vec3(.36,.415,.50),c=fur;float gloss=0.,eyeM=0.;
  float str=noise(p*vec3(46.,20.,46.))*.6+noise(p*vec3(105.,48.,105.))*.4;
  float ax=abs(q.x);
  if(dh<min(db,dt)+.02){
    float ear=smoothstep(.02,.07,q.z)*smoothstep(.26,.30,q.y)*smoothstep(.47,.41,ax)*smoothstep(.19,.23,ax);c=mix(c,vec3(.115,.13,.19),ear*.9);
    c=mix(c,silver,smoothstep(.45,.50,q.y)*(1.-face.w));
    c=mix(c,silver,smoothstep(.15,.105,ax)*smoothstep(.212,.245,q.y)*smoothstep(.34,.305,q.y)*smoothstep(0.,.12,q.z)*.92);
    // mouth, tongue
    if(face.z>.02){float m=egg(vec3(q.x,q.y+.175+face.z*.035,q.z-.335),vec3(.080,.02+.09*face.z,.13));float in_=smoothstep(.012,-.006,m);c=mix(c,mix(vec3(.10,.012,.020),vec3(.80,.22,.25),smoothstep(-.17,-.23,q.y+.0)),in_);gloss=max(gloss,in_*.5);}
    // nose
    float ns=length((q-vec3(0.,-.078,.372))/vec3(1.35,.85,1.2));float nz=smoothstep(.042,.032,ns);c=mix(c,vec3(.42,.47,.56),nz);gloss=max(gloss,nz*.7);
    // eyes, painted on the head so lids and smiles can be drawn exactly
    vec2 u=(vec2(ax-.172,q.y-.012)+vec2(0.,(q.z-.28)*.05))/vec2(.118,.108);float big=1.+.10*gaze.z;u/=big;float r=length(u);
    if(q.z>.08){
      float lidY=mix(1.1,-1.02,face.x)+.10*u.x*u.x,open=smoothstep(1.,.93,r)*smoothstep(lidY+.05,lidY-.05,u.y)*(1.-face.y);
      vec2 g=vec2(sign(q.x)*gaze.x*.36,gaze.y*.34-.06),w=(u-g)/vec2(.50+.10*gaze.z,.68+.04*gaze.z);float pu=smoothstep(1.,.90,length(w));
      vec3 ec=mix(vec3(.90,.925,.96),vec3(.70,.75,.83),smoothstep(.35,1.,r))*mix(.72,1.,smoothstep(lidY,lidY-.55,u.y));ec=mix(ec,vec3(.004),pu);
      ec=mix(ec,vec3(1.35),smoothstep(.20,.14,length(u-g-vec2(-.17*sign(q.x),.24)))+.7*smoothstep(.10,.06,length(u-g-vec2(.18*sign(q.x),-.20))));
      c=mix(c,ec,open);eyeM=open;gloss=max(gloss,open);
      float line=smoothstep(.13,.07,abs(r-.98))*step(u.y,.9)*(1.-face.y)*.5;c=mix(c,vec3(.003),line*(1.-open));
      float arc=smoothstep(.15,.09,abs(length(u-vec2(0.,-.42))-.74))*smoothstep(-.34,-.24,u.y)*face.y;c=mix(c,vec3(.92),arc);eyeM=max(eyeM,arc);
      float shut=smoothstep(.10,.05,abs(u.y+.30-.26*u.x*u.x))*smoothstep(.92,.80,abs(u.x))*smoothstep(.86,.98,face.x)*(1.-face.y);c=mix(c,silver*.9,shut);
    }
  } else if(dt<db) c=mix(c,silver,smoothstep(.80,.85,tk));
  else {float toe=1e3;for(int i=0;i<4;i++)toe=min(toe,length(p-pw[i]-vec3(0.,0.,.10)));c=mix(c,silver*.55,smoothstep(.11,.05,toe)*.55);}
  if(eyeM<.5){vec3 b=vec3(noise(p*60.)-.5,noise(p*60.+9.)-.5,noise(p*60.+17.)-.5);n=normalize(n+b*.20*(1.-gloss));c*=.72+.56*str;}
  float ao=1.;for(int i=1;i<4;i++){float h=float(i)*.075;ao-=(h-map(p+n*h))*(.95/float(i))*1.2;}ao=clamp(ao,.18,1.);ao*=smoothstep(-.05,.22,p.y)*.35+.65;
  float sh=1.,a=.03;for(int i=0;i<8;i++){float h=map(p+key*a);sh=min(sh,9.*h/a);a+=clamp(h,.04,.2);if(sh<.02||a>1.1)break;}sh=clamp(sh,0.,1.)*.85+.15;
  vec3 v=-rd;float nl=dot(n,key),fr=pow(1.-clamp(dot(n,v),0.,1.),3.);
  vec3 col=c*(keyC*max(nl*.75+.25,0.)*sh+mix(gnd,sky,n.y*.5+.5)*ao*1.15);
  // fur sheen: light caught along the edges, as on the mascot's gunmetal outline
  vec3 edge=mix(sky,keyC,.45);col+=edge*fr*(.055+.04*str)*ao*(1.-eyeM)+rimC*pow(clamp(dot(n,normalize(vec3(key.x,.45,-.85))),0.,1.),2.5)*fr*.30*(1.-eyeM);
  vec3 hv=normalize(key+v);float sp=pow(max(dot(n,hv),0.),mix(14.,160.,gloss));col+=keyC*sp*sh*mix(.003+.006*str,.55,gloss);
  col=mix(col,c*(.62+.38*ao)*(.55+.45*clamp(dot(sky,vec3(.4)),0.,1.6)),eyeM*.75);
  col=col/(1.+max(max(col.r,col.g),col.b)*.12);
  vec4 clip=toClip*vec4(p,1.);gl_FragDepth=clamp(clip.z/clip.w*.5+.5,0.,1.);
  cover*=fade;gl_FragColor=vec4(col,1.);
#include <colorspace_fragment>
  gl_FragColor*=cover;}`;

export class Cat3D {
  constructor() {
    this.root = new THREE.Group(); this.size = .60; const V = () => new THREE.Vector3(), v = (n) => Array.from({ length: n }, V);
    this.u = { tailR: { value: 1 }, lo: { value: V() }, hi: { value: V() }, hip: { value: V() }, mid: { value: V() }, chest: { value: V() }, hd: { value: V() }, rad: { value: new THREE.Vector2(.35, .26) }, headInv: { value: new THREE.Matrix3() }, up: { value: v(4) }, kn: { value: v(4) }, pw: { value: v(4) }, tail: { value: v(6) }, inv: { value: new THREE.Matrix4() }, toClip: { value: new THREE.Matrix4() }, cam: { value: V() }, key: { value: new THREE.Vector3(.5, .7, .5) }, keyC: { value: new THREE.Color() }, sky: { value: new THREE.Color() }, gnd: { value: new THREE.Color() }, rimC: { value: new THREE.Color() }, face: { value: new THREE.Vector4() }, gaze: { value: V() }, px: { value: .002 }, fade: { value: 1 }, t: { value: 0 } };
    const box = new THREE.BoxGeometry(1, 1, 1);
    const m = this.skin = new THREE.Mesh(box, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: 'varying vec3 wp;void main(){vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: FRAG, side: THREE.BackSide, transparent: true, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthFunc: THREE.LessEqualDepth }));
    m.frustumCulled = false; m.renderOrder = 5; this.root.add(m);
    m.onBeforeRender = (r, s, cam) => { const u = this.u; u.inv.value.copy(this.root.matrixWorld).invert(); u.toClip.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).multiply(this.root.matrixWorld); u.cam.value.setFromMatrixPosition(cam.matrixWorld); u.px.value = 2 * Math.tan(cam.fov * PI / 360) / this.lines; m.material.uniformsNeedUpdate = true; };
    this.lines = 800;
    // Whiskers ride on the head.
    this.face = new THREE.Group(); this.root.add(this.face); const wm = this.wm = new THREE.MeshBasicMaterial({ color: '#c8d1de', transparent: true, opacity: .7 });
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(s * .12, -.118 - i * .018, .35), new THREE.Vector3(s * .34, -.09 - i * .05, .40), new THREE.Vector3(s * .56, -.11 - i * .085, .29)); const w = new THREE.Mesh(new THREE.TubeGeometry(c, 14, .004, 5), wm); w.renderOrder = 6; w.frustumCulled = false; this.face.add(w); }
    this.e = new THREE.Euler(); this.m4 = new THREE.Matrix4(); this.a = V(); this.b = V();
  }
  light({ dir, key, sky, gnd, rim }) { const u = this.u; this.dir = dir; u.keyC.value.copy(key); u.sky.value.copy(sky); u.gnd.value.copy(gnd); u.rimC.value.copy(rim); }
  /** Draw one pose from routineAt(). */
  pose(t, { p, yaw }) {
    const u = this.u, sq = p.squash, w = 1 + (1 - sq) * .5, set = (v, a) => v.set(a[0] * w, a[1] * sq, a[2] * w);
    const blink = Math.max(bump(t % 3.9, 3.72, 3.9), bump((t + 1.3) % 9.1, 8.9, 9.1));
    set(u.hip.value, p.hip); set(u.mid.value, p.mid); set(u.chest.value, p.chest); set(u.hd.value, p.head); u.rad.value.set(p.r[0], p.r[1]);
    u.tail.value[0].copy(u.hip.value).add(this.a.set(0, -.02, -p.r[0] * .62)); p.tail.forEach((q, i) => { u.tail.value[i + 1].copy(u.hip.value).add(this.a.set(q[0], q[1], q[2])); u.tail.value[i + 1].y = Math.max(.07, u.tail.value[i + 1].y); });
    // Legs: shoulders and hips follow the spine; knees are solved so paws stay where they are put.
    const spine = this.a.subVectors(u.chest.value, u.hip.value), upright = clamp(spine.y / Math.max(.2, spine.length())), side = new THREE.Vector3(spine.z, 0, -spine.x); side.lengthSq() < .01 ? side.set(1, 0, 0) : side.normalize();
    for (let i = 0; i < 4; i++) { const f = i < 2, s = i % 2 ? 1 : -1, at = f ? u.chest.value : u.hip.value, o = u.up.value[i]; o.copy(at).addScaledVector(side, s * (f ? .135 : .15 + upright * .10)); o.y -= f ? .05 : .02; set(u.pw.value[i], p.paws[i]); const far = this.b.copy(u.pw.value[i]); far.y += .035;
      const D = o.distanceTo(far), l = Math.max(f ? .33 : .30, D * .515); u.kn.value[i].copy(knee(o, far, l, l, f ? new THREE.Vector3(s * .12, 0, -1) : new THREE.Vector3(s * (.25 + upright * .5), .25, 1))); }
    this.e.set(-p.look[1] * .62 + (p.pitch || 0) * -.35, p.look[0] * .72, -p.look[0] * .10 + p.roll, 'YXZ'); this.m4.makeRotationFromEuler(this.e); u.headInv.value.setFromMatrix4(this.m4).transpose();
    this.face.position.copy(u.hd.value); this.face.rotation.copy(this.e);
    u.face.value.set(p.happy > .5 ? 0 : Math.max(p.lid, blink), p.happy > .5 ? 1 : 0, p.mouth, p.ears); u.gaze.value.set(clamp(p.look[0], -1, 1), clamp(p.look[1], -1, 1), p.wide); u.t.value = t;
    // The shader only looks inside the box she actually fills this frame.
    const lo = u.lo.value.set(9, 9, 9), hi = u.hi.value.set(-9, -9, -9), grow = (v, r) => { lo.min(this.a.copy(v).addScalar(-r)); hi.max(this.a.copy(v).addScalar(r)); };
    grow(u.hd.value, .56); for (const v of [u.hip.value, u.mid.value, u.chest.value]) grow(v, .40); for (const v of u.pw.value) grow(v, .17); for (const v of u.kn.value) grow(v, .15); for (const v of u.tail.value) grow(v, .10); lo.y = Math.max(lo.y, -.02);
    { const T = u.tail.value, c = this.a.addVectors(T[0], T[5]).multiplyScalar(.5); u.tailR.value = Math.max(...T.map((v) => v.distanceTo(c))) + .10; }
    this.skin.position.addVectors(lo, hi).multiplyScalar(.5); this.skin.scale.subVectors(hi, lo);
    const g = this.root; g.rotation.set(p.pitch, yaw, p.spin, 'YXZ'); this.lift = p.y;
    if (this.dir) u.key.value.copy(this.dir).applyEuler(this.e.set(-p.pitch, 0, 0)).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -yaw).normalize();
  }
  appear(k) { k = clamp(k); this.root.scale.setScalar(this.size * Math.max(.0001, inOut(k))); this.root.visible = k > .01; this.u.fade.value = k; this.wm.opacity = .7 * k; }
}
