// The dial: every message is a notch on a wheel, and related messages share a colour and a name. Turn
// it and the chat behind follows, so you read while you turn. Long notches are things you asked for;
// short ones are small talk. It has weight: let go and it rolls on, then settles on a notch.
const R = 330, STEP = 7.2 * Math.PI / 180, HUES = ['#8FB8FF', '#FFB08A', '#C9A7FF', '#6EE7B7', '#FDD663', '#FF9A8F'];
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export const html = `<div class="dial" role="slider" tabindex="0" aria-label="Move through your messages" aria-valuemin="1"><svg class="wheel" viewBox="-196 -14 392 120" aria-hidden="true"><g class="rim"></g></svg>
  <svg class="needle" viewBox="0 0 22 24" aria-hidden="true"><path d="M1 7V1h1V0h1v1h1v1h1v1h1v1h1v1h1v2zM14 7V5h1V4h1V3h1V2h1V1h1V0h1v1h1v6zM10 9h2v15h-2z"/></svg>
  <div class="hub"><span class="hg"></span><strong></strong><small></small></div><button class="dg prev" aria-label="Earlier group"></button><button class="dg next" aria-label="Later group"></button></div>`;

/** list(): [{ el, group, text, when, minor }], oldest first. onTurn(item) is called as each one passes the needle. */
export function mount(root, { list, onTurn }) {
  const $ = (s) => root.querySelector(s), rim = $('.rim'); let items = [], at = 0, v = 0, goal = null, drag = null, now = -1, raf = 0, last = 0, hit = null;
  const groups = () => { const g = []; items.forEach((m, i) => { const p = g[g.length - 1]; if (p && p.name === m.group) p.b = i; else g.push({ name: m.group, a: i, b: i }); }); return g; };
  const hue = new Map(), colour = (g) => { if (!hue.has(g)) hue.set(g, HUES[hue.size % HUES.length]); return hue.get(g); }, P = (a, r) => `${(Math.sin(a) * r).toFixed(1)} ${(R - Math.cos(a) * r).toFixed(1)}`;
  const build = () => {
    rim.innerHTML = groups().map((g) => { const a = (g.a - .36) * STEP, b = (g.b + .36) * STEP; return `<path class="arc" style="--k:${colour(g.name)}" d="M${P(a, R + 2)}A${R + 2} ${R + 2} 0 0 1 ${P(b, R + 2)}"/>`; }).join('') + items.map((m, i) => `<path class="nt ${m.minor ? 'mi' : ''} ${hit && !hit.has(i) ? 'no' : ''}" data-i="${i}" style="--k:${colour(m.group)}" d="M${P(i * STEP, R - 12)}L${P(i * STEP, R - (m.minor ? 25 : 40))}"/>`).join('');
    root.setAttribute('aria-valuemax', items.length);
  };
  const say = (i, quiet) => {
    if (i === now || !items[i]) return; now = i; const m = items[i], g = groups(), k = g.findIndex((x) => i >= x.a && i <= x.b), n = g[k].b - g[k].a + 1; rim.querySelectorAll('.nt').forEach((e) => e.classList.toggle('on', +e.dataset.i === i));
    $('.hub').style.setProperty('--k', colour(m.group)); $('.hg').textContent = m.group + (n > 1 ? `, ${i - g[k].a + 1} of ${n}` : ''); $('.hub strong').textContent = m.text; $('.hub small').textContent = m.when;
    for (const [s, q] of [['.prev', g[k - 1]], ['.next', g[k + 1]]]) { $(s).textContent = q?.name || ''; $(s).hidden = !q; $(s).dataset.to = q ? (s === '.prev' ? q.b : q.a) : ''; $(s).style.setProperty('--k', q ? colour(q.name) : ''); }
    root.setAttribute('aria-valuenow', i + 1); root.setAttribute('aria-valuetext', `${m.group}: ${m.text}`); if (!quiet) { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(m.minor ? 3 : 7); onTurn(m); }
  };
  const draw = () => { rim.setAttribute('transform', `rotate(${(-at * STEP * 180 / Math.PI).toFixed(3)} 0 ${R})`); say(Math.max(0, Math.min(items.length - 1, Math.round(at)))); };
  const tick = (t) => {
    const dt = Math.min(.04, (t - last) / 1000 || .016); last = t; const end = items.length - 1;
    if (!drag) {
      if (goal === null) { v *= Math.exp(-dt * 3.4); if (Math.abs(v) < 2.2) goal = Math.max(0, Math.min(end, Math.round(at + v * .12))); if (at < 0 || at > end) goal = at < 0 ? 0 : end; }
      if (goal !== null) v += ((goal - at) * 150 - v * 21) * dt;      // a spring into the notch
      at += v * dt; if (goal !== null && Math.abs(goal - at) < .002 && Math.abs(v) < .02) { at = goal; v = 0; draw(); raf = 0; return; }
    }
    draw(); raf = requestAnimationFrame(tick);
  };
  const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  const go = (i) => { goal = Math.max(0, Math.min(items.length - 1, i)); if (still()) { at = goal; v = 0; draw(); } else wake(); };

  root.addEventListener('pointerdown', (e) => { if (e.target.closest('.dg')) return; root.setPointerCapture(e.pointerId); drag = { x: e.clientX, at, t: performance.now(), moved: false }; v = 0; goal = null; wake(); });
  root.addEventListener('pointermove', (e) => { if (!drag) return; const d = (drag.x - e.clientX) / (R * STEP * root.clientWidth / 392), t = performance.now(), end = items.length - 1; if (Math.abs(e.clientX - drag.x) > 4) drag.moved = true; let to = drag.at + d; if (to < 0) to *= .35; if (to > end) to = end + (to - end) * .35; v = v * .6 + (to - at) / Math.max(.008, (t - drag.t) / 1000) * .4; drag.t = t; at = to; });
  const up = (e) => { if (!drag) return; const d = drag; drag = null; if (!d.moved && e.type === 'pointerup') { const r = root.getBoundingClientRect(); go(Math.round(at + (e.clientX - r.left - r.width / 2) / (R * STEP * r.width / 392))); } else { v = performance.now() - d.t > 90 ? 0 : Math.max(-26, Math.min(26, v)); wake(); } };
  root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up);
  root.addEventListener('click', (e) => { const b = e.target.closest('.dg'); if (b) go(+b.dataset.to); });
  root.addEventListener('keydown', (e) => { const d = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: -1, ArrowUp: 1, Home: -1e4, End: 1e4 }[e.key]; if (d) { e.preventDefault(); go((goal ?? Math.round(at)) + d); } });
  return {
    /** Read the chat again and stand on the message nearest to what is on screen. */
    open(i) { items = list(); hit = null; build(); now = -1; at = goal = Math.max(0, Math.min(items.length - 1, i)); v = 0; rim.setAttribute('transform', `rotate(${-at * STEP * 180 / Math.PI} 0 ${R})`); say(at, true); },
    /** Dim what does not match and roll to the newest match. Returns how many there are. */
    find(words) { if (!words) { hit = null; build(); now = -1; say(Math.round(at), true); return null; } hit = new Set(items.flatMap((m, i) => ((m.group + ' ' + m.text + ' ' + m.el.textContent).toLowerCase().includes(words) ? [i] : []))); build(); now = -1; say(Math.round(at), true); if (hit.size) go([...hit].reduce((a, b) => (Math.abs(b - at) < Math.abs(a - at) ? b : a))); return hit.size; },
    step(d) { if (!hit?.size) return; const s = [...hit], c = goal ?? Math.round(at); go(s.find((x) => x > c) ?? s[0]); }, go, get index() { return Math.round(at); }, get items() { return items; },
  };
}
