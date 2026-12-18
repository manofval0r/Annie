// The input bar has two languages and they never mix.
//   "/" DOES something. It is a verb, it goes first, and there is only one. It opens a list.
//   "#" CHANGES how this one goes. It is never a thing to do, it can sit anywhere, and you can stack a few. It opens a board of pills.
// No name is used by both. Before you send, one plain sentence says exactly what will happen.

const P = {
  spark: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.7 1.8L21.5 18.5l-1.8.7L19 21l-.7-1.8-1.8-.7 1.8-.7z',
  bell: 'M6 17h12l-1.6-2.2V10a4.4 4.4 0 0 0-8.8 0v4.8zM10 20h4',
  repeat: 'M4 11V9a3 3 0 0 1 3-3h11l-3-3M20 13v2a3 3 0 0 1-3 3H6l3 3',
  eye: 'M2 12s3.7-7 10-7 10 7 10 7-3.7 7-10 7S2 12 2 12zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  mail: 'M4 6h16v12H4zM4 7.5l8 5.5 8-5.5',
  cal: 'M5 6h14v14H5zM5 10.5h14M9 3.5v4M15 3.5v4',
  friend: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.5 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5M16.5 10.5a2.5 2.5 0 1 0 0-5M18 14.2c1.9.5 3 2 3 4.3',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3.2 3 3.2 15 0 18M12 3c-3.2 3-3.2 15 0 18',
  card: 'M3 7h18v11H3zM3 11h18M7 15h3',
  mark: 'M7 4h10v16l-5-4-5 4z',
  find: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l4.5 4.5',
  cat: 'M5 10V4l4 3h6l4-3v6a7 7 0 0 1-14 0zM9.5 11v1M14.5 11v1',
  wipe: 'M4 16l8-9 6 6-6 6H7zM12 19h8',
  stop: 'M7 7h10v10H7z',
  focus: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  pause: 'M8 6v12M16 6v12',
  undo: 'M9 7L4 12l5 5M4 12h10a6 6 0 0 1 6 6',
  look: 'M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18',
  radar: 'M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5M12 12l6-6',
};

// w: what the preview sentence says she will do. a: what to type after it. pin: shown before you type a letter.
// takes: which tag families change this command. A command with none takes no tags at all.
const ALL = ['when', 'send', 'answer', 'private'];
export const CMDS = [
  { c: 'brief', d: 'Today at a glance', g: 'Today', ic: 'spark', pin: 1, w: 'Brief you on today', takes: ['send', 'answer'] },
  { c: 'cal', d: 'Your calendar', g: 'Today', ic: 'cal', a: 'today, week or month', pin: 1, w: 'Check your calendar', takes: ['send', 'answer', 'place'] },
  { c: 'mail', d: 'Your inbox, or search it', g: 'Today', ic: 'mail', a: 'what to find', pin: 1, w: 'Check your mail', takes: ['send', 'answer', 'private'] },
  { c: 'remind', d: 'Set a reminder', g: 'Get done', ic: 'bell', a: 'what and when', pin: 1, w: 'Set a reminder', takes: ['when', 'send', 'repeat', 'place', 'private'] },
  { c: 'watch', d: 'Tell me when a page changes', g: 'Get done', ic: 'eye', a: 'a web address', pin: 1, w: 'Watch that page', takes: ['when', 'send', 'repeat'] },
  { c: 'automate', d: 'Do something on repeat', g: 'Get done', ic: 'repeat', a: 'what, and how often', w: 'Set that up to repeat', takes: ['when', 'send', 'repeat', 'place', 'answer'] },
  { c: 'ask-friend', d: 'Plan with a friend’s Annie', g: 'Get done', ic: 'friend', a: 'friend and plan', w: 'Ask your friend’s Annie', takes: ['when', 'send', 'answer'] },
  { c: 'browse', d: 'Read a web page', g: 'Get done', ic: 'globe', a: 'a web address', w: 'Read that page', takes: ['send', 'answer', 'private'] },
  { c: 'remember', d: 'Keep a note', g: 'Memory', ic: 'mark', a: 'the note', w: 'Keep that note', takes: [] },
  { c: 'recall', d: 'Find a saved note', g: 'Memory', ic: 'find', a: 'what to find', w: 'Look through your notes', takes: ['send', 'answer', 'private'] },
  { c: 'subs', d: 'Subscriptions and costs', g: 'Memory', ic: 'card', w: 'Add up your subscriptions', takes: ['send', 'answer'] },
  { c: 'focus', d: 'Hold everything for a while', g: 'Control Annie', ic: 'focus', a: 'how long, or until when', w: 'Hold everything except #now', takes: [] },
  { c: 'quiet', d: 'Set your quiet hours', g: 'Control Annie', ic: 'moon', a: 'from and to, or off', w: 'Change your quiet hours', takes: [] },
  { c: 'autopilot', d: 'What I’m running for you', g: 'Control Annie', ic: 'radar', w: 'Show what I’m running', takes: [] },
  { c: 'pause', d: 'Pause something I’m running', g: 'Control Annie', ic: 'pause', a: 'which one, or all', w: 'Pause it until you resume', takes: [] },
  { c: 'undo', d: 'Take back my last action', g: 'Control Annie', ic: 'undo', w: 'Take back the last thing I did', takes: [] },
  { c: 'look', d: 'Light, dark or system', g: 'Control Annie', ic: 'look', a: 'light, dark or system', w: 'Change how the app looks', takes: [] },
  { c: 'cat', d: 'Play with the cat', g: 'Control Annie', ic: 'cat', a: 'nap or zoomies', w: 'Play with the cat', takes: [] },
  { c: 'clean', d: 'Clear the screen', g: 'Control Annie', ic: 'wipe', ui: 1, w: 'Clear the screen', takes: [] },
  { c: 'stop', d: 'Stop what I’m doing', g: 'Control Annie', ic: 'stop', now: 1, w: 'Stop', takes: [] },
];
const CMD_GROUPS = ['Today', 'Get done', 'Memory', 'Control Annie'];

// f: family. Picking a second tag of a family marked one:1 replaces the first. w: the words it adds to the preview.
export const FAMILIES = [
  { f: 'when', name: 'How loud', k: 'err', one: 1 },
  { f: 'send', name: 'Send it to', k: 'work' },
  { f: 'answer', name: 'How I answer', k: 'fam' },
  { f: 'repeat', name: 'Repeat', k: 'home', one: 1 },
  { f: 'place', name: 'Place', k: 'home', one: 1 },
  { f: 'private', name: 'Privacy', k: 'mute' },
];
export const TAGS = [
  { t: 'now', f: 'when', d: 'Buzz me, even in quiet hours', w: 'buzz you even in quiet hours' },
  { t: 'later', f: 'when', d: 'No buzz. Put it in the morning brief', w: 'hold it for your morning brief' },
  { t: 'phone', f: 'send', d: 'Notification on this phone', w: 'notify your phone' },
  { t: 'telegram', f: 'send', d: 'Send it on Telegram', w: 'send it on Telegram' },
  { t: 'email', f: 'send', d: 'Send it to my email', w: 'email it to you' },
  { t: 'discord', f: 'send', d: 'Post it on Discord', w: 'post it on Discord' },
  { t: 'short', f: 'answer', x: 'len', d: 'A line or two', w: 'keep it short' },
  { t: 'detail', f: 'answer', x: 'len', d: 'Everything you found', w: 'give you the full detail' },
  { t: 'ask', f: 'answer', d: 'Show the plan and wait for my yes', w: 'wait for your yes before doing anything' },
  { t: 'draft', f: 'answer', d: 'Write it, send nothing', w: 'only draft it, nothing gets sent' },
  { t: 'daily', f: 'repeat', d: 'Every day', w: 'repeat every day' },
  { t: 'weekdays', f: 'repeat', d: 'Monday to Friday', w: 'repeat on weekdays' },
  { t: 'weekly', f: 'repeat', d: 'Every week', w: 'repeat every week' },
  { t: 'home', f: 'place', d: 'At, or from, home', w: 'use Home, with travel time' },
  { t: 'school', f: 'place', d: 'At, or from, school', w: 'use School, with travel time' },
  { t: 'private', f: 'private', d: 'Don’t keep this in memory', w: 'not remember this' },
].map((t) => ({ ...t, k: t.t === 'later' ? 'mute' : FAMILIES.find((f) => f.f === t.f).k }));

/** The one sentence above the send button: what will happen if you send this. */
export function willDo(cmd, tags) {
  if (!cmd && !tags.length) return '';
  const extra = tags.map((t) => t.w);
  const head = cmd ? cmd.w : 'Answer you';
  const all = [head[0].toLowerCase() + head.slice(1), ...extra];
  return 'I’ll ' + (all.length > 1 ? all.slice(0, -1).join(', ') + ' and ' + all.at(-1) : all[0]) + '.';
}

/** Names that start with what you typed, then names that contain it, then (from three letters) descriptions. */
const rank = (all, q, name, desc) => {
  const a = all.filter((x) => name(x).startsWith(q)), b = all.filter((x) => !a.includes(x) && name(x).includes(q));
  const c = q.length >= 3 ? all.filter((x) => !a.includes(x) && !b.includes(x) && desc(x).toLowerCase().includes(q)) : [];
  return [...a, ...b, ...c].slice(0, 6);
};
const NS = 'http://www.w3.org/2000/svg';
const ico = (n, s = 22) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[n]}"/></svg>`;
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);

/**
 * mount(root, { working: () => bool, web: bool, clean: () => void })
 * Wires the form.composer inside `root`. Returns { open, close, state } for checking.
 */
export function mount(root, { working = () => false, web = false, clean } = {}) {
  const form = root.querySelector('.composer'), inp = form.querySelector('#ask'), chipsEl = form.querySelector('.chips'), dock = form.parentElement;
  const pnl = document.createElement('div'); pnl.className = 'cmd pnl'; pnl.id = 'cmd-list'; pnl.setAttribute('role', 'listbox'); pnl.hidden = true; dock.appendChild(pnl);
  inp.setAttribute('role', 'combobox'); inp.setAttribute('aria-expanded', 'false'); inp.setAttribute('aria-controls', 'cmd-list'); inp.setAttribute('aria-autocomplete', 'list');
  const base = inp.placeholder;
  const will = document.createElement('p'); will.className = 'will'; will.setAttribute('aria-live', 'polite'); form.appendChild(will);
  let mode = null, q = '', more = false, sel = 0, rows = [], tokenAt = 0, cmd = null; const tags = [];

  const sync = () => { form.classList.toggle('has', !!inp.value.trim() || !!cmd || tags.length > 0); };
  const hint = () => { inp.placeholder = cmd?.a ? cmd.a[0].toUpperCase() + cmd.a.slice(1) + '…' : tags.length ? 'Say what you need…' : base; };

  const chips = () => {
    chipsEl.innerHTML = (cmd ? `<button type="button" class="chip" data-k="cmd" aria-label="Remove /${cmd.c}">/${cmd.c}<i>✕</i></button>` : '') + tags.map((t) => `<button type="button" class="chip" data-k="${t.k}" data-tag="${t.t}" aria-label="Remove #${t.t}">#${t.t}<i>✕</i></button>`).join('');
    chipsEl.hidden = !cmd && !tags.length; will.textContent = willDo(cmd, tags); will.hidden = !will.textContent; hint(); sync();
  };
  chipsEl.addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (!b) return; if (b.dataset.tag) tags.splice(tags.findIndex((t) => t.t === b.dataset.tag), 1); else cmd = null; chips(); inp.focus(); detect(); });

  const usable = () => TAGS.filter((t) => (!cmd || cmd.takes.includes(t.f)) && !tags.some((x) => x.t === t.t));
  const list = () => {
    if (mode === '/') {
      const all = CMDS.filter((c) => !(c.c === 'stop' && !working()));
      if (q) return { flat: rank(all, q, (c) => c.c, (c) => c.d) };
      const pins = all.filter((c) => c.pin); if (working()) pins.unshift(CMDS.find((c) => c.c === 'stop'));
      return more ? { groups: CMD_GROUPS.map((g) => [g, all.filter((c) => c.g === g)]) } : { flat: pins, more: all.length - pins.length };
    }
    const all = usable();
    if (q) return { flat: rank(all, q, (t) => t.t, (t) => t.d) };
    return { groups: FAMILIES.map((f) => [f.name, all.filter((t) => t.f === f.f)]).filter(([, l]) => l.length) };
  };

  const row = (x, i) => mode === '/'
    ? `<button type="button" role="option" id="cr${i}" class="cr" data-i="${i}" aria-selected="${i === sel}" data-g="${x.g}"><span class="tile">${ico(x.ic)}</span><span class="tx"><b>/${x.c}</b><small>${esc(x.d)}</small></span>${x.a || x.now ? '' : '<i class="arg go">runs now</i>'}</button>`
    : `<button type="button" role="option" id="cr${i}" class="tg" data-i="${i}" aria-selected="${i === sel}" data-k="${x.k}" title="${esc(x.d)}">#${x.t}</button>`;
  const said = () => { const e = pnl.querySelector('.said'); if (e && rows[sel]) e.textContent = rows[sel].d; };

  const draw = () => {
    const L = list(); rows = L.flat || L.groups.flatMap(([, l]) => l);
    pnl.dataset.mode = mode === '/' ? 'do' : 'change';
    const title = mode === '/' ? '<b>/</b> Do something' : '<b>#</b> Change how this goes';
    if (!rows.length) {
      const none = mode === '#' && cmd && !cmd.takes.length ? `/${cmd.c} takes no tags. It just does it.` : `No ${mode === '/' ? 'command' : 'tag'} called “${esc(q)}”. Keep typing to ask Annie directly.`;
      pnl.innerHTML = `<p class="cap">${title}</p><p class="none">${none}</p>`; sel = -1; return;
    }
    sel = Math.min(Math.max(sel, 0), rows.length - 1);
    let i = 0, h = `<p class="cap">${title}</p>`;
    const wrap = (l) => `<div class="${mode === '/' ? 'rows' : 'board'}">${l.map((x) => row(x, i++)).join('')}</div>`;
    h += L.flat ? wrap(L.flat) : L.groups.map(([g, l]) => `<p class="grp">${g}</p>` + wrap(l)).join('');
    if (L.more) h += `<button type="button" class="more" data-more>${L.more} more commands<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></button>`;
    if (mode === '#') h += `<p class="said">${esc(rows[sel].d)}</p>`;
    if (web) h += `<p class="keys"><kbd>↑</kbd><kbd>↓</kbd> choose <kbd>Enter</kbd> pick <kbd>Esc</kbd> close</p>`;
    pnl.innerHTML = h;
  };
  const show = () => { draw(); pnl.style.bottom = form.offsetHeight + 10 + 'px'; pnl.hidden = false; requestAnimationFrame(() => pnl.classList.add('on')); inp.setAttribute('aria-expanded', 'true'); if (sel >= 0) inp.setAttribute('aria-activedescendant', 'cr' + sel); pnl.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }); };
  const close = () => { mode = null; more = false; pnl.classList.remove('on'); inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant'); setTimeout(() => { if (!mode) pnl.hidden = true; }, 220); };

  function detect() {
    const v = inp.value; let m;
    if (!cmd && (m = v.match(/^\/([a-z-]*)$/i))) { if (mode !== '/') { more = false; sel = 0; } mode = '/'; q = m[1].toLowerCase(); tokenAt = 0; show(); }
    else if ((m = v.match(/(^|\s)#([a-z0-9_-]*)$/i))) { if (mode !== '#') { more = false; sel = 0; } mode = '#'; q = m[2].toLowerCase(); tokenAt = v.length - q.length - 1; show(); }
    else if (mode) close();
    sync();
  }

  function pick(i) {
    const x = rows[i]; if (!x) return;
    if (mode === '/') {
      if (x.a) { cmd = x; for (let k = tags.length - 1; k >= 0; k--) if (!x.takes.includes(tags[k].f)) tags.splice(k, 1); inp.value = ''; close(); chips(); inp.focus(); }
      else if (x.ui && clean) { inp.value = ''; close(); sync(); clean(); }
      else { inp.value = '/' + x.c; close(); form.requestSubmit(); }
    } else {
      const one = FAMILIES.find((f) => f.f === x.f).one;
      for (let k = tags.length - 1; k >= 0; k--) if ((one && tags[k].f === x.f) || (x.x && tags[k].x === x.x)) tags.splice(k, 1);
      tags.push(x); inp.value = inp.value.slice(0, tokenAt).replace(/\s+$/, ''); if (inp.value) inp.value += ' '; close(); chips(); inp.focus();
    }
  }

  inp.addEventListener('input', () => detect());
  inp.addEventListener('keydown', (e) => {
    if (mode && rows.length) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length; draw(); inp.setAttribute('aria-activedescendant', 'cr' + sel); pnl.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }); return; }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pick(sel); return; }
    }
    if (e.key === 'Escape' && mode) { e.preventDefault(); close(); return; }
    if (e.key === 'Backspace' && !inp.value && (cmd || tags.length)) { if (tags.length) tags.pop(); else cmd = null; chips(); detect(); }
  });
  pnl.addEventListener('pointerdown', (e) => e.preventDefault()); // keep the keyboard up while choosing
  pnl.addEventListener('click', (e) => {
    if (e.target.closest('[data-more]')) { more = true; sel = 0; draw(); return; }
    const b = e.target.closest('.cr,.tg'); if (b) pick(+b.dataset.i);
  });
  pnl.addEventListener('pointermove', (e) => { const b = e.target.closest('.cr,.tg'); if (b && +b.dataset.i !== sel) { sel = +b.dataset.i; pnl.querySelectorAll('.cr,.tg').forEach((n, k) => n.setAttribute('aria-selected', k === sel)); said(); } });
  inp.addEventListener('blur', () => setTimeout(() => { if (mode && document.activeElement !== inp) close(); }, 120));

  // On send, the chips go in front of the words, so what Annie receives is plain text: "/remind #urgent call Tobi at 5".
  root.addEventListener('submit', () => {
    if (cmd || tags.length) { inp.value = [cmd ? '/' + cmd.c : '', tags.map((t) => '#' + t.t).join(' '), inp.value.trim()].filter(Boolean).join(' '); }
    cmd = null; tags.length = 0; setTimeout(() => { chips(); detect(); }, 0);
  }, true);
  // The mic is for talking: it listens for a moment and drops what it heard into the bar.
  form.querySelector('.mic').addEventListener('click', (e) => {
    const b = e.currentTarget; if (b.classList.contains('live')) return; b.classList.add('live'); b.setAttribute('aria-label', 'Listening');
    setTimeout(() => { b.classList.remove('live'); b.setAttribute('aria-label', 'Talk to Annie'); inp.value = 'What is the weather like this evening?'; detect(); inp.focus(); }, 1800);
  });
  chips();
  return { open: (m, s = '') => { inp.value = m === '/' ? '/' + s : ' #' + s; inp.focus(); detect(); }, close, more: () => { more = true; sel = 0; draw(); }, state: () => ({ mode, q, cmd: cmd?.c, tags: tags.map((t) => t.t), rows: rows.length, will: will.textContent }) };
}
