// Integrations: services as a wall of flush blocks. Each block is drawn for its service; a connected
// block is in colour, an unconnected one is only an outline. Annie (2D here) walks the seams between
// rows, and can be picked up and put down on another block, which then says what she did there.
import '../../../annie-cat.js';
import { badge, toggle, faceSvg, ears } from './badge.js';
import { FRAMES } from './cat-data.js';
import { Plane, Bubble } from './icons2.js';

const px = (rows, map, s, x = 0, y = 0) => rows.map((r, j) => [...r].map((c, i) => (map[c] ? `<rect x="${x + i * s}" y="${y + j * s}" width="${s - (map.gap || 0)}" height="${s - (map.gap || 0)}" rx="${map.rx || 0}" fill="${map[c]}"/>` : '')).join('')).join('');
// A contribution graph whose busiest days are Annie.
const graph = () => { const f = FRAMES[0], G = { a: '#2ea44f', b: '#7ee787', c: '#1f7a3a', d: '#0f5328', e: '#0f5328', f: '#d6ffdf', g: '#aff5b4', i: '#0f5328', j: '#7ee787' }; let o = ''; for (let y = 0; y < 13; y++) for (let x = 0; x < 19; x++) { const c = f[y]?.[x + 5 - 3 + 1] || '.'; o += `<rect x="${x * 9.2}" y="${y * 9.2}" width="7.4" height="7.4" rx="1.6" fill="${G[c] || 'rgba(255,255,255,.07)'}"/>`; } return `<svg viewBox="0 0 175 120">${o}</svg>`; };
const ART = {
  google: `<svg viewBox="0 0 210 150"><g transform="rotate(-9 60 92)"><rect x="8" y="48" width="96" height="70" rx="7" fill="#FFF8EE"/><path d="M8 56l48 36 48-36" fill="none" stroke="#E0533F" stroke-width="7" stroke-linejoin="round"/></g><g transform="rotate(6 148 70)"><rect x="106" y="18" width="78" height="86" rx="8" fill="#fff"/><path d="M106 26a8 8 0 018-8h62a8 8 0 018 8v14h-78z" fill="#4D7CF0"/><text x="145" y="88" text-anchor="middle" font-size="44" font-weight="900" fill="#15171d">17</text></g><g transform="translate(84 84)"><rect width="112" height="52" rx="8" fill="#12264a"/>${[14, 22, 17, 30, 26, 38].map((h, i) => `<rect x="${12 + i * 16}" y="${44 - h}" width="10" height="${h}" rx="2" fill="${i === 5 ? '#FFC24D' : '#6EA0FF'}"/>`).join('')}</g></svg>`,
  github: graph(),
  discord: `<svg viewBox="0 0 175 120"><rect x="6" y="8" width="112" height="40" rx="12" fill="#fff"/><path d="M20 44v18l18-16z" fill="#fff"/><rect x="18" y="20" width="76" height="6" rx="3" fill="#454FBF"/><rect x="18" y="31" width="52" height="6" rx="3" fill="#A9B0F5"/><rect x="56" y="64" width="112" height="46" rx="12" fill="#2D3596"/><path d="M154 106v12l-18-10z" fill="#2D3596"/><g transform="translate(68 76)">${faceInner()}</g><rect x="106" y="78" width="48" height="6" rx="3" fill="#fff"/><rect x="106" y="90" width="34" height="6" rx="3" fill="#8F97EE"/></svg>`,
  calendar: `<svg viewBox="0 0 175 120"><rect x="46" y="10" width="112" height="104" rx="8" fill="#fff" stroke="#D8CDBB" stroke-width="2"/><path d="M46 18a8 8 0 018-8h96a8 8 0 018 8v16H46z" fill="#E5533F"/>${Array.from({ length: 21 }, (_, i) => { const x = 55 + (i % 7) * 14.2, y = 45 + Math.floor(i / 7) * 21; return i === 10 ? `<rect x="${x - 2}" y="${y - 2}" width="14" height="16" rx="3" fill="#14161C"/>` : `<rect x="${x}" y="${y}" width="10" height="12" rx="2" fill="${[3, 8, 15].includes(i) ? '#F2B8AE' : '#EEE7DA'}"/>`; }).join('')}</svg>`,
  treg: `<svg viewBox="0 0 175 120"><g fill="none" stroke="currentColor" stroke-width="2.5" stroke-dasharray="5 5" stroke-linejoin="round">${[30, 48, 40, 66, 58, 88].map((h, i) => `<rect x="${22 + i * 24}" y="${112 - h}" width="16" height="${h}" rx="3"/>`).join('')}</g></svg>`,
  tools: `<svg viewBox="0 0 175 120"><g fill="#0E221E"><rect x="76" y="14" width="92" height="96" rx="10"/></g>${[0, 1, 2, 3, 4, 5].map((i) => { const x = 88 + (i % 2) * 38, y = 24 + Math.floor(i / 2) * 28; return `<rect x="${x}" y="${y}" width="30" height="20" rx="5" fill="${i < 4 ? '#57C7A5' : '#2B5348'}"/><rect x="${x + 8}" y="${y + 7}" width="3.5" height="7" fill="#0E221E"/><rect x="${x + 18}" y="${y + 7}" width="3.5" height="7" fill="#0E221E"/>`; }).join('')}<path d="M86 62H52c-16 0-16-26-32-26H0" fill="none" stroke="#FFC24D" stroke-width="5"/><rect x="66" y="52" width="22" height="20" rx="4" fill="#FFC24D"/></svg>`,
  friends: `<svg viewBox="0 0 175 120"><g transform="translate(34 46) scale(4.6)">${faceInner('#E9D9C2', '#B79C7C', '#fff', '#2A2E35')}</g><g transform="translate(100 34) scale(5.4)">${faceInner()}</g></svg>`,
};
function faceInner(...c) { return faceSvg(1, ...c).replace(/^<svg[^>]*>|<\/svg>$/g, ''); }

// What each service may do. Only what the server's code and permissions support today.
export const SERVICES = [
  { id: 'google', name: 'Google', line: 'Gmail, Calendar and Search Console', st: ['ok', 'Connected'], fact: 'Read 12 new emails this morning', as: 'ife@example.com', can: ['Read your email, calendar and site stats', 'Star emails for you'], ask: ['Send an email', 'Add or move an event'], off: 'Calendar, email and your brief will stop using Google. Reminders and chats stay.' },
  { id: 'github', name: 'GitHub', line: 'Private repos, read only', st: ['ok', 'Connected'], fact: '2 reviews are waiting for you', as: 'ife-dev', can: ['Read your repositories, issues and pull requests'], ask: [], off: 'Annie stops seeing private repos. Public ones still work.' },
  { id: 'discord', name: 'Discord', line: 'Alerts go to #annie', st: ['ok', 'Connected'], fact: 'Posted 3 alerts this week', as: '#annie', can: ['Post your alerts to one channel'], ask: [], off: 'Alerts stop going to #annie. They still reach this phone.' },
  { id: 'calendar', name: 'Apple Calendar', line: 'iCloud, Fastmail, Nextcloud', st: ['wait', 'Sign in again'], fact: 'iCloud stopped answering on Tuesday', as: 'ife@icloud.com', can: ['Read your events'], ask: ['Add an event'], off: 'Annie stops seeing these events.' },
  { id: 'treg', name: 'Treg', line: 'TikTok stats and SEO data', st: null, fact: 'Nothing to look at here yet', can: ['Look up TikTok stats and SEO data when you ask'], ask: [], field: 'Treg token' },
  { id: 'tools', name: 'Tool servers', line: '1 server, 6 tools', st: ['ok', 'Connected'], fact: 'Used 4 tools this week', as: 'home.example.com', can: ['Use any tool the server offers'], ask: [], off: 'Annie loses these 6 tools.' },
  { id: 'friends', name: 'Friends’ Annies', line: 'Ada and Tobi', st: ['ok', '2 friends'], fact: 'Ada’s Annie suggested Friday', as: '2 friends', can: ['Compare free times with a friend’s Annie. Neither sees the other’s calendar'], ask: ['Agree a plan'], off: 'You can’t plan together until you invite them again.' },
];
const by = Object.fromEntries(SERVICES.map((s) => [s.id, s]));
const block = (id) => { const s = by[id]; return `<button class="blk ${id} ${s.st ? '' : 'none'}" data-s="${id}"><span class="bart" aria-hidden="true">${ART[id]}</span><span class="bt"><b>${s.name}</b><span class="ln">${s.line}</span><span class="fact">${s.fact}</span></span>${s.st ? badge(...s.st) : '<span class="plus">Connect</span>'}</button>`; };
const row = (...ids) => `<div class="brow n${ids.length}" data-cat-ledge="bar">${ids.map(block).join('')}</div>`;

const map = `<svg viewBox="0 0 392 250" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <rect width="392" height="250" class="wa"/><path class="la" d="M0 0h392v66c-40 10-70-6-104 6s-40 34-86 34-70-26-112-18S34 116 0 118z"/><path class="la" d="M110 162c34-16 78-6 110-14s58-26 98-22 50 18 74 16v108H86c-12-30-6-76 24-88z"/><path class="la" d="M0 160c20-6 44 2 52 18s-8 40-2 72H0z"/>
  <g class="bl">${[[28, 22, 40, 24], [78, 14, 30, 34], [120, 26, 46, 22], [182, 18, 34, 40], [232, 30, 40, 18], [286, 12, 44, 28], [344, 26, 36, 20], [40, 60, 34, 22], [150, 62, 30, 20], [140, 176, 42, 24], [194, 190, 34, 30], [242, 168, 46, 26], [300, 158, 34, 32], [346, 178, 40, 24], [130, 212, 40, 26], [250, 206, 42, 26], [308, 204, 40, 34]].map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4"/>`).join('')}</g>
  <path class="pk" d="M92 56c10-8 30-6 36 4s-4 20-18 20-28-14-18-24z"/><path class="rd" d="M0 52c70-8 120 6 196 2s120-14 196-8M176 0c8 60 26 92 46 148s30 60 34 102M96 186c60-10 180-20 296-14"/><path class="br" d="M206 92c8 24 14 40 18 60"/>
  <g class="paws">${[[98, 52], [124, 55], [150, 56], [176, 58], [196, 76], [206, 100], [215, 126], [224, 152], [242, 168], [264, 176]].map(([x, y], i) => `<path style="animation-delay:${i * .22}s" transform="translate(${x} ${y}) rotate(${i < 4 ? 92 : i < 8 ? 158 : 112}) scale(1.15)" d="M-3 1h6v3h-6zM-5-2h2v2h-2zM-2-4h2v2h-2zM1-4h2v2H1zM4-2h2v2H4z"/>`).join('')}</g></svg>
  ${[['Home', 'Yaba', 20, 24, 'home'], ['Work', 'Victoria Island', 60, 80, 'work'], ['Mum’s', 'Surulere', 12, 76, 'fam']].map(([n, a, x, y, k]) => `<button class="pin" style="left:${x}%;top:${y}%;--k:var(--${k})" aria-label="${n}, ${a}"><i></i><span><b>${n}</b>${a}</span></button>`).join('')}`;

const step = (t, s) => `<li><b>${t}</b><span>${s}</span></li>`;
const run = (title, when, steps, st) => `<article class="card log"><h3>${title}</h3><p>${when}</p><ol>${steps.map((s) => step(...s)).join('')}</ol>${badge(...st)}</article>`;
const services = `<div class="wall">${row('google')}${row('github', 'discord')}${row('calendar', 'treg')}${row('tools', 'friends')}</div>
  <p class="hint">Hold Annie to carry her to another block.</p>
  <h3 class="sh">Talk to Annie elsewhere</h3>
  <div class="links">
    <article class="card link"><div class="lart" data-art="plane"><canvas></canvas></div><b>Telegram</b><span>Same Annie, same memory</span><button class="b p">Link Telegram</button></article>
    <article class="card link"><div class="lart" data-art="bubble"><canvas></canvas></div><b>Discord</b><span>In your DMs or a server</span><button class="b p">Link Discord</button></article>
  </div>
  <h3 class="sh">Places<span>3 saved</span></h3>
  <article class="card mapc"><div class="map">${map}</div><div class="end" style="padding-top:10px"><button class="b" style="width:100%">Add a place</button></div></article>
  <h3 class="sh">Preferences</h3>
  <div class="card prefs"><div><div><b>Quiet hours</b><span>10 PM to 7 AM. Alerts wait until morning</span></div>${toggle(true, 'Quiet hours')}</div><div><div><b>Morning brief</b><span>Weather, schedule, email, spending</span></div>${toggle(true, 'Morning brief')}</div></div>`;
const activity = `${run('Call mum at 6', 'You asked at 9:38', [['Understood', 'A reminder for today, 6:00 PM'], ['Checked it’s allowed', 'Reminders never need your OK'], ['Saved', 'She’ll also check weather and traffic at 5:30']], ['ok', 'Done'])}
  ${run('Email to Ife', 'You asked at 9:40', [['Understood', 'Tell Ife you’ll be there by 1:30'], ['Wrote a draft', 'Nothing has been sent'], ['Waiting', 'Only you can send it']], ['wait', 'Needs your OK'])}
  ${run('PS5 on Jumia', 'On repeat, 9:39', [['Opened the page', 'jumia.com.ng'], ['Compared prices', 'Down from ₦612,000 to ₦589,000']], ['ok', 'Told you'])}
  <p class="hint">Every step is kept in a record that can’t be changed quietly.</p>`;
export const html = `<div class="segm" role="tablist" data-cat-perch><button role="tab" aria-selected="true" data-p="services">Services</button><button role="tab" aria-selected="false" data-p="activity">Activity</button></div><div class="part" data-part="services">${services}</div><div class="part" data-part="activity" hidden>${activity}</div>`;

const sheetHtml = (s) => `<div class="grab"></div><div class="shh ${s.id}"><h3 id="shT">${s.name}</h3><p>${s.st ? s.as : s.line}</p>${s.st ? badge(...s.st) : ''}</div>
  ${s.st?.[0] === 'wait' ? `<p class="why2">${s.fact}. Your other calendars still work.</p>` : ''}
  <dl class="perm"><dt>She can</dt>${s.can.map((c) => `<dd>${c}</dd>`).join('')}${s.ask.length ? `<dt>She asks first</dt>${s.ask.map((c) => `<dd>${c}</dd>`).join('')}` : ''}</dl>
  ${s.field ? `<label class="fld">${s.field}<input type="text" id="tok" autocomplete="off" placeholder="Paste it here"></label><p class="hint" style="margin:8px 4px 0">Stored encrypted. You can remove it any time.</p>` : `<p class="hint" style="margin:14px 4px 0">If you disconnect: ${s.off}</p>`}
  <div class="acts">${s.st ? `${s.st[0] === 'wait' ? '<button class="b p" data-close>Sign in again</button>' : '<button class="b p" data-close>Done</button>'}<button class="b d" data-close>Disconnect</button>` : '<button class="b p" data-close>Connect</button><button class="b" data-close>Cancel</button>'}</div>`;

export function mount(page, phone, isOpen) {
  const art = { plane: Plane, bubble: Bubble }, stages = [...page.querySelectorAll('[data-art]')].map((e) => art[e.dataset.art](e, e.querySelector('canvas')));
  const sheet = phone.querySelector('#sheet'), scrim = phone.querySelector('#scrim'); let back = null;
  const show = (id) => { const s = by[id]; sheet.innerHTML = sheetHtml(s); sheet.classList.add('on'); scrim.classList.add('on'); sheet.inert = false; back = document.activeElement; sheet.querySelector('[data-close]').focus({ preventScroll: true }); };
  const hide = () => { sheet.classList.remove('on'); scrim.classList.remove('on'); sheet.inert = true; back?.focus({ preventScroll: true }); };
  scrim.onclick = hide; sheet.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) hide(); }); addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
  page.addEventListener('click', (e) => { const b = e.target.closest('.blk'); if (b) show(b.dataset.s); const t = e.target.closest('.tog'); if (t) t.setAttribute('aria-checked', t.getAttribute('aria-checked') !== 'true'); });

  // Annie visits blocks on her own; put down somewhere, she stays a while.
  const layer = phone.querySelector('#catLayer'), hit = phone.querySelector('#catHit'), rows = [...page.querySelectorAll('.brow')]; let want = { row: 0, x: .74, until: 0 }, i = 0;
  const TOUR = [[0, .74], [1, .86], [1, .40], [2, .38], [3, .88], [3, .40], [2, .88], [0, .30]];
  const cat = window.AnnieCat.create({ phone, layer, hit, scale: () => 1.18, onLand() { if (!carried) return; carried = false; const s = cat.state, r = rows.findIndex((q) => cat.surfaces()[s.surf]?.el === q); if (r >= 0) want = { row: r, x: s.x / phone.clientWidth, until: performance.now() + 9000 }; },
    getCtx() {
      const now = performance.now(); if (cat?.state.mode === 'carried') carried = true;
      if (now > want.until) { i = (i + 1) % TOUR.length; want = { row: TOUR[i][0], x: TOUR[i][1], until: now + 6500 }; }
      return { tab: 'integrations', homeX: phone.clientWidth * .5, roam: { el: rows[want.row], x: want.x * phone.clientWidth } };
    } }); let carried = false;
  setInterval(() => {
    if (!isOpen()) return; const view = page.getBoundingClientRect(), away = !rows.some((q) => { const y = q.getBoundingClientRect().top; return y > view.top + 30 && y < view.bottom - 10; }); layer.style.visibility = hit.style.visibility = away ? 'hidden' : ''; const s = cat.state;
    // Scrolled off her ledge? She drops in on a row you can see instead of hiding under the tabs.
    if (s.surf === 'floor' && s.mode !== 'carried') { const top = phone.getBoundingClientRect().top, q = rows.find((x) => { const y = x.getBoundingClientRect().top; return y > view.top + 70 && y < view.bottom - 20; }); if (q) { Object.assign(cat.debug, { mode: 'air', jump: null, vx: 0, vy: 0, exiting: 0, x: phone.clientWidth * .86, y: q.getBoundingClientRect().top - top - 46 }); want = { row: rows.indexOf(q), x: .86, until: performance.now() + 6000 }; } else layer.style.visibility = hit.style.visibility = 'hidden'; }
    const r = cat.surfaces()[s.surf]?.el; let at = null;
    if (r?.classList.contains('brow') && s.mode === 'ground') { const b = phone.getBoundingClientRect(); at = [...r.children].find((c) => { const q = c.getBoundingClientRect(); return s.x >= q.left - b.left && s.x < q.right - b.left; }); }
    page.querySelectorAll('.blk').forEach((c) => c.classList.toggle('here', c === at));
  }, 250);
  return { stages, cat, show, hide };
}
