// Autopilot: everything Annie is doing for you. Running holds live jobs as notification-sized cards,
// one design per kind. Money holds what you spent and what renews.
import { badge, ears, toggle, faceSvg } from './badge.js';
import { Weather } from './weather.js';
import { Bell, Envelope, Coin } from './icons.js';
import { Page, Clock, Hourglass } from './icons2.js';

const act = (...b) => `<div class="more"><div class="acts">${b.map(([l, c = '']) => `<button class="b ${c}">${l}</button>`).join('')}</div></div>`;
// A job: picture, words, then the one fact that matters on the right. Tapping it shows its buttons.
const job = (id, art, title, sub, fact, extra, buttons, cls = '') => `<article class="job card ${cls}" id="j-${id}"><div class="jh"><button class="tap" aria-expanded="false">${art ? `<span class="jart" data-art="${art}"><canvas></canvas></span>` : ''}<span class="jt"><b>${title}</b><span>${sub}</span></span></button>${fact ? `<span class="jf">${fact}</span>` : ''}</div>${extra || ''}${buttons || ''}</article>`;
const week = (on) => `<div class="pips" aria-label="Runs on ${on.length} days">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => `<i class="${on.includes(i) ? 'on' : ''}${i === 3 ? ' now3' : ''}">${d}</i>`).join('')}</div>`;
const count = (n, unit, name, when, total, hue) => `<button class="cd" style="--k:${hue}"><b>${n}</b><small>${unit}</small><strong>${name}</strong><span>${when}</span><i class="left" aria-hidden="true">${Array.from({ length: 10 }, (_, i) => `<u class="${i < Math.round(n / total * 10) ? 'on' : ''}"></u>`).join('')}</i></button>`;
// Each group is one filter. say: what its own view says at the top.
export const GROUPS = [
  { id: 'needs', name: 'Needs you', n: 2, say: ['wait', 'Waiting for your answer'] },
  { id: 'next', name: 'Coming up', n: 2, say: ['watch', 'Next is at 6:00 PM'] },
  { id: 'count', name: 'Counting down', n: 3, say: ['watch', 'The nearest is in 2 days'] },
  { id: 'web', name: 'Watching', n: 2, say: ['busy', 'Checked 2 minutes ago'] },
  { id: 'repeat', name: 'On repeat', n: 2, say: ['ok', 'Ran today at 8:00'] },
];
const group = (id, html) => { const g = GROUPS.find((x) => x.id === id); return `<section class="grp" data-g="${id}"><h3 class="sh">${g.name}</h3><div class="say2">${badge(...g.say)}</div>${html}</section>`; };
const sec = (t, n) => `<h3 class="sh">${t}${n ? `<span>${n}</span>` : ''}</h3>`;

const running = `
  <article class="card sceneCard watchband"><canvas class="sky"></canvas><canvas class="world"></canvas><div class="date"><h3>8 things<br>running</h3><p>Next, call mum at 6</p></div></article>
  ${group('needs', `
  <article class="job card askme" id="j-mail"><div class="tap"><span class="jart" data-art="mail"><canvas></canvas></span><span class="jt"><b>Email Ife?</b><span>Running late, there by 1:30</span>${badge('wait', 'Needs your OK')}</span></div><div class="acts in"><button class="b p">Send</button><button class="b">Don’t send</button></div></article>
  <article class="job card askme" id="j-plan"><div class="tap"><span class="jart duo">${faceSvg(44)}${faceSvg(44, '#E9D9C2', '#B79C7C', '#FFFFFF', '#2A2E35')}</span><span class="jt"><b>Dinner with Ada</b><span>Fri 18, 7 PM, Terra Kulture</span><span class="quiet">Her Annie found a time that suits you both</span></span></div><div class="acts in"><button class="b p">Accept</button><button class="b">Decline</button></div></article>
  `)}${group('next', `
  ${job('mum', 'bell', 'Call mum', 'Today, in 8 hours', '6:00<small>PM</small>', '', act(['Change'], ['Delete', 'd']), 'pop2')}
  ${job('trip', '', 'Leave for Studio A', 'Tomorrow, 38 min by road', '10:20<small>AM</small>', `<svg class="route" viewBox="0 0 340 46" aria-hidden="true"><path d="M18 30C70 30 74 12 122 12s60 24 108 24 58-16 92-16" class="rd"/><path d="M18 30C70 30 74 12 122 12s60 24 108 24 58-16 92-16" class="ln" pathLength="100"/><g class="hm"><path d="M10 30v-8l8-6 8 6v8z"/></g><circle cx="322" cy="20" r="7" class="pn"/><g class="car"><rect x="-9" y="-9" width="18" height="8" rx="2"/><rect x="-5" y="-14" width="10" height="6" rx="1.5"/><circle cx="-5" cy="0" r="2.6"/><circle cx="5" cy="0" r="2.6"/></g></svg>`, act(['Open map'], ['Stop', 'd']))}
  `)}${group('count', `
  <div class="cds">${count(2, 'days', 'Tobi’s birthday', 'Sat 19 Dec', 14, 'var(--fam)')}${count(8, 'days', 'Christmas', 'Fri 25 Dec', 14, '#E5685F')}</div>
  ${job('tax', 'sand', 'Tax return', 'Due 31 December', '14<small>days</small>', '', act(['Mark as done'], ['Remind me sooner']), 'pop2')}
  `)}${group('web', `
  ${job('ps5', 'page', 'PS5 on Jumia', 'Checked 2 minutes ago', '', `<div class="was"><span>Was<s>₦612,000</s></span><span class="dn">Now<b>₦589,000</b></span>${badge('busy', 'Reading')}</div>`, act(['Open page'], ['Check now'], ['Stop', 'd']), 'pop2')}
  ${job('visa', '', 'UK visa appointments', 'No change since Monday', badge('watch', 'On the lookout'), '', act(['Open page'], ['Check now'], ['Stop', 'd']), 'slim')}
  `)}${group('repeat', `
  ${job('news', 'clock', 'Morning news', 'Sent today at 8:00', toggle(true, 'Morning news'), week([0, 1, 2, 3, 4]), act(['Run now'], ['Change'], ['Delete', 'd']), 'pop2')}
  ${job('gym', '', 'Gym nudge', 'Paused', toggle(false, 'Gym nudge'), week([0, 2, 4]), act(['Run now'], ['Change'], ['Delete', 'd']), 'slim')}`)}`;

const CATS = [['Food', 28, 'var(--home)'], ['Transport', 14.5, 'var(--work)']], BUDGET = 120, SPENT = 42.5;
const renew = (d, n, name, every, cost) => `<div class="rn"><div class="d">${d}<b>${n}</b></div><div><b>${name}</b><span>${every}</span></div><strong>${cost}</strong></div>`;
const money = `
  <article class="card pop">${ears}<div class="art" data-art="coin"><canvas></canvas></div><div class="pad"><h3 class="lead clear">December so far</h3><div class="when" style="margin-top:14px">$42.50</div><div class="sub">$77.50 left of $120</div>
    <div class="spend" role="img" aria-label="Food 28 dollars, transport 14.50, 77.50 left">${CATS.map(([n, v, c]) => `<i style="flex:${v};--k:${c}"><b>$${v.toFixed(v % 1 ? 2 : 0)}</b>${n}</i>`).join('')}<i class="rest" style="flex:${BUDGET - SPENT}"><b>$77.50</b>Left</i></div>
    <div class="acts"><button class="b p">Add spending</button><button class="b">Change budget</button></div></div></article>
  <p class="hint">This is what you tell Annie you spent, plus receipts she finds in Gmail. She never sees your bank.</p>
  ${sec('Renewing soon', '$22.47 a month')}
  <div class="card rlist">${renew('Fri', 18, 'Spotify', 'Monthly, in 1 day', '$5.99')}${renew('Tue', 22, 'iCloud+', 'Monthly, in 5 days', '$0.99')}${renew('Sat', 2, 'Netflix', 'Monthly, in January', '$15.49')}</div>
  ${sec('Recent')}
  <div class="card rlist">${renew('Wed', 16, 'Nando’s', 'Food, you told Annie', '$14.00')}${renew('Tue', 15, 'Bolt', 'Transport, from Gmail', '$14.50')}${renew('Mon', 14, 'Groceries', 'Food, you told Annie', '$14.00')}</div>
  <div class="acts"><button class="b">Find receipts in Gmail</button></div>`;

export const html = `<div class="ctl"><div class="segm" role="tablist"><button role="tab" aria-selected="true" data-p="running">Running</button><button role="tab" aria-selected="false" data-p="money">Money</button></div><div class="pills" role="group" aria-label="Show">${[{ id: 'all', name: 'All' }, ...GROUPS].map((g, i) => `<button data-g="${g.id}" aria-pressed="${!i}">${g.name}${g.n ? `<b>${g.n}</b>` : ''}</button>`).join('')}</div></div><div class="part" data-part="running">${running}</div><div class="part" data-part="money" hidden>${money}</div>`;

const MAKE = { bell: Bell, mail: Envelope, coin: (e, c) => Coin(e, c, '$', '$'), page: Page, clock: (e, c) => Clock(e, c, 8), sand: (e, c) => Hourglass(e, c, .45) };
export function mount(page) {
  const stages = [...page.querySelectorAll('[data-art]')].map((e) => MAKE[e.dataset.art](e, e.querySelector('canvas')));
  const band = new Weather(page.querySelector('.watchband'), { cond: 'sunset', pop: 30, catX: .52, focus: -.06, routine: 'rest' });
  page.addEventListener('click', (e) => {
    const tog = e.target.closest('.tog'); if (tog) { const on = tog.getAttribute('aria-checked') !== 'true'; tog.setAttribute('aria-checked', on); const s = tog.closest('.job').querySelector('.jt > span'); s.textContent = on ? 'Next run tomorrow' : 'Paused'; e.stopPropagation(); return; }
    const tap = e.target.closest('button.tap'); if (tap) { const j = tap.closest('.job'), open = !j.classList.contains('open'); page.querySelectorAll('.job.open').forEach((x) => { x.classList.remove('open'); x.querySelector('.tap').setAttribute('aria-expanded', 'false'); }); j.classList.toggle('open', open); tap.setAttribute('aria-expanded', open); }
  });
  // One screen, several states: a pill narrows Running to one group, opened up and ready to use.
  const filter = (id) => { page.dataset.g = id; page.querySelectorAll('.pills button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.g === id)); page.querySelectorAll('.grp').forEach((g) => { g.hidden = id !== 'all' && g.dataset.g !== id; }); page.querySelectorAll('.job.open').forEach((j) => j.classList.remove('open')); page.scrollTop = 0; };
  page.querySelector('.pills').onclick = (e) => { const b = e.target.closest('button'); if (b) filter(b.dataset.g); };
  const DONE = { Send: 'Sent to Ife', 'Don’t send': 'Not sent', Accept: 'Dinner is on', Decline: 'You said no' };
  page.addEventListener('click', (e) => { const b = e.target.closest('.askme .acts .b'); if (!b) return; const j = b.closest('.askme'), say = DONE[b.textContent]; j.classList.add('gone'); j.querySelector('.jt').innerHTML = `<b>${say}</b><span>Just now</span>`; j.querySelector('.acts').remove(); const left = page.querySelectorAll('.askme:not(.gone)').length, pill = page.querySelector('.pills [data-g=needs]'); pill.querySelector('b')?.remove(); if (left) pill.insertAdjacentHTML('beforeend', `<b>${left}</b>`); page.querySelector('[data-g=needs] .say2').innerHTML = left ? badge('wait', 'Waiting for your answer') : badge('off', 'Nothing needs you'); });
  // Scroll down and the controls step aside; scroll up and they come back.
  let y = 0; page.addEventListener('scroll', () => { const d = page.scrollTop - y; y = page.scrollTop; if (Math.abs(d) > 2) page.querySelector('.ctl').classList.toggle('up', d > 0 && y > 130); }, { passive: true });
  return { band, stages, filter };
}
