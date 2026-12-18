// A plain studio for judging the cats up close: any move, any second, any angle. Not part of the app.
import * as THREE from 'three';
import { Cat3D, FRIEND } from './cat.js';
import { MOVES } from './rig.js';
import { snap } from './stage.js';
export function lab(shots, { w = 480, h = 420, cols = 4 } = {}) {
  const cv = document.createElement('canvas'); cv.width = w * cols; cv.height = h * Math.ceil(shots.length / cols); const g = cv.getContext('2d'), one = document.createElement('canvas'); one.width = w; one.height = h; const x = one.getContext('2d'), cats = {};
  shots.forEach((s, i) => { if (s.friend) s.cat = { ...FRIEND, size: 1 };
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(s.fov || 22, w / h, .1, 50), key = JSON.stringify(s.cat || {}), cat = cats[key] ||= new Cat3D({ size: 1, ...(s.cat || {}) }); scene.add(cat.root); cat.appear(1);
    const a = s.az || 0, e = s.el ?? .12, d = s.d || 5, t = s.at || [0, .7, 0]; cam.position.set(t[0] + Math.sin(a) * Math.cos(e) * d, t[1] + Math.sin(e) * d, t[2] + Math.cos(a) * Math.cos(e) * d); cam.lookAt(...t); cam.updateMatrixWorld();
    cat.light({ dir: new THREE.Vector3(...(s.key || [.5, .8, .6])).normalize(), key: new THREE.Color('#fff1de').multiplyScalar(2.4), sky: new THREE.Color('#cfe0f5').multiplyScalar(1.1), gnd: new THREE.Color('#8a8f7a').multiplyScalar(.8), rim: new THREE.Color('#fff').multiplyScalar(1.8) });
    cat.lines = h; cat.pose(s.t || 1, { p: MOVES[s.m](s.t || 1, { t: s.t || 1, look: s.look || [0, 0] }), yaw: s.yaw || 0, blink: false }); scene.updateMatrixWorld(); snap(scene, cam, x, w, h); g.fillStyle = s.bg || '#9fb0a8'; g.fillRect((i % cols) * w, Math.floor(i / cols) * h, w, h); g.drawImage(one, (i % cols) * w, Math.floor(i / cols) * h); scene.remove(cat.root);
  });
  cv.style.cssText = 'position:fixed;left:0;top:0;z-index:999;width:' + cv.width + 'px'; document.querySelectorAll('.lab').forEach((e) => e.remove()); cv.className = 'lab'; document.body.append(cv);
}
