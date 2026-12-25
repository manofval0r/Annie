// From the approved mockup (docs/mobile/design/showcase/src), with the site's font name, no made-up name on the letter, and a paw coin ('paw') for no currency.
// The 3D objects that replace flat icons: bell, envelope, calendar, coin. Each has an entrance of
// 2 to 4 seconds and then a calm loop. No background, no interaction: they sit on the card's corner.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Stage, studio, seg, inOut, outCubic, outBack, mix, clamp } from '../../living/stage.js';

const V = (x, y) => new THREE.Vector2(x, y);
// The canvas is 34px larger than the picture on every side, so nothing is cut while it moves.
export function setup(canvas, z = 7.2) {
  const fov = 2 * Math.atan(Math.tan(13 * Math.PI / 180) * 226 / 158) * 180 / Math.PI;
  const scene = new THREE.Scene(); scene.environment = studio; scene.environmentIntensity = .75;
  const cam = new THREE.PerspectiveCamera(fov, 1, .1, 40); cam.position.set(0, 0, z);
  const key = new THREE.DirectionalLight('#fff3e0', 2.6); key.position.set(-3, 5, 5); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -2.4, right: 2.4, top: 2.4, bottom: -2.4, near: 1, far: 16 }); key.shadow.bias = -.0015; key.shadow.normalBias = .02; key.shadow.radius = 5;
  const rim = new THREE.DirectionalLight('#9cc4ff', 2.4); rim.position.set(4, 2, -4); const fill = new THREE.DirectionalLight('#ffd9c9', .5); fill.position.set(4, -2, 4);
  scene.add(key, rim, fill); const tilt = new THREE.Group(), root = new THREE.Group(); tilt.add(root); scene.add(tilt);
  // With a mouse, the object turns a little to face it.
  const host = canvas.closest('.card, .blk, .job'); if (host && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    let tx = 0, ty = 0; host.addEventListener('pointermove', (e) => { const r = canvas.getBoundingClientRect(); tx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / 260)); ty = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / 200)); }); host.addEventListener('pointerleave', () => { tx = ty = 0; });
    scene.onBeforeRender = () => { tilt.rotation.y += (tx * .5 - tilt.rotation.y) * .1; tilt.rotation.x += (ty * .35 - tilt.rotation.x) * .1; };
  }
  return { scene, cam, root, pass: { canvas, scene, camera: cam, resize: (w, h) => { cam.aspect = w / h; cam.updateProjectionMatrix(); } } };
}
export const phys = (o) => new THREE.MeshPhysicalMaterial({ roughness: .35, ...o });
export const shadowed = (m) => { m.castShadow = m.receiveShadow = true; return m; };
export function tex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
/** A paw, drawn the way the mascot is: in blocks. */
export function paw(x, cx, cy, s, fill) { x.fillStyle = fill; for (const [a, b, w, h] of [[-3, 1, 6, 1], [-4, 2, 8, 3], [-3, 5, 6, 1], [-6, -2, 2, 3], [-3, -5, 2, 4], [1, -5, 2, 4], [4, -2, 2, 3]]) x.fillRect(cx + a * s, cy + b * s, w * s, h * s); }

export function Bell(el, canvas) {
  const { cam, root, pass } = setup(canvas), gold = phys({ color: '#f2b035', metalness: .92, roughness: .24, clearcoat: .6, clearcoatRoughness: .2 }), dark = phys({ color: '#39404f', metalness: .85, roughness: .3 });
  const prof = [[0, 1.02], [.16, 1.01], [.34, .95], [.48, .82], [.56, .62], [.61, .34], [.68, .02], [.80, -.28], [.98, -.50], [1.04, -.60], [1.03, -.69], [.96, -.72], [.88, -.67], [.74, -.42], [.60, -.1], [.52, .3], [.45, .6], [.28, .84], [0, .9]].map((p) => V(...p));
  const shell = shadowed(new THREE.Mesh(new THREE.LatheGeometry(new THREE.SplineCurve(prof).getPoints(110), 96), gold)); gold.side = THREE.DoubleSide;
  const band = new THREE.Mesh(new THREE.TorusGeometry(.655, .028, 12, 90), gold); band.rotation.x = Math.PI / 2; band.position.y = .08;
  const pin = new THREE.Group(); pin.position.y = 1.16; root.add(pin); const swing = new THREE.Group(); pin.add(swing); const hung = new THREE.Group(); hung.position.y = -1.16; swing.add(hung);
  const loop = shadowed(new THREE.Mesh(new THREE.TorusGeometry(.15, .052, 16, 40), gold)); loop.position.y = 1.15; hung.add(shell, band, loop);
  const clap = new THREE.Group(); clap.position.y = .8; const rod = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, 1.7, 12), dark), ball = shadowed(new THREE.Mesh(new THREE.SphereGeometry(.235, 40, 28), dark)); rod.position.y = -.85; ball.position.y = -1.78; clap.add(rod, ball); hung.add(clap);
  const ears = new THREE.Group(); for (const s of [-1, 1]) { const e = shadowed(new THREE.Mesh(new THREE.ConeGeometry(.21, .42, 40, 1), gold)); e.position.set(s * .40, 1.02, 0); e.scale.z = .5; e.rotation.z = -s * .42; ears.add(e); } hung.add(ears);
  const rings = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.TorusGeometry(1, .018, 8, 64, 1.1), new THREE.MeshBasicMaterial({ color: '#f5c35b', transparent: true, depthWrite: false })); root.add(m); return m; });
  return new Stage(el, [pass], (t) => {
    const i = seg(t, 0, 1.0), k = outBack(i, 1.7); root.scale.setScalar(Math.max(.001, k * .93)); root.position.set(0, mix(1.6, .02, outCubic(i)), 0); root.rotation.set(-.30, -.34 + (1 - outCubic(i)) * 1.6, 0);
    const w = 5.2, amp = mix(.46, .23, inOut(seg(t, 1.6, 4.5))) * seg(t, .5, 1), a = Math.sin(t * w) * amp; swing.rotation.z = a;
    // The clapper is its own pendulum: it trails the bell and stops dead against the rim.
    clap.rotation.z = clamp(-Math.sin(t * w - .95) * amp * 1.9, -.40, .40) - a * .25;
    rings.forEach((m, j) => { const p = ((t * w / Math.PI) + j) % 2 / 1.2, on = seg(t, 1, 1.3) * amp * 1.9; const s = j ? 1 : -1; m.position.set(s * .25, -.42, .1); m.rotation.z = s > 0 ? -.55 : Math.PI - .55; m.scale.setScalar(.95 + p * .55); m.material.opacity = p < 1 ? Math.sin(p * Math.PI) * on : 0; });
  });
}

export function Envelope(el, canvas) {
  const { scene, root, pass } = setup(canvas), W = 1.36, H = .92; scene.environmentIntensity = .5;
  const paperM = phys({ color: '#fbf1e3', roughness: .78, sheen: .4 }), pocketM = phys({ color: '#fff8ee', roughness: .72 }), flapM = phys({ color: '#f6e6d2', roughness: .72, side: THREE.DoubleSide }), inM = phys({ color: '#5a7dd6', roughness: .8 });
  const ex = (s, d, m) => shadowed(new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: .022, bevelThickness: .014, bevelSegments: 4, curveSegments: 18 }), m));
  const rr = (w, h, r) => { const s = new THREE.Shape(); s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h); return s; };
  const back = ex(rr(W, H, .09), .03, inM); back.position.z = -.10; root.add(back); const backOut = ex(rr(W, H, .09), .02, paperM); backOut.position.z = -.15; root.add(backOut);
  const ps = new THREE.Shape(); ps.moveTo(-W, H - .06); ps.lineTo(-.16, -.02); ps.quadraticCurveTo(0, -.15, .16, -.02); ps.lineTo(W, H - .06); ps.lineTo(W, -H + .09); ps.quadraticCurveTo(W, -H, W - .09, -H); ps.lineTo(-W + .09, -H); ps.quadraticCurveTo(-W, -H, -W, -H + .09); const pocket = ex(ps, .03, pocketM); pocket.position.z = .10; root.add(pocket);
  const creaseM = new THREE.MeshBasicMaterial({ color: '#d9c3a6' }); for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.BoxGeometry(1.34, .012, .004), creaseM); c.position.set(s * .74, -.50, .147); c.rotation.z = s * -.56; root.add(c); }
  const lt = tex(640, 860, (x, w, h) => { x.fillStyle = '#fffdf9'; x.fillRect(0, 0, w, h); x.fillStyle = '#1b1e26'; x.font = '800 62px "Nunito Variable", Nunito, sans-serif'; x.fillText('Hello,', 60, 120); x.fillStyle = '#a9b3c2'; [[520, 190], [480, 245], [505, 300], [300, 355]].forEach(([l, y]) => { x.beginPath(); x.roundRect(60, y, l, 22, 11); x.fill(); }); paw(x, 500, 470, 13, '#ff7a66'); });
  const letter = shadowed(new THREE.Mesh(new RoundedBoxGeometry(2.36, 2.3, .035, 3, .016), [0, 1, 2, 3, 4, 5].map((i) => (i === 4 ? phys({ map: lt, roughness: .8 }) : phys({ color: '#fffdf9', roughness: .8 }))))); { const uv = letter.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, .28 + uv.getY(i) * .72); } root.add(letter);
  const fs = new THREE.Shape(); fs.moveTo(-W, 0); fs.lineTo(W, 0); fs.lineTo(.17, -1.02); fs.quadraticCurveTo(0, -1.18, -.17, -1.02); fs.closePath(); const flap = new THREE.Group(), fm = ex(fs, .022, flapM); flap.add(fm); flap.position.set(0, H - .02, .15); root.add(flap);
  const wax = new THREE.Group(), wm = phys({ color: '#e8503f', roughness: .3, clearcoat: .8 }), ws = new THREE.Shape(); for (let i = 0; i <= 48; i++) { const a = i / 48 * 6.2832, r = .27 + .014 * Math.sin(a * 5 + 1) + .010 * Math.sin(a * 9); ws[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } wax.add(ex(ws, .05, wm));
  const pm = phys({ color: '#ff8d7c', roughness: .35, clearcoat: .6 }); for (const [a, b, w, h] of [[0, -.045, .17, .11], [-.11, .05, .05, .07], [-.037, .10, .05, .08], [.037, .10, .05, .08], [.11, .05, .05, .07]]) { const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, .05, 2, .012), pm); m.position.set(a, b, .075); wax.add(m); } wax.position.set(0, -.94, .03); flap.add(wax);
  let sentAt = null, sealed = false; const s = new Stage(el, [pass], (t) => {
    // Arrives from close to the lens, settles, the seal lets go, the flap opens and the letter rises.
    const a = outCubic(seg(t, 0, 1.15)), open = sealed ? 0 : inOut(seg(t, 1.25, 2.05)), rise = sealed ? 0 : outBack(seg(t, 1.85, 2.9), .9);
    let o = open, r = rise, fx = 0, fy = 0, fs2 = 1, fr = 0;
    if (sentAt !== null) { const q = t - sentAt; r = rise * (1 - inOut(seg(q, 0, .45))); o = open * (1 - inOut(seg(q, .35, .85))); const go = seg(q, .95, 1.6) ** 2; fx = go * 4.4; fy = go * 2.6 + Math.sin(seg(q, .8, 1.0) * Math.PI) * -.1; fs2 = 1 - go * .45; fr = go * -.5; s.gone = q > 1.6; }
    const bob = Math.sin(t * 1.5) * .035 * seg(t, 2.4, 3.2);
    root.position.set(mix(-1.5, 0, a) + fx, mix(-.9, mix(0, -.46, r), a) + bob + fy, mix(4.6, 0, a)); root.scale.setScalar(mix(.86, .80, r) * fs2);
    root.rotation.set(mix(.9, .10, a) + bob * .4, mix(-1.1, -.30, a) + Math.sin(t * .8) * .07 * seg(t, 2.4, 3.2), mix(.6, .05, a) + fr);
    flap.rotation.x = -o * (Math.PI - .16); flap.position.z = mix(.15, -.06, o); wax.scale.setScalar(Math.max(.001, 1 + Math.sin(seg(t, 1.05, 1.35) * Math.PI) * .18));
    letter.position.set(0, mix(-.32, .78, r) - .0, .03); letter.scale.y = mix(.5, 1, seg(r, 0, .7)); letter.visible = r > .02 || o > .3; letter.position.y = mix(-.3, .42, r); letter.rotation.z = -.02 * r;
  });
  s.send = () => { sentAt = s.last; }; s.seal = (on) => { sealed = on; s.replay(); }; const rp = s.replay.bind(s); s.replay = () => { sentAt = null; s.gone = false; rp(); }; return s;
}

export function Calendar(el, canvas, days = [['MON', 14], ['TUE', 15], ['WED', 16], ['THU', 17]], month = 'DECEMBER') {
  const { cam, root, pass } = setup(canvas), W = 2.02, H = 1.72;
  const face = (d, n) => tex(512, 436, (x, w, h) => { x.fillStyle = '#fffdf9'; x.fillRect(0, 0, w, h); x.textAlign = 'center'; x.fillStyle = '#7c8593'; x.font = '800 62px "Nunito Variable", Nunito, sans-serif'; x.fillText(d, w / 2, 92); x.fillStyle = '#15171d'; x.font = '900 290px "Nunito Variable", Nunito, sans-serif'; x.fillText(n, w / 2, 350); x.fillStyle = '#e9e4da'; x.fillRect(0, 0, w, 5); });
  const body = shadowed(new THREE.Mesh(new RoundedBoxGeometry(2.34, 2.42, .42, 6, .16), phys({ color: '#f1ece2', roughness: .5, clearcoat: .3 }))); body.position.z = -.22; root.add(body);
  const head = shadowed(new THREE.Mesh(new RoundedBoxGeometry(2.36, .62, .47, 6, .15), phys({ color: '#ec5a48', roughness: .28, clearcoat: .8 }))); head.position.set(0, .93, -.2); root.add(head);
  const ht = tex(640, 130, (x, w, h) => { x.fillStyle = '#fff4ee'; x.textAlign = 'center'; x.font = '900 84px "Nunito Variable", Nunito, sans-serif'; x.letterSpacing = '8px'; x.fillText(month, w / 2 + 4, 94); }); const hl = new THREE.Mesh(new THREE.PlaneGeometry(1.72, .35), new THREE.MeshBasicMaterial({ map: ht, transparent: true, toneMapped: false })); hl.position.set(0, .86, .045); root.add(hl);
  const steel = phys({ color: '#c9d0da', metalness: 1, roughness: .2 }); for (const x of [-.62, .62]) { const r = shadowed(new THREE.Mesh(new THREE.TorusGeometry(.155, .05, 16, 40), steel)); r.rotation.y = Math.PI / 2; r.position.set(x, 1.22, -.16); root.add(r); }
  // Pages curl as they turn: each is a strip of rows bent around the binding.
  const R = 18, pages = days.map(([d, n], i) => { const g = new THREE.PlaneGeometry(W, H, 1, R), f = phys({ map: face(d, n), roughness: .75 }), b = phys({ color: '#efe9dd', roughness: .85, side: THREE.BackSide }); const m = new THREE.Mesh(g, f), k = new THREE.Mesh(g, b), q = new THREE.Group(); m.castShadow = m.receiveShadow = true; q.add(m, k); q.position.set(0, .60, .02 + (days.length - i) * .012); root.add(q); return { q, g }; });
  const stack = shadowed(new THREE.Mesh(new RoundedBoxGeometry(W, H, .03, 2, .01), phys({ color: '#fffdf9', roughness: .8 }))); stack.position.set(0, .60 - H / 2, -.005); root.add(stack);
  const curl = (g, k) => { const p = g.attributes.position; let y = 0, z = 0, a = k * Math.PI * .96 * .55; const dl = H / R; for (let r = 0; r <= R; r++) { for (let c = 0; c < 2; c++) { const i = r * 2 + c; p.setY(i, y); p.setZ(i, z); } const bend = k * Math.PI * .96 * .45 / R * 2 * (1 - r / R * .5) * 1.0; y -= Math.cos(a) * dl; z += Math.sin(a) * dl; a += bend; } p.needsUpdate = true; g.computeVertexNormals(); };
  const N = days.length - 1;
  return new Stage(el, [pass], (t) => {
    const a = outBack(seg(t, 0, .9), 1.3); root.scale.setScalar(Math.max(.001, a * .86)); root.rotation.set(.12 + Math.sin(t * .9) * .025, mix(-1.5, -.36, outCubic(seg(t, 0, 1.2))) + Math.sin(t * .7) * .06, .03); root.position.set(0, -.12 + Math.sin(t * 1.3) * .025, 0);
    pages.forEach(({ q, g }, i) => { const k = i === N ? 0 : inOut(seg(t, .75 + i * .72, 1.65 + i * .72)); curl(g, k); q.visible = k < .985; });
  });
}

export function Coin(el, canvas, from = '$', to = '₦') {
  const { cam, root, pass } = setup(canvas); const R = 1.12, T = .12;
  const gold = { color: '#f3b63d', metalness: .95, roughness: .24, clearcoat: .5 };
  const edge = new THREE.CylinderGeometry(R, R, T * 2, 144, 1, true), p = edge.attributes.position; for (let i = 0; i < p.count; i++) { const k = Math.round(i % 145) % 2 ? .985 : 1; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } edge.computeVertexNormals(); edge.rotateX(Math.PI / 2);
  const coin = new THREE.Group(); root.add(coin); coin.add(shadowed(new THREE.Mesh(edge, phys(gold)))); const faces = {};
  const bump = (ch) => { const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d'); x.fillStyle = '#3a3a3a'; x.fillRect(0, 0, 1024, 1024); const ring = (r, w, v) => { x.strokeStyle = v; x.lineWidth = w; x.beginPath(); x.arc(512, 512, r, 0, 7); x.stroke(); }; ring(476, 66, '#fff'); ring(424, 8, '#999'); x.fillStyle = '#b9b9b9'; for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283; x.beginPath(); x.arc(512 + Math.cos(a) * 394, 512 + Math.sin(a) * 394, 9, 0, 7); x.fill(); } x.filter = 'blur(2px)'; x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 ${ch.length > 2 ? 300 : ch.length > 1 ? 400 : 560}px "Nunito Variable", Nunito, "Segoe UI", sans-serif`; if (ch === 'paw') paw(x, 512, 500, 42, '#fff'); else x.fillText(ch, 512, 545); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return { t, c }; };
  const tint = (c) => { const k = document.createElement('canvas'); k.width = k.height = 1024; const x = k.getContext('2d'); x.filter = 'contrast(.75) brightness(1.18) sepia(.0)'; x.drawImage(c, 0, 0); x.filter = 'none'; x.globalCompositeOperation = 'lighten'; x.fillStyle = '#d2d2d2'; x.fillRect(0, 0, 1024, 1024); const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const mk = (ch, z) => { const { t, c } = bump(ch), m = new THREE.Mesh(new THREE.CircleGeometry(R * .995, 96), phys({ ...gold, metalness: .55, roughness: .32, color: '#ffc64a', bumpMap: t, bumpScale: 14, map: tint(c) })); m.position.z = z * T; if (z < 0) m.rotation.y = Math.PI; m.receiveShadow = true; coin.add(m); return m; };
  faces.a = mk(from, -1); faces.b = mk(to, 1);
  let flipAt = null, base = 0; const s = new Stage(el, [pass], (t) => {
    const i = seg(t, 0, 2.5), e = outCubic(i); let y = (1 - e) * -Math.PI * 7, up = Math.sin(seg(t, 0, 1.5) * Math.PI) * .42, rot = base;
    if (flipAt !== null) { const q = seg(t - flipAt, 0, 1.1); rot = base - Math.PI * 3 * (1 - inOut(q)); up += Math.sin(q * Math.PI) * .5; }
    root.scale.setScalar(Math.max(.001, outBack(seg(t, 0, .8), 1.1) * .98)); root.position.y = -.05 + up + Math.sin(t * 1.4) * .03; coin.rotation.set(.12, y + rot - .34 + Math.sin(t * .85) * .20 * seg(t, 2, 3.2), .06);
  });
  s.faces = (a, b) => { for (const [m, ch] of [[faces.a, a], [faces.b, b]]) { const { t, c } = bump(ch); m.material.bumpMap.dispose(); m.material.map.dispose(); m.material.bumpMap = t; m.material.map = tint(c); } };
  s.flip = () => { base += Math.PI; flipAt = s.last; }; return s;
}
