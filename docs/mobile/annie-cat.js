/*
 * Annie the cat: one cat that lives in the app's UI.
 *
 * Split so the same brain can drive any renderer (pixel canvas here, Three.js
 * in annie-cat-3d, Compose Canvas on Android):
 *   - Rig:     pose library, gaits, tail rest shapes. Pure numbers, cat-local "art pixels".
 *   - Brain:   world physics (walk, jump, fall, carried), surfaces taken from the
 *              UI, path planning between them, behaviours driven by app state.
 *   - Pixel:   rasterises a pose into crisp pixel art with outline and shading.
 *
 * Cat-local space: x forward (the cat faces +x), y down, ground at y = 0, units are
 * art pixels. World space: CSS px inside the phone element, y = the line the paws
 * stand on.
 */
(function () {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const ease = (t) => t * t * (3 - 2 * t);
  const damp = (rate, dt) => 1 - Math.exp(-rate * dt);

  /* ------------------------------------------------------------------ Rig */
  const KEYS = ['hipX', 'hipY', 'hipRX', 'hipRY', 'chX', 'chY', 'chRX', 'chRY', 'hdX', 'hdY',
    'fnX', 'fnY', 'ffX', 'ffY', 'hnX', 'hnY', 'hfX', 'hfY',
    'tilt', 'face', 'ear', 'eye', 'spine', 'dil', 'rot', 'earTw', 'gaze', 'mouth'];
  const NUM = KEYS.length;
  function mk(a, ex) {
    const o = { tilt: 0, face: 0, ear: 0, eye: 1, spine: 1, dil: 0, rot: 0, earTw: 0, gaze: 1, mouth: 0, tail: 'low' };
    for (let i = 0; i < 18; i++) o[KEYS[i]] = a[i];
    return Object.assign(o, ex || {});
  }
  //              hip           hipR       chest          chR         head          fn       ff       hn        hf
  const POSES = {
    sit: mk([-2.6, -5.2, 5.6, 5.2, 2.2, -10.8, 4.4, 5.6, 3.6, -18.8, 4.2, 0, 5.6, 0, 1, 0, -1, 0], { spine: 0.3, tail: 'wrap' }),
    stand: mk([-5, -10, 4.8, 4.8, 4, -10.4, 4.9, 5, 9.5, -17.5, 5.5, 0, 3.5, 0, -5.5, 0, -7.6, 0]),
    crouch: mk([-5, -6.8, 5, 4.4, 4, -6.4, 4.9, 4.6, 9.2, -11.8, 6.2, 0, 4.2, 0, -5, 0, -7.4, 0], { ear: 0.1, dil: 0.7 }),
    air: mk([-7.2, -10.4, 4.8, 4.2, 5, -11, 4.7, 4.5, 10.6, -15.8, 12, -7, 10.8, -6, -13.5, -7, -12.4, -6], { tail: 'air', dil: 0.6 }),
    reach: mk([-6.5, -11, 4.8, 4.3, 4.5, -10.2, 4.8, 4.6, 10, -14.6, 8.8, 0.4, 7.6, 0, -10, -6, -11.2, -5], { tail: 'air', dil: 0.5 }),
    land: mk([-5, -6.4, 5.2, 4.2, 4, -5.8, 5, 4.4, 9.2, -10.6, 6.4, 0, 4.4, 0, -5, 0, -7.4, 0], { ear: 0.35 }),
    loaf: mk([-4.2, -4.6, 5.6, 4.6, 3, -5, 4.6, 4.8, 7.4, -11.6, 6.8, 0, 5.6, 0, -1, 0, -3, 0], { spine: 0.2, tail: 'wrap', eye: 0.8 }),
    sleep: mk([-3.4, -4.4, 5.8, 4.4, 2.8, -4.4, 4.6, 4.4, 6.4, -6.4, 7.4, 0, 6.4, 0, -1, 0, -3, 0], { spine: 0.1, tilt: 0.5, eye: 0, ear: 0.25, tail: 'curl' }),
    stretch: mk([-5, -11.6, 4.8, 4.6, 4.5, -5.2, 4.7, 4.4, 10.2, -9.2, 12.4, 0, 10.4, 0, -5, 0, -7.4, 0], { ear: 0.45, eye: 0.3, tail: 'up', mouth: 1 }),
    groom: mk([-2.6, -5.2, 5.6, 5.2, 2.2, -10.8, 4.4, 5.6, 4.6, -17.8, 7.2, -15.6, 5.6, 0, 1, 0, -1, 0], { spine: 0.3, tilt: 0.45, eye: 0.3, tail: 'wrap' }),
    dangle: mk([-0.6, -6.6, 4.2, 5, 0.4, -13.8, 4.4, 4.6, 2.2, -21.8, 2, -3.4, 3.2, -4.4, -0.6, 4, 1, 3.4], { ear: 0.6, dil: 0.9, tail: 'hang' }),
    turn: mk([-3.2, -9.6, 4.6, 4.6, 2.8, -10.2, 4.6, 5, 5.6, -17.4, 3.8, 0, 2.2, 0, -3.6, 0, -5.6, 0], { face: 0.75 }),
    shake: mk([-5, -10.2, 4.8, 4.8, 4, -10.6, 4.9, 5, 9.5, -17.3, 5.5, 0, 3.5, 0, -5.5, 0, -7.6, 0], { ear: 0.5, eye: 0.2 }),
  };
  const DANGLE_PIVOT = [-1.4, -18.2];

  const GAITS = {
    walk: { off: [0.25, 0.75, 0, 0.5], duty: 0.62, stride: 6.5, lift: 2.0, bob: 0.45 },
    trot: { off: [0.5, 0, 0, 0.5], duty: 0.5, stride: 9, lift: 2.6, bob: 0.7 },
    gallop: { off: [0.42, 0.5, 0, 0.08], duty: 0.36, stride: 14, lift: 3.2, bob: 1.3 },
  };
  function gaitFeet(kind, phase, out) {
    const g = GAITS[kind];
    for (let l = 0; l < 4; l++) {
      const p = (phase + g.off[l]) % 1;
      let dx, dy;
      if (p < g.duty) { const s = p / g.duty; dx = g.stride * (0.5 - s); dy = 0; }
      else { const s = ease((p - g.duty) / (1 - g.duty)); dx = g.stride * (-0.5 + s); dy = -g.lift * Math.sin(Math.PI * s); }
      out[l * 2] = dx; out[l * 2 + 1] = dy;
    }
    return g;
  }

  const TN = 9, TSEG = 1.5;
  function tailAnchor(p) { return [p.hipX - p.hipRX * 0.88 * Math.cos(p.rot), p.hipY - p.hipRY * 0.3 - p.hipRX * 0.88 * Math.sin(p.rot)]; }
  function tailRest(mode, p, t, out, swish) {
    const [ax, ay] = tailAnchor(p);
    let x = ax, y = ay; out[0] = x; out[1] = y;
    for (let i = 1; i < TN; i++) {
      const k = i / (TN - 1); let a;
      switch (mode) {
        case 'up': a = i < 6 ? -Math.PI / 2 - 0.36 + i * 0.03 : -Math.PI / 2 - 0.15 + (i - 5) * 0.55; a += Math.sin(t * 2.2 - i * 0.6) * 0.06 * k; break;
        case 'air': a = Math.PI - 0.15 + k * 0.2; break;
        case 'hang': a = Math.PI / 2 + 0.1; break;
        case 'wrap': a = [2.5, 2.0, 1.4, 0.7, 0.2, 0.05, 0, -0.08][i - 1] + (i > 5 ? Math.sin(t * 1.1) * 0.12 : 0); break;
        case 'curl': a = [2.4, 1.8, 1.1, 0.45, 0.05, -0.3, -0.6, -0.95][i - 1]; break;
        default: a = Math.PI - 0.95 + k * 1.5 + Math.sin(t * 1.4 - i * 0.55) * 0.09 * k;
      }
      if (swish) a += Math.sin(t * 5.5 - i * 0.75) * swish * k * 0.9 - swish * 0.3 * k;
      a += p.rot;
      x += Math.cos(a) * TSEG; y += Math.sin(a) * TSEG;
      out[i * 2] = x; out[i * 2 + 1] = y;
    }
  }

  function copyPose(src, dst) { for (let i = 0; i < NUM; i++) dst[KEYS[i]] = src[KEYS[i]]; dst.tail = src.tail; return dst; }
  function rotatePose(p, ang, px, py) {
    if (!ang) return p;
    const c = Math.cos(ang), s = Math.sin(ang);
    const r = (kx, ky) => { const x = p[kx] - px, y = p[ky] - py; p[kx] = px + x * c - y * s; p[ky] = py + x * s + y * c; };
    r('hipX', 'hipY'); r('chX', 'chY'); r('hdX', 'hdY'); r('fnX', 'fnY'); r('ffX', 'ffY'); r('hnX', 'hnY'); r('hfX', 'hfY');
    p.rot += ang; p.tilt += ang * 0.6;
    return p;
  }

  /* ------------------------------------------------------- Pixel renderer */
  const FAR = 1, FUR = 2, HEAD = 3, INNER = 4, EYE = 5, PUP = 6, NOSE = 7, LID = 8, MOUTH = 9, NEAR = 10, HAUNCH = 11;
  const W = 84, H = 78, OX = 42, OY = 56;
  const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const COL = {
    fur: rgb('#14161C'), shade: rgb('#202430'), far: rgb('#262B37'), sheen: rgb('#333A47'), hi: rgb('#9CA6B4'),
    out: rgb('#59626F'), inner: rgb('#4A3F4A'), eye: rgb('#C9D2DC'), pup: rgb('#05060A'), nose: rgb('#A88E96'),
    lid: rgb('#7D8693'), mouth: rgb('#5B3B45'), glint: rgb('#FFFFFF'), edge: rgb('#2B313D'),
  };

  function PixelCat() {
    const buf = new Uint8Array(W * H);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const cx = cv.getContext('2d');
    const img = cx.createImageData(W, H);
    const bounds = { x0: 0, y0: 0, x1: 0, y1: 0 };
    let only = 0;

    function px(x, y, id) {
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      const i = y * W + x;
      if (only && buf[i] !== only) return;
      buf[i] = id;
    }
    function ell(cx_, cy_, rx, ry, a, id) {
      const c = Math.cos(a), s = Math.sin(a), R = Math.max(rx, ry) + 1, X = OX + cx_, Y = OY + cy_;
      for (let y = Math.floor(Y - R); y <= Math.ceil(Y + R); y++)
        for (let x = Math.floor(X - R); x <= Math.ceil(X + R); x++) {
          const dx = x + 0.5 - X, dy = y + 0.5 - Y, u = (dx * c + dy * s) / rx, v = (dy * c - dx * s) / ry;
          if (u * u + v * v <= 1) px(x, y, id);
        }
    }
    function cap(ax, ay, bx, by, ra, rb, id) {
      const X1 = OX + ax, Y1 = OY + ay, X2 = OX + bx, Y2 = OY + by, R = Math.max(ra, rb) + 1;
      const vx = X2 - X1, vy = Y2 - Y1, L = vx * vx + vy * vy || 1e-6;
      for (let y = Math.floor(Math.min(Y1, Y2) - R); y <= Math.ceil(Math.max(Y1, Y2) + R); y++)
        for (let x = Math.floor(Math.min(X1, X2) - R); x <= Math.ceil(Math.max(X1, X2) + R); x++) {
          const qx = x + 0.5, qy = y + 0.5, t = clamp(((qx - X1) * vx + (qy - Y1) * vy) / L, 0, 1);
          const dx = qx - X1 - vx * t, dy = qy - Y1 - vy * t, r = ra + (rb - ra) * t;
          if (dx * dx + dy * dy <= r * r) px(x, y, id);
        }
    }
    function tri(a, b, c, id) {
      const X = [a[0] + OX, b[0] + OX, c[0] + OX], Y = [a[1] + OY, b[1] + OY, c[1] + OY];
      const e = (x1, y1, x2, y2, x, y) => (x2 - x1) * (y - y1) - (y2 - y1) * (x - x1);
      for (let y = Math.floor(Math.min(...Y)); y <= Math.ceil(Math.max(...Y)); y++)
        for (let x = Math.floor(Math.min(...X)); x <= Math.ceil(Math.max(...X)); x++) {
          const qx = x + 0.5, qy = y + 0.5;
          const w0 = e(X[0], Y[0], X[1], Y[1], qx, qy), w1 = e(X[1], Y[1], X[2], Y[2], qx, qy), w2 = e(X[2], Y[2], X[0], Y[0], qx, qy);
          if ((w0 >= 0 && w1 >= 0 && w2 >= 0) || (w0 <= 0 && w1 <= 0 && w2 <= 0)) px(x, y, id);
        }
    }
    function leg(bx, by, fx, fy, L1, L2, r1, r2, id, pawUp) {
      let dx = fx - bx, dy = fy - by, d = Math.hypot(dx, dy) || 1e-3;
      const max = L1 + L2 - 0.05;
      if (d > max) { fx = bx + dx / d * max; fy = by + dy / d * max; dx = fx - bx; dy = fy - by; d = max; }
      const a = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
      const j = Math.atan2(dy, dx) + a;
      const jx = bx + Math.cos(j) * L1, jy = by + Math.sin(j) * L1;
      const rm = (r1 + r2) / 2;
      cap(bx, by, jx, jy, r1, rm, id);
      cap(jx, jy, fx, fy, rm, r2, id);
      ell(fx + 0.55, fy + (pawUp ? -0.2 : 0), 1.55, 0.95, 0, id);
    }

    // Head: features placed on a sphere so turning toward the viewer is continuous.
    function headShape(p) {
      const hx = p.hdX, hy = p.hdY, th = (1 - p.face) * Math.PI / 2, tl = p.tilt, sn = Math.sin(th);
      const c = Math.cos(tl), s = Math.sin(tl);
      const R = (dx, dy) => [hx + dx * c - dy * s, hy + dx * s + dy * c];
      const f = p.face;
      // ears: near (camera side) and far, lerped between profile and front view
      const side = { n: [[0.2, -4.0], [3.8, -2.3], [2.6, -8.4]], f: [[-3.4, -2.8], [-0.2, -4.2], [-2.4, -8.2]] };
      const front = { n: [[1.0, -4.2], [4.8, -2.0], [4.1, -8.6]], f: [[-4.8, -2.0], [-1.0, -4.2], [-4.1, -8.6]] };
      const earPts = (which, flat, outward) => {
        const pts = side[which].map((v, i) => [lerp(v[0], front[which][i][0], f), lerp(v[1], front[which][i][1], f)]);
        const mx = (pts[0][0] + pts[1][0]) / 2, my = (pts[0][1] + pts[1][1]) / 2;
        const ang = lerp(-1.05 * flat, outward * 0.95 * flat, f), k = 1 - 0.3 * flat;
        const tx = pts[2][0] - mx, ty = pts[2][1] - my, ca = Math.cos(ang), sa = Math.sin(ang);
        pts[2] = [mx + (tx * ca - ty * sa) * k, my + (tx * sa + ty * ca) * k];
        return pts.map((v) => R(v[0], v[1]));
      };
      const nearE = earPts('n', clamp(p.ear + p.earTw, 0, 1), 1), farE = earPts('f', p.ear, -1);
      tri(farE[0], farE[1], farE[2], HEAD);
      tri(nearE[0], nearE[1], nearE[2], HEAD);
      const [sx, sy] = R(0, 0);
      ell(sx, sy, 5.1 + 0.25 * f, 4.7, tl, HEAD);
      const m = R(2.9 * sn, 1.6);
      ell(m[0], m[1], lerp(2.4, 1.9, sn), 1.45, tl, HEAD);
      // inner ears
      const inner = (e) => {
        const cxm = (e[0][0] + e[1][0] + e[2][0]) / 3, cym = (e[0][1] + e[1][1] + e[2][1]) / 3;
        const sh = (v) => [cxm + (v[0] - cxm) * 0.5, cym + (v[1] - cym) * 0.5 + 0.4];
        only = HEAD; tri(sh(e[0]), sh(e[1]), sh(e[2]), INNER); only = 0;
      };
      inner(nearE); if (f > 0.45) inner(farE);
      return { R, th, sn };
    }
    function features(p, h) {
      const { R, th, sn } = h, eyeOpen = p.eye;
      const eyes = [];
      for (const side of [-1, 1]) {
        const az = th + side * 0.62;
        if (Math.cos(az) < 0.12) continue;
        const [ex, ey] = R(3.2 * Math.sin(az), -0.4);
        eyes.push([Math.floor(OX + ex - 0.5), Math.floor(OY + ey - 0.5), side]);
      }
      for (const [x, y, side] of eyes) {
        if (eyeOpen < 0.25) { px(x, y + 1, LID); px(x + 1, y + 1, LID); continue; }
        const rows = eyeOpen < 0.62 ? [1] : [0, 1];
        let pc;
        if (p.face > 0.55) pc = p.gaze > 0.35 ? 1 : p.gaze < -0.35 ? 0 : (side < 0 ? 1 : 0);
        else pc = p.gaze >= -0.2 ? 1 : 0;
        for (const r of rows) for (let k = 0; k < 2; k++) {
          const dil = p.dil > 0.6;
          px(x + k, y + r, dil || k === pc ? PUP : EYE);
        }
        if (p.dil > 0.6 && eyeOpen >= 0.62) px(x + (pc ? 0 : 1), y, EYE); // catch-light in a wide pupil
      }
      const [nx, ny] = R(lerp(0, 4.7, sn), lerp(1.1, 0.7, sn));
      const nX = Math.floor(OX + nx - 0.5), nY = Math.floor(OY + ny - 0.5);
      px(nX, nY, NOSE); if (p.face > 0.55) px(nX + 1, nY, NOSE);
      if (p.mouth > 0.3) {
        const [mx, my] = R(lerp(0, 3.4, sn), 2.8);
        const mX = Math.floor(OX + mx - 0.5), mY = Math.floor(OY + my - 0.5);
        px(mX, mY, MOUTH); px(mX + (p.face > 0.55 ? 1 : -1), mY, MOUTH);
        if (p.mouth > 0.7) { px(mX, mY + 1, MOUTH); px(mX + (p.face > 0.55 ? 1 : -1), mY + 1, MOUTH); }
      }
      return [nX, nY];
    }

    function draw(p, tail) {
      buf.fill(0);
      const wrap = p.tail === 'wrap' || p.tail === 'curl';
      const drawTail = () => { for (let i = 0; i < TN - 1; i++) cap(tail[i * 2], tail[i * 2 + 1], tail[i * 2 + 2], tail[i * 2 + 3], lerp(1.25, 0.8, i / (TN - 2)), lerp(1.25, 0.8, (i + 1) / (TN - 2)), FUR); };
      if (!wrap) drawTail();
      const cr = Math.cos(p.rot), sr = Math.sin(p.rot);
      const off = (x, y, ox, oy) => [x + ox * cr - oy * sr, y + ox * sr + oy * cr];
      const [fsx, fsy] = off(p.chX, p.chY, p.chRX * 0.25, p.chRY * 0.45);
      const [hsx, hsy] = off(p.hipX, p.hipY, p.hipRX * 0.1, p.hipRY * 0.35);
      leg(fsx - 0.9, fsy, p.ffX, p.ffY - 1, 4.4, 4.6, 1.35, 1.05, FAR);
      leg(hsx - 0.9, hsy, p.hfX, p.hfY - 1, 4.8, 5.0, 2.1, 1.05, FAR);
      const sa = Math.atan2(p.chY - p.hipY, p.chX - p.hipX);
      const neutral = Math.atan2(-0.6, 11);
      ell(p.hipX, p.hipY, p.hipRX, p.hipRY, p.rot * (1 - p.spine) + (sa - neutral) * p.spine * 0.55, p.spine < 0.5 ? HAUNCH : FUR);
      ell(p.chX, p.chY, p.chRX, p.chRY, p.rot * (1 - p.spine) + (sa - neutral) * p.spine * 0.8, FUR);
      const br = Math.min(p.hipRY, p.chRY) * 0.86;
      cap(p.hipX, p.hipY, p.chX, p.chY, br, br, FUR);
      const [nkx, nky] = off(p.chX, p.chY, p.chRX * 0.3, -p.chRY * 0.42);
      cap(nkx, nky, p.hdX, p.hdY + 0.6, 2.9, 2.5, FUR);
      const h = headShape(p);
      leg(fsx, fsy, p.fnX, p.fnY - 1, 4.4, 4.6, 1.5, 1.15, NEAR, p.fnY < -3);
      if (p.spine >= 0.5) leg(hsx, hsy, p.hnX, p.hnY - 1, 4.8, 5.0, 2.35, 1.15, NEAR);
      else { only = 0; leg(hsx, hsy, p.hnX, p.hnY - 1, 4.8, 5.0, 2.35, 1.15, HAUNCH); }
      if (wrap) drawTail();
      return features(p, h);
    }

    function paint(p, tail, light) {
      const nose = draw(p, tail);
      const d = img.data;
      let x0 = W, y0 = H, x1 = -1, y1 = -1;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x, id = buf[i]; let c = null;
        if (id) {
          const up = y > 0 ? buf[i - W] : 0, dn = y < H - 1 ? buf[i + W] : 0;
          switch (id) {
            case FUR: c = !dn ? COL.shade : !up ? COL.sheen : COL.fur; break;
            case NEAR: case HAUNCH: {
              const body = (v) => v === FUR || v === HEAD || v === FAR;
              const l = x > 0 ? buf[i - 1] : 0, r = x < W - 1 ? buf[i + 1] : 0;
              const contour = id === NEAR ? (body(l) || body(r) || body(up)) : (body(r) || body(up));
              c = contour ? COL.edge : !dn ? COL.shade : !up ? COL.sheen : COL.fur; break;
            }
            case HEAD: c = !up ? COL.hi : !dn ? COL.shade : COL.fur; break;
            case FAR: c = COL.far; break;
            case INNER: c = COL.inner; break;
            case EYE: c = COL.eye; break;
            case PUP: c = COL.pup; break;
            case NOSE: c = COL.nose; break;
            case LID: c = COL.lid; break;
            case MOUTH: c = COL.mouth; break;
          }
        } else if ((x > 0 && buf[i - 1]) || (x < W - 1 && buf[i + 1]) || (y > 0 && buf[i - W]) || (y < H - 1 && buf[i + W])) c = COL.out;
        const o = i * 4;
        if (c) {
          d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        } else d[o + 3] = 0;
      }
      // whiskers sit outside the silhouette
      const wc = light ? COL.out : COL.hi;
      const wsk = (x, y, a) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const o = (y * W + x) * 4; if (d[o + 3]) return; d[o] = wc[0]; d[o + 1] = wc[1]; d[o + 2] = wc[2]; d[o + 3] = a; };
      const [nX, nY] = nose;
      if (p.face < 0.55) { wsk(nX + 2, nY + 1, 110); wsk(nX + 3, nY + 1, 60); wsk(nX + 2, nY + 2, 70); }
      else { for (const sgn of [-1, 1]) { const bx = sgn < 0 ? nX - 3 : nX + 4; wsk(bx, nY + 1, 110); wsk(bx + sgn, nY + 1, 80); wsk(bx + sgn * 2, nY, 55); wsk(bx + sgn, nY + 3, 70); } }
      cx.putImageData(img, 0, 0);
      bounds.x0 = x0; bounds.y0 = y0; bounds.x1 = x1; bounds.y1 = y1;
      return cv;
    }
    return { paint, bounds, W, H, OX, OY };
  }

  /* -------------------------------------------------------------- Glyphs */
  const GLYPH = {
    z: ['###', '..#', '.#.', '#..', '###'],
    purr: ['.#...', '#.#.#', '...#.'],
    bang: ['#', '#', '#', '.', '#'],
    heart: ['.#.#.', '#####', '.###.', '..#..'],
    q: ['##.', '..#', '.#.', '...', '.#.'],
  };

  /* --------------------------------------------------------------- Brain */
  function create(opts) {
    const { phone, layer, hit, getCtx } = opts;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const g = layer.getContext('2d');
    const pix = PixelCat();
    let renderer = null; // optional external renderer (3D); when set, the pixel canvas is cleared
    let Pc = 2, dpr = 1, PW = 0, PH = 0;
    const S = {
      x: 0, y: 0, vx: 0, vy: 0, dir: 1, mode: 'ground', surf: 'perch', t: 0,
      gait: 0, gaitKind: 'walk', turnT: 0, turnTo: 1, crouchT: 0, landT: 0, landHard: 0, jump: null,
      exiting: 0, behav: 'sit', still: 0, idle: 0, sleepT: 0,
      blinkT: 2, blink: 0, earT: 3, earTw: 0, lookT: 2, look: null, lookUntil: 0, glance: null, glanceUntil: 0,
      groomT: rnd(18, 28), groom: 0, purr: 0, startle: 0, happy: 0, sad: 0, stretch: 0, shake: 0, yawn: 0, wake: 0,
      pace: { dir: 1, pause: 0 }, circle: 0, zoom: null, carried: null, theta: 0, thv: 0, fade: 1,
      taps: [], lastActive: 0, settled: false, pose: copyPose(POSES.sit, {}), tgt: copyPose(POSES.sit, {}),
    };
    const tailW = new Float32Array(TN * 2), tailO = new Float32Array(TN * 2), tailRestL = new Float32Array(TN * 2), tailL = new Float32Array(TN * 2);
    let tailInit = false;
    const parts = [];
    const feet = new Float32Array(8);
    let surfs = {}, ctx = {}, lastT = performance.now(), started = false;

    /* ---- geometry from the UI ---- */
    const ids = new WeakMap(); let nextId = 1;
    const idOf = (el) => { let v = ids.get(el); if (!v) { v = 'l' + nextId++; ids.set(el, v); } return v; };
    const rel = (r, pr) => ({ l: r.left - pr.left, r: r.right - pr.left, t: r.top - pr.top, b: r.bottom - pr.top, w: r.width, h: r.height });
    function readSurfaces() {
      const pr = phone.getBoundingClientRect();
      const out = {};
      const add = (id, x1, x2, y, kind, el) => { if (x2 - x1 > 30) out[id] = { id, x1, x2, y, kind, el }; };
      const q = (s) => phone.querySelector(s);
      const header = q('[data-cat-perch]'), dock = q('[data-cat-dock]'), nav = q('[data-cat-tabs]'), scroll = q('[data-cat-scroll]');
      const visible = (el) => el && el.getClientRects().length && !el.closest('[hidden]');
      if (visible(header)) {
        const r = rel(header.getBoundingClientRect(), pr), stop = q('[data-cat-perch-end]');
        const end = stop ? rel(stop.getBoundingClientRect(), pr).l - 8 : r.r - 12;
        add('perch', r.l + 8, end, r.b, 'bar', header);
      }
      if (visible(dock)) { const r = rel(dock.getBoundingClientRect(), pr); add('dock', r.l + 6, r.r - 6, r.t, 'bar', dock); }
      if (visible(nav)) { const r = rel(nav.getBoundingClientRect(), pr); add('tabs', r.l + 6, r.r - 6, r.t, 'bar', nav); }
      if (visible(scroll)) {
        const sr = rel(scroll.getBoundingClientRect(), pr);
        const catH = 30 * Pc;
        for (const el of phone.querySelectorAll('[data-cat-ledge]')) {
          if (!visible(el)) continue;
          const r = rel(el.getBoundingClientRect(), pr);
          if (r.w < 60 || r.t < sr.t + catH * 0.55 || r.t > sr.b - 8) continue;
          if (el.closest('[data-cat-scroll]') !== scroll && !el.matches('[data-cat-ledge-out]')) continue;
          add(idOf(el), r.l + 6, r.r - 6, r.t, 'box', el);
        }
      }
      out.floor = { id: 'floor', x1: -1e5, x2: 1e5, y: PH - 1, kind: 'floor' };
      return out;
    }

    /* ---- planner: which hop next ---- */
    const UP = () => 110 * Pc, DOWN = () => 100 * Pc, GAP = () => 60 * Pc;
    function hop(u, v) {
      const dy = v.y - u.y;
      if (dy < -UP()) return null;
      const vc = (v.x1 + v.x2) / 2;
      let tx, lx, cost = 30 + Math.abs(dy) * 0.3;
      const ox1 = Math.max(u.x1, v.x1), ox2 = Math.min(u.x2, v.x2);
      if (ox2 - ox1 > 24) {
        if (dy < 0) {                       // up: come from beside a box, or straight into a bar
          if (v.kind === 'box') {
            const room = 22 * Pc;
            const left = u.x1 < v.x1 - room, right = u.x2 > v.x2 + room;
            if (!left && !right) return null;
            const useLeft = left && (!right || Math.abs(S.x - v.x1) < Math.abs(S.x - v.x2));
            tx = useLeft ? v.x1 - 12 * Pc : v.x2 + 12 * Pc; lx = useLeft ? v.x1 + 10 * Pc : v.x2 - 10 * Pc;
          } else { tx = clamp(S.x, ox1 + 8, ox2 - 8); lx = tx; }
        } else {                            // down: step off a box edge, or drop from a bar
          if (u.kind === 'box') {
            const toLeft = vc < (u.x1 + u.x2) / 2;
            tx = toLeft ? u.x1 + 2 * Pc : u.x2 - 2 * Pc;
            lx = clamp(tx + (toLeft ? -1 : 1) * 14 * Pc, v.x1 + 8 * Pc, v.x2 - 8 * Pc);
          } else {                          // from a bar: leap diagonally from about where the cat is
            const from = S.surf === u.id ? S.x : vc, reach = 64 * Pc;
            tx = clamp(from, u.x1 + 4 * Pc, u.x2 - 4 * Pc);
            lx = clamp(tx, v.x1 + 10 * Pc, v.x2 - 10 * Pc);
            if (Math.abs(lx - tx) > reach) tx = lx - Math.sign(lx - tx) * reach;
          }
          if (dy > DOWN()) cost += 400 + (dy - DOWN()) * 2; // only when nothing nearer
        }
      } else {
        const gap = v.x1 > u.x2 ? v.x1 - u.x2 : u.x1 - v.x2;
        if (gap > GAP()) return null;
        const right = v.x1 > u.x2;
        tx = right ? u.x2 - 3 * Pc : u.x1 + 3 * Pc;
        lx = right ? v.x1 + 9 * Pc : v.x2 - 9 * Pc;
        if (dy > DOWN()) return null;
        cost += gap;
      }
      return { to: v.id, tx, lx, cost: cost + Math.abs(lx - tx) * 0.4 };
    }
    function plan(fromId, goalId) {
      const nodes = Object.values(surfs).filter((s) => s.kind !== 'floor');
      const dist = { [fromId]: 0 }, prev = {}, done = new Set();
      for (;;) {
        let u = null;
        for (const n of nodes) if (!done.has(n.id) && dist[n.id] !== undefined && (!u || dist[n.id] < dist[u.id])) u = n;
        if (!u || u.id === goalId) break;
        done.add(u.id);
        for (const v of nodes) {
          if (done.has(v.id) || v.id === u.id) continue;
          const h = hop(u, v); if (!h) continue;
          const walk = u.id === fromId ? Math.abs(h.tx - S.x) * 0.5 : 20;
          const nd = dist[u.id] + h.cost + walk;
          if (dist[v.id] === undefined || nd < dist[v.id]) { dist[v.id] = nd; prev[v.id] = { u: u.id, h }; }
        }
      }
      if (!prev[goalId]) return null;
      let id = goalId, st = prev[id];
      while (st.u !== fromId) { id = st.u; st = prev[id]; }
      return st.h;
    }

    /* ---- goals from app state ---- */
    function goal() {
      const c = ctx;
      const at = (id, x, behav, extra) => surfs[id] ? Object.assign({ s: id, x: clamp(x, surfs[id].x1 + 14 * Pc, surfs[id].x2 - 14 * Pc), behav }, extra) : null;
      if (S.zoom) return at(S.zoom.s, S.zoom.legs % 2 ? surfs[S.zoom.s].x1 : surfs[S.zoom.s].x2, 'zoom');
      if (c.tab && c.tab !== 'chat') return at('perch', c.homeX, 'home');
      if (!surfs.dock) return at('perch', c.homeX, 'home');
      if (c.offline) return at('dock', surfs.dock.x1 + 30 * Pc, 'sleep');
      if (c.working && !c.streaming) return at('dock', (surfs.dock.x1 + surfs.dock.x2) / 2, 'pace');
      if (c.streaming) return at('dock', S.surf === 'dock' ? S.x : PW * 0.4, 'watch');
      if (c.typing) return at('dock', c.caretX - 8 * Pc, 'follow');
      if (c.approval) return at('dock', c.approveX, 'approval');
      if (performance.now() - (c.lastEventAt || 0) < 6000 && S.surf === 'dock') return at('dock', S.x, 'sit');
      return at('perch', c.homeX, 'home') || at('dock', PW / 2, 'sit');
    }

    /* ---- events from the app ---- */
    function activity() { S.lastActive = performance.now(); S.idle = 0; if (S.behav === 'sleepy' || S.sleepT > 0) wake(); }
    function wake() { if (S.sleepT > 0 || S.behav === 'sleepy') { S.sleepT = 0; S.behav = 'sit'; S.stretch = 1.1; S.yawn = 0.9; } }
    function emit(name, data) {
      const now = performance.now();
      switch (name) {
        case 'activity': activity(); break;
        case 'sent': activity(); glanceAt(data, 1.4); break;
        case 'reply': S.earTw = 0.9; break;
        case 'stopped': activity(); startle(); break;
        case 'approved': activity(); S.happy = 1.6; hopInPlace(5.5 * Pc * 40); spawn('heart', 1); break;
        case 'declined': activity(); S.sad = 1.2; break;
        case 'online': activity(); break;
        case 'offline': break;
        case 'tap': activity(); if (data && !overCat(data.x, data.y)) glanceAt(data, 1.2); break;
        case 'hover': if (data) { S.look = data; S.lookUntil = now + 900; } break;
      }
    }
    function glanceAt(p, s) { if (p) { S.glance = { x: p.x, y: p.y }; S.glanceUntil = performance.now() + s * 1000; } }
    function startle() {
      if (S.mode !== 'ground') return;
      S.startle = 0.9; spawn('bang', 1); hopInPlace(260 * Pc / 2);
      S.groom = 1.8; S.groomT = rnd(18, 28);
    }
    function hopInPlace(v) {
      if (S.mode !== 'ground' || reduce.matches) return;
      S.mode = 'air'; S.vy = -v; S.vx = 0; S.jump = { to: S.surf, lx: S.x, small: true };
    }
    function overCat(x, y) { const b = hitRect(); return b && x >= b.l && x <= b.r && y >= b.t && y <= b.b; }

    /* ---- particles ---- */
    function spawn(type, n) {
      if (reduce.matches) return;
      const hx = S.x + S.dir * (S.pose.hdX) * Pc, hy = S.y + S.pose.hdY * Pc;
      for (let i = 0; i < n; i++) {
        if (type === 'dust') parts.push({ type, x: S.x + rnd(-8, 8) * Pc, y: S.y - Pc, vx: (Math.random() < 0.5 ? -1 : 1) * rnd(20, 60) * Pc / 2, vy: -rnd(5, 25), t: 0, life: rnd(0.35, 0.6) });
        else parts.push({ type, x: hx + S.dir * rnd(1, 4) * Pc, y: hy - rnd(9, 11) * Pc, vx: S.dir * rnd(4, 10), vy: -rnd(14, 22), t: 0, life: type === 'z' ? 2.2 : type === 'bang' ? 0.7 : 1.3 });
      }
    }

    /* ---- locomotion ---- */
    const ACC = () => 520 * Pc / 2;
    function speedFor(dist) { const k = Pc / 2; return S.zoom ? 330 * k : dist > 150 * k ? 175 * k : 74 * k; }
    function beginTurn(to) { S.mode = 'turn'; S.turnT = 0.2; S.turnTo = to; S.vx = 0; }
    function walkTo(tx, dt) {
      const dx = tx - S.x, want = Math.sign(dx) || S.dir;
      if (Math.abs(dx) < 1.2 && Math.abs(S.vx) < 25 * Pc / 2) { S.vx = 0; return true; }
      if (want !== S.dir && Math.abs(S.vx) < 30) { beginTurn(want); return false; }
      const maxV = speedFor(Math.abs(dx)), a = ACC();
      const stopD = (S.vx * S.vx) / (2 * a * 1.3);
      const cur = Math.abs(S.vx);
      let nv = Math.abs(dx) <= stopD + 0.5 ? Math.max(cur - a * 1.3 * dt, 16 * Pc / 2) : Math.min(maxV, cur + a * dt);
      if (cur > maxV) nv = Math.max(maxV, cur - a * 1.3 * dt);
      S.vx = nv * want;
      const nx = S.x + S.vx * dt;
      if (Math.sign(tx - nx) !== want) { S.x = tx; S.vx = 0; return true; }
      S.x = nx; return false;
    }
    function startJump(h) {
      const to = surfs[h.to]; if (!to) return;
      const dir = Math.sign(h.lx - S.x);
      if (dir && dir !== S.dir && Math.abs(h.lx - S.x) > 6) { beginTurn(dir); return; }
      S.mode = 'crouch'; S.crouchT = 0.17 + clamp(Math.abs(to.y - S.y) / (900 * Pc / 2), 0, 0.16); S.crouch0 = S.crouchT;
      S.jump = { to: h.to, lx: h.lx, from: S.surf };
      S.vx = 0;
    }
    function launch() {
      const to = surfs[S.jump.to];
      if (!to) { S.mode = 'ground'; return; }
      const G = 2500 * Pc / 2, x0 = S.x, y0 = S.y, x1 = S.jump.lx, y1 = to.y;
      const apex = Math.min(y0, y1) - (14 + 0.12 * Math.abs(x1 - x0) / Pc) * Pc;
      const vy0 = -Math.sqrt(2 * G * (y0 - apex));
      const T = -vy0 / G + Math.sqrt(2 * Math.max(1, y1 - apex) / G);
      S.vy = vy0; S.vx = (x1 - x0) / T; S.mode = 'air'; S.airT = 0; S.jump.T = T;
      if (S.vx) S.dir = Math.sign(S.vx);
      if (reduce.matches) { S.x = x1; S.y = y1; S.surf = to.id; S.mode = 'ground'; S.vx = S.vy = 0; }
    }
    function startFall() { S.mode = 'air'; S.jump = null; S.vx *= 0.6; S.vy = Math.max(S.vy, 0); }
    function landOn(s) {
      const impact = S.vy;
      S.y = s.y; S.surf = s.id; S.vy = 0; S.mode = 'land';
      S.landHard = clamp(impact / (1500 * Pc / 2), 0, 1);
      S.landT = 0.11 + S.landHard * 0.25;
      S.vx *= 0.25;
      if (impact > 700 * Pc / 2) spawn('dust', 3 + Math.round(S.landHard * 4));
      if (S.landHard > 0.65) S.shake = 0.55;
      S.jump = null;
      if (opts.onLand) opts.onLand(S.landHard);
    }

    /* ---- one frame ---- */
    function step(dt) {
      ctx = getCtx() || {};
      surfs = readSurfaces();
      S.t += dt;
      const now = performance.now();
      if (!started) {
        const p = surfs.perch || surfs.dock || surfs.floor;
        S.x = ctx.homeX ?? (p.x1 + 40); S.y = p.y; S.surf = p.id; started = true;
      }

      // timers
      for (const k of ['purr', 'startle', 'happy', 'sad', 'stretch', 'shake', 'yawn', 'groom']) if (S[k] > 0) S[k] = Math.max(0, S[k] - dt);
      S.earTw = Math.max(0, S.earTw - dt * 3);

      switch (S.mode) {
        case 'carried': carriedStep(dt); break;
        case 'crouch':
          S.crouchT -= dt; if (S.crouchT <= 0) launch(); break;
        case 'air': airStep(dt); break;
        case 'land':
          S.landT -= dt; S.x += S.vx * dt; S.vx *= Math.pow(0.02, dt);
          if (!support()) break;
          if (S.landT <= 0) S.mode = 'ground'; break;
        case 'turn':
          S.turnT -= dt; if (S.turnT <= 0.1 && S.dir !== S.turnTo) S.dir = S.turnTo;
          if (S.turnT <= 0) S.mode = 'ground'; support(); break;
        default: groundStep(dt, now);
      }

      // safety net
      if (S.y > PH + 200 || S.x < -400 || S.x > PW + 400) {
        const p = surfs.perch || surfs.dock || surfs.floor;
        S.x = ctx.homeX ?? p.x1 + 40; S.y = p.y; S.surf = p.id; S.mode = 'ground'; S.vx = S.vy = 0; S.exiting = 0;
      }
      animate(dt, now);
      for (const q of parts) { q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.type === 'dust') q.vx *= Math.pow(0.05, dt); }
      for (let i = parts.length - 1; i >= 0; i--) if (parts[i].t > parts[i].life) parts.splice(i, 1);
    }

    function support() {
      const s = surfs[S.surf];
      if (!s) { startFall(); return false; }
      const dy = s.y - S.y;
      if (dy > 3) { startFall(); return false; }
      S.y = s.y;
      if (!S.exiting && (S.x < s.x1 - 4 || S.x > s.x2 + 4)) {
        if (s.kind === 'bar' || s.kind === 'floor') S.x = clamp(S.x, s.x1, s.x2);
        else { startFall(); return false; }
      }
      return true;
    }

    function groundStep(dt, now) {
      if (!support()) return;
      if (S.exiting) {
        const tx = S.exiting < 0 ? -36 * Pc : PW + 36 * Pc;
        walkTo(tx, dt);
        if ((S.exiting < 0 && S.x <= -26 * Pc) || (S.exiting > 0 && S.x >= PW + 26 * Pc)) {
          const gl = goal(), to = gl && surfs[gl.s];
          if (to) { S.surf = to.id; S.y = to.y; S.x = S.exiting < 0 ? -24 * Pc : PW + 24 * Pc; S.dir = -S.exiting; }
          S.exiting = 0; S.vx = 0;
        }
        return;
      }
      const gl = goal();
      if (!gl) return;
      S.goal = gl;
      if (reduce.matches) return reducedMove(gl, dt);
      if (gl.s !== S.surf) {
        if (S.behav === 'sleepy' || S.sleepT > 0) { wake(); }
        if (S.stretch > 0.3) return;
        const h = plan(S.surf, gl.s);
        if (h) {
          if (Math.abs(S.x - h.tx) > 3) { S.settled = false; walkTo(h.tx, dt); }
          else startJump(h);
        } else {
          const s = surfs[S.surf];
          if (s.kind === 'box') { S.settled = false; walkTo(S.x < (s.x1 + s.x2) / 2 ? s.x1 - 8 : s.x2 + 8, dt); }
          else S.exiting = S.x < PW / 2 ? -1 : 1;
        }
        return;
      }
      // on the goal surface
      let tx = gl.x;
      if (gl.behav === 'pace') {
        const c = gl.x, span = 26 * Pc;
        if (S.pace.pause > 0) { S.pace.pause -= dt; tx = S.x; }
        else {
          tx = c + S.pace.dir * span;
          if (Math.abs(S.x - tx) < 2) { S.pace.dir *= -1; S.pace.pause = rnd(0.4, 1.3); }
        }
      }
      if (gl.behav === 'follow' && Math.abs(gl.x - S.x) < 7 * Pc && S.vx === 0) tx = S.x;
      if (gl.behav === 'zoom' && Math.abs(S.x - gl.x) < 4) { S.zoom.legs--; if (S.zoom.legs <= 0) { S.zoom = null; S.groom = 2.2; } }
      const arrived = walkTo(tx, dt);
      if (S.mode !== 'ground') return;
      if (arrived && S.vx === 0) {
        if (!S.settled) {
          S.settled = true; S.still = 0;
          if (gl.behav === 'sleep' && S.circle === 0) S.circle = 2;
        }
        if (S.circle > 0 && S.mode === 'ground') { S.circle--; beginTurn(-S.dir); return; }
        S.still += dt;
        S.behav = gl.behav;
      } else { S.settled = false; S.behav = gl.behav === 'pace' ? 'pace' : 'move'; }
      // idle progression at home
      if (S.behav === 'home' && arrived) {
        S.idle += dt;
        if (S.idle > 40) S.sleepT += dt;
      } else if (gl.behav !== 'sleep') { S.idle = 0; S.sleepT = 0; }
      if (gl.behav === 'sleep' && arrived) S.sleepT += dt;
    }

    function reducedMove(gl, dt) {
      const s = surfs[gl.s];
      if (S.surf !== gl.s || Math.abs(S.x - gl.x) > 6) {
        S.fade = Math.max(0, S.fade - dt * 6);
        if (S.fade === 0) { S.surf = gl.s; S.x = gl.x; S.y = s.y; }
      } else S.fade = Math.min(1, S.fade + dt * 6);
      S.behav = gl.behav; S.settled = true;
    }

    function airStep(dt) {
      const G = 2500 * Pc / 2, prevY = S.y;
      S.airT = (S.airT || 0) + dt;
      S.vy += G * dt;
      if (S.jump && !S.jump.small) {        // steer gently toward a moving target
        const to = surfs[S.jump.to];
        if (to && S.vy > 0) {
          const tLeft = Math.max(0.05, (to.y - S.y) / Math.max(S.vy, 1));
          const want = (clamp(S.jump.lx, to.x1, to.x2) - S.x) / tLeft;
          S.vx += clamp(want - S.vx, -900, 900) * dt * 4;
        }
      }
      S.x += S.vx * dt; S.y += S.vy * dt;
      const wall = 10 * Pc;                 // the screen edges are walls: bounce off them
      if (S.x < wall) { S.x = wall; S.vx = Math.abs(S.vx) * 0.3; }
      if (S.x > PW - wall) { S.x = PW - wall; S.vx = -Math.abs(S.vx) * 0.3; }
      if (S.y < 8 * Pc) { S.y = 8 * Pc; S.vy = Math.abs(S.vy) * 0.2; }
      if (S.vy > 0) {
        let best = null;
        const from = S.jump && !S.jump.small ? S.jump.from : null;
        for (const s of Object.values(surfs)) {
          if (s.id === from || S.x < s.x1 - 4 || S.x > s.x2 + 4) continue;
          if (prevY <= s.y + 0.5 && S.y >= s.y && (!best || s.y < best.y)) best = s;
        }
        if (best) landOn(best);
      }
    }

    /* ---- picked up by the scruff ---- */
    function pickUp(p) {
      S.mode = 'carried'; S.carried = { x: p.x, y: p.y, vx: 0, vy: 0, px: p.x, py: p.y };
      S.theta = 0; S.thv = 0; S.surf = null; S.exiting = 0; S.zoom = null; S.sleepT = 0; activity();
    }
    function carriedStep(dt) {
      const c = S.carried, ax = (c.vx - (c.lvx || 0)) / Math.max(dt, 1e-3);
      c.lvx = c.vx;
      S.thv += (-28 * Math.sin(S.theta) - 3.2 * S.thv - clamp(ax, -6000, 6000) * 0.0026) * dt;
      S.theta = clamp(S.theta + S.thv * dt, -1.2, 1.2);
      S.x = c.x - DANGLE_PIVOT[0] * Pc * S.dir; S.y = c.y - DANGLE_PIVOT[1] * Pc;
    }
    function drop() {
      const c = S.carried;
      S.mode = 'air'; S.jump = null;
      S.vx = clamp(c.vx, -550, 550); S.vy = clamp(c.vy, -650, 650);
      S.x = c.x; S.y = c.y + 4 * Pc;
      S.carried = null;
    }

    /* ---- pose for this frame ---- */
    const tmp = copyPose(POSES.stand, {});
    function animate(dt, now) {
      const P = S.tgt, k = Pc;
      let base = 'sit', rate = 10, swish = 0, tailMode = null;
      const sleeping = S.sleepT > 0.6;
      switch (S.mode) {
        case 'carried': base = 'dangle'; rate = 16; break;
        case 'crouch': base = 'crouch'; rate = 16; break;
        case 'air': {
          const to = S.jump && surfs[S.jump.to];
          const near = S.vy > 0 && to && (to.y - S.y) / Math.max(S.vy, 1) < 0.14;
          base = S.jump && S.jump.small ? 'crouch' : near || (!S.jump && S.vy > 300) ? 'reach' : 'air';
          rate = 18; break;
        }
        case 'land': base = 'land'; rate = 26; break;
        case 'turn': base = 'turn'; rate = 22; break;
        default:
          if (Math.abs(S.vx) > 1) base = 'stand';
          else if (S.stretch > 0) base = 'stretch';
          else if (S.shake > 0) base = 'shake';
          else if (sleeping) base = 'sleep';
          else if (S.behav === 'pace' || S.behav === 'move') base = 'stand';
          else if (S.behav === 'home' && S.idle > 26) base = 'loaf';
          else if (S.behav === 'sleep') base = S.sleepT > 0.2 ? 'sleep' : 'loaf';
          else if (S.groom > 0 && !ctx.working) base = 'groom';
          else base = 'sit';
      }
      copyPose(POSES[base], P);
      if (base === 'loaf' && S.idle > 34) P.eye = 0.45;

      // gait
      const sp = Math.abs(S.vx) / k;
      if (S.mode === 'ground' && sp > 1) {
        const kind = sp > 230 / 2 ? 'gallop' : sp > 115 / 2 ? 'trot' : 'walk';
        S.gaitKind = kind;
        const gd = gaitFeet(kind, S.gait, feet);
        S.gait = (S.gait + dt * gd.duty * (sp) / gd.stride) % 1;
        P.fnX += feet[0]; P.fnY += feet[1]; P.ffX += feet[2]; P.ffY += feet[3];
        P.hnX += feet[4]; P.hnY += feet[5]; P.hfX += feet[6]; P.hfY += feet[7];
        const bob = gd.bob * (0.5 + 0.5 * Math.cos(S.gait * TAU * 2));
        P.hipY -= bob; P.chY -= bob * 0.8; P.hdY -= bob * 0.5 - Math.sin(S.gait * TAU * 2) * 0.35;
        if (kind === 'gallop') {
          const fl = Math.sin(S.gait * TAU);
          P.hipX -= 1.6 * fl; P.chX += 1.6 * fl; P.hdX += 1.4 * fl; P.hdY += 1.2;
          tailMode = 'air';
        }
        if (kind === 'trot') { P.hdY += 0.8; P.hdX += 0.4; }
        rate = 30;
      }
      // landing squash scales with impact
      if (S.mode === 'land') { const sq = S.landHard * 1.6; P.hipY += sq; P.chY += sq; P.hdY += sq * 1.2; }
      if (S.mode === 'crouch') { const c = 1 - S.crouchT / (S.crouch0 || 0.2); P.hipY += c * 0.8; P.hdX -= c * 0.4; }

      // breathing
      const br = Math.sin(S.t * (sleeping ? 1.6 : 2.6));
      P.chRY += br * (sleeping ? 0.35 : 0.2); P.hipRY += br * (sleeping ? 0.25 : 0.1); P.hdY += br * (sleeping ? 0.25 : 0.12);

      // attention
      const head = { x: S.x + S.dir * P.hdX * k, y: S.y + P.hdY * k };
      let tgt = null, user = false;
      if (S.mode === 'ground' && !sleeping) {
        if (S.glance && now < S.glanceUntil) tgt = S.glance;
        else if (S.purr > 0 || S.happy > 0) user = true;
        else if (ctx.gaze && S.behav !== 'move' && S.behav !== 'home') tgt = ctx.gaze[S.behav] || null;
        if (!tgt && !user && S.look && now < S.lookUntil) tgt = S.look;
        if (!tgt && !user && S.behav === 'approval' && Math.sin(S.t * 0.9) > 0.82) user = true;
        if (!tgt && !user) {
          S.lookT -= dt;
          if (S.lookT <= 0) {
            S.lookT = rnd(2.5, 6);
            const r = Math.random();
            S.idleLook = r < 0.3 ? 'user' : r < 0.55 ? null : { x: rnd(0.1, 0.9) * PW, y: rnd(0.2, 0.8) * PH };
          }
          if (S.idleLook === 'user') user = true; else tgt = S.idleLook;
        }
      }
      if (S.mode === 'air' && S.jump) { const to = surfs[S.jump.to]; if (to) tgt = { x: S.jump.lx, y: to.y }; }
      if (user) { P.face = 1; P.gaze = 0; }
      else if (tgt) {
        const lx = (tgt.x - head.x) * S.dir, ly = tgt.y - head.y;
        if (lx < -10 * k && S.mode === 'ground') { P.face = Math.max(P.face, 0.85); P.gaze = -1; }
        else {
          P.gaze = 1;
          const ang = Math.atan2(ly, Math.max(lx, 6 * k));
          P.tilt += clamp(ang * 0.55, -0.45, 0.55);
          P.hdY += clamp(ang, -0.6, 0.8) * 0.8; P.hdX += clamp(ang, -0.6, 0.8) * 0.4;
        }
      }

      // moods
      if (S.purr > 0) { P.eye = 0.4 + 0.25 * Math.sin(S.t * 2); tailMode = 'up'; P.hdX += Math.sin(S.t * 3) * 0.25; }
      if (S.happy > 0) { tailMode = 'up'; P.eye = Math.min(P.eye, 0.5); }
      if (S.sad > 0) { P.ear = Math.max(P.ear, 0.8); P.gaze = -1; P.tilt += 0.25; tailMode = 'low'; }
      if (S.startle > 0) { P.ear = 1; P.dil = 1; P.eye = 1; tailMode = 'air'; }
      if (S.mode === 'carried') { P.ear = 0.6; }
      if (S.yawn > 0) { const y = Math.sin((1 - S.yawn / 0.9) * Math.PI); P.mouth = y; P.eye = Math.min(P.eye, 1 - y * 0.8); P.tilt -= y * 0.25; }
      if (S.zoom) { P.dil = 1; tailMode = 'up'; }
      if (S.behav === 'pace') swish = 0.5;
      if (ctx.working && S.behav !== 'pace' && base === 'sit') swish = 0.25;
      if (S.groom > 0 && base === 'groom') { const l = Math.sin(S.t * 9); P.hdY += l * 0.35; P.fnY += l * 0.4; }
      if (S.shake > 0) { const s = Math.sin(S.t * 46) * (S.shake / 0.55); P.hdX += s * 0.6; P.tilt += s * 0.25; }

      // blink, ear flick
      S.blinkT -= dt;
      if (S.blinkT <= 0) { S.blink = 0.13; S.blinkT = Math.random() < 0.2 ? 0.25 : rnd(2.2, 6); }
      if (S.blink > 0) { S.blink -= dt; P.eye = Math.min(P.eye, 0.1); }
      S.earT -= dt;
      if (S.earT <= 0) { S.earT = rnd(3, 9); S.earTw = 0.8; }
      P.earTw = S.earTw > 0.4 ? 0.6 : 0;
      if (sleeping && S.t % 1.7 < dt) spawn('z', 1);
      if (S.purr > 0 && S.t % 0.45 < dt) spawn('purr', 1);

      // in-air pitch, dangle swing
      if (S.mode === 'air') P.rot = clamp(Math.atan2(S.vy, Math.abs(S.vx) + 200) * 0.45, -0.45, 0.55);

      // blend toward target
      const cur = S.pose, a = damp(rate, dt);
      for (let i = 0; i < NUM; i++) { const key = KEYS[i]; cur[key] += (P[key] - cur[key]) * a; }
      cur.eye = P.eye < 0.2 ? P.eye : cur.eye; // blinks are instant
      cur.tail = tailMode || P.tail;
      if (S.groom > 0 || S.mode === 'ground') { /* keep */ }
      if (S.mode === 'carried') rotatePoseLive(cur);

      // tail physics in world space
      const rp = S.mode === 'carried' ? tmp : cur;
      tailRest(cur.tail, rp, S.t, tailRestL, swish);
      simTail(dt);
    }
    function rotatePoseLive(cur) {
      copyPose(cur, tmp);
      rotatePose(tmp, S.theta * S.dir, DANGLE_PIVOT[0], DANGLE_PIVOT[1]);
    }
    function simTail(dt) {
      const k = Pc, ox = S.x, oy = S.y, d = S.dir;
      if (!tailInit) {
        for (let i = 0; i < TN; i++) { tailW[i * 2] = ox + d * tailRestL[i * 2] * k; tailW[i * 2 + 1] = oy + tailRestL[i * 2 + 1] * k; }
        tailO.set(tailW); tailInit = true;
      }
      const stiff = damp(reduce.matches ? 60 : 11, dt), fr = Math.pow(0.04, dt), G = 260 * k * dt * dt;
      tailW[0] = ox + d * tailRestL[0] * k; tailW[1] = oy + tailRestL[1] * k;
      for (let i = 1; i < TN; i++) {
        const xi = i * 2, yi = xi + 1;
        const vx = (tailW[xi] - tailO[xi]) * fr, vy = (tailW[yi] - tailO[yi]) * fr;
        tailO[xi] = tailW[xi]; tailO[yi] = tailW[yi];
        const rx = ox + d * tailRestL[xi] * k, ry = oy + tailRestL[yi] * k;
        tailW[xi] += vx + (rx - tailW[xi]) * stiff;
        tailW[yi] += vy + G + (ry - tailW[yi]) * stiff;
      }
      const L = TSEG * k;
      for (let i = 1; i < TN; i++) {
        const xi = i * 2, yi = xi + 1, px_ = tailW[xi - 2], py = tailW[yi - 2];
        let dx = tailW[xi] - px_, dy = tailW[yi] - py; const dd = Math.hypot(dx, dy) || 1e-3;
        tailW[xi] = px_ + dx / dd * L; tailW[yi] = py + dy / dd * L;
        if (S.mode !== 'carried' && S.mode !== 'air' && tailW[yi] > S.y - 0.9 * k) tailW[yi] = S.y - 0.9 * k;
      }
      for (let i = 0; i < TN; i++) { tailL[i * 2] = (tailW[i * 2] - ox) / k * d; tailL[i * 2 + 1] = (tailW[i * 2 + 1] - oy) / k; }
    }

    /* ---- drawing ---- */
    function frame() {
      const pose = S.mode === 'carried' ? tmp : S.pose;
      const light = document.documentElement.dataset.theme === 'light';
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, PW, PH);
      g.imageSmoothingEnabled = false;
      const snap = (v) => Math.round(v / Pc) * Pc;
      const cv = pix.paint(pose, tailL, light);   // also gives the hit box for every renderer
      const sx = snap(S.x), sy = snap(S.y), sh = shadowInfo();
      if (renderer) {
        renderer.draw({ x: S.x, y: S.y, dir: S.dir, pose, tail: tailL, Pc, alpha: S.fade, light, mode: S.mode, shadow: sh, PW, PH, t: S.t, vx: S.vx, vy: S.vy });
      } else {
        if (sh) {
          g.fillStyle = light ? `rgba(20,24,30,${0.16 * sh.a})` : `rgba(0,0,0,${0.42 * sh.a})`;
          const w = Math.round(sh.w), x0 = snap(S.x - (w * Pc) / 2 + S.dir * 0.5 * Pc), y0 = snap(sh.y) - Pc;
          g.fillRect(x0 + Pc, y0, (w - 2) * Pc, Pc); g.fillRect(x0 + 2 * Pc, y0 + Pc, (w - 4) * Pc, Pc);
        }
        g.globalAlpha = S.fade;
        g.save(); g.translate(sx, 0); g.scale(S.dir, 1);
        g.drawImage(cv, -pix.OX * Pc, sy - pix.OY * Pc, pix.W * Pc, pix.H * Pc);
        g.restore();
        g.globalAlpha = 1;
      }
      drawParticles(light);
      const b = pix.bounds;
      placeHit(b.x1 >= 0 ? {
        l: sx + (S.dir > 0 ? (b.x0 - pix.OX) : (pix.OX - b.x1 - 1)) * Pc, r: sx + (S.dir > 0 ? (b.x1 + 1 - pix.OX) : (pix.OX - b.x0)) * Pc,
        t: sy + (b.y0 - pix.OY) * Pc, b: sy + (b.y1 + 1 - pix.OY) * Pc,
      } : null);
    }
    function drawParticles(light) {
      const snap = (v) => Math.round(v / Pc) * Pc;
      for (const q of parts) {
        const a = 1 - q.t / q.life;
        if (q.type === 'dust') { g.fillStyle = light ? `rgba(90,99,111,${a * 0.6})` : `rgba(156,166,180,${a * 0.55})`; g.fillRect(snap(q.x), snap(q.y), Pc, Pc); continue; }
        const gl = GLYPH[q.type]; if (!gl) continue;
        g.fillStyle = q.type === 'heart' ? `rgba(232,150,170,${a})` : light ? `rgba(60,68,80,${a})` : `rgba(156,166,180,${a})`;
        const s = q.type === 'z' ? Pc * (0.6 + 0.6 * (q.t / q.life)) : Pc;
        for (let r = 0; r < gl.length; r++) for (let c = 0; c < gl[r].length; c++) if (gl[r][c] === '#') g.fillRect(snap(q.x) + c * s, snap(q.y) + r * s, s, s);
      }
    }
    function shadowInfo() {
      let below = null;
      if (S.mode === 'ground' || S.mode === 'land' || S.mode === 'turn' || S.mode === 'crouch') below = surfs[S.surf];
      else for (const s of Object.values(surfs)) if (S.x >= s.x1 && S.x <= s.x2 && s.y >= S.y - 1 && (!below || s.y < below.y)) below = s;
      if (!below || below.kind === 'floor') return null;
      const h = Math.max(0, below.y - S.y), p = S.pose;
      const len = Math.abs(p.chX - p.hipX) + p.hipRX + p.chRX;
      return { y: below.y, a: clamp(1 - h / (110 * Pc), 0.15, 1), w: clamp(len * (1 - h / (260 * Pc)), 6, 30) };
    }
    let hitBox = null;
    function hitRect() { return hitBox; }
    function placeHit(b) {
      hitBox = b;
      if (!b || S.fade < 0.5) { hit.style.display = 'none'; return; }
      const pad = 4;
      hit.style.display = 'block';
      hit.style.transform = `translate(${b.l - pad}px, ${b.t - pad}px)`;
      hit.style.width = b.r - b.l + pad * 2 + 'px';
      hit.style.height = b.b - b.t + pad * 2 + 'px';
    }

    /* ---- pointer on the cat ---- */
    let press = null;
    const toPhone = (e) => { const r = phone.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    hit.addEventListener('pointerdown', (e) => {
      e.preventDefault(); hit.setPointerCapture(e.pointerId);
      const p = toPhone(e);
      press = { x: p.x, y: p.y, t: performance.now(), lifted: false, lx: p.x, ly: p.y, lt: performance.now() };
      press.timer = setTimeout(() => { if (press && !press.lifted) { press.lifted = true; pickUp(p); haptic(12); } }, 330);
    });
    hit.addEventListener('pointermove', (e) => {
      if (!press) return;
      const p = toPhone(e), now = performance.now();
      if (!press.lifted && Math.hypot(p.x - press.x, p.y - press.y) > 9) { press.lifted = true; pickUp(p); haptic(12); }
      if (press.lifted && S.carried) {
        const dt = Math.max(1, now - press.lt) / 1000;
        S.carried.vx = lerp(S.carried.vx, (p.x - press.lx) / dt, 0.5); S.carried.vy = lerp(S.carried.vy, (p.y - press.ly) / dt, 0.5);
        S.carried.x = p.x; S.carried.y = p.y;
      }
      press.lx = p.x; press.ly = p.y; press.lt = now;
    });
    const release = () => {
      if (!press) return;
      clearTimeout(press.timer);
      if (press.lifted && S.carried) drop();
      else tapped();
      press = null;
    };
    hit.addEventListener('pointerup', release);
    hit.addEventListener('pointercancel', release);
    function tapped() {
      const now = performance.now();
      S.taps = S.taps.filter((t) => now - t < 700); S.taps.push(now);
      activity();
      if (S.taps.length >= 3 && S.mode === 'ground' && surfs[S.surf] && surfs[S.surf].kind !== 'floor') {
        S.taps = []; S.zoom = { s: S.surf, legs: 3 }; S.purr = 0; haptic([8, 30, 8]); return;
      }
      if (S.sleepT > 0) { wake(); return; }
      S.purr = 2.4; haptic(8);
    }
    function haptic(p) { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(p); }

    /* ---- sizing ---- */
    function resize() {
      const r = phone.getBoundingClientRect();
      dpr = window.devicePixelRatio || 1;
      PW = r.width; PH = r.height;
      const base = Math.min(PW, PH * 0.6) >= 560 ? 3 : 2;
      const scale = opts.scale ? opts.scale() : 1;
      Pc = Math.max(1, Math.round(base * scale * dpr)) / dpr;
      phone.style.setProperty('--cat-px', Pc + 'px');
      layer.width = Math.round(PW * dpr); layer.height = Math.round(PH * dpr);
      layer.style.width = PW + 'px'; layer.style.height = PH + 'px';
      if (renderer && renderer.resize) renderer.resize(PW, PH, dpr);
    }
    new ResizeObserver(resize).observe(phone);
    resize();

    function loop(t) {
      const dt = Math.min(0.05, (t - lastT) / 1000); lastT = t;
      if (PW) { step(dt); frame(); }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame((t) => { lastT = t; loop(t); });

    return {
      emit, resize,
      setRenderer(r) { renderer = r; if (r && r.resize) r.resize(PW, PH, dpr); },
      get state() { return { mode: S.mode, surf: S.surf, x: Math.round(S.x), y: Math.round(S.y), behav: S.behav, goal: S.goal && S.goal.s, dir: S.dir, Pc, sleeping: S.sleepT > 0.6, exiting: S.exiting }; },
      surfaces: () => surfs,
      debug: S,
    };
  }

  /* ------------------------------------------------ static renders (lab) */
  function staticCanvas(poseName, scale, opts = {}) {
    const pix = PixelCat();
    const p = copyPose(POSES[poseName] || POSES.sit, {});
    Object.assign(p, opts.over || {});
    if (opts.gait) {
      const f = new Float32Array(8); const gd = gaitFeet(opts.gait, opts.phase || 0, f);
      p.fnX += f[0]; p.fnY += f[1]; p.ffX += f[2]; p.ffY += f[3]; p.hnX += f[4]; p.hnY += f[5]; p.hfX += f[6]; p.hfY += f[7];
      const bob = gd.bob * (0.5 + 0.5 * Math.cos((opts.phase || 0) * TAU * 2)); p.hipY -= bob; p.chY -= bob * 0.8;
      if (opts.gait === 'gallop') { const fl = Math.sin((opts.phase || 0) * TAU); p.hipX -= 1.6 * fl; p.chX += 1.6 * fl; p.hdX += 1.4 * fl; p.tail = 'air'; }
    }
    if (poseName === 'dangle') rotatePose(p, opts.theta || 0, DANGLE_PIVOT[0], DANGLE_PIVOT[1]);
    const tail = new Float32Array(TN * 2); tailRest(opts.tail || p.tail, p, opts.t || 0, tail, 0);
    const src = pix.paint(p, tail, opts.light);
    const crop = opts.crop || { x: pix.OX - 30, y: pix.OY - 36, w: 60, h: 46 };
    const out = opts.canvas || document.createElement('canvas');
    out.width = crop.w * scale; out.height = crop.h * scale;
    const c = out.getContext('2d'); c.imageSmoothingEnabled = false; c.clearRect(0, 0, out.width, out.height);
    if (opts.flip) { c.translate(out.width, 0); c.scale(-1, 1); }
    c.drawImage(src, crop.x, crop.y, crop.w, crop.h, 0, 0, crop.w * scale, crop.h * scale);
    return out;
  }

  window.AnnieCat = { create, staticCanvas, POSES, GAITS, gaitFeet, tailRest, rotatePose, copyPose, TN, DANGLE_PIVOT };
})();
