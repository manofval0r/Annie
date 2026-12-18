// Three more chat cards: a cinema ticket, a web page Annie read, and a web page she is watching. Like
// every card, each appears only when the answer calls for it. The fields are the server's own
// (UiCard types "a2a", "browser" and "watcher"), so nothing here asks for data that does not exist.
import { badge, ears, faceSvg } from './badge.js';
import { slide } from './pill.js';

// ---- the ticket: booking at a cinema Annie can book with ----
const ROWS = ['E', 'F', 'G'], TAKEN = ['E3', 'E4', 'E5', 'F3', 'F6', 'G2', 'G7'], TIMES = { '7:00 PM': ['E6', 'E7'], '8:30 PM': ['F4', 'F5'], '10:15 PM': ['G4', 'G5'] };
const code = (s, n = 34) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return Array.from({ length: n }, () => { h = (h * 1103515245 + 12345) >>> 0; return `<i style="width:${1 + (h >> 16) % 4}px"></i>`; }).join(''); };
export const ticket = `<article class="card tkt" data-s="held"><div class="tmain"><div class="film"><span>Grand Cinema IMAX</span><h3>Dune</h3></div><div class="tfacts"><div><small>Tonight</small><b class="tt">8:30<small>PM</small></b></div><div><small>Seats</small><b class="ts">F4, F5</b></div></div></div>
  <div class="tbody"><div class="times" role="group" aria-label="Showtime">${Object.keys(TIMES).map((t) => `<button aria-pressed="${t === '8:30 PM'}">${t}</button>`).join('')}</div>
    <div class="house"><svg class="scr" viewBox="0 0 300 22" aria-hidden="true"><path d="M8 18Q150 -6 292 18"/></svg><div class="seats">${ROWS.map((r) => `<span>${r}</span>${Array.from({ length: 8 }, (_, i) => { const id = r + (i + 1), t = TAKEN.includes(id); return `<button data-seat="${id}" ${t ? 'disabled' : ''} aria-pressed="false" aria-label="Seat ${id}${t ? ', taken' : ''}"></button>`; }).join('')}`).join('')}</div></div>
    <div class="tnote">${badge('watch', 'Held for <span class="left2">9:58</span>')}<p>Your evening is free. Nothing is booked until you say so.</p></div>
    <div class="acts"><button class="b p" data-book>Book 2 seats</button><button class="b" data-nob>Let them go</button></div></div>
  <div class="perf" aria-hidden="true"></div><div class="stub"><div class="bars">${code('dune')}</div><div><b class="cc">Not booked yet</b><span class="cs">Grand Cinema IMAX</span></div></div></article>`;

// Cinemas with no agent: Annie books through their website, in the background, and says where she is.
const STEPS = ['Opened palmscinema.ng', 'Picked Dune, 8:30 PM', 'Chose seats F4 and F5', 'Reached the payment page'];
export const noTicket = `<article class="card tkt bg" data-s="run" data-n="0"><div class="tmain"><div class="film"><span>Palms Cinema · through their website</span><h3>Dune</h3></div><div class="tfacts"><div><small>Tonight</small><b>8:30<small>PM</small></b></div><div><small>Seats</small><b>F4, F5</b></div></div></div>
  <div class="tbody"><div class="bgs">${badge('busy', 'Booking in the background')}<ol class="steps">${STEPS.map((t, i) => `<li data-i="${i}"><i></i><span>${t}</span></li>`).join('')}</ol></div>
    <div class="shotbox"><div class="wbar"><i></i><i></i><i></i><span>palmscinema.ng</span></div><div class="wpg"><u></u><u></u><u></u><b class="mini"></b></div></div>
    <p class="tnote2">You can leave. She tells you when she needs you.</p><div class="acts"><button class="b p" data-pay hidden>Open the pay page</button><button class="b" data-stopbook>Stop</button></div></div>
  <div class="perf" aria-hidden="true"></div><div class="stub"><div class="bars">${code('palms')}</div><div><b class="cc">Not booked yet</b><span class="cs">Palms Cinema</span></div></div></article>`;

// ---- a page she read ----
const win = (domain, body, cls = '') => `<div class="win ${cls}"><div class="wbar"><i></i><i></i><i></i><span>${domain}</span></div><div class="wpage">${body}</div></div>`;
const shop = (price) => `<div class="shot"><u class="ph"><svg viewBox="0 0 120 120" aria-hidden="true"><path d="M44 14c14-6 26 2 27 16l5 62c1 12-10 16-24 14s-20-8-19-20l4-58c0-8 2-12 7-14z" fill="#eef1f6"/><path d="M50 20c10-3 16 3 17 13l4 62" fill="none" stroke="#15171d" stroke-width="9"/><rect x="26" y="100" width="66" height="7" rx="3.500" fill="#15171d"/></svg></u><div><b>PlayStation 5 Slim, 1 TB</b><strong class="wp">${price}</strong><u class="l" style="width:92%"></u><u class="l" style="width:70%"></u><u class="bt2">Add to cart</u></div></div>`;
export const read = `<article class="card web"><div class="pad"><h3 class="lead">PlayStation 5 Slim</h3><p class="sub">₦612,000, in stock, delivered in 3 days. The seller has 4.4 stars from 1,208 people.</p></div>${win('jumia.com.ng', shop('₦612,000'))}
  <div class="wlinks">${[['Reviews', '1,208'], ['Other sellers', '6 from ₦618,500'], ['Returns', '7 days']].map(([a, b]) => `<button><b>${a}</b><span>${b}</span></button>`).join('')}</div><div class="acts"><button class="b p" data-watchit>Watch for changes</button><button class="b">Open page</button></div></article>`;

// ---- a page she is watching ----
export const watch = `<article class="card web pop" data-w="on"><div class="art"><canvas></canvas></div><div class="pad"><h3 class="lead clear">Watching jumia.com.ng</h3><div class="wst">${badge('busy', 'Looking')}</div></div>${win('jumia.com.ng', shop('₦612,000') + '<div class="lens" aria-hidden="true"></div>', 'live2')}
  <div class="wrow"><div><b>Every 5 minutes</b><span class="wl">Checked just now. Nothing has changed</span></div></div><div class="acts"><button class="b p" data-check>Check now</button><button class="b">Open page</button><button class="b d" data-stop>Stop</button></div></article>`;

export function mount(chat, { toast, pageArt, go }) {
  const $ = (s, r = chat) => r.querySelector(s), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  // Ticket. Her face is in the seats she is holding for you.
  const t = $('.tkt'); let seats = [...TIMES['8:30 PM']], left = 598; slide($('.times', t));
  const paint = () => { t.querySelectorAll('[data-seat]').forEach((b) => { const on = seats.includes(b.dataset.seat); b.setAttribute('aria-pressed', on); b.innerHTML = on ? faceSvg(26, '#14161C', '#14161C', '#F4F6F8') : ''; }); $('.ts', t).textContent = seats.length ? [...seats].sort().join(', ') : 'Pick some'; const b = $('[data-book]', t); b.textContent = seats.length ? `Book ${seats.length} seat${seats.length > 1 ? 's' : ''}` : 'Pick a seat'; b.disabled = !seats.length; };
  $('.times', t).onclick = (e) => { const b = e.target.closest('button'); if (!b || t.dataset.s !== 'held') return; $('.times', t).querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); seats = [...TIMES[b.textContent]]; const [h, m] = b.textContent.split(' '); $('.tt', t).innerHTML = `${h}<small>${m}</small>`; left = 600; paint(); };
  $('.seats', t).onclick = (e) => { const b = e.target.closest('[data-seat]'); if (!b || t.dataset.s !== 'held') return; const id = b.dataset.seat; if (seats.includes(id)) seats = seats.filter((x) => x !== id); else if (seats.length < 4) seats.push(id); else toast('Four seats is the most she can hold', 'OK', () => {}); paint(); };
  setInterval(() => { if (t.dataset.s !== 'held' || !t.offsetParent) return; left = Math.max(0, left - 1); const e = $('.left2', t); if (e) e.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; }, 1000);
  $('[data-book]', t).onclick = async () => { t.dataset.s = 'booked'; await wait(420); $('.cc', t).textContent = 'TKT-4F91C2'; $('.cs', t).textContent = 'Show this at the door'; };
  $('[data-nob]', t).onclick = () => { t.dataset.s = 'gone'; $('.cc', t).textContent = 'Seats released'; seats = []; paint(); };
  // Background booking: each step lights in turn. Paying waits for a yes, and she says so.
  const bg = $('.tkt.bg'), steps = [...bg.querySelectorAll('.steps li')]; let run = 0;
  const play = async () => { const r = ++run; bg.dataset.s = 'run'; steps.forEach((x) => x.removeAttribute('data-d')); $('[data-pay]', bg).hidden = true; $('.bgs .tag', bg).outerHTML = badge('busy', 'Booking in the background'); for (let i = 0; i < 3; i++) { await wait(1500); if (r !== run) return; steps[i].dataset.d = 1; bg.dataset.n = i + 1; } await wait(1200); if (r !== run) return; bg.dataset.s = 'ask'; $('.bgs .tag', bg).outerHTML = badge('wait', 'Your turn to pay'); $('.tnote2', bg).innerHTML = '<b>Annie never pays. You do, on the cinema’s own page.</b> She chose the show and the seats and stopped before the payment.'; $('[data-pay]', bg).hidden = false; };
  new IntersectionObserver((es) => { if (es[0].isIntersecting && !bg.dataset.seen) { bg.dataset.seen = 1; play(); } }, { threshold: .5 }).observe(bg);
  $('[data-pay]', bg).onclick = async (e) => { const b = e.currentTarget; if (b.dataset.paid) { b.hidden = true; bg.dataset.s = 'booked'; steps[3].dataset.d = 1; $('.bgs .tag', bg).outerHTML = badge('ok', 'Booked'); $('.cc', bg).textContent = 'PAL-7Q2K9X'; $('.cs', bg).textContent = 'Sent to your email too'; return; } b.dataset.paid = 1; b.textContent = 'I have paid'; $('.bgs .tag', bg).outerHTML = badge('wait', 'Waiting for you to pay'); $('.tnote2', bg).textContent = 'The cinema’s page is open in another tab. Come back here when you have paid.'; };
  $('[data-stopbook]', bg).onclick = () => { run++; bg.dataset.s = 'stopped'; $('.bgs .tag', bg).outerHTML = badge('off', 'Stopped. Nothing paid'); $('[data-pay]', bg).hidden = true; };
  // Watching: in this mockup the first check finds nothing and the second finds a new price.
  const w = $('[data-w]'); let n = 0, busy = false;
  $('[data-check]', w).onclick = async () => { if (busy) return; busy = true; w.dataset.w = 'check'; $('.wst', w).innerHTML = badge('busy', 'Looking'); pageArt.replay(); await wait(1900); n++; if (n % 2) { w.dataset.w = 'on'; $('.wst', w).innerHTML = badge('watch', 'On the lookout'); $('.wl', w).textContent = 'Checked just now. Nothing has changed'; $('.wp', w).textContent = '₦612,000'; } else { w.dataset.w = 'new'; $('.wst', w).innerHTML = badge('wait', 'It changed'); $('.wp', w).innerHTML = '<s>₦612,000</s>₦589,000'; $('.wl', w).textContent = '₦23,000 less than this morning'; } busy = false; };
  $('[data-stop]', w).onclick = (e) => { const off = w.dataset.w !== 'off'; w.dataset.w = off ? 'off' : 'on'; e.target.textContent = off ? 'Start again' : 'Stop'; $('.wst', w).innerHTML = off ? badge('off', 'Stopped') : badge('watch', 'On the lookout'); };
  $('[data-watchit]').onclick = () => go('watch'); setTimeout(() => { if (w.dataset.w === 'on') $('.wst', w).innerHTML = badge('watch', 'On the lookout'); }, 2500); paint();
}
