// A notepad whose lines are ticked off one after another. Same family as the mockup's objects (icons2.js).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Stage, seg, inOut, outCubic, outBack, mix } from '../../living/stage.js';
import { setup, phys, shadowed } from './icons.js';

export function List(el, canvas) {
  const { root, pass } = setup(canvas); const box = (w, h, d, r, m) => shadowed(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 6, r), m));
  const board = box(2.02, 2.5, .24, .12, phys({ color: '#e8a13c', roughness: .42, clearcoat: .5 })); root.add(board);
  const paper = box(1.72, 2.08, .06, .03, phys({ color: '#fffdf8', roughness: .75 })); paper.position.set(0, -.10, .14); root.add(paper);
  const clip = box(.86, .26, .2, .08, phys({ color: '#c9d0da', metalness: .9, roughness: .25 })); clip.position.set(0, 1.16, .16); root.add(clip);
  const green = phys({ color: '#2fb58a', roughness: .3, clearcoat: .8 }), grey = '#c3cbd8', ROWS = [.52, -.06, -.64];
  const rows = ROWS.map((y, i) => {
    const line = new THREE.Mesh(new RoundedBoxGeometry([.86, .70, .80][i], .12, .04, 2, .02), phys({ color: grey, roughness: .7 })); line.position.set([.30, .22, .27][i], y, .18); root.add(line);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.17, .032, 10, 40), phys({ color: '#8d97a8', roughness: .5 })); ring.position.set(-.50, y, .18); root.add(ring);
    // A tick: a short stroke down, a long one up.
    const tick = new THREE.Group(), a = box(.09, .22, .09, .03, green), b = box(.09, .42, .09, .03, green); a.position.set(-.09, -.03, 0); a.rotation.z = .8; b.position.set(.09, .05, 0); b.rotation.z = -.62; tick.add(a, b); tick.position.set(-.50, y, .25); root.add(tick);
    return { line, tick };
  });
  const LAP = 5; // seconds: three ticks, a rest, and the page starts again
  return new Stage(el, [pass], (t) => {
    root.scale.setScalar(Math.max(.001, outBack(seg(t, 0, .85), 1.3) * .8)); root.rotation.set(.08, mix(-1.4, -.32, outCubic(seg(t, 0, 1.1))) + Math.sin(t * Math.PI * 2 / LAP) * .07, .04); root.position.y = -.06 + Math.sin(t * Math.PI * 2 / LAP) * .03;
    const u = ((t - 1) % LAP + LAP) % LAP;
    rows.forEach(({ line, tick }, i) => {
      const on = t < 1 ? 0 : outBack(seg(u, .3 + i * .8, .65 + i * .8), 2) * (1 - inOut(seg(u, 4.5, 4.9)));
      tick.scale.setScalar(Math.max(.001, on)); line.material.opacity = 1; line.material.color.set(grey).lerp(new THREE.Color('#e6e9ef'), Math.min(1, on));
    });
  });
}
