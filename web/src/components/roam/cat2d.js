// From the approved mockup (docs/mobile/design/showcase/src/cat2d.js), unchanged but for import paths.
// The small Annie who walks around the app. The brain (annie-cat.js) decides where she goes; this
// draws her from the same skeleton as 3D Annie, in the mascot's flat colours and chunky pixels, so
// she turns, runs and dangles in real depth. On Android the same frames can be saved as sprite sheets.
import * as THREE from 'three';
import { Cat3D } from '../../living/cat.js';
import { MOVES, blend, copy, jumpPlan, jumpAt, clamp, mix, solve } from '../../living/rig.js';
import { snap } from '../../living/stage.js';

const W = 84, H = 62, CX = 42, GY = 47, PER = 18.6;            // canvas in art pixels; art pixels per unit
// The brain flies her along the real arc; this is the same jump, at the same moment of its flight.
const LEAP = jumpPlan(1.9), flight = (S) => jumpAt(LEAP.t0 + LEAP.T * clamp((S.airT || 0) / (S.jump?.T || .5)), LEAP).p;
/** For the brain: plan a jump in her own units, and where it has got to. */
export const flying = { plan: jumpPlan, at: jumpAt, unit: PER };
export function painter() {
  const scene = new THREE.Scene(), cat = new Cat3D({ toon: true, head: 1.72, fat: 1.30, size: 1 }); scene.add(cat.root); cat.appear(1);
  const cam = new THREE.PerspectiveCamera(16, W / H, .1, 60), dist = H / PER / 2 / Math.tan(8 * Math.PI / 180), mid = (GY - H / 2) / PER;
  cam.position.set(0, mid + 1.1, dist); cam.lookAt(0, mid, 0); cam.updateProjectionMatrix();
  const cv = document.createElement('canvas'), cx = cv.getContext('2d'); let cur = null, yaw = .6, base = '', since = 0, pitch = 0; const b = { x0: 0, x1: 1, y0: 0, y1: 1 }, v = new THREE.Vector3();
  return {
    cx: CX, gy: GY, w: W, h: H, bounds: b, canvas: cv,
    /** A: the brain's animation state. S: its position state. K: screen pixels per art pixel. */
    paint(A, S, dt, K) {
      const busy = S.mode === 'ground' && S.settled ? S.behav : '', t = S.t; let name = A.base;
      if (S.mode === 'ground' && name !== 'walk' && name !== 'run') { if (S.stretch > 0) name = 'bow'; else if (S.yawn > 0) name = 'yawn'; else if (S.shake > 0) name = 'shake'; else if (S.purr > 0 || S.happy > 0) name = 'pleased'; else if (busy === 'type' || busy === 'think') name = busy; else if (busy === 'loaf' && name === 'sit') name = 'loaf'; else if (S.pose && busy) name = S.pose; }
      const J = S.mode === 'jump'; if (J) name = 'leap'; const calm = base === 'loaf' || base === 'sleep' || name === 'loaf' || name === 'sleep' || name === 'groom' || name === 'think';
      if (name === 'turn') name = 'stand'; if (name === 'fall') name = 'drop';
      if (name !== base) { base = name; since = 0; } else since += dt;
      const g = A.gaze * .7, c = { t, look: [g, .12], swing: S.theta || 0 }; let p;
      if (name === 'walk') p = MOVES.walk(S.trod || 0, c); else if (name === 'run') p = MOVES.run(S.gait / 2.5);
      else if (J) p = { ...jumpAt(S.jt, S.jump.q).p, y: 0 }; else if (name === 'leap') p = flight(S);
      else if (name === 'drop' && S.jump?.T) p = flight(S); else if (name === 'drop') { p = copy('leap', { paws: [[-.09, .10, .74], [.09, .16, .64], [-.10, .20, -.50], [.10, .24, -.60]], foot: [.9, .9, 1.5, 1.5] }); p.lid = .05; p.pupil = .9; }
      else if (name === 'land') p = MOVES.crouch(0, c); else if (name === 'groom') p = MOVES.groom(t % 5, c); else if (name === 'bow') p = MOVES.bow(clamp(2.4 - S.stretch, 0, 2.7), c);
      else if (name === 'yawn') p = MOVES.yawn(clamp(1.5 - S.yawn, 0, 1.8), c); else if (name === 'pleased') { p = MOVES.sit(t, c); p.lid = 1; p.look = [0, .28]; p.roll = Math.sin(t * 5) * .10; }
      else p = (MOVES[name] || MOVES.sit)(since, c);
      if (A.eyes === 'closed' && name !== 'sleep') p.lid = 1; if (A.eyes === 'wide') { p.lid = .05; p.pupil = .9; } if (A.eyes === 'sleepy') p.lid = .7; if (A.ears === 'back') p.ears = .8; else if (A.ears === 'twitch') p.ears = Math.max(p.ears, .3);
      const fast = J ? 60 : calm ? 5.5 : name === 'leap' || name === 'land' || name === 'run' || name === 'crouch' ? 30 : name === 'walk' || name === 'type' || name === 'shake' || name === 'dangle' ? 24 : 11; cur = cur ? blend(cur, p, 1 - Math.exp(-dt * fast)) : p;
      const side = J ? 1.40 : /walk|run|leap|drop|land|crouch|stand|bow|shake/.test(name) ? 1.22 : name === 'dangle' ? .35 : name === 'type' ? .78 : name === 'loaf' || name === 'sleep' ? .55 : .50; yaw += (S.dir * side - yaw) * (1 - Math.exp(-dt * 13));
      const want = !J && S.mode === 'air' && !S.jump?.T ? clamp(Math.atan2(S.vy, Math.max(90, Math.abs(S.vx))) * .80, -1.1, .75) : 0; pitch += (want - pitch) * (1 - Math.exp(-dt * 16));
      const q = { ...cur, pitch, y: 0 }; cat.pose(t, { p: q, yaw, blink: false }); cat.root.rotation.z = S.mode === 'carried' ? -(S.theta || 0) * .8 : 0; cat.root.position.y = S.mode === 'carried' ? .10 : 0; scene.updateMatrixWorld();
      const step = Math.max(1, Math.round(K / 2)), f = K / step, w = Math.round(W * f), h = Math.round(H * f); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } cat.lines = h; snap(scene, cam, cx, w, h);
      // Where she is on screen, for touch and shadow: from the bones, so nothing is read back from the GPU.
      let x0 = 99, x1 = -99, y0 = 99, y1 = -99; const bones = solve(q, { fat: cat.fat }), pt = (a, r) => { v.fromArray(a).applyMatrix4(cat.tilt.matrixWorld).project(cam); const X = (v.x + 1) / 2 * W, Y = (1 - v.y) / 2 * H; x0 = Math.min(x0, X - r); x1 = Math.max(x1, X + r); y0 = Math.min(y0, Y - r); y1 = Math.max(y1, Y + r); };
      for (const l of [...bones.torso, ...bones.legs]) pt(l[1], l[3] * PER); pt(bones.hd, .26 * cat.headScale * PER); b.x0 = x0; b.x1 = x1; b.y0 = y0; b.y1 = y1; return cv;
    },
  };
}
