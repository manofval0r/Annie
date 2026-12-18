import { Weather } from './weather.js';
import { Bell, Envelope, Calendar, Coin } from './icons.js';
import { hub, run, still } from './stage.js';
import { badge, ears, cut } from './badge.js';
import * as Auto from './autopilot.js';
import * as Integ from './integrations.js';
import { roam } from './roam.js';
import { ICON, slide, hop } from './pill.js';
import * as Draw from './drawer.js';
import * as Prefs from './settings.js';
import { Empty } from './empty.js';
import * as Cards from './cards.js';
import { drop } from './drop.js';
import * as AppIcon from './appicon.js';
import * as Web from './web.js';
import * as Cmd from './cmd.js';
const WEB = document.documentElement.dataset.mode === 'web';
import { Page } from './icons2.js';
import * as Onb from './onboard.js';
import { lab as catLab } from './lab.js';
import { painter, flying } from './cat2d.js';
import { FRAMES } from './cat-data.js';

const $ = (s, r = document) => r.querySelector(s), chat = $('#chat');

// ---- Annie's pixel language: badges, cut-outs, small weather signs ----
const SIGN = {
  sun: ['....y....', '.y.....y.', '...ooo...', '..ooooo..', 'y.ooooo.y', '..ooooo..', '...ooo...', '.y.....y.', '....y....'],
  moon: ['...mmm...', '.mmm.....', '.mm......', 'mmm......', 'mmm......', 'mmmm...m.', '.mmmmmmm.', '..mmmmm..', '.........'],
  cloud: ['.........', '...www...', '..wwwww..', '.wwwwwww.', 'wwwwwwwww', 'wwwwwwwww', 'sssssssss', '.........', '.........'],
  rain: ['...www...', '..wwwww..', '.wwwwwww.', 'wwwwwwwww', 'sssssssss', '.........', '.r..r..r.', 'r..r..r..', '.........'],
  snow: ['...www...', '..wwwww..', '.wwwwwww.', 'wwwwwwwww', 'sssssssss', '.........', '.w..w..w.', '...w..w..', '.w..w..w.'],
  cal: ['.c.....c.', 'ccccccccc', 'ccccccccc', 'w.w.w.w.w', 'wwwwwwwww', 'w.w.c.w.w', 'wwwwwwwww', 'w.w.w.w.w', 'wwwwwwwww'],
  bell: ['....y....', '...ooo...', '..yoooo..', '..yoooo..', '..yoooo..', '.yoooooo.', '.ooooooo.', '.........', '....s....'],
  coin: ['..ooooo..', '.oyyyyyo.', 'oyyoooyyo', 'oyoyyyyyo', 'oyyoooyyo', 'oyyyyyoyo', 'oyyoooyyo', '.oyyyyyo.', '..ooooo..'],
}, SC = { y: '#FFD166', o: '#FFB02E', m: '#E6ECFA', w: '#F4F6F8', s: '#AEB9C8', r: '#7CC8FF', c: '#E5685F' };

const WX = {
  night: ['Clear night', 24, 'Feels like 26°. No rain tonight.', ['moon', 24], ['moon', 23], ['cloud', 23], ['cloud', 22], ['moon', 22]],
  day: ['Sunny', 31, 'Feels like 35°. UV is high until 4.', ['sun', 31], ['sun', 32], ['sun', 32], ['cloud', 31], ['sun', 29]],
  sunset: ['Golden hour', 28, 'Sun sets at 6:42 PM.', ['sun', 28], ['moon', 26], ['moon', 25], ['moon', 25], ['cloud', 24]],
  wind: ['Windy', 27, 'Gusts up to 45 km/h this afternoon.', ['cloud', 27], ['cloud', 27], ['sun', 28], ['cloud', 26], ['cloud', 25]],
  rain: ['Rain', 23, 'Heaviest around 3. Take an umbrella.', ['rain', 23], ['rain', 23], ['rain', 22], ['cloud', 23], ['cloud', 24]],
  snow: ['Snowing', -2, 'About 4 cm by this evening.', ['snow', -2], ['snow', -2], ['snow', -3], ['cloud', -3], ['moon', -4]],
}, HOURS = ['Now', '1 h', '2 h', '3 h', '4 h'], minus = (n) => String(n).replace('-', '−');
const wx = (c) => { const [what, deg, note, ...h] = WX[c]; return `<div class="now"><div class="where">${c === 'snow' ? 'Toronto' : 'Lagos'}</div><div class="deg">${minus(deg)}°</div><div class="what">${what}</div><small>${note}</small></div><div class="hours">${h.map(([s, d], i) => `<div>${HOURS[i]}<canvas data-s="${s}" width="9" height="9"></canvas><b>${minus(d)}°</b></div>`).join('')}</div>`; };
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
  ['reminder', 'Reminder', 'Remind me to call mum at 6', 'Done.', `<article class="card pop"><div class="cutbox" style="bottom:83px">${cut(5, 1, 19, 10, 8, 'right:14px;bottom:0')}</div><div class="art"><canvas></canvas></div><div class="pad"><h3 class="lead clear">Call mum</h3>${badge('watch', 'On the lookout')}<div class="when">6:00<small>PM</small></div><div class="sub">Today, in 8 hours</div><div class="acts"><button class="b">Change</button><button class="b d">Delete</button></div></div></article>`],
  ['approval', 'Email to approve', 'Tell Ife I’m running late', 'Here’s what I’ll send.', `<article class="card mail pop">${ears}<div class="art" style="width:176px;height:170px;top:-56px;right:-2px"><canvas></canvas></div><div class="pad" style="padding-bottom:0"><h3 class="lead" style="padding-right:160px">Send this email?</h3><span class="st">${badge('wait', 'Needs your OK')}</span></div><div class="paper"><dl><dt>To</dt><dd>ife@example.com</dd><dt>Subject</dt><dd>Running late</dd></dl><p>Hi Ife, I’m stuck in traffic and will be there by 1:30. Sorry! Go ahead and order.</p><svg class="stamp" width="40" height="37" viewBox="0 0 12 11" shape-rendering="crispEdges" fill="#1B1E26"><path d="M3 6h6v1h1v3H9v1H3v-1H2V7h1zM0 3h2v3H0zM3 0h2v4H3zM7 0h2v4H7zM10 3h2v3h-2z"/></svg></div><div class="why">Nothing is sent until you tap Send.</div><div class="acts"><button class="b p" id="send">Send</button><button class="b">Don’t send</button></div></article>`],
  ['calendar', 'Calendar', 'What’s on this week?', 'Friday is your busiest day.', `<article class="card pop">${ears}<div class="art" style="top:-54px;right:4px;width:156px;height:166px"><canvas></canvas></div><div class="pad" style="padding-bottom:0"><h3 class="lead" style="font-size:2em;letter-spacing:-.03em">This week</h3><div class="sub">14 to 20 December</div></div>
    <div class="week mod">${[['M', 14, 'w', 1], ['T', 15, 'w', 1], ['W', 16, 'h', 1], ['T', 17, 'w,h,f', 2], ['F', 18, 'w,w,h'], ['S', 19, 'f'], ['S', 20, '']].map(([d, n, k, s]) => `<div class="${s === 1 ? 'past' : s === 2 ? 'today' : ''}">${d}<b>${n}</b><u>${k.split(',').filter(Boolean).map((c) => `<i class="${c}"></i>`).join('')}</u></div>`).join('')}</div>
    <div class="agenda">
     <div class="aday mod now2"><div class="d">Thu<b>17</b>Today</div><div class="list">${item('w', '10 AM', '1 h', 'Design review', 'Work', 'Studio B')}${item('h', '1 PM', '1 h 30', 'Lunch with Ife', 'Personal', 'Terra Kulture')}<div class="gap">Free from 2:30 to 6:00</div>${item('f', '6 PM', '', 'Call mum', 'Family', 'reminder')}</div></div>
     <div class="aday mod"><div class="d">Fri<b>18</b>Busy</div><div class="list">${item('w', '9 AM', '30 min', 'Stand-up', 'Work', 'Meet')}${item('w', '11 AM', '2 h', 'Launch rehearsal', 'Work', 'Studio A')}${item('h', '7:30 PM', '2 h 30', 'Cinema, Dune', 'Personal', '2 seats')}</div></div>
     <div class="aday mod"><div class="d">Sat<b>19</b></div><div class="list">${item('f', 'All day', '', 'Tobi’s birthday', 'Family', '')}</div></div>
    </div><div class="end"><div class="acts" style="margin-top:10px"><button class="b p">Add event</button></div></div></article>`],
  ['currency', 'Currency', 'Convert $100 to naira', '', `<article class="card pop">${ears}<div class="art"><canvas></canvas></div><div class="pad"><h3 class="lead clear" id="fxT">Dollars to naira</h3><div class="money a"><input id="fxA" inputmode="decimal" autocomplete="off" aria-label="Amount to convert" value="100"><label><span id="fxAc">USD</span><select id="fxAs" aria-label="From currency"></select></label></div><div class="money b2"><input id="fxB" inputmode="decimal" autocomplete="off" aria-label="Converted amount"><label><span id="fxBc">NGN</span><select id="fxBs" aria-label="To currency"></select></label></div>
    <div class="quick mod" id="fxQ"></div><div class="src" id="fxN"></div><div class="acts"><button class="b p" id="fxE">Change amount</button><button class="b" id="swap">Swap</button></div></div></article>`],
  ['g1', '', 'Tell me about godfatherism', 'In Nigerian politics, a godfather is a powerful backer who helps someone into office and expects loyalty or favours in return.', ''],
  ['g2', '', 'How does it affect elections?', 'Candidates can end up chosen by one person instead of by party members, and public money can follow the debt.', ''],
  ['g3', '', 'What has been done about it?', 'The 2022 Electoral Act set rules for party primaries, so candidates are picked in the open and can be challenged in court.', ''],
  ['hi', '', 'Hello, how are you?', 'Awake, mostly. You?', ''],
  ['read', 'Web page', 'What does this Jumia page say about the PS5?', '', Cards.read],
  ['watch', 'Watching a page', 'Tell me if it gets cheaper', 'I’ll keep an eye on it.', Cards.watch],
  ['thx', '', 'Thanks', 'Any time.', ''],
  ['ticket', 'Cinema ticket', 'Two tickets for Dune tonight at Grand Cinema', 'These two are the best left in the middle.', Cards.ticket],
  ['noticket', 'Cinema without an agent', 'Can you book Palms Cinema instead?', 'Palms doesn’t offer bookings to assistants, so I’m using their website.', Cards.noTicket],
  ['holiday', 'Brief on a holiday', 'Brief me for today', 'Merry Christmas. Nothing needs you until 2.', `<article class="card brief holi"><div class="band sceneCard">${scene}<div class="date"><p>Friday 25 December</p><h3>Christmas<br>Day</h3><p>Public holiday</p></div><div class="wx"><b>−2°</b>Snowing</div></div>
    <section class="sec"><h4>Today <span>1 thing</span></h4><div class="day">${ev('f', '2 PM', '3 h', 'Lunch at mum’s', 'Family', 'leave by 1:20', 74)}</div></section>
    <div class="two"><div class="mod"><h4>Unread</h4><div class="big">2</div><ul class="who"><li>Tobi <span>Merry Christmas!</span></li></ul></div><div class="mod"><h4>Next up</h4><div class="big">Mon 28</div><ul class="who"><li>Stand-up <span>9:00</span></li></ul></div></div>
    <div class="end"><div class="acts" style="margin-top:10px"><button class="b p">Plan my day</button><button class="b">Read unread</button></div></div></article>`],
];
// Related messages share a group. In the app the server decides; here it is written down.
const GROUP = { weather: 'This morning', brief: 'This morning', reminder: 'Reminders', approval: 'Mail', calendar: 'Your week', currency: 'Money', g1: 'Godfatherism', g2: 'Godfatherism', g3: 'Godfatherism', hi: 'Just chatting', read: 'PS5 price', watch: 'PS5 price', thx: 'PS5 price', ticket: 'Cinema', noticket: 'Cinema', holiday: 'Christmas' }, SMALL = ['hi', 'thx'], AT = ['Mon, 8:02 AM', 'Mon, 8:03 AM', 'Mon, 9:15 AM', 'Mon, 9:41 AM', 'Mon, 12:20 PM', 'Mon, 4:06 PM', 'Tue, 10:11 AM', 'Tue, 10:12 AM', 'Tue, 10:15 AM', 'Tue, 6:30 PM', 'Wed, 1:08 PM', 'Wed, 1:10 PM', 'Wed, 1:10 PM', 'Today, 2:22 PM', 'Today, 2:24 PM', 'Today, 2:40 PM'];
const heading = (g, small) => `<div class="grp2 ${small ? 'small' : ''}"><span><svg viewBox="0 0 36 8" aria-hidden="true"><path d="M0 8V2h2V0h2v2h2v2h2v2h2v2zM26 8V6h2V4h2V2h2V0h2v2h2v6z"/></svg>${g}</span></div>`;
$('#introHere').outerHTML = Onb.html; $('#topHere').outerHTML = Draw.topHtml + Draw.drawerHtml;
{ const d = $('.dockrow'); d.innerHTML = d.innerHTML.replace('<!--ATTACH-->', Draw.attachHtml).replace('<!--TRAY-->', [['photo', 'Photo', 'accept="image/*"'], ['camera', 'Camera', 'accept="image/*" capture="environment"'], ['page', 'File', '']].map(([i, n, a]) => `<label>${ICON[i]}<span>${n}</span><input type="file" ${a} multiple></label>`).join('')); }
if (WEB) { $('footer').insertAdjacentHTML('beforeend', '<button data-t="devices"><em></em>Devices</button><button data-t="activity"><em></em>Activity</button>'); $('footer').insertAdjacentHTML('afterbegin', Web.railHtml); $('footer').insertAdjacentHTML('beforeend', Web.railTail); document.body.insertAdjacentHTML('beforeend', Web.palHtml); $('#settings').insertAdjacentHTML('afterend', '<div class="page" id="devices" tabindex="0" data-cat-scroll hidden></div><div class="page" id="activity" tabindex="0" data-cat-scroll hidden></div>'); $('#phone').insertBefore($('footer'), $('#screen')); }
for (const b of document.querySelectorAll('footer button[data-t]')) $('em', b).innerHTML = ICON[b.dataset.t];
chat.innerHTML = Draw.emptyHtml + turns.map(([id, , me, say, card], i) => `${GROUP[id] !== GROUP[turns[i - 1]?.[0]] ? heading(GROUP[id], SMALL.includes(id)) : ''}<section class="turn ${SMALL.includes(id) ? 'small' : ''}" id="t-${id}" data-g="${GROUP[id]}" data-at="${AT[i]}"><div class="me">${me}</div>${say ? `<p class="say">${say}</p>` : ''}${card}</section>`).join('');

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
  const W = new Weather($('.weather'), { cond: 'night', pop: 40, catX: .42 }), B = new Weather($('#t-brief .band'), { cond: 'day', pop: 34, catX: .62 }), H = new Weather($('#t-holiday .band'), { cond: 'snow', pop: 34, tree: true, place: 'toronto', catX: .34, focus: .16 });
  const bell = art('reminder', Bell), env = art('approval', Envelope), cal = art('calendar', Calendar), coin = art('currency', Coin), eyes = art('watch', Page);
  const by = { weather: W.stage, brief: B.stage, reminder: bell, approval: env, calendar: cal, currency: coin, watch: eyes, holiday: H.stage }, scenes = [W, B, H], mail = $('.mail');
  const mailState = (sent) => { mail.classList.toggle('sent', sent); $('.lead', mail).textContent = sent ? 'Sent to Ife' : 'Send this email?'; $('.st', mail).innerHTML = sent ? badge('ok', 'You said yes, 9:43') : badge('wait', 'Needs your OK'); env.seal(sent); };

  const mid = () => { const r = chat.getBoundingClientRect(), y = r.top + r.height * .42; let best = null, d = 1e9; for (const t of turns) { const q = ($('.card', el(t[0])) || el(t[0])).getBoundingClientRect(), k = y < q.top ? q.top - y : y > q.bottom ? y - q.bottom : 0; if (k < d) { d = k; best = t[0]; } } return best; };
  let cur = null, n = 0, walker = null, hero = null, hush = false, strolls = true, stepOut = null, was2d = false, was3d = false; const phone0 = $('#screen');
  // Where 3D Annie stands on her card, so the small one can step out of it.
  const scene3 = () => { const w = scenes.find((s) => s.hasCat > .5 && s.stage.seen > .1); if (!w) return null; const v = w.cat.root.position.clone(); v.y += .1; v.project(w.cam); const r = w.stage.passes[1].canvas.getBoundingClientRect(), p = phone0.getBoundingClientRect(); return { x: r.left - p.left + (v.x * .5 + .5) * r.width, y: r.top - p.top + (.5 - v.y * .5) * r.height }; }; const phoneIntro = () => $('#phone').classList.contains('intro');
  run(() => {
    // One Annie at a time: whichever living scene is most in view has her.
    let top = null, s = .12; for (const w of scenes) if (w.stage.seen > s) { s = w.stage.seen; top = w; } const none = chat.classList.contains('blank') && !chat.hidden && !hush; if (none) top = hero; if (hero) hero.wantCat = none && $('#intro').hidden && !(walker && walker.busy()); if (walker && !$('#intro').hidden) walker.show(false); else if (walker) { const busy = walker.busy(); for (const w of scenes) w.wantCat = (w === top && !busy) || (hub.frozen !== null && !busy); const out = strolls && (busy || !top); if (out && !was2d) stepOut = was3d ? hero.where(phone0) : scene3(); walker.show(out, stepOut); was2d = out; was3d = none; const s = walker.at; if (n % 12 === 0) document.querySelectorAll('.blk').forEach((b) => b.classList.toggle('here', !!s && s.el === b)); }
    if (n++ % 10 === 0 && !chat.hidden) { const m = mid(); if (m !== cur) { cur = m; $('#jump').querySelectorAll('button').forEach((b) => b.setAttribute('aria-current', b.dataset.v === m)); } }
    if (env.gone) mailState(true);
  });

  const go = (id) => { const t = el(id), room = chat.clientHeight - t.offsetHeight; chat.scrollTo({ top: Math.max(0, t.offsetTop - Math.max(0, room / 2)), behavior: still ? 'auto' : 'smooth' }); };
  $('#jump').innerHTML = turns.filter((t) => t[1]).map(([id, name]) => `<button data-v="${id}">${name}</button>`).join('');
  $('#cond').innerHTML = [['night', 'Night'], ['day', 'Sunny'], ['sunset', 'Sunset'], ['wind', 'Windy'], ['rain', 'Rain'], ['snow', 'Snow']].map(([v, l], i) => `<button data-v="${v}" aria-pressed="${!i}">${l}</button>`).join('');
  const sheet = (o) => { $('#panel').classList.toggle('open', o); $('#more').setAttribute('aria-expanded', o); $('#more').textContent = o ? 'Close' : 'Options'; };
  $('#more').onclick = () => sheet(!$('#panel').classList.contains('open'));
  $('#jump').onclick = (e) => { const b = e.target.closest('button'); if (b) { go(b.dataset.v); sheet(false); } };
  const pick = (id, fn) => { $(id).onclick = (e) => { const b = e.target.closest('button'); if (!b) return; $(id).querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); fn(b.dataset.v); sheet(false); }; };
  const setWx = (c) => { W.set(c); W.setPlace(c === 'snow' ? 'toronto' : 'lagos'); const t = $('.wxt'); t.innerHTML = wx(c); pixels(t); };
  pick('#cond', (c) => { if (chat.hidden) $('footer [data-t=chat]').click(); setWx(c); go('weather'); });
  pick('#theme', (v) => { document.documentElement.dataset.app = v; pixels(document); });
  pick('#size', (v) => document.documentElement.style.setProperty('--fs', v));
  $('#send').onclick = () => (still || hub.paused ? mailState(true) : env.send());
  $('#replay').onclick = () => { if (cur === 'approval') mailState(false); else by[cur]?.replay(); sheet(false); };
  $('#pause').onclick = (e) => { hub.paused = !hub.paused; document.body.classList.toggle('paused', hub.paused); e.target.setAttribute('aria-pressed', hub.paused); e.target.textContent = hub.paused ? 'Play motion' : 'Pause motion'; };

  // ---- currency: type on either side, or pick another currency; the other side follows ----
  // Sample rates, units per US dollar. The app gets one real rate per pair with the card and multiplies on the phone.
  const FX = { USD: [1, '$', 'US dollar'], NGN: [1384.6696, '₦', 'Nigerian naira'], GBP: [.742, '£', 'British pound'], EUR: [.861, '€', 'Euro'], GHS: [10.9, '₵', 'Ghanaian cedi'], KES: [129.2, 'Sh', 'Kenyan shilling'], ZAR: [17.1, 'R', 'South African rand'], CAD: [1.39, 'C$', 'Canadian dollar'], INR: [89.6, '₹', 'Indian rupee'], JPY: [154.8, '¥', 'Japanese yen'], CNY: [7.07, '¥', 'Chinese yuan'], AED: [3.6725, 'Dh', 'UAE dirham'], XOF: [564.8, 'Fr', 'West African CFA franc'], BTC: [.0000108, '₿', 'Bitcoin'] };
  const A = $('#fxA'), Bb = $('#fxB'); let from = 'USD', to = 'NGN', amount = 100, typed = A;
  const num = (v) => { const n = parseFloat(v.replace(/[^\d.]/g, '')); return Number.isFinite(n) ? n : 0; }, rate = () => FX[to][0] / FX[from][0];
  const show = (x) => x.toLocaleString('en-US', x && x < 1 ? { maximumSignificantDigits: 4 } : { minimumFractionDigits: x % 1 ? 2 : 0, maximumFractionDigits: x >= 1e7 ? 0 : 2 });
  const pen = document.createElement('canvas').getContext('2d'), fit = (i, big, room) => { const v = i.value || '0'; pen.font = '800 100px Nunito'; const w = pen.measureText(v).width / 100 - v.length * (big ? .05 : .04); if (big) i.style.fontSize = `min(3.375em, 56px, ${Math.floor(room / w)}px)`; i.style.width = `${(w + .08).toFixed(2)}em`; };
  const fx = () => { if (typed === Bb) amount = num(Bb.value) / rate(); else amount = num(A.value); const other = typed === A ? Bb : A; other.value = show(typed === A ? amount * rate() : amount); fit(A); fit(Bb, true, $('.money.b2').clientWidth - 80);
    $('#fxT').textContent = `${from} to ${to}`; $('#fxAc').textContent = from; $('#fxBc').textContent = to; $('#fxN').textContent = `1 ${from} is ${show(rate())} ${to}. Checked today, Open ExchangeRate API.`;
    const k = 10 ** Math.max(0, Math.floor(Math.log10(1 / FX.USD[0] * FX[from][0]) + .2)); $('#fxQ').innerHTML = [1, 20, 50, 500].map((q) => `<div><span>${FX[from][1]}${show(q * k)}</span>${FX[to][1]}${show(q * k * rate() >= 100 ? Math.round(q * k * rate()) : q * k * rate())}</div>`).join(''); };
  for (const [s, v] of [['#fxAs', from], ['#fxBs', to]]) $(s).innerHTML = Object.entries(FX).map(([c, d]) => `<option value="${c}" ${c === v ? 'selected' : ''}>${c}, ${d[2]}</option>`).join('');
  const coins = () => { coin.faces(...(coin.up ? [FX[to][1], FX[from][1]] : [FX[from][1], FX[to][1]])); };
  for (const i of [A, Bb]) { i.addEventListener('input', () => { typed = i; i.value = i.value.replace(/[^\d.,]/g, '').slice(0, 14); fx(); }); i.addEventListener('focus', () => { typed = i; i.value = i.value.replace(/,/g, ''); fit(i, i === Bb, $('.money.b2').clientWidth - 80); i.select(); }); i.addEventListener('blur', () => { i.value = show(num(i.value)); fx(); }); i.addEventListener('keydown', (e) => { if (e.key === 'Enter') i.blur(); }); }
  const turn = () => { coin.up = !coin.up; coins(); coin.flip(); };
  $('#fxAs').onchange = (e) => { if (e.target.value === to) to = from; from = e.target.value; $('#fxBs').value = to; typed = A; turn(); fx(); }; $('#fxBs').onchange = (e) => { if (e.target.value === from) from = to; to = e.target.value; $('#fxAs').value = from; typed = A; turn(); fx(); };
  $('#fxE').onclick = () => A.focus();
  $('#swap').onclick = () => { const v = Bb.value; [from, to] = [to, from]; $('#fxAs').value = from; $('#fxBs').value = to; typed = A; A.value = v; turn(); fx(); };
  fx();

  // ---- the other two screens ----
  const phone = $('#phone'), PAGE = { chat, autopilot: $('#autopilot'), integrations: $('#integrations'), settings: $('#settings'), ...(WEB ? { devices: $('#devices'), activity: $('#activity') } : {}) }, ORDER = ['chat', 'autopilot', 'integrations', 'devices', 'activity', 'settings']; let last = 'chat', menu = null, tab = 'chat';
  PAGE.autopilot.innerHTML = Auto.html; PAGE.integrations.innerHTML = Integ.html; PAGE.settings.innerHTML = Prefs.html; if (WEB) { PAGE.devices.innerHTML = Web.devicesHtml; PAGE.activity.innerHTML = Web.activityHtml; } pixels(phone);
  const auto = Auto.mount(PAGE.autopilot); scenes.push(auto.band); const integ = Integ.mount(PAGE.integrations, phone);
  const open = (t) => { if (t !== 'settings') last = t; PAGE[t].style.setProperty('--from', (ORDER.indexOf(t) < ORDER.indexOf(tab) ? -1 : 1) * 26 + 'px'); $('.topill').dataset.tab = t; menu?.open(false); tab = t; for (const k in PAGE) PAGE[k].hidden = k !== t; for (const s of ['.dockrow', '.files']) $(s).hidden = t !== 'chat'; document.querySelectorAll('footer button').forEach((b) => (b.dataset.t === t ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'))); $('#panel').dataset.tab = t; if (WEB) $('.topill').dataset.tab = t === 'chat' ? 'chat' : t === 'settings' ? 'settings' : 'x'; integ.hide(); $('#jump').querySelectorAll('button').forEach((b) => b.setAttribute('aria-current', t === 'chat' ? b.dataset.v === cur : b.dataset.v === t)); };
  $('footer').onclick = (e) => { const b = e.target.closest('button[data-t]'); if (b) open(b.dataset.t); };
  for (const p of [PAGE.autopilot, PAGE.integrations]) p.querySelector('.segm').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; p.querySelectorAll('.segm button').forEach((x) => x.setAttribute('aria-selected', x === b)); p.style.setProperty('--from', (b.previousElementSibling?.matches('button') ? 1 : -1) * 34 + 'px'); p.querySelectorAll('.part').forEach((x) => { x.hidden = x.dataset.part !== b.dataset.p; }); p.scrollTop = 0; $('.pills', p)?.toggleAttribute('hidden', b.dataset.p !== 'running'); };
  $('#jump').insertAdjacentHTML('beforeend', '<button data-v="autopilot">Autopilot screen</button><button data-v="integrations">Integrations screen</button><button data-v="settings">Settings screen</button><button data-v="blank">Empty chat</button>');
  $('#jump').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; $('#intro').hidden = true; phone.classList.remove('intro'); const v = b.dataset.v; if (v === 'blank') { open('chat'); menu.setBlank('new'); } else if (PAGE[v]) open(v); else { open('chat'); if (menu.blank) menu.setBlank(null); go(v); } sheet(false); };
  for (const s of phone.querySelectorAll('#autopilot .segm, #integrations .segm, #autopilot .pills')) slide(s); hop($('footer'));
  const screen = $('#screen'); menu = Draw.mount(phone, { chat, pixels, openSettings: () => open('settings'), send: (t) => { $('#ask').value = t; $('.composer').requestSubmit(); } });
  const press = (id, v) => $(id).querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x.dataset.v === v));
  Prefs.mount(PAGE.settings, phone, { theme: (v) => { document.documentElement.dataset.app = v; pixels(phone); press('#theme', v); }, size: (v) => document.documentElement.style.setProperty('--fs', v), walk: (on) => { strolls = on; }, close: () => open(last), toast: menu.toast });
  Cards.mount(chat, { toast: menu.toast, pageArt: eyes, go });
  const money2 = (o) => ({ mark: FX[o.value][1], name: o.value, line: FX[o.value][2] }); drop($('#fxAs'), screen, money2); drop($('#fxBs'), screen, money2);
  if (WEB) { slide($('footer'), '[aria-current=page]'); Web.mount(phone, { PAGE, open: (t) => open(t), send: (t) => { $('#ask').value = t; $('.composer').requestSubmit(); }, menu, toast: menu.toast }); document.querySelectorAll('.bm').forEach((c) => { const x = c.getContext('2d'); [[2,0],[6,0],[1,1],[2,1],[3,1],[5,1],[6,1],[7,1],[1,2],[2,2],[3,2],[4,2],[5,2],[6,2],[7,2],[1,3],[2,3],[3,3],[4,3],[5,3],[6,3],[7,3],[2,4],[3,4],[4,4],[5,4],[6,4]].forEach(([a,b]) => { x.fillStyle = '#F4F6F8'; x.fillRect(a, b + 2, 1, 1); }); x.fillStyle = '#6EE7B7'; x.fillRect(2, 4, 1, 1); x.fillRect(6, 4, 1, 1); }); }
  open('chat');

  // ---- 2D Annie, on every screen ----
  const ask = $('#ask'), pen2 = document.createElement('canvas').getContext('2d');
  const typing = () => { if (document.activeElement !== ask || !ask.value) return null; pen2.font = '600 16px Nunito'; const r = ask.getBoundingClientRect(), p = screen.getBoundingClientRect(); return { x: r.left - p.left + Math.min(r.width - 10, pen2.measureText(ask.value).width), y: r.top - p.top + 22 }; };
  hero = new Empty($('.estage'), { typing });
  // How high she may climb: on screen, and clear of the tabs she would otherwise sit on.
  const ceiling = () => { const c = $('.ctl:not(.up)', PAGE[tab]); return c ? c.getBoundingClientRect().bottom - screen.getBoundingClientRect().top - 14 : 0; };
  walker = roam(screen, { layer: $('#catLayer'), hit: $('#catHit'), getTab: () => tab, typing, ceiling });

  // ---- asking something: she thinks, types, then answers ----
  const KNOW = [[/weather|rain|sun|hot|cold/i, 'weather'], [/brief|today/i, 'brief'], [/remind|call/i, 'reminder'], [/mail|send|tell/i, 'approval'], [/week|calendar|event/i, 'calendar'], [/ticket|cinema|movie|seat/i, 'ticket'], [/watch|changes|cheaper/i, 'watch'], [/page|website|jumia/i, 'read'], [/convert|naira|dollar|pound|rate/i, 'currency'], [/christmas|holiday/i, 'holiday']], wait = (ms) => new Promise((r) => setTimeout(r, ms));
  $('.composer').onsubmit = async (e) => {
    e.preventDefault(); const text = ask.value.trim(); if ((!text && !menu.files.any) || walker.working) return;
    const files = menu.files.take(); walker.working = true; hush = true; ask.value = ''; $('#empty').hidden = true;
    const turn = document.createElement('section'); turn.className = 'turn new'; { const k = KNOW.find(([q]) => q.test(text)), g = k ? GROUP[k[1]] : 'Just chatting', was = [...chat.querySelectorAll('.turn')].pop(); turn.dataset.g = g; if (was?.dataset.g !== g) { chat.insertAdjacentHTML('beforeend', heading(g)); chat.lastElementChild.classList.add('new'); } } turn.innerHTML = '<div class="me"></div><p class="say pend">Thinking</p>'; const me = $('.me', turn); me.textContent = text; for (const f of files) { const d = document.createElement('div'); d.className = 'sent1'; d.innerHTML = f.url ? `<img src="${f.url}" alt="">` : ICON.page; d.append(f.name); me.append(d); } chat.append(turn); chat.scrollTop = chat.scrollHeight;
    // She thinks where she is, comes to the bar, thinks there, then types.
    const p = $('.pend', turn), began = performance.now(); walker.work('think'); while (performance.now() - began < 2600 || (strolls && !walker.atBar && performance.now() - began < 9000)) await wait(120); await wait(1300);
    p.textContent = 'Working on it'; walker.work('type'); await wait(3200); const hitCard = KNOW.find(([q]) => q.test(text)); p.className = 'say'; p.textContent = files.length ? 'Got it. In the app I’d read that and tell you what matters.' : hitCard ? 'Here you go.' : 'In the app I’d answer that here. Try the weather, your week, or a currency.'; walker.work(null); walker.working = false; hush = false; if (menu.blank) menu.setBlank(null); chat.scrollTop = chat.scrollHeight;
    if (hitCard && !files.length) { await wait(1500); go(hitCard[1]); }
  };

  const cmd = Cmd.mount(phone, { working: () => walker.working, web: WEB, clean: () => { $('#empty').hidden = false; chat.scrollTop = 0; } });

  // For checking and exporting frames: any card, at any second.
  // ---- splash and onboarding ----
  const onb = Onb.mount(phone, { done: () => { open('chat'); chat.scrollTop = 0; } });
  $('#pSplash').onclick = () => { sheet(false); onb.play(false); }; for (const [b, f] of [['#pDay', 'set'], ['#pNight', 'rise']]) $(b).onclick = () => { sheet(false); onb.play(true, f); };
  if (location.hash !== '#app' && !WEB) onb.play(true);

  window.annie = { cmd, AppIcon, flying, menu, hero, catLab, onb, painterFor: painter, walker, hub, scenes, by, setWx, open, integ, auto, jump: (id, y = 0) => { chat.scrollTop = el(id).offsetTop + y; } };
}
start();
