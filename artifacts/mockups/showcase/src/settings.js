// Settings. The look of the app is set by moving the sun; quiet hours by dragging the night to size.
// Every row is something the server or the phone already does, except the ones marked in README.
import { badge, toggle, faceSvg, ears } from './badge.js';
import { ICON, slide } from './pill.js';

const VERSION = '0.2.0', NEXT = '0.3.0';
const row = (name, line, right, id = '') => `<div ${id && `id="${id}"`}><div><b>${name}</b><span>${line}</span></div>${right}</div>`;
const pick = (id, label, opts, on) => `<div class="segm s3" id="${id}" role="radiogroup" aria-label="${label}" style="grid-template-columns:repeat(${opts.length},1fr)">${opts.map(([v, t]) => `<button role="radio" data-v="${v}" aria-pressed="${v === on}">${t}</button>`).join('')}</div>`;
const BRIEF = [['Weather', 1], ['Calendar', 1], ['Reminders', 1], ['Mail', 1], ['Spending', 0], ['Holidays', 1]];
const hour = (h) => `${h % 12 || 12}<small>${h < 12 ? 'AM' : 'PM'}</small>`;

export const html = `<div class="shead"><button class="round" data-back aria-label="Back">${ICON.back}</button></div><h1 class="stitle">Settings</h1>
  <article class="card me2"><span class="mface">${faceSvg(78, '#14161C', '#6F7A8A', '#C3CBD6')}</span><div><h3>Tola</h3><p>tola@example.com</p>${badge('ok', 'Signed in')}</div></article>
  <h3 class="sh">Look</h3>
  <article class="card look"><div class="skysw" role="slider" tabindex="0" aria-label="Light or dark" aria-valuemin="0" aria-valuemax="1"><i class="st"></i><svg class="hl" viewBox="0 0 372 60" preserveAspectRatio="none" aria-hidden="true"><path class="h2" d="M0 34C60 8 120 20 176 30s120-22 196-6v36H0z"/><path class="h1" d="M0 46c70-18 130 4 196-4s110-12 176 4v14H0z"/></svg><b class="ball"><u></u></b><span class="say3"></span></div>
    <div class="lrow"><b>Theme</b>${pick('sTheme', 'Theme', [['light', 'Light'], ['dark', 'Dark'], ['auto', 'Phone']], 'dark')}</div><div class="lrow"><b>Text</b>${pick('sSize', 'Text size', [['.92', 'Small'], ['1', 'Normal'], ['1.3', 'Large']], '1')}</div></article>
  <h3 class="sh">Quiet hours</h3>
  <article class="card quiet">${ears}<div class="qtop"><div class="qn"><b data-q="0"></b><i>to</i><b data-q="1"></b></div>${toggle(true, 'Quiet hours')}</div>
    <div class="night"><div class="nbar"><i class="nfill"></i>${Array.from({ length: 25 }, (_, i) => `<u class="${i % 6 ? '' : 'six'}"></u>`).join('')}</div><button class="nk" data-k="0" role="slider" aria-label="Quiet from" aria-valuemin="0" aria-valuemax="23"><i class="mo"></i></button><button class="nk" data-k="1" role="slider" aria-label="Quiet until" aria-valuemin="0" aria-valuemax="23"><i class="su"></i></button></div><div class="nl" aria-hidden="true"><span>Noon</span><span>6 PM</span><span>Midnight</span><span>6 AM</span><span>Noon</span></div>
    <p>Annie holds her news overnight and tells you in the morning.</p></article>
  <h3 class="sh">Your brief</h3>
  <article class="card briefs"><p>What she puts in it</p><div class="asin">${BRIEF.map(([n, on]) => `<button aria-pressed="${!!on}">${n}</button>`).join('')}</div></article>
  <h3 class="sh">Annie</h3>
  <article class="card prefs">${row('Let her walk about', 'The small Annie on every screen', toggle(true, 'Let her walk about'), 'sWalk')}${row('Vibrate', 'When you pet her, or a reminder is due', toggle(true, 'Vibrate'))}${row('Ask before sending', 'Email, invites and plans. Always on', badge('ok', 'Always'))}</article>
  <h3 class="sh">Account</h3>
  <article class="card prefs">${row('Passkey', 'Sign in with your face or finger', '<button class="b sm">Add</button>')}${row('This phone', 'Gets alerts. Added 3 December', badge('watch', 'On'))}${row('Export everything', 'Chats, reminders and spending, as JSON', '<button class="b sm" data-x>Export</button>')}${row('Delete my account', 'Everything Annie knows, gone for good', '<button class="b sm d">Delete</button>')}</article>
  <h3 class="sh">This app</h3>
  <article class="card upd"><div class="uv"><span>Version</span><b>${VERSION}</b></div><div class="us">${badge('off', 'Not checked today')}</div><div class="ubar"><i></i></div><div class="un" hidden></div><button class="b p" data-upd>Check for updates</button></article>
  <div class="acts sout"><button class="b">Sign out</button></div>`;

export function mount(page, phone, { theme, size, walk, close, toast }) {
  const $ = (s) => page.querySelector(s), root = document.documentElement; page.querySelectorAll('.segm').forEach((s) => slide(s));
  const press = (box, v) => box.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === v));
  $('[data-back]').onclick = close;

  // ---- sun and moon. Drag the ball, or tap the sky; the new look spreads out from it. ----
  const sky = $('.skysw'), ball = $('.ball'); let k = 1, held = false, moved = false;
  const put = (v, live) => { k = v; sky.classList.toggle('live', !!live); sky.style.setProperty('--k', v.toFixed(3)); };
  const word = () => { const d = root.dataset.app === 'dark'; $('.say3').textContent = d ? 'Dark' : 'Light'; sky.setAttribute('aria-valuenow', d ? 1 : 0); sky.setAttribute('aria-valuetext', d ? 'Dark' : 'Light'); };
  const choose = (v, from = v) => {
    const want = v === 'auto' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : v, swap = () => { theme(want); put(want === 'dark' ? 1 : 0); word(); }; press($('#sTheme'), from);
    if (want === root.dataset.app || !document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return swap();
    const r = sky.getBoundingClientRect(); root.style.setProperty('--vx', r.left + r.width * (want === 'dark' ? .82 : .18) + 'px'); root.style.setProperty('--vy', r.top + r.height * .42 + 'px'); document.startViewTransition(swap);
  };
  const at = (e) => { const r = sky.getBoundingClientRect(); return Math.max(0, Math.min(1, ((e.clientX - r.left) / r.width - .18) / .64)); };
  sky.onpointerdown = (e) => { held = true; moved = false; sky.setPointerCapture(e.pointerId); held = e.clientX; }; sky.onpointermove = (e) => { if (held === false) return; if (Math.abs(e.clientX - held) > 5) moved = true; if (moved) put(at(e), true); };
  sky.onpointerup = (e) => { if (held === false) return; held = false; choose(moved ? (at(e) > .5 ? 'dark' : 'light') : root.dataset.app === 'dark' ? 'light' : 'dark'); if (moved) put(root.dataset.app === 'dark' ? 1 : 0); }; sky.onpointercancel = () => { held = false; put(root.dataset.app === 'dark' ? 1 : 0); };
  sky.onkeydown = (e) => { if (/Arrow|Enter| /.test(e.key)) { e.preventDefault(); choose(e.key === 'ArrowLeft' ? 'light' : e.key === 'ArrowRight' ? 'dark' : root.dataset.app === 'dark' ? 'light' : 'dark'); } };
  $('#sTheme').onclick = (e) => { const b = e.target.closest('button'); if (b) choose(b.dataset.v); }; $('#sSize').onclick = (e) => { const b = e.target.closest('button'); if (b) { press($('#sSize'), b.dataset.v); size(b.dataset.v); } };
  new MutationObserver(() => { const d = root.dataset.app === 'dark'; put(d ? 1 : 0); word(); if ($('#sTheme [aria-pressed=true]')?.dataset.v !== 'auto') press($('#sTheme'), root.dataset.app); }).observe(root, { attributes: true, attributeFilter: ['data-app'] }); put(1); word();

  // ---- quiet hours: the bar runs noon to noon, so a night is one piece ----
  const q = [22, 7], bar = $('.night'), pos = (h) => ((h + 12) % 24) / 24;
  const draw = () => { const a = pos(q[0]), b = pos(q[1]); bar.style.setProperty('--a', a); bar.style.setProperty('--b', b); page.querySelectorAll('[data-q]').forEach((e, i) => { e.innerHTML = hour(q[i]); }); page.querySelectorAll('.nk').forEach((e, i) => { e.setAttribute('aria-valuenow', q[i]); e.setAttribute('aria-valuetext', `${q[i] % 12 || 12} ${q[i] < 12 ? 'AM' : 'PM'}`); }); };
  const setQ = (i, slot) => { const other = Math.round(pos(q[1 - i]) * 24); slot = i ? Math.max(other + 1, Math.min(23, slot)) : Math.max(0, Math.min(other - 1, slot)); const h = (slot + 12) % 24; if (h !== q[i]) { q[i] = h; if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(4); draw(); } };
  page.querySelectorAll('.nk').forEach((n, i) => { n.onpointerdown = (e) => { n.setPointerCapture(e.pointerId); n.on = true; }; n.onpointermove = (e) => { if (!n.on) return; const r = $('.nbar').getBoundingClientRect(); setQ(i, Math.round((e.clientX - r.left) / r.width * 24)); }; n.onpointerup = n.onpointercancel = () => { n.on = false; }; n.onkeydown = (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); setQ(i, Math.round(pos(q[i]) * 24) + d); } }; }); draw();

  page.addEventListener('click', (e) => {
    const t = e.target.closest('.tog'); if (t) { const on = t.getAttribute('aria-checked') !== 'true'; t.setAttribute('aria-checked', on); if (t.closest('.quiet')) t.closest('.quiet').classList.toggle('offq', !on); if (t.closest('#sWalk')) walk(on); }
    const c = e.target.closest('.asin button'); if (c) c.setAttribute('aria-pressed', c.getAttribute('aria-pressed') !== 'true');
  });

  // ---- updates: first check finds nothing, the second finds one, so both can be seen here ----
  const st = $('.us'), btn = $('[data-upd]'), u = $('.upd'), wait = (ms) => new Promise((r) => setTimeout(r, ms)); let seen = 0, busy = false;
  btn.onclick = async () => {
    if (busy) return; busy = true;
    if (u.dataset.s === 'new') { u.dataset.s = 'load'; btn.textContent = 'Downloading'; st.innerHTML = badge('busy', 'Fetching it'); for (let i = 0; i <= 100; i += 4) { u.style.setProperty('--p', i / 100); await wait(70); } u.dataset.s = 'ready'; st.innerHTML = badge('wait', 'Waiting for you'); btn.textContent = 'Restart to finish'; busy = false; return; }
    if (u.dataset.s === 'ready') { $('.uv b').textContent = NEXT; u.dataset.s = ''; $('.un').hidden = true; btn.textContent = 'Check for updates'; st.innerHTML = badge('ok', 'Updated just now'); seen = 0; busy = false; return; }
    u.dataset.s = 'check'; btn.textContent = 'Checking'; st.innerHTML = badge('busy', 'Looking'); await wait(1700); seen++;
    if (seen % 2) { u.dataset.s = ''; btn.textContent = 'Check for updates'; st.innerHTML = badge('ok', 'You have the latest'); } else { u.dataset.s = 'new'; $('.un').hidden = false; $('.un').innerHTML = `<b>${NEXT}</b> is ready. Annie climbs, the menu drops, and you can attach files.`; st.innerHTML = badge('watch', 'New version'); btn.textContent = `Get ${NEXT}`; } busy = false;
  };
  $('[data-x]').onclick = () => toast('Export started', 'OK', () => {});
  return { choose };
}
