// The app icon, drawn from the same 3D Annie. Two layers, as Android wants: the night sky with a big
// moon behind, and her face in front. Phones slide the layers a little against each other.
import * as THREE from 'three';
import { Cat3D } from './cat.js';
import { MOVES } from './rig.js';
import { snap } from './stage.js';
export function face(size = 864) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(20, 1, .1, 50), cat = new Cat3D({ size: 1, eyes: 1.22, iris: '#e9c65a', slant: .24 }); scene.add(cat.root); cat.appear(1); cat.wm.opacity = .8;
  cat.light({ dir: new THREE.Vector3(-.55, .75, .7).normalize(), key: new THREE.Color('#e4ecff').multiplyScalar(2.3), sky: new THREE.Color('#8fa5d8').multiplyScalar(.9), gnd: new THREE.Color('#39456a').multiplyScalar(.6), rim: new THREE.Color('#bcd0ff').multiplyScalar(7) });
  const p = MOVES.sit(1, { t: 1, look: [0, .03] }); p.lid = .30; p.pupil = .36; p.roll = -.06; cam.position.set(0, 1.20, 4.35); cam.lookAt(0, 1.165, 0); cam.updateMatrixWorld(); cat.lines = size; cat.pose(1, { p, yaw: 0, blink: false }); scene.updateMatrixWorld();
  const c = document.createElement('canvas'); c.width = c.height = size; snap(scene, cam, c.getContext('2d'), size, size); return c;
}
/** The whole icon flattened, for the web and for looking at. */
export function icon(size = 864, art = face(size)) {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'), u = size / 108, g = x.createLinearGradient(0, 0, 0, size); g.addColorStop(0, '#0B1430'); g.addColorStop(.55, '#1E3566'); g.addColorStop(1, '#3E6296'); x.fillStyle = g; x.fillRect(0, 0, size, size);
  const h = x.createRadialGradient(54 * u, 47 * u, 20 * u, 54 * u, 47 * u, 46 * u); h.addColorStop(0, '#DCE6FF66'); h.addColorStop(1, '#DCE6FF00'); x.fillStyle = h; x.fillRect(0, 0, size, size);
  x.fillStyle = '#F1EFE6'; x.beginPath(); x.arc(54 * u, 50 * u, 29 * u, 0, 7); x.fill(); x.fillStyle = '#D9D8D0'; for (const [a, b, r] of [[40, 33, 4.2], [66, 30, 3], [72, 44, 4.6], [36, 48, 3.2]]) { x.beginPath(); x.arc(a * u, b * u, r * u, 0, 7); x.fill(); }
  x.drawImage(art, 0, 0, size, size); return c;
}
