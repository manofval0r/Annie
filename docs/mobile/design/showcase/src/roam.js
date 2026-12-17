// Where 2D Annie goes on each screen. She works her way round what is on screen, card to card, and
// always comes back to the main one. Pick her up and put her down: she stretches, waits a moment,
// moves to the card beside it, then heads home. She gives way to 3D Annie whenever a scene shows her.
import '../../../annie-cat.js';
import { painter } from './cat2d.js';

export function roam(phone, { layer, hit, getTab, stops, typing }) {
  let carried = false, at = null, plan = [], until = 0, work = null, shown = true, tab = null; const now = () => performance.now(), box = (el) => el.getBoundingClientRect();
  const top = () => box(phone).top, view = () => { const p = phone.querySelector('.page:not([hidden]),#chat:not([hidden])'), r = box(p); return [r.top + 34, r.bottom - 14]; };
  // A stop is a card she can stand on: { el, ledge } where ledge is the element whose top edge carries her.
  const open = () => { const [a, b] = view(); return stops(getTab()).filter((s) => { if (!s.ledge) return true; const y = box(s.ledge).top; return y > a && y < b; }); };
  const spot = (s) => { if (!s.ledge) return { id: s.id, x: s.x * phone.clientWidth }; const r = box(s.el), l = box(phone).left; return { el: s.ledge, x: r.left - l + r.width * (s.x || .74) }; };
  const same = (a, b) => a && b && a.key === b.key, go = (s, ms) => { if (!s) return; const was = at; at = s; until = now() + ms; if (was && s.ledge && was.ledge === s.ledge && cat) { const q = spot(s), d = cat.debug; if (d.mode === 'ground') d.prey = { x: q.x, y: box(s.ledge).top - top(), surf: d.surf, t: now() }; } };
  const next = () => { const o = open(); if (!o.length) return; if (plan.length) { const k = plan.shift(), s = k === 'home' ? o[0] : o.find((x) => x.key === k) || o[0]; return go(s, 4200); } const i = o.findIndex((s) => same(s, at)); go(o[(i + 1) % o.length], at ? 3600 + Math.random() * 1600 : 2500); };

  const cat = window.AnnieCat.create({
    phone, layer, hit, scale: () => 1.30, reach: 3.2, painter: painter(),
    onLand() {
      if (!carried) return; carried = false; const d = cat.debug, el = cat.surfaces()[d.surf]?.el, o = open(), l = box(phone).left, on = o.filter((s) => s.ledge && (s.ledge === el)), here = on.find((s) => { const r = box(s.el); return d.x >= r.left - l && d.x <= r.right - l; }) || on[0];
      d.stretch = 2.4; d.prey = null; if (!here) { at = null; until = now() + 4200; plan = ['home']; return; }
      at = { ...here, x: clampX((d.x + l - box(here.el).left) / box(here.el).width) }; until = now() + 4600; const i = o.findIndex((s) => same(s, here)); plan = [o[i % 2 === 1 ? i + 1 : i + 1]?.key || o[i - 1]?.key || 'home', 'home'];
    },
    getCtx() {
      const t = now(); if (cat?.state.mode === 'carried') carried = true; if (tab !== getTab()) { tab = getTab(); at = null; plan = []; until = 0; }
      const dock = getTab() === 'chat', W = phone.clientWidth;
      if (work) return { tab: 'x', homeX: W / 2, working: true, roam: { id: 'dock', x: W * .5, behav: work } };
      const ty = dock && typing(); if (ty) return { tab: 'x', homeX: W / 2, roam: { id: 'dock', x: Math.max(60, Math.min(W - 70, ty.x + 34)), behav: 'watch' }, gaze: { watch: ty } };
      if (!at || t > until) next(); const s = at && spot(at); return { tab: 'x', homeX: W / 2, roam: s ? { ...s, behav: at.behav || 'home' } : { id: dock ? 'dock' : 'tabs', x: W * .5, behav: 'home' } };
    },
  });
  const clampX = (x) => Math.max(.14, Math.min(.86, x));
  setInterval(() => {                                          // scrolled off her ledge: drop in where she can be seen
    const d = cat.debug; if (d.surf !== 'floor' || d.mode === 'carried') return; const o = open(); if (!o.length) return; at = o[o.length - 1]; until = now() + 3000; const s = spot(at), y = at.ledge ? box(at.ledge).top - top() : cat.surfaces()[at.id]?.y; if (y) Object.assign(d, { mode: 'air', jump: null, vx: 0, vy: 0, exiting: 0, x: s.x, y: y - 60 });
  }, 200);
  return {
    cat, get at() { return cat.state.mode === 'ground' && shown ? at : null; },
    /** 'think' or 'type' while Annie works, null when she is done. */
    work(kind) { work = kind; if (!kind) { cat.debug.happy = 1.5; until = now() + 2600; at = null; } },
    show(on) { if (on === shown) return; shown = on; layer.style.opacity = on ? 1 : 0; hit.style.visibility = on ? '' : 'hidden'; if (on) { const d = cat.debug, y = cat.surfaces().dock?.y ?? cat.surfaces().tabs?.y; if (y && d.mode !== 'carried') Object.assign(d, { mode: 'air', jump: null, vx: 60, vy: -260, exiting: 0, x: phone.clientWidth * .45, y: y - 8 }); } },
    busy: () => !!work || !!typing() || cat.state.mode === 'carried',
  };
}
