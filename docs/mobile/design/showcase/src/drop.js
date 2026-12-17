// Annie's own dropdown, used in place of the phone's. It grows out of the thing you tapped, has her
// ears on its edge, and works with a finger, a keyboard and a screen reader. The real <select> stays
// in the page and keeps the value, so nothing that listens to it has to change.
import { ears } from './badge.js';

let open = null;
/** rows: (option) => { mark, name, line }. host: the box it must stay inside. */
export function drop(select, host, rows) {
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'dropb'; btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-label', select.getAttribute('aria-label')); select.tabIndex = -1; select.setAttribute('aria-hidden', 'true'); select.style.pointerEvents = 'none'; select.after(btn);
  btn.onclick = (e) => {
    e.preventDefault(); if (open) { const same = open.btn === btn; open.close(); if (same) return; }
    const opts = [...select.options], box = document.createElement('div'); box.className = 'dropm'; box.setAttribute('role', 'listbox'); box.tabIndex = -1; let on = select.selectedIndex;
    box.innerHTML = ears + `<div class="dropl">${opts.map((o, i) => { const r = rows(o); return `<div role="option" id="dr${i}" data-i="${i}" aria-selected="${i === on}"><i>${r.mark}</i><span><b>${r.name}</b><small>${r.line}</small></span></div>`; }).join('')}</div>`; host.append(box);
    const a = btn.getBoundingClientRect(), h = host.getBoundingClientRect(), tall = Math.min(316, opts.length * 58 + 12), below = h.bottom - a.bottom - 90 > tall, w = Math.min(286, h.width - 20), x = Math.max(10, Math.min(h.width - w - 10, a.left - h.left - 20));
    Object.assign(box.style, { width: w + 'px', left: x + 'px', height: tall + 'px', top: (below ? a.bottom - h.top + 22 : Math.max(70, a.top - h.top - tall - 8)) + 'px', transformOrigin: `${a.left - h.left - x + a.width / 2}px ${below ? 0 : '100%'}` });
    const list = box.firstElementChild.nextElementSibling, mark = (i) => { on = Math.max(0, Math.min(opts.length - 1, i)); list.querySelectorAll('[data-i]').forEach((r) => r.classList.toggle('cur', +r.dataset.i === on)); const r = list.children[on]; list.scrollTop = r.offsetTop - list.clientHeight / 2 + r.offsetHeight / 2; box.setAttribute('aria-activedescendant', 'dr' + on); };
    const close = () => { open = null; btn.setAttribute('aria-expanded', 'false'); box.classList.remove('on'); removeEventListener('pointerdown', out, true); host.removeEventListener('scroll', scroll, true); setTimeout(() => box.remove(), 220); btn.focus({ preventScroll: true }); };
    const pick = (i) => { if (i !== select.selectedIndex) { select.selectedIndex = i; select.dispatchEvent(new Event('change', { bubbles: true })); } close(); };
    const out = (q) => { if (!box.contains(q.target) && !btn.contains(q.target)) close(); }, scroll = (q) => { if (!box.contains(q.target)) close(); };
    let typed = '', timer; box.onkeydown = (q) => { if (q.key === 'Escape' || q.key === 'Tab') { q.stopPropagation(); close(); } else if (q.key === 'Enter' || q.key === ' ') { q.preventDefault(); pick(on); } else if (q.key === 'ArrowDown' || q.key === 'ArrowUp') { q.preventDefault(); mark(on + (q.key === 'ArrowDown' ? 1 : -1)); } else if (q.key.length === 1) { typed += q.key.toLowerCase(); clearTimeout(timer); timer = setTimeout(() => { typed = ''; }, 700); const i = opts.findIndex((o) => o.textContent.toLowerCase().includes(typed)); if (i >= 0) mark(i); } };
    list.onclick = (q) => { const r = q.target.closest('[data-i]'); if (r) pick(+r.dataset.i); };
    btn.setAttribute('aria-expanded', 'true'); open = { btn, close }; mark(on); void box.offsetWidth; box.classList.add('on'); box.focus({ preventScroll: true }); setTimeout(() => { if (open?.btn !== btn) return; addEventListener('pointerdown', out, true); host.addEventListener('scroll', scroll, true); }, 60);
  };
}
