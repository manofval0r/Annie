// From the approved mockup (docs/mobile/annie-cat.js), unchanged but for stop() and the rule that she is never out of sight: see onBar, leapTo and draw.
/*
 * Annie the cat: one cat that lives in the app's UI.
 *
 *   - Sprites: the web mascot's pixel art (sitting cat, head, eyes, tail frames) plus
 *              matching side-view parts for walking, running, jumping, sleeping, being held.
 *   - Brain:   world physics (walk, jump, fall, carried), surfaces read from the UI,
 *              path planning between them, behaviours driven by app state.
 *
 * World space: CSS px inside the phone element; y is the line the paws stand on.
 * Art is drawn in whole device pixels so it stays crisp at any screen density.
 */
(function () {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const ease = (t) => t * t * (3 - 2 * t);
  const damp = (rate, dt) => 1 - Math.exp(-rate * dt);

  /* ------------------------------------------------------------ Sprites
   * Annie is drawn in the web mascot's own pixel art (web/src/components/AnnieMascot.tsx):
   * the sitting cat, head, eyes and tail frames are the web art unchanged; the side-view
   * body, legs and tail for walking and jumping are drawn to match it. Parts are stamped
   * into a small buffer, then a 1px gunmetal rim goes around the fur, as on the web.
   */
  const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const PAL = { O: '#565F6D', H: '#9CA6B4', B: '#14161C', S: '#222631', M: '#394150', N: '#929BA8', E: '#D6DCE2', W: '#F4F6F8', K: '#0D0E11', w: '#A8B0B8' };
  const RGB = {}; for (const k in PAL) RGB[k] = rgb(PAL[k]);
  const SW = 44, SH = 40, CX = 22, GY = 38;     // sprite canvas; feet centre; ground (bottom rim) row

  const WEB_HEAD = [".....OBMBBHHHHBBMBO.............", ".....OBBBSSSSSSBBBO.............", ".....OBBBBBBBBBBBBO.............", ".....OSBBBBBBBBBBSO.............", ".....OSBBBBBBBBBBSO.............", ".....OBBBBBNNBBBBBO.............", "......OBSBSSSSBSBO..............", ".......OBBSSSSBBO...............", "........OOBBBBOO................"];                     // web head rows (y 6..14 of the 32 grid)
  const WEB_BODY = ["........OSSBBBBO................", "........OSSBBBBBO...............", ".......OSSBBBBBBBO..............", ".......OSBBBBBSBBBO.............", ".......OSBBBBBBSSBBO............", ".......OSBBSBBBSSBBO............", ".......OBBBSBBBBSSBBO...........", ".......OBSBSBBBBSSBBO...........", ".......OBSBSBBBBBSSBO...........", ".......OBSBSBBBBBBBBO...........", ".......OBSBSBBBBBBBBO...........", ".......OBSMBSBMBBBBBO...........", "......OBMMOBMMOBBBBBO...........", "......OOOOOOOOOOOOOOO..........."];                     // web sitting body rows (y 15..28)
  const WEB_TAILS = [[[21, 26, "O"], [22, 26, "O"], [21, 27, "B"], [22, 27, "O"], [22, 25, "O"], [23, 25, "O"], [23, 26, "O"], [23, 24, "B"], [24, 24, "O"], [22, 24, "O"], [23, 23, "B"], [24, 23, "O"], [22, 23, "O"], [23, 22, "S"], [24, 22, "O"], [22, 22, "O"], [22, 21, "S"], [23, 21, "O"], [21, 21, "O"], [22, 20, "B"], [23, 20, "O"], [21, 20, "O"], [22, 19, "B"], [23, 19, "O"], [21, 19, "O"], [23, 18, "S"], [24, 18, "O"], [22, 18, "O"], [24, 17, "S"], [25, 17, "O"], [23, 17, "O"], [24, 16, "B"], [25, 16, "H"], [26, 16, "O"], [23, 16, "O"], [24, 15, "H"], [25, 15, "H"], [26, 15, "O"], [26, 17, "S"], [27, 17, "O"], [26, 18, "O"]], [[21, 26, "O"], [22, 26, "O"], [21, 27, "B"], [22, 27, "O"], [22, 25, "O"], [23, 25, "O"], [23, 26, "O"], [23, 24, "B"], [24, 24, "O"], [22, 24, "O"], [24, 23, "B"], [25, 23, "O"], [23, 23, "O"], [24, 22, "S"], [25, 22, "O"], [23, 22, "O"], [23, 21, "S"], [24, 21, "O"], [22, 21, "O"], [23, 20, "B"], [24, 20, "O"], [22, 20, "O"], [23, 19, "B"], [24, 19, "O"], [22, 19, "O"], [24, 18, "S"], [25, 18, "O"], [23, 18, "O"], [25, 17, "S"], [26, 17, "O"], [24, 17, "O"], [25, 16, "B"], [26, 16, "H"], [27, 16, "O"], [24, 16, "O"], [25, 15, "H"], [26, 15, "H"], [27, 15, "O"], [27, 17, "S"], [28, 17, "O"], [27, 18, "O"]], [[21, 26, "O"], [22, 26, "O"], [21, 27, "B"], [22, 27, "O"], [22, 25, "O"], [23, 25, "O"], [23, 26, "O"], [23, 24, "B"], [24, 24, "O"], [22, 24, "O"], [23, 23, "B"], [24, 23, "O"], [22, 23, "O"], [22, 22, "S"], [23, 22, "O"], [21, 22, "O"], [22, 21, "S"], [23, 21, "O"], [21, 21, "O"], [21, 20, "B"], [22, 20, "O"], [20, 20, "O"], [21, 19, "B"], [22, 19, "O"], [20, 19, "O"], [22, 18, "S"], [23, 18, "O"], [21, 18, "O"], [23, 17, "S"], [24, 17, "O"], [22, 17, "O"], [23, 16, "B"], [24, 16, "H"], [25, 16, "O"], [22, 16, "O"], [23, 15, "H"], [24, 15, "H"], [25, 15, "O"], [25, 17, "S"], [26, 17, "O"], [25, 18, "O"]]];                   // web tail frames, web coordinates

  // Ears from the web sprite, as a grid: rows y 3..5, starting at x 5 like the head.
  const EARS = [
    '.HO........OH.',
    '.OMO......OMO.',
    '.OMBO....OBMO.',
  ];
  const HEAD_FRONT = EARS.concat(WEB_HEAD.map((r) => r.slice(5, 19)));
  // Three-quarter head facing right: far ear and eye pulled in, nose and muzzle nudged forward.
  const HEAD_SIDE = [
    '..HO.......OH.',
    '..OMO.....OMO.',
    '..OMBO...OBMO.',
    'OBBMBHHHHBBMBO',
    'OBBBSSSSSSBBBO',
    'OBBBBBBBBBBBBO',
    'OSBBBBBBBBBBBO',
    'OSBBBBBBBBBBBO',
    'OBBBBBBBNNBBBO',
    '.OBBSBSSSSBSO.',
    '..OBBBSSSSBO..',
    '...OOOBBBBOO..',
  ];
  const EYES_FRONT = [[3, 6, 3], [8, 6, 3]];     // [x, y, width] in head space
  const EYES_SIDE = [[5, 6, 2], [9, 6, 3]];
  const WHISK_FRONT = [[-2, 7], [-1, 7], [-1, 9], [0, 9], [14, 7], [15, 7], [13, 9], [14, 9]];
  const WHISK_SIDE = [[14, 7], [15, 7], [14, 9], [15, 10]];

  // Side body (fill only; the rim is added). Normal, stretched (leap, run) and squashed (crouch, land).
  const TORSO = {
    mid: ['...MMMMBBBBBBB...', '.BBBBBBBBBBBBBBB.', 'BBBBBBBBBBBBBBBBB', 'SBBBBBBBBBBBBBBBB', 'SSBBBBBBBBBBBBBBB', '.SSSBBBBBBBBBBBS.', '...SSSSSSSSSSSS..'],
    long: ['...MMMMMMBBBBBBBB...', '.BBBBBBBBBBBBBBBBBB.', 'BBBBBBBBBBBBBBBBBBBB', 'SBBBBBBBBBBBBBBBBBBB', '.SSSBBBBBBBBBBBBBSS.', '...SSSSSSSSSSSSSS...'],
    low: ['..MMMMMMBBBBBBBB..', 'BBBBBBBBBBBBBBBBBB', 'BBBBBBBBBBBBBBBBBB', 'SBBBBBBBBBBBBBBBBS', '.SSSBBBBBBBBBBSSS.', '..SSSSSSSSSSSSSS..'],
  };
  const LEG_TOP = { mid: 5, long: 4, low: 4 };
  // Tails for side poses: points from the base, 1px fur (the rim makes them 3px, as on the web).
  const TAIL = {
    up: [[0, 0], [-1, -1], [-2, -2], [-2, -3], [-2, -4], [-2, -5], [-1, -6], [0, -7], [1, -7]],
    up2: [[0, 0], [-1, -1], [-2, -2], [-3, -3], [-3, -4], [-3, -5], [-2, -6], [-1, -7], [0, -8]],
    up3: [[0, 0], [-1, -1], [-1, -2], [-2, -3], [-2, -4], [-1, -5], [0, -6], [1, -7], [2, -7]],
    low: [[0, 1], [-1, 2], [-2, 3], [-3, 4], [-4, 4], [-5, 4], [-6, 3]],
    low2: [[0, 1], [-1, 2], [-2, 3], [-3, 3], [-4, 3], [-5, 2], [-6, 1]],
    back: [[0, 0], [-1, 0], [-2, 0], [-3, -1], [-4, -1], [-5, -1], [-6, -2], [-7, -2]],
    hang: [[0, 0], [0, 1], [0, 2], [1, 3], [1, 4], [0, 5], [0, 6]],
  };
  const SLEEP_BODY = [
    '....MMMMMMMMMBBB....', '..BBBBBBBBBBBBBBBB..', '.BBBBBBBBBBBBBBBBBB.', 'BBBBBBBBBBBBBBBBBBBB',
    'SBBBBBBBBBBBBBBBBBBS', 'SSBBBBBBBBBBBBBBBBSS', '.SSSBBBBBBBBBBBBSSS.', '...SSSSSSSSSSSSSS...',
  ];
  const DANGLE_BODY = [
    '.BBBBBBBB.', 'BBBBBBBBBB', 'BBBBBBBBBB', 'SBBBBBBBBS', 'SBBBBBBBBS', 'SBBBBBBBBS',
    'SBBBBBBBBS', 'SBBBBBBBBS', '.SBBBBBBS.', '.SSBBBBSS.', '..SSSSSS..',
  ];
  const GROOM_PAW = ['OOOO', 'BBBB', 'BHHB', 'OOOO'];
  const SCRUFF = [CX, 4];                        // where a finger holds her when picked up

  function SpriteCat() {
    const buf = new Uint8Array(SW * SH), CH = (c) => c.charCodeAt(0);
    const DOT = CH('.'), O = CH('O'), WH = CH('w');
    const cv = document.createElement('canvas'); cv.width = SW; cv.height = SH;
    const cx = cv.getContext('2d'), img = cx.createImageData(SW, SH);
    const bounds = { x0: 0, y0: 0, x1: -1, y1: -1 };
    const put = (x, y, c) => { if (x >= 0 && y >= 0 && x < SW && y < SH) buf[y * SW + x] = CH(c); };
    const stamp = (rows, x, y) => { for (let r = 0; r < rows.length; r++) for (let c = 0; c < rows[r].length; c++) if (rows[r][c] !== '.') put(x + c, y + r, rows[r][c]); };
    function line(x0, y0, x1, y1, c, thick) {
      const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
      let e = dx + dy;
      for (;;) {
        put(x0, y0, c); if (thick) put(x0 + 1, y0, c);
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; }
      }
    }
    // 1px leg like the web art's tail (the rim makes it 3px), with a 2px paw
    function leg(x0, y0, x1, y1, far, bend) {
      const c = far ? 'S' : 'B';
      if (bend) {                                    // lifted leg: wrist or hock folds, the way a real paw tucks
        const jx = Math.round((x0 + x1) / 2) + bend, jy = Math.round((y0 + y1) / 2);
        line(x0, y0, jx, jy, c, false); line(jx, jy, x1, y1, c, false);
      } else line(x0, y0, x1, y1, c, false);
      if (far) put(x1 + 1, y1, c);                  // far paws stay in shadow so pairs read apart
      else { put(x1, y1, 'M'); put(x1 + 1, y1, 'M'); }
    }
    function tail(key, bx, by) {
      const pts = TAIL[key];
      for (let i = 0; i < pts.length; i++) put(bx + pts[i][0], by + pts[i][1], i >= pts.length - 2 ? 'H' : i > 2 ? 'S' : 'B');
    }
    function head(rows, x, y, a, eyes, whisk) {
      stamp(rows, x, y);
      if (a.ears === 'back') { for (let r = 0; r < 2; r++) for (let c = 0; c < 14; c++) put(x + c, y + r, '.'); put(x, y + 2, 'O'); put(x + 13, y + 2, 'O'); }
      else if (a.ears === 'twitch') { for (let c = 0; c < 5; c++) put(x + c, y, '.'); }
      const g = a.gaze;
      for (const [ex, ey, w] of eyes) {
        const X = x + ex, Y = y + ey;
        if (a.eyes === 'closed') { for (let k = 0; k < w; k++) put(X + k, Y + 1, 'H'); continue; }
        if (a.eyes === 'happy') { put(X, Y + 1, 'E'); put(X + 1, Y, 'W'); if (w > 2) put(X + 2, Y + 1, 'E'); continue; }
        for (let k = 0; k < w; k++) { if (a.eyes !== 'sleepy') put(X + k, Y, 'E'); put(X + k, Y + 1, 'E'); }
        if (a.eyes !== 'sleepy') put(X, Y, 'W');
        const pc = a.eyes === 'wide' ? (w > 2 ? 1 : 0) : Math.max(0, Math.min(w - 1, (w > 2 ? 1 : 0) + g));
        put(X + pc, Y + 1, 'K');            // wide eyes: small centred pupil, all white around it
      }
      if (a.eyes === 'happy') { put(x + 5, y + 9, 'H'); put(x + 8, y + 9, 'H'); }
      if (a.tongue) { put(x + 6, y + 9, 'E'); put(x + 7, y + 9, 'E'); }
      a._whisk = whisk.map(([wx, wy]) => [x + wx, y + wy]);
    }

    function sit(a) {
      const ox = CX - 13, oy = GY - 28;             // web art: feet centre x 13, bottom rim row 28
      for (const [x, y, c] of WEB_TAILS[a.tail % 3]) put(ox + x, oy + y, c);
      stamp(WEB_BODY, ox, oy + 15);
      if (a.base === 'loaf') for (let c = 0; c < SW; c++) { /* nothing: loaf uses sleepy eyes on the sit */ }
      head(HEAD_FRONT, ox + 5, oy + 3 + (a.headDy || 0), a, EYES_FRONT, WHISK_FRONT);
      if (a.base === 'groom') stamp(GROOM_PAW, ox + 6, oy + 13 - (a.lick ? 1 : 0));
    }
    function side(a) {
      const kind = a.base === 'leap' ? 'long' : a.base === 'crouch' || a.base === 'land' ? 'low' : 'mid';
      const T = TORSO[kind], tw = T[0].length, top = LEG_TOP[kind];
      const legLen = a.base === 'crouch' ? 2 : a.base === 'land' ? 1 : a.base === 'leap' || a.base === 'fall' ? 4 : 4;
      const lift = a.base === 'leap' || a.base === 'fall' ? 3 : 0;
      const tx = CX - Math.floor(tw / 2) - 3, ty = GY - 1 - legLen - top - lift - (a.bob || 0);
      const legY = ty + top, ground = GY - 1;
      const wig = a.wiggle === 2 ? 1 : 0;           // rear wiggle before a pounce: hips shift, head stays put
      const hipN = tx + 2 + wig, hipF = tx + 6 + wig, shN = tx + tw - 7, shF = tx + tw - 3;
      const feet = { fn: [shN, ground], ff: [shF, ground], hn: [hipN, ground], hf: [hipF, ground] };
      const bend = { fn: 0, ff: 0, hn: 0, hf: 0 };
      const q8 = Math.floor(a.phase * 8) / 8;
      if (a.base === 'walk') {
        // four-beat walk: hind, fore on the same side, then the other pair; 8 held frames
        const off = { fn: 0.25, ff: 0.75, hn: 0, hf: 0.5 }, duty = 0.62, stride = 5;
        for (const k in feet) {
          const q = (q8 + off[k]) % 1;
          let dx, up = 0;
          if (q < duty) dx = stride * (0.5 - q / duty);
          else { const s2 = (q - duty) / (1 - duty); dx = stride * (-0.5 + s2); up = Math.round(2 * Math.sin(Math.PI * s2)); }
          feet[k][0] += Math.round(dx); feet[k][1] -= up;
          if (up) bend[k] = k[0] === 'f' ? 1 : -1;     // fore wrist folds forward, hind hock back
        }
      } else if (a.base === 'run') {
        const f = Math.floor(a.phase * 4) % 4;       // gather, push, stretch, reach
        const F = [[-1, 0, 3, 0], [2, 0, -2, 0], [4, 1, -4, 1], [3, 0, -1, 1]][f];
        feet.fn = [shN + F[0], ground - F[1]]; feet.ff = [shF + F[0] - 1, ground - (f === 2 ? 2 : F[1])];
        feet.hn = [hipN + F[2], ground - F[3]]; feet.hf = [hipF + F[2] + 1, ground - (f === 0 ? 1 : F[3])];
        if (f === 0) { bend.fn = -1; bend.hn = 1; }
      } else if (a.base === 'leap') {
        feet.fn = [shN + 5, legY + 2]; feet.ff = [shF + 4, legY + 3]; feet.hn = [hipN - 5, legY + 3]; feet.hf = [hipF - 4, legY + 4];
      } else if (a.base === 'fall') {
        feet.fn = [shN + 3, legY + 5]; feet.ff = [shF + 2, legY + 5]; feet.hn = [hipN - 1, legY + 5]; feet.hf = [hipF, legY + 4];
      } else if (a.base === 'crouch' || a.base === 'land') {
        feet.fn[0] += 1; feet.hn[0] -= 1;
      }
      leg(hipF, legY, feet.hf[0], feet.hf[1], true, bend.hf);
      leg(shF, legY, feet.ff[0], feet.ff[1], true, bend.ff);
      const tk = a.base === 'run' || a.base === 'leap' ? 'back' : a.base === 'fall' ? 'up'
        : a.base === 'walk' ? ['up', 'up2', 'up3', 'up2'][Math.floor(a.phase * 4) % 4]
        : a.base === 'crouch' ? (a.wiggle ? (a.wiggle === 2 ? 'low' : 'low2') : 'low') : a.base === 'land' ? 'low' : (a.tail % 2 ? 'low' : 'low2');
      tail(tk, tx + 1 + wig, ty + 2);
      stamp(T, tx + wig, ty);
      leg(hipN, legY, feet.hn[0], feet.hn[1], false, bend.hn);
      leg(shN, legY, feet.fn[0], feet.fn[1], false, bend.fn);
      const front = a.base === 'turn';
      const hx = front ? tx + Math.floor((tw - 14) / 2) + 2 : tx + tw - 7;
      const hy = ty - 9 + (a.base === 'land' ? 2 : a.base === 'crouch' ? 1 : 0) + (a.headDy || 0);
      head(front ? HEAD_FRONT : HEAD_SIDE, hx, hy, a, front ? EYES_FRONT : EYES_SIDE, front ? WHISK_FRONT : WHISK_SIDE);
    }
    function sleep(a) {
      const bx = CX - 10, by = GY - 8 - (a.breath ? 1 : 0);
      stamp(SLEEP_BODY, bx, by);
      if (a.breath) stamp([SLEEP_BODY[1]], bx, by + 1);
      line(bx + 18, GY - 3, bx + 16, GY - 1, 'B'); line(bx + 16, GY - 1, bx + 5, GY - 1, 'B'); put(bx + 5, GY - 1, 'H'); put(bx + 6, GY - 1, 'H');
      head(HEAD_FRONT, bx - 3, GY - 15, a, EYES_FRONT, WHISK_FRONT);
    }
    function dangle(a) {
      const sw = Math.round((a.swing || 0) * 3);
      const bx = CX - 5 + Math.round(sw / 2), by = 13;
      const lx = sw;
      leg(bx + 1, by + 9, bx + 1 + lx, by + 13, true);
      line(bx + 5, by + 10, bx + 5 + lx, by + 13, 'B'); line(bx + 5 + lx, by + 13, bx + 6 + lx, by + 16, 'B'); put(bx + 6 + lx, by + 16, 'H');
      stamp(DANGLE_BODY, bx, by);
      leg(bx + 7, by + 9, bx + 7 + lx, by + 13, false);
      leg(bx - 1, by + 2, bx - 2 + lx, by + 7, false);
      leg(bx + 9, by + 2, bx + 10 + lx, by + 7, false);
      head(HEAD_FRONT, CX - 7, 2, a, EYES_FRONT, WHISK_FRONT);
    }

    function paint(a, light) {
      buf.fill(DOT);
      a._whisk = [];
      if (a.base === 'sleep') sleep(a);
      else if (a.base === 'dangle') dangle(a);
      else if (a.base === 'sit' || a.base === 'groom' || a.base === 'loaf') sit(a);
      else side(a);
      // rim: every empty pixel touching fur becomes gunmetal, like the web art
      const fill = (i) => { const v = buf[i]; return v !== DOT && v !== O && v !== WH; };
      const rim = [];
      for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) {
        const i = y * SW + x; if (buf[i] !== DOT) continue;
        if ((x > 0 && fill(i - 1)) || (x < SW - 1 && fill(i + 1)) || (y > 0 && fill(i - SW)) || (y < SH - 1 && fill(i + SW))) rim.push(i);
      }
      for (const i of rim) buf[i] = O;
      for (const [x, y] of a._whisk) if (x >= 0 && y >= 0 && x < SW && y < SH && buf[y * SW + x] === DOT) buf[y * SW + x] = WH;
      const d = img.data; let x0 = SW, y0 = SH, x1 = -1, y1 = -1;
      for (let i = 0; i < SW * SH; i++) {
        const v = buf[i], o = i * 4;
        if (v === DOT) { d[o + 3] = 0; continue; }
        const c = RGB[String.fromCharCode(v)];
        d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = v === WH ? (light ? 120 : 90) : 255;
        if (v !== WH) { const x = i % SW, y = (i / SW) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      }
      cx.putImageData(img, 0, 0);
      bounds.x0 = x0; bounds.y0 = y0; bounds.x1 = x1; bounds.y1 = y1;
      return cv;
    }
    return { paint, bounds };
  }

  /* -------------------------------------------------------------- Glyphs */
  const GLYPH = {
    z: ['##.', '.#.', '.##'],
    purr: ['.#...', '#.#.#', '...#.'],
    bang: ['#', '#', '#', '.', '#'],
    heart: ['.#.#.', '#####', '.###.', '..#..'],
    spark: ['.#.', '###', '.#.'],
    bit: ['##', '##'],
    dot: ['##.##.##', '##.##.##'],
  };

  /* --------------------------------------------------------------- Brain */
  function create(opts) {
    const { phone, layer, hit, getCtx } = opts;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const g = layer.getContext('2d');
    const pix = SpriteCat();
    const A = { base: 'sit', eyes: 'open', gaze: 0, ears: 'up', tail: 0, phase: 0, bob: 0, lick: false, tongue: false, headDy: 0, swing: 0, breath: 0 };
    let Pc = 2, dpr = 1, PW = 0, PH = 0;
    const S = {
      x: 0, y: 0, vx: 0, vy: 0, dir: 1, mode: 'ground', surf: 'perch', t: 0,
      gait: 0, gaitKind: 'walk', turnT: 0, turnTo: 1, crouchT: 0, landT: 0, landHard: 0, jump: null,
      exiting: 0, behav: 'sit', still: 0, idle: 0, sleepT: 0,
      blinkT: 2, blink: 0, earT: 3, earTw: 0, lookT: 2, look: null, lookUntil: 0, glance: null, glanceUntil: 0,
      groomT: rnd(18, 28), groom: 0, purr: 0, startle: 0, happy: 0, sad: 0, stretch: 0, shake: 0, yawn: 0, wake: 0,
      pace: { dir: 1, pause: 0 }, circle: 0, zoom: null, carried: null, theta: 0, thv: 0, fade: 1,
      taps: [], lastActive: 0, settled: false, tailT: 0, tailStep: 0, sub: 0, subT: 0,
    };
    const parts = []; let frameDt = .016;
    let surfs = {}, ctx = {}, lastT = performance.now(), started = false;

    /* ---- geometry from the UI ---- */
    const ids = new WeakMap(); let nextId = 1;
    const idOf = (el) => { let v = ids.get(el); if (!v) { v = 'l' + nextId++; ids.set(el, v); } return v; };
    const rel = (r, pr) => ({ l: r.left - pr.left, r: r.right - pr.left, t: r.top - pr.top, b: r.bottom - pr.top, w: r.width, h: r.height });
    function readSurfaces() {
      const pr = phone.getBoundingClientRect();
      const out = {};
      const add = (id, x1, x2, y, kind, el) => { if (x2 - x1 > 30) out[id] = { id, x1, x2, y, kind, el }; };
      const q = (s) => [...phone.querySelectorAll(s)].find((e) => e.getClientRects().length) || null;   // the one on the screen that is open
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
          if (r.w < 60 || r.t < (opts.top ? opts.top() + catH : sr.t + catH * 0.55) || r.t > sr.b - 8) continue;
          if (el.closest('[data-cat-scroll]') !== scroll && !el.matches('[data-cat-ledge-out]')) continue;
          add(idOf(el), r.l + 6, r.r - 6, r.t, el.dataset.catLedge || 'box', el);
        }
        // Everything else she can stand on: badges, buttons, pills. The app names them; she finds them.
        if (opts.ledges) for (const el of phone.querySelectorAll(opts.ledges)) {
          if (!visible(el) || out[idOf(el)] || el.closest('[inert]')) continue;
          const r = rel(el.getBoundingClientRect(), pr), top = opts.top ? opts.top() : sr.t;
          if (r.w < 44 || r.t < top + catH || r.t > PH - 20) continue;
          const inside = el.closest('[data-cat-scroll]'); if (inside && (inside !== scroll || r.t > sr.b - 10)) continue;
          out[idOf(el)] = { id: idOf(el), x1: r.l + 5, x2: r.r - 5, y: r.t, kind: 'bar', el, small: r.w < 190 };
        }
      }
      out.floor = { id: 'floor', x1: -1e5, x2: 1e5, y: PH - 1, kind: 'floor' };
      return out;
    }

    /* ---- planner: which hop next ---- */
    const far = opts.reach || 1, UP = () => 110 * far * Pc, DOWN = () => 100 * far * Pc, GAP = () => 60 * Pc;
    function hop(u, v) {
      const dy = v.y - u.y;
      if (dy < -UP()) return null;
      const vc = (v.x1 + v.x2) / 2;
      let tx, lx, cost = ctx.working && opts.flying ? 60 + Math.pow(Math.abs(dy) / Pc / 105, 2) * 46 : opts.flying ? 46 + Math.pow(Math.abs(dy) / Pc / 62, 2) * 46 - (v.small ? 14 : 0) + (S.whim ? S.whim(v) : 0) : 30 + Math.abs(dy) * 0.3;
      const ox1 = Math.max(u.x1, v.x1), ox2 = Math.min(u.x2, v.x2);
      if (opts.flying && v.kind !== 'box') {
        const U = opts.flying.unit * Pc, from = S.surf === u.id ? S.x : (u.x1 + u.x2) / 2, pv = Math.min(11 * Pc, (v.x2 - v.x1) / 2), pu = Math.min(7 * Pc, (u.x2 - u.x1) / 2), T = S.taste ? S.taste(v) : { at: .5, run: 1.6 };
        lx = clamp(from + (v.x1 + (v.x2 - v.x1) * T.at - from) * (ctx.working ? .3 : .75), v.x1 + pv, v.x2 - pv); const run = T.run * U;
        const L = clamp(lx - run, u.x1 + pu, u.x2 - pu), Rr = clamp(lx + run, u.x1 + pu, u.x2 - pu), score = (x) => Math.abs(x - from) + Math.abs(Math.abs(lx - x) - run) * 3;
        tx = Math.abs(lx - from) >= run * .7 && Math.abs(lx - from) <= 4 * U ? clamp(from, u.x1 + pu, u.x2 - pu) : score(L) < score(Rr) ? L : Rr;
        if (Math.abs(lx - tx) > 6 * U) return null;
      } else if (ox2 - ox1 > 24) {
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
          // never hop straight back to where she just came from, unless that is where she is going
          if (u.id === fromId && v.id === S.lastLeft && v.id !== goalId && performance.now() - S.leftAt < 4000) continue;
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
      const at = (id, x, behav, extra) => surfs[id] ? Object.assign({ s: id, x: surfs[id].x2 - surfs[id].x1 < 30 * Pc ? (surfs[id].x1 + surfs[id].x2) / 2 : clamp(x, surfs[id].x1 + 14 * Pc, surfs[id].x2 - 14 * Pc), behav }, extra) : null;
      if (S.zoom) return at(S.zoom.s, S.zoom.legs % 2 ? surfs[S.zoom.s].x1 : surfs[S.zoom.s].x2, 'zoom');
      const now = performance.now();
      if (S.prey && (now - S.prey.t > 8000 || !surfs[S.prey.surf])) S.prey = null;
      if (S.linger > now && surfs[S.surf] && S.mode !== 'carried') return { s: S.surf, x: S.x, behav: 'sit' };
      if (S.prey) return { s: S.prey.surf, x: clamp(S.prey.x, surfs[S.prey.surf].x1 + 4 * Pc, surfs[S.prey.surf].x2 - 4 * Pc), behav: 'hunt' };
      if (S.visit && now > S.visit.until) S.visit = null;
      if (S.visit && surfs[S.visit.id]) { const v = surfs[S.visit.id]; return at(v.id, (v.x1 + v.x2) / 2, 'visit'); }   // waits for it to scroll into view
      if (c.roam) { const id = c.roam.id || idOf(c.roam.el), g2 = at(id, c.roam.x, c.roam.behav || 'home'); if (g2) return g2; }   // a page may send her to one of its own ledges
      if (c.tab && c.tab !== 'chat') return at('perch', c.homeX, 'home');
      if (!surfs.dock) return at('perch', c.homeX, 'home');
      if (c.offline) return at('dock', surfs.dock.x1 + 30 * Pc, 'sleep');
      if (c.working && !c.streaming) {
        const w = c.workEl && surfs[idOf(c.workEl)];        // pace on top of the 'Working' card while Annie thinks
        return w ? at(w.id, (w.x1 + w.x2) / 2, 'pace') : at('dock', (surfs.dock.x1 + surfs.dock.x2) / 2, 'pace');
      }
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
        case 'sent': activity(); glanceAt(data, 1.4); if (data && data.el) S.visit = { id: idOf(data.el), until: now + 4500 }; break;
        case 'reply': S.earTw = 0.9; break;
        case 'stopped': activity(); startle(); break;
        case 'approved': activity(); S.happy = 1.6; hopInPlace(5.5 * Pc * 40); spawn('heart', 1); break;
        case 'declined': activity(); S.sad = 1.2; break;
        case 'online': activity(); break;
        case 'offline': break;
        case 'tap': {
          activity();
          if (!data || overCat(data.x, data.y)) break;
          glanceAt(data, 1.2);
          if (!data.empty || S.mode === 'carried' || reduce.matches) break;
          // a tap on empty space is something to catch: she stalks it and pounces
          let under = null;
          for (const sf of Object.values(surfs)) if (sf.kind !== 'floor' && data.x >= sf.x1 && data.x <= sf.x2 && sf.y >= data.y - 6 && (!under || sf.y < under.y)) under = sf;
          if (under) { S.prey = { x: data.x, y: under.y, surf: under.id, t: now }; S.visit = null; }
          break;
        }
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
      const hx = S.x + S.dir * 3 * Pc, hy = S.y - 26 * Pc;
      for (let i = 0; i < n; i++) {
        if (type === 'dust') parts.push({ type, x: S.x + rnd(-8, 8) * Pc, y: S.y - Pc, vx: (Math.random() < 0.5 ? -1 : 1) * rnd(20, 60) * Pc / 2, vy: -rnd(5, 25), t: 0, life: rnd(0.35, 0.6) });
        else parts.push({ type, x: hx + S.dir * rnd(1, 4) * Pc, y: hy - rnd(9, 11) * Pc, vx: S.dir * rnd(4, 10), vy: -rnd(14, 22), t: 0, life: type === 'z' ? 2.2 : type === 'bang' ? 0.7 : type === 'bit' ? .8 : 1.3 });
      }
    }

    /* ---- locomotion ---- */
    const ACC = () => (opts.flying ? 70 : 220) * Pc;
    function speedFor(dist) { if (opts.flying && !S.zoom) return 27 * Pc; return S.zoom ? 120 * Pc : dist > 50 * Pc ? 72 * Pc : 26 * Pc; }
    function beginTurn(to) { S.mode = 'turn'; S.turnT = 0.2; S.turnTo = to; S.vx = 0; }
    function walkTo(tx, dt) {
      const dx = tx - S.x, want = Math.sign(dx) || S.dir;
      if (Math.abs(dx) < 1.2 && Math.abs(S.vx) < 12 * Pc) { S.vx = 0; return true; }
      if (want !== S.dir && Math.abs(S.vx) < 30) { beginTurn(want); return false; }
      const maxV = speedFor(Math.abs(dx)), a = ACC();
      const stopD = (S.vx * S.vx) / (2 * a * 1.3);
      const cur = Math.abs(S.vx);
      let nv = Math.abs(dx) <= stopD + 0.5 ? Math.max(cur - a * 1.3 * dt, 7 * Pc) : Math.min(maxV, cur + a * dt);
      if (cur > maxV) nv = Math.max(maxV, cur - a * 1.3 * dt);
      S.vx = nv * want;
      const nx = S.x + S.vx * dt; if (opts.flying) S.trod = (S.trod || 0) + Math.abs(S.vx * dt) / (opts.flying.unit * Pc);
      if (Math.sign(tx - nx) !== want) { S.x = tx; S.vx = 0; return true; }
      S.x = nx; return false;
    }
    function startJump(h) {
      const to = surfs[h.to]; if (!to) return;
      const dir = Math.sign(h.lx - S.x);
      if (dir && dir !== S.dir && Math.abs(h.lx - S.x) > 6) { beginTurn(dir); return; }
      S.mode = 'crouch'; S.crouchT = opts.flying ? (ctx.working ? .2 : .42) : 0.17 + clamp(Math.abs(to.y - S.y) / (900 * Pc / 2), 0, 0.16); S.crouch0 = S.crouchT;
      S.jump = { to: h.to, lx: h.lx, from: S.surf };
      S.lastLeft = S.surf; S.leftAt = performance.now(); S.hop = null;
      S.vx = 0;
    }
    function launch() {
      const to = surfs[S.jump.to];
      if (!to) { S.mode = 'ground'; return; }
      if (opts.flying && !reduce.matches) {   // the whole jump is planned now, from here to there, and then flown
        const U = opts.flying.unit * Pc, dx = S.jump.lx - S.x; if (Math.abs(dx) > 2) S.dir = Math.sign(dx);
        Object.assign(S.jump, { q: opts.flying.plan(Math.abs(dx) / U, (S.y - to.y) / U), sx: S.x, sy: S.y, U, hit: false }); S.mode = 'jump'; S.jt = 0; S.vx = S.vy = 0; return;
      }
      const G = 2500 * Pc / 2, x0 = S.x, y0 = S.y, x1 = S.jump.lx, y1 = to.y;
      const apex = Math.min(y0, y1) - (S.jump.pounce ? 7 + 0.1 * Math.abs(x1 - x0) / Pc : 14 + 0.12 * Math.abs(x1 - x0) / Pc) * Pc;
      const vy0 = -Math.sqrt(2 * G * (y0 - apex));
      const T = -vy0 / G + Math.sqrt(2 * Math.max(1, y1 - apex) / G);
      S.vy = vy0; S.vx = (x1 - x0) / T; S.mode = 'air'; S.airT = 0; S.jump.T = T;
      if (S.vx) S.dir = Math.sign(S.vx);
      if (reduce.matches) { S.x = x1; S.y = y1; S.surf = to.id; S.mode = 'ground'; S.vx = S.vy = 0; }
    }
    /** Fly the plan. If the page scrolls under her, the arc bends to where the landing spot is now. */
    function jumpStep(dt) {
      const j = S.jump, q = j.q, to = surfs[j.to], from = surfs[j.from]; S.jt += dt;
      if (!to) { S.mode = 'air'; S.jump = null; S.vx = S.dir * 40; S.vy = 0; return; }
      if (from && S.jt < q.t0) j.sy = from.y;
      const k = clamp((S.jt - q.t0) / q.T, 0, 1), now = opts.flying.at(Math.min(S.jt, q.end), q);
      S.x = j.sx + S.dir * now.x * j.U; S.y = j.sy - now.p.y * j.U + (to.y + q.H * j.U - j.sy) * k;
      if (S.jt >= q.t1 && !j.hit) { j.hit = true; S.surf = to.id; if (Math.abs(q.H) > 2.2) spawn('dust', 3); if (j.pounce && S.prey) { S.prey = null; S.happy = 1.6; S.linger = performance.now() + 1800; spawn('spark', 2); haptic(10); } }
      if (S.jt >= q.end) { S.x = j.lx; S.y = to.y; S.surf = to.id; S.mode = 'ground'; S.jump = null; S.still = 0; S.settled = false; S.landedAt = performance.now(); if (opts.onLand) opts.onLand(0); }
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
      if (S.jump && S.jump.pounce && S.prey) {            // caught it
        S.prey = null; S.happy = 1.6; S.landT = Math.max(S.landT, 0.28); S.linger = performance.now() + 1800;   // savour it
        spawn('spark', 2); haptic(10);
      }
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
        case 'jump': jumpStep(dt); break;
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

    /** The bar her place has slid behind, if it has. She steps onto it instead of riding down out of sight. */
    function onBar(y) {
      for (const b of [surfs.dock, surfs.tabs]) if (b && S.surf !== b.id && y >= b.y && S.x >= b.x1 - 4 && S.x <= b.x2 + 4) return b;
      return null;
    }
    /** One long jump straight to a place no chain of hops reaches. */
    function leapTo(to) {
      const G = 2500 * Pc / 2, top = Math.min(S.y, to.y) - 40 * Pc, up = S.y - top, T = Math.sqrt(2 * up / G) + Math.sqrt(2 * (to.y - top) / G);
      const room = Math.min(12 * Pc, (to.x2 - to.x1) / 2), lx = clamp(S.x, to.x1 + room, to.x2 - room);
      S.jump = { to: to.id, lx, from: S.surf }; S.mode = 'air'; S.airT = 0; S.exiting = 0; S.settled = false;
      S.vy = -Math.sqrt(2 * G * up); S.vx = (lx - S.x) / T; if (Math.abs(lx - S.x) > 4) S.dir = Math.sign(lx - S.x);
    }
    function support() {
      const s = surfs[S.surf], bar = opts.flying && s?.kind !== 'floor' && onBar(s ? s.y : S.y);
      if (bar) { S.surf = bar.id; S.y = bar.y; return true; }
      if (!s) { startFall(); return false; }
      const dy = s.y - S.y;
      if (dy > 48 * Math.max(1, Pc / 1.6)) { startFall(); return false; }   // small reflows: ride the surface as it moves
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
        if (S.stretch > 0.3 || S.beat > now) { if (S.beat > now) { S.behav = 'beat'; S.settled = true; S.still = 1; } return; }
        const keep = opts.flying && S.hop && S.hop.from === S.surf && S.hop.goal === gl.s && surfs[S.hop.h.to] ? S.hop.h : null, h = keep || plan(S.surf, gl.s);
        if (opts.flying) S.hop = h ? { h, from: S.surf, goal: gl.s } : null;
        if (h) {
          if (Math.abs(S.x - h.tx) > 3) { S.settled = false; walkTo(h.tx, dt); }
          else startJump(h);
        } else {
          const s = surfs[S.surf];
          if (s.kind === 'box') { S.settled = false; walkTo(S.x < (s.x1 + s.x2) / 2 ? s.x1 - 8 : s.x2 + 8, dt); }
          else if (opts.flying) leapTo(surfs[gl.s]);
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
      if (gl.behav === 'pace') { const sf = surfs[gl.s], room = (sf.x2 - sf.x1) / 2 - 16 * Pc; if (room < 26 * Pc) tx = clamp(tx, gl.x - Math.max(0, room), gl.x + Math.max(0, room)); }
      if (gl.behav === 'hunt') {
        const dx = gl.x - S.x, d = Math.abs(dx);
        if (d <= 70 * Pc) {
          const want = Math.sign(dx) || S.dir;
          if (want !== S.dir && d > 3 * Pc) { S.vx = 0; beginTurn(want); return; }
          S.mode = 'crouch'; S.crouchT = 0.6; S.crouch0 = 0.6; S.vx = 0;      // wiggle, then go
          S.jump = { to: gl.s, lx: gl.x, from: S.surf, pounce: true };
          return;
        }
        tx = gl.x - Math.sign(dx) * 55 * Pc;
      }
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
        if (S.idle > 40 && !opts.flying) S.sleepT += dt;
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
        const from = S.jump && !S.jump.small && S.jump.to !== S.jump.from ? S.jump.from : null;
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
      S.x = c.x - (SCRUFF[0] - CX) * Pc * S.dir; S.y = c.y + (GY - SCRUFF[1]) * Pc;
    }
    function drop() {
      const c = S.carried;
      S.mode = 'air'; S.jump = null;
      S.vx = clamp(c.vx, -550, 550); S.vy = clamp(c.vy, -650, 650);
      S.x = c.x; S.y = c.y + (GY - SCRUFF[1]) * Pc;
      S.carried = null;
    }

    /* ---- which frame to show ---- */
    function animate(dt, now) {
      const sleeping = S.sleepT > 0.6;
      // the web mascot's tail and sub-frame ticker: calm 820ms, busy 210ms, grooming 320ms
      S.tailT += dt; S.subT += dt;
      const tick = ctx.working ? 0.21 : S.groom > 0 ? 0.32 : 0.82;
      if (S.tailT > tick) { S.tailT = 0; S.tailStep = (S.tailStep + 1) % 4; }
      if (S.subT > (S.groom > 0 ? 0.32 : 0.6)) { S.subT = 0; S.sub = (S.sub + 1) % 4; }
      A.tail = [0, 1, 2, 1][S.tailStep];

      const sp = Math.abs(S.vx) / Pc;
      let base = 'sit';
      switch (S.mode) {
        case 'carried': base = 'dangle'; break;
        case 'crouch': base = 'crouch'; break;
        case 'jump': base = 'leap'; break;
        case 'air': base = S.vy < 0 ? 'leap' : 'fall'; if (S.jump && S.jump.small) base = 'crouch'; break;
        case 'land': base = 'land'; break;
        case 'turn': base = 'turn'; break;
        default:
          if (sp > 1) base = sp > 75 ? 'run' : 'walk';
          else if (S.shake > 0) base = 'stand';
          else if (sleeping || (S.behav === 'sleep' && S.sleepT > 0.2)) base = 'sleep';
          else if (S.behav === 'pace') base = 'stand';
          else if (S.groom > 0 && !ctx.working) base = 'groom';
          else base = S.still < 0.22 && S.behav !== 'home' ? 'stand' : 'sit';   // arrive standing, then sit
      }
      if (S.mode === 'ground' && sp > 1) S.gait = (S.gait + dt * (opts.painter ? sp / (base === 'run' ? 34 : 11.5) : base === 'run' ? 2.6 : 1.1 + sp / 40)) % 1;
      A.base = base; A.phase = S.gait;
      const q8 = Math.floor(S.gait * 8) / 8;
      A.bob = base === 'walk' ? ((q8 * 2) % 1 >= 0.5 ? 1 : 0) : base === 'run' ? [0, 1, 2, 1][Math.floor(S.gait * 4) % 4] : 0;
      A.wiggle = S.mode === 'crouch' && S.jump && S.jump.pounce ? 1 + (Math.floor(S.t * 14) % 2) : 0;
      A.lick = base === 'groom' && S.sub % 2 === 1;
      A.tongue = A.lick;
      A.headDy = S.purr > 0 ? -1 : A.lick ? 1 : base === 'walk' && (q8 * 2) % 1 < 0.25 ? 1 : 0;   // head nods on each footfall
      A.breath = base === 'sleep' ? (Math.sin(S.t * 1.7) > 0 ? 1 : 0) : 0;
      A.swing = S.theta || 0;
      A.ears = S.startle > 0 || S.sad > 0 || S.mode === 'carried' ? 'back' : S.earTw > 0.5 ? 'twitch' : 'up';

      // where she looks
      let tgt = null, user = false;
      if (S.mode === 'ground' && !sleeping) {
        if (S.glance && now < S.glanceUntil) tgt = S.glance;
        else if (S.purr > 0 || S.happy > 0) user = true;
        else if (ctx.gaze && S.behav !== 'move' && S.behav !== 'home') tgt = ctx.gaze[S.behav] || null;
        if (!tgt && !user && S.look && now < S.lookUntil) tgt = S.look;
        if (!tgt && !user && S.behav === 'approval' && Math.sin(S.t * 0.9) > 0.82) user = true;
        if (!tgt && !user) {
          S.lookT -= dt;
          if (S.lookT <= 0) { S.lookT = rnd(2.5, 6); const r = Math.random(); S.idleLook = r < 0.35 ? 'user' : { x: rnd(0.05, 0.95) * PW, y: rnd(0.2, 0.8) * PH }; }
          if (S.idleLook === 'user') user = true; else tgt = S.idleLook;
        }
      }
      const sideView = !(base === 'sit' || base === 'groom' || base === 'sleep' || base === 'dangle' || base === 'turn');
      if (sideView) A.gaze = tgt && (tgt.x - S.x) * S.dir < -20 ? -1 : 0;
      else if (user || !tgt) A.gaze = 0;
      else { const dx = (tgt.x - S.x) * S.dir; A.gaze = dx > 30 ? 1 : dx < -30 ? -1 : 0; }

      // eyes
      S.blinkT -= dt;
      if (S.blinkT <= 0) { S.blink = 0.14; S.blinkT = Math.random() < 0.2 ? 0.3 : rnd(2.5, 6); }
      if (S.blink > 0) S.blink -= dt;
      S.earT -= dt;
      if (S.earT <= 0) { S.earT = rnd(4, 10); S.earTw = 0.6; }
      let eyes = 'open';
      if (base === 'sleep' || base === 'groom' || S.pose === 'sleep') eyes = 'closed';
      else if (S.purr > 0 || S.happy > 0) eyes = 'happy';
      else if (S.startle > 0 || S.zoom || S.mode === 'carried' || S.prey) eyes = 'wide';
      else if (S.behav === 'home' && S.idle > 22 && !opts.flying) eyes = 'sleepy';
      if (S.blink > 0 && eyes !== 'happy') eyes = 'closed';
      A.eyes = eyes;

      if (S.behav === 'type' && S.settled && S.t % .22 < dt) spawn('bit', 1);
      if ((S.behav === 'think' ? S.settled : ctx.working && S.behav !== 'type') && S.t % .9 < dt) spawn('dot', 1);
      if ((sleeping || (S.pose === 'sleep' && S.settled)) && S.t % 1.6 < dt) spawn('z', 1);
      if (S.purr > 0 && S.t % 0.45 < dt) spawn('purr', 1);
    }

    /* ---- drawing, in whole device pixels so the art stays crisp ---- */
    function frame() {
      const light = (document.documentElement.dataset.theme || document.documentElement.dataset.app) === 'light';
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, layer.width, layer.height);
      g.imageSmoothingEnabled = false;
      const K = Math.round(Pc * dpr), fx = Math.round(S.x * dpr), fy = Math.round(S.y * dpr);
      const sh = shadowInfo();
      if (sh) {
        const w = Math.max(4, Math.round(sh.w)) * K, sy = Math.round(sh.y * dpr);
        g.fillStyle = light ? `rgba(20,24,30,${0.14 * sh.a})` : `rgba(168,176,184,${0.2 * sh.a})`;
        g.fillRect(fx - Math.round(w / 2), sy - K, w, K);
      }
      const P = opts.painter, cv = P ? P.paint(A, S, frameDt, K) : pix.paint(A, light);
      g.globalAlpha = S.fade;
      const top = fy - (GY + 1) * K;
      if (P) g.drawImage(cv, fx - P.cx * K, fy - P.gy * K, P.w * K, P.h * K);
      else if (S.dir > 0) g.drawImage(cv, fx - CX * K, top, SW * K, SH * K);
      else { g.save(); g.translate(fx, 0); g.scale(-1, 1); g.drawImage(cv, -CX * K, top, SW * K, SH * K); g.restore(); }
      g.globalAlpha = 1;
      drawParticles(light, K);
      if (P) { const q = P.bounds; return placeHit({ l: S.x + (q.x0 - P.cx) * Pc, r: S.x + (q.x1 - P.cx) * Pc, t: S.y + (q.y0 - P.gy) * Pc, b: S.y + Math.min(2, q.y1 - P.gy) * Pc }); }
      const b = pix.bounds;
      if (b.x1 < 0) return placeHit(null);
      const l = S.dir > 0 ? b.x0 - CX : CX - b.x1 - 1, r = S.dir > 0 ? b.x1 + 1 - CX : CX - b.x0;
      placeHit({ l: S.x + l * Pc, r: S.x + r * Pc, t: S.y + (b.y0 - GY - 1) * Pc, b: S.y + (b.y1 - GY) * Pc });
    }
    function drawParticles(light, K) {
      const snap = (v) => Math.round(v * dpr / K) * K;
      if (S.prey) {                                    // the thing she's after: a small twinkling light
        const a = 0.55 + 0.45 * Math.sin(S.t * 9), x = snap(S.prey.x) - K, y = snap(S.prey.y) - 3 * K;
        g.fillStyle = light ? `rgba(40,46,56,${a})` : `rgba(244,246,248,${a})`;
        g.fillRect(x + K, y, K, 3 * K); g.fillRect(x, y + K, 3 * K, K);
      }
      for (const q of parts) {
        const a = 1 - q.t / q.life;
        if (q.type === 'dust') { g.fillStyle = light ? `rgba(90,99,111,${a * 0.6})` : `rgba(156,166,180,${a * 0.55})`; g.fillRect(snap(q.x), snap(q.y), K, K); continue; }
        const gl = GLYPH[q.type]; if (!gl) continue;
        g.fillStyle = q.type === 'heart' ? `rgba(232,150,170,${a})` : light ? `rgba(60,68,80,${a})` : `rgba(214,220,226,${a * 0.85})`;
        for (let r = 0; r < gl.length; r++) for (let c = 0; c < gl[r].length; c++) if (gl[r][c] === '#') g.fillRect(snap(q.x) + c * K, snap(q.y) + r * K, K, K);
      }
    }
    function shadowInfo() {
      let below = null;
      if (S.mode === 'ground' || S.mode === 'land' || S.mode === 'turn' || S.mode === 'crouch') below = surfs[S.surf];
      else for (const s of Object.values(surfs)) if (S.x >= s.x1 && S.x <= s.x2 && s.y >= S.y - 1 && (!below || s.y < below.y)) below = s;
      if (!below || below.kind === 'floor' || S.mode === 'carried') return null;
      const h = Math.max(0, below.y - S.y), b = opts.painter ? opts.painter.bounds : pix.bounds, wide = b.x1 >= 0 ? b.x1 - b.x0 - 3 : 12;
      return { y: below.y, a: clamp(1 - h / (90 * Pc), 0.15, 1), w: clamp(wide * (1 - h / (200 * Pc)), 4, 26) };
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
      const base = Math.min(PW, PH * 0.6) >= 560 ? 1.7 : 1.3;      // CSS px per art pixel, before snapping
      const scale = opts.scale ? opts.scale() : 1;
      Pc = Math.max(1, Math.round(base * scale * dpr)) / dpr;       // whole device pixels: crisp, never blurry
      phone.style.setProperty('--cat-px', Pc + 'px');
      layer.width = Math.round(PW * dpr); layer.height = Math.round(PH * dpr);
      layer.style.width = PW + 'px'; layer.style.height = PH + 'px';
      if (started) frame();                                         // sizing a canvas wipes it, and the next frame is too late
    }
    const sized = new ResizeObserver(resize); sized.observe(phone); let stopped = false;
    resize();

    function loop(t) {
      if (stopped) return;
      const dt = Math.min(0.05, (t - lastT) / 1000); lastT = t;
      frameDt = dt; if (PW && layer.style.opacity !== '0') { step(dt); frame(); }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame((t) => { lastT = t; loop(t); });

    return {
      emit, resize, draw: frame, leapTo,
      stop() { stopped = true; sized.disconnect(); },
      get state() { return { mode: S.mode, surf: S.surf, x: Math.round(S.x), y: Math.round(S.y), behav: S.behav, goal: S.goal && S.goal.s, dir: S.dir, Pc, sleeping: S.sleepT > 0.6, exiting: S.exiting }; },
      surfaces: () => surfs,
      debug: S,
    };
  }

  /* ------------------------------------------------ static renders (lab) */
  function staticCanvas(anim, scale, opts = {}) {
    const pix = SpriteCat();
    const a = Object.assign({ base: 'sit', eyes: 'open', gaze: 0, ears: 'up', tail: 0, phase: 0, bob: 0, headDy: 0, swing: 0, breath: 0 }, anim);
    const src = pix.paint(a, opts.light);
    const crop = opts.crop || { x: 0, y: 0, w: SW, h: SH };
    const out = opts.canvas || document.createElement('canvas');
    out.width = crop.w * scale; out.height = crop.h * scale;
    const c = out.getContext('2d'); c.imageSmoothingEnabled = false; c.clearRect(0, 0, out.width, out.height);
    if (opts.flip) { c.translate(out.width, 0); c.scale(-1, 1); }
    c.drawImage(src, crop.x, crop.y, crop.w, crop.h, 0, 0, crop.w * scale, crop.h * scale);
    return out;
  }

  window.AnnieCat = { create, staticCanvas, SW, SH, CX, GY };
})();
