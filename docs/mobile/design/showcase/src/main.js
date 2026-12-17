import { Weather } from './weather.js';
import { Bell, Envelope, Calendar, Coin } from './icons.js';
import { hub, run, still } from './stage.js';
import { FRAMES } from './cat-data.js';

const $ = (s, r = document) => r.querySelector(s), chat = $('#chat');

// ---- Annie's pixel language: badges, cut-outs, small weather signs ----
const eye = (st, x) => st === 'ok' ? `<path class="eye" d="M${x} 8v-4h2v-2h2v-2h2v2h2v2h2v4h-2v-2h-2v-2h-2v2h-2v2z"/>` : st === 'off' ? `<path class="eye" d="M${x} 5h10v2h-10z"/>` : `<path class="eye" d="M${x} 1h10v8h-10z"/><path class="pu" d="M${x + 3} 3h4v6h-4z"/><path class="lid" d="M${x} 0h10v6h-10z"/>`;
const tag = (st, text) => `<span class="tag ${st}"><svg class="ear" viewBox="0 0 36 8"><path d="M0 8V2h2V0h2v2h2v2h2v2h2v2zM26 8V6h2V4h2V2h2V0h2v2h2v6z"/></svg><svg viewBox="0 0 28 10" aria-hidden="true">${eye(st, 0)}${eye(st, 16)}</svg>${text}</span>`;
const cut = (x, y, w, h, s, css, f = 0) => `<canvas class="cut" data-c="${[x, y, w, h, f]}" width="${w}" height="${h}" style="width:${w * s}px;height:${h * s}px;${css}"></canvas>`;
const ears = '<svg class="cears" viewBox="0 0 76 16" aria-hidden="true"><path d="M0 16V4h4V0h4v4h4v4h4v4h4v4zM56 16v-4h4V8h4V4h4V0h4v4h4v12z"/><path class="in" d="M4 16V8h4v4h4v4zM64 16v-4h4V8h4v8z"/></svg>';
const SIGN = {
  sun: ['....y....', '.y.....y.', '...ooo...', '..ooooo..', 'y.ooooo.y', '..ooooo..', '...ooo...', '.y.....y.', '....y....'],
  moon: ['...mmm...', '.mmm.....', '.mm......', 'mmm......', 'mmm......', 'mmmm...m.', '.mmmmmmm.', '..mmmmm..', '.........'],
  cloud: ['.........', '...www...', '..wwwww..', '.wwwwwww.', 'wwwwwwwww', 'wwwwwwwww', 'sssssssss', '.........', '.........'],
  rain: ['...www...', '..wwwww..', '.wwwwwww.', 'wwwwwwwww', 'sssssssss', '.........', '.r..r..r.', 'r..r..r..', '.........'],
  snow: ['...www...', '..wwwww..', '.wwwwwww.', 'wwwwwwwww', 'sssssssss', '.........', '.w..w..w.', '...w..w..', '.w..w..w.'],
}, SC = { y: '#FFD166', o: '#FFB02E', m: '#E6ECFA', w: '#F4F6F8', s: '#AEB9C8', r: '#7CC8FF' };

const WX = {
  night: ['Clear night', 24, 'Feels like 26°. No rain tonight.', ['moon', 24], ['moon', 23], ['cloud', 23], ['cloud', 22], ['moon', 22]],
  day: ['Sunny', 31, 'Feels like 35°. UV is high until 4.', ['sun', 31], ['sun', 32], ['sun', 32], ['cloud', 31], ['sun', 29]],
  sunset: ['Golden hour', 28, 'Sun sets at 6:42 PM.', ['sun', 28], ['moon', 26], ['moon', 25], ['moon', 25], ['cloud', 24]],
  wind: ['Windy', 27, 'Gusts up to 45 km/h this afternoon.', ['cloud', 27], ['cloud', 27], ['sun', 28], ['cloud', 26], ['cloud', 25]],
  rain: ['Rain', 23, 'Heaviest around 3. Take an umbrella.', ['rain', 23], ['rain', 23], ['rain', 22], ['cloud', 23], ['cloud', 24]],
  snow: ['Snowing', -2, 'About 4 cm by this evening.', ['snow', -2], ['snow', -2], ['snow', -3], ['cloud', -3], ['moon', -4]],
}, HOURS = ['Now', '1 h', '2 h', '3 h', '4 h'], minus = (n) => String(n).replace('-', '−');
const wx = (c) => { const [what, deg, note, ...h] = WX[c]; return `<div class="now"><div class="where">Lagos</div><div class="deg">${minus(deg)}°</div><div class="what">${what}</div><small>${note}</small></div><div class="hours">${h.map(([s, d], i) => `<div>${HOURS[i]}<canvas data-s="${s}" width="9" height="9"></canvas><b>${minus(d)}°</b></div>`).join('')}</div>`; };
const scene = '<canvas class="sky"></canvas><canvas class="world"></canvas>';
const item = (k, time, small, title, label, rest) => `<div class="${k}"><time>${time}${small ? `<small>${small}</small>` : ''}</time><div><b>${title}</b><span><i>${label}</i>${rest ? ', ' + rest : ''}</span></div></div>`;
const ev = (k, time, small, title, label, rest, h) => `<time>${time}<small>${small}</small></time><div class="ev ${k}" style="min-height:${h}px"><b>${title}</b><span><i>${label}</i>, ${rest}</span></div>`;

const turns = [
  ['weather', 'Weather', 'What’s the weather like?', '', `<article class="card sceneCard weather">${scene}<div class="wxt">${wx('night')}</div></article>`],
  ['brief', 'Daily brief', 'Brief me for today', 'Morning. Lunch is the one to plan around.', `<article class="card brief"><div class="band sceneCard">${scene}<div class="date"><h3>Thursday</h3><p>17 December</p></div><div class="wx"><b>31°</b>Sunny, no rain</div></div>
    <section class="sec"><h4>Today <span>3 things</span></h4><div class="day">${ev('w', '10 AM', '1 h', 'Design review', 'Work', 'Studio B', 62)}${ev('h', '1 PM', '1 h 30', 'Lunch with Ife', 'Personal', 'Terra Kulture', 86)}${ev('f', '6 PM', '', 'Call mum', 'Family', 'reminder', 56)}</div></section>
    <div class="soon">${cut(5, 0, 19, 13, 9, 'right:-40px;bottom:-52px;opacity:.9')}<div class="n">8<small>days</small></div><div><strong>Christmas Day</strong><p>Friday 25 December<br>Public holiday</p></div></div>
    <div class="two"><div class="mod"><h4>Unread</h4><div class="big">5</div><ul class="who"><li>Ada <span>Invoice for November</span></li><li>GitHub <span>2 reviews waiting</span></li></ul></div><div class="mod"><h4>Spent</h4><div class="big">$42.50</div><ul class="who"><li>Food <span>$28.00</span></li><li>Transport <span>$14.50</span></li></ul></div></div>
    <div class="end"><div class="acts" style="margin-top:10px"><button class="b p">Plan my day</button><button class="b">Read unread</button></div></div></article>`],
  ['reminder', 'Reminder', 'Remind me to call mum at 6', 'Done.', `<article class="card pop"><div class="cutbox" style="bottom:83px">${cut(5, 1, 19, 10, 8, 'right:14px;bottom:0')}</div><div class="art"><canvas></canvas></div><div class="pad"><h3 class="lead clear">Call mum</h3>${tag('watch', 'On the lookout')}<div class="when">6:00<small>PM</small></div><div class="sub">Today, in 8 hours</div><div class="acts"><button class="b">Change</button><button class="b d">Delete</button></div></div></article>`],
  ['approval', 'Email to approve', 'Tell Ife I’m running late', 'Here’s what I’ll send.', `<article class="card mail pop">${ears}<div class="art" style="width:176px;height:170px;top:-56px;right:-2px"><canvas></canvas></div><div class="pad" style="padding-bottom:0"><h3 class="lead" style="padding-right:160px">Send this email?</h3><span class="st">${tag('wait', 'Needs your OK')}</span></div><div class="paper"><dl><dt>To</dt><dd>ife@example.com</dd><dt>Subject</dt><dd>Running late</dd></dl><p>Hi Ife, I’m stuck in traffic and will be there by 1:30. Sorry! Go ahead and order.</p><svg class="stamp" width="40" height="37" viewBox="0 0 12 11" shape-rendering="crispEdges" fill="#1B1E26"><path d="M3 6h6v1h1v3H9v1H3v-1H2V7h1zM0 3h2v3H0zM3 0h2v4H3zM7 0h2v4H7zM10 3h2v3h-2z"/></svg></div><div class="why">Nothing is sent until you tap Send.</div><div class="acts"><button class="b p" id="send">Send</button><button class="b">Don’t send</button></div></article>`],
  ['calendar', 'Calendar', 'What’s on this week?', 'Friday is your busiest day.', `<article class="card pop">${ears}<div class="art" style="top:-54px;right:4px;width:156px;height:166px"><canvas></canvas></div><div class="pad" style="padding-bottom:0"><h3 class="lead" style="font-size:2em;letter-spacing:-.03em">This week</h3><div class="sub">14 to 20 December</div></div>
    <div class="week mod">${[['M', 14, 'w', 1], ['T', 15, 'w', 1], ['W', 16, 'h', 1], ['T', 17, 'w,h,f', 2], ['F', 18, 'w,w,h'], ['S', 19, 'f'], ['S', 20, '']].map(([d, n, k, s]) => `<div class="${s === 1 ? 'past' : s === 2 ? 'today' : ''}">${d}<b>${n}</b><u>${k.split(',').filter(Boolean).map((c) => `<i class="${c}"></i>`).join('')}</u></div>`).join('')}</div>
    <div class="agenda">
     <div class="aday mod now2"><div class="d">Thu<b>17</b>Today</div><div class="list">${item('w', '10 AM', '1 h', 'Design review', 'Work', 'Studio B')}${item('h', '1 PM', '1 h 30', 'Lunch with Ife', 'Personal', 'Terra Kulture')}<div class="gap">Free from 2:30 to 6:00</div>${item('f', '6 PM', '', 'Call mum', 'Family', 'reminder')}</div></div>
     <div class="aday mod"><div class="d">Fri<b>18</b>Busy</div><div class="list">${item('w', '9 AM', '30 min', 'Stand-up', 'Work', 'Meet')}${item('w', '11 AM', '2 h', 'Launch rehearsal', 'Work', 'Studio A')}${item('h', '7:30 PM', '2 h 30', 'Cinema, Dune', 'Personal', '2 seats')}</div></div>
     <div class="aday mod"><div class="d">Sat<b>19</b></div><div class="list">${item('f', 'All day', '', 'Tobi’s birthday', 'Family', '')}</div></div>
    </div><div class="end"><div class="acts" style="margin-top:10px"><button class="b p">Add event</button></div></div></article>`],
  ['currency', 'Currency', 'Convert $100 to naira', '', `<article class="card pop">${ears}<div class="art"><canvas></canvas></div><div class="pad"><h3 class="lead clear" id="fxT">Dollars to naira</h3><div class="amt" id="fxA">100 US dollars is</div><div class="res" id="fxR">138,466.96<small>NGN</small></div>
    <div class="quick mod" id="fxQ"></div><div class="src">1 USD is 1,384.67 NGN. Checked today, Open ExchangeRate API.</div><div class="acts"><button class="b p">Change amount</button><button class="b" id="swap">Swap</button></div></div></article>`],
  ['holiday', 'Brief on a holiday', 'Brief me for today', 'Merry Christmas. Nothing needs you until 2.', `<article class="card brief holi"><div class="band sceneCard">${scene}<div class="date"><p>Friday 25 December</p><h3>Christmas<br>Day</h3><p>Public holiday</p></div><div class="wx"><b>−2°</b>Snowing</div></div>
    <section class="sec"><h4>Today <span>1 thing</span></h4><div class="day">${ev('f', '2 PM', '3 h', 'Lunch at mum’s', 'Family', 'leave by 1:20', 74)}</div></section>
    <div class="two"><div class="mod"><h4>Unread</h4><div class="big">2</div><ul class="who"><li>Tobi <span>Merry Christmas!</span></li></ul></div><div class="mod"><h4>Next up</h4><div class="big">Mon 28</div><ul class="who"><li>Stand-up <span>9:00</span></li></ul></div></div>
    <div class="end"><div class="acts" style="margin-top:10px"><button class="b p">Plan my day</button><button class="b">Read unread</button></div></div></article>`],
];
chat.innerHTML = turns.map(([id, , me, say, card]) => `<section class="turn" id="t-${id}"><div class="me">${me}</div>${say ? `<p class="say">${say}</p>` : ''}${card}</section>`).join('');

function pixels(root) {
  const dark = document.documentElement.dataset.app === 'dark';
  root.querySelectorAll('canvas[data-s]').forEach((c) => { const x = c.getContext('2d'); SIGN[c.dataset.s].forEach((r, j) => [...r].forEach((p, i) => { if (SC[p]) { x.fillStyle = SC[p]; x.fillRect(i, j, 1, 1); } })); });
  // Big crops of the mascot's own art, in quiet tones of the card itself.
  const A = { a: .14, b: .22, c: .12, d: .055, e: .075, f: .62, g: .52, i: 0, j: .24, h: .05 };
  root.querySelectorAll('canvas[data-c]').forEach((c) => { const [x0, y0, w, h, f] = c.dataset.c.split(',').map(Number), x = c.getContext('2d'), red = c.closest('.soon'); x.clearRect(0, 0, w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const p = FRAMES[f][y0 + j]?.[x0 + i]; if (p && p !== '.') { x.fillStyle = red ? `rgba(60,0,10,${.16 + A[p] * .5})` : dark ? `rgba(200,215,240,${A[p]})` : `rgba(20,30,60,${A[p] * .85})`; x.fillRect(i, j, 1, 1); } } });
}
pixels(document);

async function start() {
  try { await document.fonts.load('900 40px Nunito', '₦$17'); await document.fonts.load('800 40px Nunito', 'DECEMBER'); } catch { /* the fallback font is fine */ }
  const el = (id) => $('#t-' + id), art = (id, make) => { const c = $('.art', el(id)); return make(c, $('canvas', c)); };
  const W = new Weather($('.weather'), { cond: 'night', pop: 40, catX: .42 }), B = new Weather($('#t-brief .band'), { cond: 'day', pop: 34, catX: .62 }), H = new Weather($('#t-holiday .band'), { cond: 'snow', pop: 34, tree: true, catX: .34, focus: .16 });
  const bell = art('reminder', Bell), env = art('approval', Envelope), cal = art('calendar', Calendar), coin = art('currency', Coin);
  const by = { weather: W.stage, brief: B.stage, reminder: bell, approval: env, calendar: cal, currency: coin, holiday: H.stage }, scenes = [W, B, H], mail = $('.mail');
  const mailState = (sent) => { mail.classList.toggle('sent', sent); $('.lead', mail).textContent = sent ? 'Sent to Ife' : 'Send this email?'; $('.st', mail).innerHTML = sent ? tag('ok', 'You said yes, 9:43') : tag('wait', 'Needs your OK'); env.seal(sent); };

  const mid = () => { const r = chat.getBoundingClientRect(), y = r.top + r.height * .42; let best = null, d = 1e9; for (const t of turns) { const q = $('.card', el(t[0])).getBoundingClientRect(), k = y < q.top ? q.top - y : y > q.bottom ? y - q.bottom : 0; if (k < d) { d = k; best = t[0]; } } return best; };
  let cur = null, n = 0;
  run(() => {
    // One Annie at a time: whichever living scene is most in view has her.
    let top = null, s = .12; for (const w of scenes) if (w.stage.seen > s) { s = w.stage.seen; top = w; } for (const w of scenes) w.wantCat = w === top || hub.frozen !== null;
    if (n++ % 10 === 0) { const m = mid(); if (m !== cur) { cur = m; $('#jump').querySelectorAll('button').forEach((b) => b.setAttribute('aria-current', b.dataset.v === m)); } }
    if (env.gone) mailState(true);
  });

  const go = (id) => { const t = el(id), room = chat.clientHeight - t.offsetHeight; chat.scrollTo({ top: Math.max(0, t.offsetTop - Math.max(0, room / 2)), behavior: still ? 'auto' : 'smooth' }); };
  $('#jump').innerHTML = turns.map(([id, name]) => `<button data-v="${id}">${name}</button>`).join('');
  $('#cond').innerHTML = [['night', 'Night'], ['day', 'Sunny'], ['sunset', 'Sunset'], ['wind', 'Windy'], ['rain', 'Rain'], ['snow', 'Snow']].map(([v, l], i) => `<button data-v="${v}" aria-pressed="${!i}">${l}</button>`).join('');
  const sheet = (o) => { $('#panel').classList.toggle('open', o); $('#more').setAttribute('aria-expanded', o); $('#more').textContent = o ? 'Close' : 'Options'; };
  $('#more').onclick = () => sheet(!$('#panel').classList.contains('open'));
  $('#jump').onclick = (e) => { const b = e.target.closest('button'); if (b) { go(b.dataset.v); sheet(false); } };
  const pick = (id, fn) => { $(id).onclick = (e) => { const b = e.target.closest('button'); if (!b) return; $(id).querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); fn(b.dataset.v); sheet(false); }; };
  const setWx = (c) => { W.set(c); const t = $('.wxt'); t.innerHTML = wx(c); pixels(t); };
  pick('#cond', (c) => { setWx(c); go('weather'); });
  pick('#theme', (v) => { document.documentElement.dataset.app = v; pixels(document); });
  pick('#size', (v) => document.documentElement.style.setProperty('--fs', v));
  $('#send').onclick = () => (still || hub.paused ? mailState(true) : env.send());
  $('#replay').onclick = () => { if (cur === 'approval') mailState(false); else by[cur].replay(); sheet(false); };
  $('#pause').onclick = (e) => { hub.paused = !hub.paused; document.body.classList.toggle('paused', hub.paused); e.target.setAttribute('aria-pressed', hub.paused); e.target.textContent = hub.paused ? 'Play motion' : 'Pause motion'; };

  const RATE = 1384.6696, f = (x) => x.toLocaleString('en-US', { minimumFractionDigits: x % 1 ? 2 : 0, maximumFractionDigits: 2 }); let sw = false;
  const quick = () => { $('#fxQ').innerHTML = (sw ? [1000, 5000, 20000, 100000] : [1, 20, 50, 500]).map((a) => `<div><span>${sw ? '₦' : '$'}${f(a)}</span>${sw ? '$' + f(+(a / RATE).toFixed(2)) : '₦' + f(Math.round(a * RATE))}</div>`).join(''); }; quick();
  $('#swap').onclick = () => { sw = !sw; coin.flip(); $('#fxT').textContent = sw ? 'Naira to dollars' : 'Dollars to naira'; $('#fxA').textContent = sw ? '138,466.96 naira is' : '100 US dollars is'; $('#fxR').innerHTML = sw ? '100<small>USD</small>' : '138,466.96<small>NGN</small>'; quick(); };

  // For checking and exporting frames: any card, at any second.
  window.annie = { hub, scenes, by, setWx, jump: (id, y = 0) => { chat.scrollTop = el(id).offsetTop + y; } };
}
start();
