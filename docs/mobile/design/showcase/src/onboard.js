// Splash, then seven short steps you can play with before signing up. Every step shows a real thing
// Annie does. Next (or a swipe) lowers the sun in journey.js. Tap Annie at any point.
import { Journey, DAY } from './journey.js';
import { still } from './stage.js';
import { badge, cut } from './badge.js';
import { Bell, Calendar, Coin, Envelope } from './icons.js';
import { Page, Clock, Plane, Bubble } from './icons2.js';

export const SPLASH = 1600;                                          // milliseconds, never more than 2 seconds
const wait = (ms) => new Promise((r) => setTimeout(r, still ? Math.min(ms, 60) : ms));
const pic = (a, cls = '') => `<span class="oart ${cls}" data-o="${a}"><canvas></canvas></span>`;
const answer = (id, art, title, big, sub) => `<div class="card oans" data-a="${id}" hidden><div><b>${title}</b><strong>${big}</strong><span>${sub}</span></div>${pic(art)}</div>`;

const STEPS = [
  { t: 'Meet Annie', s: 'She remembers, replies, books and keeps watch, so your head can be somewhere else.', d: '<p class="hintp">Go on, tap her.</p>' },
  { t: 'Say it once', s: 'Ask the way you’d ask a friend. Try one.', d: `<div class="osay"><div class="me" hidden></div>${answer('mum', 'bell', 'Call mum', '6:00 PM', 'She’ll remind you, wherever you are')}${answer('fri', 'cal', 'Friday', '3 things', 'You’re free after 4')}${answer('fx', 'coin', '$50 is', '₦69,233', 'Today’s rate')}</div><div class="chips2"><button data-q="mum">Remind me to call mum at 6</button><button data-q="fri">What’s on Friday?</button><button data-q="fx">$50 in naira</button></div>` },
  { t: 'She reads. You decide', s: 'Gmail, summed up. Replies, drafted. Nothing goes out until you say so.', d: `<div class="card omail"><ul><li><b>Ada</b><span>Invoice for November</span><em>Needs you</em></li><li class="dim"><b>Shop</b><span>50% off everything</span><em>Skipped</em></li></ul><div class="odraft">${pic('mail')}<div><b>Reply to Ada</b><p>“Got it, thank you. I’ll pay it today.”</p><span class="st"></span></div></div><div class="acts"><button class="b p" data-send>Send</button><button class="b" data-no>Not now</button></div></div>` },
  { t: 'Your Annie talks to theirs', s: 'Two Annies find a time that suits you both. Neither sees the other’s calendar.', d: `<div class="chips2"><button data-p="Dinner">Dinner</button><button data-p="Football">Football</button><button data-p="A film">A film</button></div><div class="card oplan" hidden><div><b></b><span></span></div><button class="b p" data-yes>Accept</button></div><div class="otalk" aria-live="polite"></div>` },
  { t: 'Same Annie, every chat', s: 'Start in one place and carry on in another. She keeps up.', d: `<div class="oapps"><button data-c="tg" aria-pressed="true">${pic('plane')}Telegram</button><button data-c="dc" aria-pressed="false">${pic('dc')}Discord</button><button data-c="wa" aria-pressed="false">${pic('wa')}WhatsApp<i>soon</i></button></div><div class="othread" data-c="tg"><p class="q">What’s on today?</p><p class="r"></p></div>` },
  { t: 'She keeps watch', s: 'Prices, pages, deadlines, the weather. You only hear about it when it matters.', d: `<div class="onotes"><button class="card">${pic('page')}<span><b>PS5 is ₦23,000 cheaper</b><span>Jumia, just now</span></span></button><button class="card">${pic('clock')}<span><b>Leave by 10:20</b><span>Traffic to Studio A is slow</span></span></button><button class="card"><canvas class="osign" data-s="rain" width="9" height="9"></canvas><span><b>Rain at 3</b><span>Take an umbrella</span></span></button><div class="odone" hidden>${badge('ok', 'All caught up')}</div></div>` },
  { t: 'Rest. She’s on it', s: 'Try her for a week as a guest, or sign in to keep her.', d: '' },
];
const PLANS = { Dinner: [['l', 'Dinner this week?'], ['r', 'Thursday at 8?'], ['l', 'He’s busy then.'], ['r', 'Friday at 7?'], ['l', 'Friday works.']], Football: [['l', 'Football on Saturday?'], ['r', 'Morning is taken.'], ['l', '4 o’clock?'], ['r', 'She’s in.']], 'A film': [['l', 'Dune this weekend?'], ['r', 'Sunday evening?'], ['l', '7:30, two seats held.'], ['r', 'Perfect.']] };
const PLANNED = { Dinner: ['Dinner with Ada', 'Friday, 7 PM'], Football: ['Football with Ada', 'Saturday, 4 PM'], 'A film': ['Dune with Ada', 'Sunday, 7:30 PM'] };
const REPLY = { tg: 'Lunch with Ife at 1, then you’re free until 6.', dc: 'Lunch with Ife at 1, then you’re free until 6.', wa: 'Almost there. You’ll be able to message me here soon.' };

export const html = `<div id="intro" hidden><canvas class="sky"></canvas><canvas class="world"></canvas><div class="oveil"></div>
  <div class="mark" aria-hidden="true">Annie</div><button class="oskip">Skip</button>
  <button class="opoke" aria-label="Pet Annie"></button><div class="omrr" aria-live="polite"></div>
  ${STEPS.map((p, i) => `<section class="opg" data-i="${i}" hidden><h2>${p.t}</h2><p>${p.s}</p>${p.d}</section>`).join('')}
  <div class="ofoot"><button class="oback" aria-label="Back"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14 5l-7 7 7 7"/></svg></button>
    <svg class="oarc" viewBox="0 0 120 44" role="img"><path class="hz" d="M4 40h112"/><path class="way" d="M10 40A50 34 0 01110 40"/><g class="dot"><circle r="6.5"/></g></svg>
    <button class="b p onext">Next</button></div>
  <div class="ostart"><button class="b p" data-go>Start without an account</button><button class="b" data-go><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path fill="#4285F4" d="M17.6 9.2c0-.6-.1-1.2-.2-1.7H9v3.3h4.8a4.1 4.1 0 01-1.8 2.7v2.2h2.9c1.7-1.6 2.7-3.9 2.7-6.5z"/><path fill="#34A853" d="M9 18c2.4 0 4.5-.8 6-2.2l-2.9-2.2c-.8.5-1.8.9-3.1.9-2.3 0-4.3-1.6-5-3.7H1v2.3A9 9 0 009 18z"/><path fill="#FBBC05" d="M4 10.700a5.400 5.400 0 010-3.400V5H1a9 9 0 000 8z"/><path fill="#EA4335" d="M9 3.600c1.300 0 2.500.5 3.400 1.300L15 2.300A9 9 0 001 5l3 2.300c.7-2.100 2.700-3.700 5-3.700z"/></svg>Continue with Google</button></div></div>`;

export function mount(phone, { done }) {
  const el = phone.querySelector('#intro'), $ = (s, r = el) => r.querySelector(s), pages = [...el.querySelectorAll('.opg')], j = new Journey(el); let i = -1, run = 0, busy = false;
  const MAKE = { bell: Bell, cal: (e, c) => Calendar(e, c, [['WED', 16], ['THU', 17], ['FRI', 18]]), coin: (e, c) => Coin(e, c, '$', '₦'), mail: Envelope, plane: Plane, dc: Bubble, wa: (e, c) => Bubble(e, c, '#2fb573'), page: Page, clock: (e, c) => Clock(e, c, 10) }, art = {};
  el.querySelectorAll('[data-o]').forEach((e) => { const a = MAKE[e.dataset.o](e, e.querySelector('canvas')); a.max = 2; art[e.dataset.o] = a; });

  // ---- the little arc: how much of the day is left ----
  const arc = (s) => { const a = Math.PI * (1 - Math.max(0, s)), n = s > .915; $('.dot').setAttribute('transform', `translate(${60 - Math.cos(Math.PI - a) * 50} ${40 - Math.sin(a) * 34})`); $('.oarc').classList.toggle('moon', n); };
  const place = () => { if (el.hidden) return; const [x, y] = j.spot(), b = $('.opoke'); b.style.left = x * 100 + '%'; b.style.top = y * 100 + '%'; arc(i === 6 ? j.s : Math.min(j.s, .90)); for (const [c, who] of [['l', j.me], ['r', j.her]]) { const [cx] = j.spot(who, 1); el.style.setProperty('--' + c, cx * 100 + '%'); } requestAnimationFrame(place); };

  const reset = [() => {}, (p) => { p.dataset.q = ''; $('.me', p).hidden = true; p.querySelectorAll('.oans').forEach((a) => { a.hidden = true; }); }, (p) => { p.classList.remove('sent'); $('.st', p).innerHTML = badge('wait', 'Needs your OK'); $('.acts', p).hidden = false; art.mail.seal(false); }, (p) => { $('.otalk', p).innerHTML = ''; $('.oplan', p).hidden = true; $('.chips2', p).hidden = false; }, (p) => pickApp(p, 'tg'), (p) => { p.querySelectorAll('.onotes>.card').forEach((c) => c.classList.remove('gone')); $('.odone', p).hidden = true; }, () => {}];
  const show = (n, time) => {
    if (n < 0 || n > 6 || n === i) return; const was = pages[i], p = pages[n], fwd = n > i; i = n; run++; el.dataset.i = n; el.classList.toggle('last', n === 6); $('.oback').style.visibility = n ? '' : 'hidden'; $('.onext').textContent = n === 5 ? 'Good night' : 'Next'; $('.oarc').setAttribute('aria-label', `Step ${n + 1} of 7`); $('.omrr').innerHTML = '';
    if (was) { was.classList.add('out'); was.classList.toggle('down', fwd); setTimeout(() => { was.hidden = true; was.classList.remove('out', 'down'); }, 260); } if (time !== 0) j.go(n, time);
    setTimeout(() => { if (i !== n) return; reset[n](p); p.hidden = false; p.classList.remove('in'); void p.offsetWidth; p.classList.add('in'); p.querySelectorAll('[data-o]').forEach((e) => art[e.dataset.o].replay()); demo(n, p, run); }, was ? 420 : 0);
  };
  // Left alone, each step plays itself once. Touch it and it is yours.
  const demo = async (n, p, r) => { const on = () => r === run; if (n === 1) { await wait(1500); if (on() && !p.dataset.q) ask(p, 'mum'); } if (n === 3) { await wait(2300); if (on() && !$('.otalk', p).children.length) talk(p, 'Dinner'); } };

  const ask = (p, q) => { p.dataset.q = q; const m = $('.me', p); m.textContent = $(`[data-q=${q}]`, p).textContent; m.hidden = false; m.classList.remove('in'); void m.offsetWidth; m.classList.add('in'); p.querySelectorAll('.oans').forEach((a) => { a.hidden = true; }); const r = ++run; wait(520).then(() => { if (r !== run) return; const a = $(`[data-a=${q}]`, p); a.hidden = false; art[a.querySelector('[data-o]').dataset.o].replay(); }); };
  const talk = async (p, what) => {
    const r = ++run, box = $('.otalk', p), plan = $('.oplan', p); box.innerHTML = ''; plan.hidden = true; $('.chips2', p).hidden = true;
    for (const [side, text] of PLANS[what]) { if (r !== run) return; while (box.children.length > 2) box.firstChild.remove(); const b = document.createElement('p'); b.className = side; b.textContent = text; box.append(b); (side === 'l' ? j.me : j.her).act('pleased', .9); await wait(1050); }
    if (r !== run) return; await wait(300); box.innerHTML = ''; $('b', plan).textContent = PLANNED[what][0]; $('span', plan).textContent = PLANNED[what][1]; const y = $('[data-yes]', plan); y.hidden = false; plan.querySelector('.tag')?.remove(); plan.hidden = false;
  };
  const pickApp = (p, c) => { p.querySelectorAll('.oapps button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.c === c)); const t = $('.othread', p); t.dataset.c = c; const a = $('.r', t); a.textContent = REPLY[c]; t.classList.remove('in'); void t.offsetWidth; t.classList.add('in'); const k = { tg: 'plane', dc: 'dc', wa: 'wa' }[c]; art[k]?.replay(); };
  const mrr = (text, st) => { const m = $('.omrr'), [x, y] = j.spot(j.me, i === 6 ? .72 : 1.28); m.style.left = Math.max(22, Math.min(78, x * 100)) + '%'; m.style.top = y * 100 + '%'; m.innerHTML = badge(st, text); clearTimeout(mrr.t); mrr.t = setTimeout(() => { m.innerHTML = ''; }, 1900); };
  const SAY = [['Mrrp.', 'ok'], ['What?', 'watch'], ['Reading.', 'busy'], ['Shh, talking.', 'busy'], ['Long day.', 'watch'], ['Still watching.', 'off'], ['Mm-hm. On it.', 'off']];

  const finish = () => { if (busy) return; busy = true; run++; const [x, y] = [j.orb.position.clone().project(j.cam).x * 50 + 50, 50 - j.orb.position.clone().project(j.cam).y * 50]; el.style.setProperty('--ix', Math.max(0, Math.min(100, x)) + '%'); el.style.setProperty('--iy', Math.max(0, Math.min(100, y)) + '%'); phone.classList.remove('intro'); done(); void el.offsetWidth; el.classList.add('iris'); setTimeout(() => { el.hidden = true; el.classList.remove('iris'); busy = false; }, still ? 0 : 620); };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return; const p = pages[i];
    if (b.matches('.onext')) show(i + 1); else if (b.matches('.oback')) show(i - 1); else if (b.matches('.oskip')) show(6, 2.6); else if (b.matches('[data-go]')) finish();
    else if (b.matches('.opoke')) { if (i < 0) return; j.poke(); navigator.userActivation?.hasBeenActive && navigator.vibrate?.(8); mrr(...SAY[i]); }
    else if (b.dataset.q) ask(p, b.dataset.q); else if (b.dataset.p) talk(p, b.dataset.p);
    else if (b.matches('[data-send]')) { $('.acts', p).hidden = true; p.classList.add('sent'); art.mail.send(); $('.st', p).innerHTML = badge('ok', 'Sent. You said yes'); setTimeout(() => art.mail.seal(true), still ? 0 : 1750); }
    else if (b.matches('[data-no]')) { $('.acts', p).hidden = true; $('.st', p).innerHTML = badge('off', 'Kept for later'); }
    else if (b.matches('[data-yes]')) { b.hidden = true; $('.oplan', p).insertAdjacentHTML('beforeend', badge('ok', 'It’s on')); j.me.act('pleased', 1.6); j.her.act('pleased', 1.6); }
    else if (b.dataset.c) pickApp(p, b.dataset.c); else if (b.matches('.onotes>.card')) { b.classList.add('gone'); if (!p.querySelector('.onotes>.card:not(.gone)')) $('.odone', p).hidden = false; }
  });
  let sx = null; el.addEventListener('pointerdown', (e) => { sx = e.clientX; }); el.addEventListener('pointerup', (e) => { if (sx === null || i < 0) return; const d = e.clientX - sx; sx = null; if (Math.abs(d) > 60) show(i + (d < 0 ? 1 : -1)); });
  addEventListener('keydown', (e) => { if (el.hidden || i < 0) return; if (e.key === 'ArrowRight') show(i + 1); if (e.key === 'ArrowLeft') show(i - 1); });

  /** first: a new person sees the onboarding next. Otherwise the splash opens straight into the app. */
  const play = async (first = true) => {
    phone.classList.add('intro'); pages.forEach((p) => { p.hidden = true; }); Object.assign(j, { page: -1, s: -.3, sFrom: -.3, sTo: -.3, move: 1, close: 1, pull: 0 }); j.me.x = 0; j.me.f = -.1; j.me.p = null; j.me.want = j.me.show = 1; j.her.want = j.her.show = 0; j.me.play([], { x: 0, f: -.10, do: [['idle', 60]] }); j.me.T = 0; i = -1; run++; const r = run; el.hidden = false; el.className = 'splash'; delete el.dataset.i; j.stage.measure(); j.stage.replay(); place(); for (let k = 0; k < 120 && !j.stage.drawn; k++) await new Promise(requestAnimationFrame); await wait(SPLASH); if (r !== run) return;
    if (!first) return finish(); el.classList.remove('splash'); el.classList.add('opening'); j.reveal(); await wait(900); if (r !== run) return; el.classList.remove('opening'); show(0, 0);
  };
  return { play, show: (n) => { if (el.hidden) { play(true); } const k = setInterval(() => { if (i >= 0) { clearInterval(k); if (n !== i) show(n); } }, 60); }, j, get step() { return i; } };
}
export { cut };
