// From the approved mockup (docs/mobile/design/showcase/src/roam.js). Changed: import paths, the places she may stand, and stop().
// What 2D Annie does with her day. One idea: she likes the highest spot on the screen. She starts at
// the bottom, works out a way up over whatever is there (cards, badges, buttons), stops to look about
// between jumps, and settles at the top. There she stays, and every 13 seconds she shifts: lies down,
// washes, looks round, rarely stretches, naps if nobody needs her. Put her at the bottom and she finds
// her way up again, not always by the same route. When Annie has to think, she comes to the input bar.
// She gives way to 3D Annie whenever a scene shows her.
import './annie-cat.js';
import { painter, flying } from './cat2d.js';

export const SHIFT = 13000;                                     // milliseconds between changes at the top
/** Everything she can stand on. A new component joins by being listed here. */
export const LEDGES = '[data-ledge], :has(> [data-card-top]), :has(> [data-card-top]) button, section[aria-labelledby^="set-"] > div';

export function roam(phone, { layer, hit, getTab, typing, ceiling = () => 0 }) {
  let work = null, since = 0, shown = true, tab = null, top = null, carried = false, scrolled = 0, better = 0, arrived = 0, next = 0, shifts = 0, stretched = 0, poseEnd = 0, whim = new Map();
  const now = () => performance.now(), rnd = (a, b) => a + Math.random() * (b - a), S = () => cat.debug;
  const pause = (a, b = a) => { S().beat = now() + rnd(a, b); };
  /** A new climb: every ledge is a little more or less tempting than last time. */
  const restart = (ms = 1300) => { whim = new Map(); fancy = new Map(); S().hop = null; top = null; arrived = 0; shifts = 0; S().pose = null; pause(ms, ms + 500); };
  const highest = () => { let b = null; for (const s of Object.values(cat.surfaces())) if (s.kind !== 'floor' && s.id !== 'perch' && s.x2 - s.x1 > 34 && (!b || s.y < b.y - 2)) b = s; return b; };

  /** Where on a ledge she fancies landing this time, and how long a jump she takes at it. */
  let fancy = new Map(); const taste = (v) => { if (!fancy.has(v.id)) fancy.set(v.id, { at: rnd(.12, .88), run: rnd(1.3, 2.5) }); return fancy.get(v.id); };
  const cat = window.AnnieCat.create({
    phone, layer, hit, scale: () => 1.30, reach: 5, painter: painter(), flying, ledges: LEDGES, top: ceiling,
    onLand() {
      const d = S(), on = cat.surfaces()[d.surf]; d.taste ||= taste; d.whim = (v) => { if (!whim.has(v.id)) whim.set(v.id, rnd(0, 34)); return whim.get(v.id); };
      if (carried) { carried = false; restart(2600); d.shake = .6; return; }
      if (work || !on) return;
      pause(...(on.el?.matches?.('.tag.wait') ? [1900, 2400] : Math.random() < .3 ? [1300, 2100] : [450, 950]));   // a badge that waits for you is worth a look
    },
    getCtx() {
      const W = phone.clientWidth; if (!cat) return { tab: 'x', homeX: W / 2, roam: { id: 'tabs', x: W * .3 } };
      const t = now(), d = S(), map = cat.surfaces(); if (d.mode === 'carried') { carried = true; arrived = 0; d.pose = null; }
      if (tab !== getTab()) { const first = tab === null; tab = getTab(); if (!first) { const b = map.dock || map.tabs; if (b && d.mode !== 'carried') Object.assign(d, { mode: 'ground', jump: null, vx: 0, vy: 0, exiting: 0, surf: b.id, y: b.y, x: Math.max(60, Math.min(W - 60, d.x)) }); } restart(); }
      const base = { tab: 'x', homeX: W / 2 }, ty = getTab() === 'chat' && typing();
      if (work) {
        // Thinking starts wherever she is. Then she comes down to the input bar with it.
        if (d.surf !== 'dock' && t - since < 650 && d.mode === 'ground') { d.beat = t + 60; d.pose = 'think'; } else d.pose = null;
        return { ...base, working: true, roam: { id: map.dock ? 'dock' : 'tabs', x: W * .5, behav: work } };
      }
      // Where is the top now? Scrolling moves it, so she waits for the page to rest before she bothers.
      const hi = highest(); if (!top || !map[top]) { top = hi?.id; arrived = 0; } else if (hi && hi.id !== top && hi.y < map[top].y - 8) { better ||= t; if (t - better > 900 && t - scrolled > 1200) { top = hi.id; arrived = 0; d.pose = null; better = 0; pause(200, 700); } } else better = 0;
      const goal = map[top]; if (!goal) return { ...base, roam: { id: map.dock ? 'dock' : 'tabs', x: W * .4, behav: 'home' } };
      if (t - scrolled < 500 && d.surf !== top && d.mode === 'ground') d.beat = Math.max(d.beat || 0, t + 400);
      if (d.surf === top && d.mode === 'ground' && d.settled) {
        if (!arrived) { arrived = t; next = t + SHIFT; d.spot = d.x - goal.x1; }
        if (d.pose === 'groom' && t > poseEnd) d.pose = null;
        if (t > next) shift(t, d);
      }
      return { ...base, gaze: { beat: { x: (goal.x1 + goal.x2) / 2, y: goal.y }, home: ty || null }, roam: { id: top, x: d.surf === top ? (arrived ? goal.x1 + d.spot : d.x) : (goal.x1 + goal.x2) / 2, behav: 'home' } };
    },
  });

  /** One small change of state. She never leaves her spot for it. */
  function shift(t, d) {
    next = t + SHIFT; shifts++; const was = d.pose;
    if (d.pose === 'sleep' && shifts % 4) return;                // a nap lasts
    if (shifts - stretched > 6 && Math.random() < .5) { stretched = shifts; d.pose = null; d.stretch = 2.4; return; }
    const bag = shifts > 6 ? ['sleep', 'sleep', 'loaf', null] : ['loaf', 'loaf', null, null, 'groom', 'yawn'], pick = bag.filter((p) => p !== was)[Math.floor(Math.random() * bag.filter((p) => p !== was).length)];
    d.pose = null; if (pick === 'yawn') d.yawn = 1.5; else if (pick === 'groom') { d.pose = 'groom'; poseEnd = t + 4900; } else d.pose = pick ?? null;
  }
  const over = new AbortController();
  phone.addEventListener('scroll', () => { scrolled = now(); }, { capture: true, passive: true, signal: over.signal });
  hit.addEventListener('pointerdown', () => { S().pose = null; shifts = 0; next = now() + SHIFT; });
  const floor = setInterval(() => {                                            // never stranded on the floor
    const d = S(), b = cat.surfaces().dock || cat.surfaces().tabs; if (d.surf !== 'floor' || d.mode === 'carried' || !b) return; Object.assign(d, { mode: 'air', jump: null, vx: 0, vy: 0, exiting: 0, x: phone.clientWidth * .4, y: b.y - 40 });
  }, 300);
  return {
    cat,
    /** The page is gone: stop drawing and let go of it. */
    stop() { over.abort(); clearInterval(floor); cat.stop(); },
    /** The element she is on, when she is on one. */
    get at() { const d = S(), e = shown && d.mode === 'ground' ? cat.surfaces()[d.surf]?.el : null; if (!e) return null; const x = d.x + phone.getBoundingClientRect().left; return { el: [...e.querySelectorAll('.blk')].find((b) => { const r = b.getBoundingClientRect(); return x >= r.left && x < r.right; }) || e }; },
    get atBar() { return S().surf === 'dock' && S().mode === 'ground'; },
    /** 'think' or 'type' while Annie works, null when she is done. */
    work(kind) { if (kind && !work) since = now(); work = kind; S().pose = null; if (!kind) { S().happy = 1.5; restart(2400); } },
    /** from: where 3D Annie just was, so the small one carries on from there. */
    show(on, from) { if (on === shown) return; shown = on; layer.style.opacity = on ? 1 : 0; hit.style.visibility = on ? '' : 'hidden'; if (!on) return; const d = S(), m = cat.surfaces(), y = (m.dock || m.tabs)?.y; if (y && d.mode !== 'carried') { Object.assign(d, { mode: 'air', jump: null, vx: 0, vy: from ? -160 : 0, exiting: 0, settled: false, x: from?.x ?? phone.clientWidth * .3, y: from?.y ?? y - 14 }); if (!work) restart(1500); } },
    busy: () => !!work || cat.state.mode === 'carried',
  };
}
