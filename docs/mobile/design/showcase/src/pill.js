// The marker behind the chosen option. One element that moves, so the eye can follow it. Its leading
// edge arrives first and its trailing edge catches up, which makes it stretch like a cat as it goes.
// It watches the aria state, so nothing has to call it.
export function slide(box, chosen = '[aria-selected=true],[aria-pressed=true],[aria-current=page]') {
  const i = document.createElement('i'); i.className = 'ind'; i.setAttribute('aria-hidden', 'true'); box.classList.add('slides'); box.prepend(i); let px = null;
  const set = () => {
    const b = [...box.querySelectorAll(chosen)].find((e) => e.offsetParent); if (!b) { i.style.opacity = 0; px = null; return; }
    const x = b.offsetLeft, y = b.offsetTop, w = b.offsetWidth, h = b.offsetHeight, right = px === null || x >= px;
    i.classList.toggle('still', px === null); i.classList.toggle('back', !right); px = x;
    Object.assign(i.style, { opacity: 1, left: x + 'px', right: box.clientWidth - x - w + 'px', top: y + 'px', bottom: box.clientHeight - y - h + 'px' });
  };
  new MutationObserver(set).observe(box, { subtree: true, attributes: true, attributeFilter: ['aria-selected', 'aria-pressed', 'aria-current', 'hidden'] });
  new ResizeObserver(() => { px = null; set(); }).observe(box); set(); return set;
}

const svg = (body) => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
/** Line icons in one weight. The classes inside them are the parts that move. */
export const ICON = {
  chat: svg('<path class="bub" d="M5 4h14a2 2 0 012 2v9a2 2 0 01-2 2h-8l-5 4v-4H5a2 2 0 01-2-2V6a2 2 0 012-2z"/><path class="ey" d="M9 9v3M15 9v3"/>'),
  // Work that goes round by itself and comes back done.
  autopilot: svg('<g class="lp"><path d="M20.5 12a8.5 8.5 0 11-2.600-6.100"/><path d="M20.800 2.600v4.400h-4.400"/></g><path class="ck" pathLength="1" d="M8.200 12.200l2.700 2.700 4.900-5.400"/>'),
  integrations: svg('<rect class="t1" x="3.500" y="3.500" width="7" height="7" rx="1.800"/><rect class="t2" x="13.500" y="3.500" width="7" height="7" rx="1.800"/><rect class="t3" x="3.500" y="13.500" width="7" height="7" rx="1.800"/><rect class="t4" x="13.500" y="13.500" width="7" height="7" rx="1.800"/>'),
  menu: svg('<path class="m1" d="M4 8h16"/><path class="m2" d="M4 16h16"/>'),
  gear: svg('<g class="gr"><path d="M12 2.800l1.300 2.600 2.900-.500.800 2.800 2.800.800-.500 2.900L21.500 12l-2.200 1.600.500 2.900-2.800.800-.800 2.800-2.900-.500L12 21.200l-1.300-2.600-2.900.500-.800-2.800-2.800-.800.500-2.900L2.500 12l2.200-1.600-.500-2.900 2.800-.800.800-2.800 2.900.500z"/><circle cx="12" cy="12" r="3.200"/></g>'),
  clip: svg('<path class="cl" d="M20 11.500l-8.200 8.200a5 5 0 01-7.100-7.100l8.500-8.500a3.400 3.400 0 014.800 4.800l-8.400 8.400a1.700 1.700 0 01-2.400-2.400l7.600-7.600"/>'),
  back: svg('<path d="M14.500 5l-7 7 7 7"/>'),
  find: svg('<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L21 21"/>'),
  devices: svg('<rect x="7" y="2.500" width="10" height="19" rx="2.500"/><path d="M10.500 18.500h3"/>'),
  activity: svg('<path d="M12 2.500l8 3v6c0 5-3.400 8.500-8 10-4.600-1.500-8-5-8-10v-6z"/><path d="M8.500 12.500l2.500 2.500 4.500-5"/>'),
  json: svg('<path d="M9 4C6.500 4 7 7 6.800 9c-.1 1.800-1 3-2.800 3 1.800 0 2.700 1.200 2.800 3 .2 2-.3 5 2.200 5M15 4c2.500 0 2 3 2.200 5 .1 1.800 1 3 2.800 3-1.800 0-2.700 1.200-2.800 3-.2 2 .3 5-2.200 5"/>'),
  copy: svg('<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 4.500A1.500 1.500 0 0014.500 3h-9A1.500 1.500 0 004 4.500v11A1.500 1.500 0 005.500 17"/>'),
  fold: svg('<path d="M4 5h16M4 19h16M12 8v3M12 16v-3M9.500 9.500L12 12l2.500-2.500M9.500 14.500L12 12l2.500 2.500"/>'),
  page: svg('<path d="M6 3h8l5 5v13H6zM14 3v5h5"/>'),
  bin: svg('<path d="M4 7h16M9 7V4h6v3M6.500 7l1 13h9l1-13"/>'),
  photo: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M4 17l5-5 4 4 2.500-2.500L20 17"/><circle cx="15.500" cy="9.500" r="1.400"/>'),
  camera: svg('<path d="M4 8h4l1.500-3h5L16 8h4v11H4z"/><circle cx="12" cy="13" r="3.400"/>'),
};

/** The bar's marker: Annie's ears. They hop to the next icon along a real arc, and the icon dips as they land. */
export function hop(bar) {
  const e = document.createElement('i'); e.className = 'hop'; e.setAttribute('aria-hidden', 'true'); e.innerHTML = '<svg viewBox="0 0 22 7"><path d="M1 7V1h1V0h1v1h1v1h1v1h1v1h1v1h1v2zM14 7V5h1V4h1V3h1V2h1V1h1V0h1v1h1v6z"/></svg>'; bar.prepend(e); let was = null;
  const set = (jump) => {
    const b = bar.querySelector('[aria-current=page]'); if (!b) { e.style.opacity = 0; was = null; return; }
    const em = b.querySelector('em'), x = em.offsetLeft + b.offsetLeft + em.offsetWidth / 2, y = em.offsetTop + b.offsetTop; e.style.opacity = 1; e.style.transform = `translate(${x}px,${y}px)`;
    if (jump && was !== null && was !== x && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const h = 10 + Math.abs(x - was) * .07, n = 14, T = 300 + Math.abs(x - was) * .5, from = was;
      e.animate(Array.from({ length: n + 1 }, (_, i) => { const u = i / n; return { transform: `translate(${from + (x - from) * u}px,${y - 4 * h * u * (1 - u)}px) rotate(${(x > from ? 1 : -1) * (u < .5 ? -9 : 9) * Math.sin(u * Math.PI * 2 > Math.PI ? u * Math.PI * 2 - Math.PI : u * Math.PI * 2)}deg)` }; }), { duration: T, easing: 'linear' });
      b.style.setProperty('--wait', T * .55 + 'ms'); b.classList.remove('go'); void b.offsetWidth; b.classList.add('go');
    }
    was = x;
  };
  new MutationObserver((m) => { if (m.some((q) => q.target.matches?.('button'))) set(true); }).observe(bar, { subtree: true, attributes: true, attributeFilter: ['aria-current'] });
  new ResizeObserver(() => { was = null; set(false); }).observe(bar); set(false);
}
