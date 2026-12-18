// The input bar's two menus. There is no button for either: "/" opens the shortcuts, "#" opens the tags,
// and only when you type the character. A shortcut with something to fill in becomes a chip in the bar;
// one without runs at once. A tag becomes a small coloured chip. The mic turns into Send once there is something to send.
// The list mirrors src/core/commands.ts (the server owns the real one); the words here are the plain ones.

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
  radar: 'M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5M12 12l6-6',
};

// pin: shown first, before anyone types a letter. The other ten are one tap away ("More shortcuts") or found by typing.
export const CMDS = [
  { c: 'brief', d: 'Today at a glance', g: 'Check', ic: 'spark', pin: 1 },
  { c: 'remind', d: 'Set a reminder', g: 'Plan', ic: 'bell', a: 'what and when', pin: 1 },
  { c: 'cal', d: 'Your calendar', g: 'Check', ic: 'cal', a: 'today, week or month', pin: 1 },
  { c: 'mail', d: 'Your inbox, or search it', g: 'Check', ic: 'mail', a: 'what to find', pin: 1 },
  { c: 'watch', d: 'Tell me when a page changes', g: 'Plan', ic: 'eye', a: 'a web address', pin: 1 },
  { c: 'automate', d: 'Do something on repeat', g: 'Plan', ic: 'repeat', a: 'what, and how often' },
  { c: 'ask-friend', d: 'Plan with a friend’s Annie', g: 'Plan', ic: 'friend', a: 'friend and plan' },
  { c: 'browse', d: 'Read a web page', g: 'Plan', ic: 'globe', a: 'a web address' },
  { c: 'autopilot', d: 'What I’m watching for you', g: 'Check', ic: 'radar' },
  { c: 'subs', d: 'Subscriptions and costs', g: 'Check', ic: 'card' },
  { c: 'recall', d: 'Find a saved note', g: 'Check', ic: 'find', a: 'what to find' },
  { c: 'remember', d: 'Keep a note', g: 'Annie', ic: 'mark', a: 'the note' },
  { c: 'quiet', d: 'Quiet hours on or off', g: 'Annie', ic: 'moon', a: 'on or off' },
  { c: 'cat', d: 'Play with the cat', g: 'Annie', ic: 'cat', a: 'nap or zoomies' },
  { c: 'clean', d: 'Clear the screen', g: 'Annie', ic: 'wipe', ui: 1 },
  { c: 'stop', d: 'Stop what I’m doing', g: 'Annie', ic: 'stop', now: 1 },
];

// A tag changes how or where she answers, or what she looks at. Everything else is still just your sentence.
export const TAGS = [
  { t: 'urgent', d: 'Tell me now, even in quiet hours', g: 'How urgent', k: 'err', pin: 1 },
  { t: 'quiet', d: 'Save it for the morning brief', g: 'How urgent', k: 'mute', pin: 1 },
  { t: 'home', d: 'Your saved place: Home', g: 'Where', k: 'home', pin: 1 },
  { t: 'school', d: 'Your saved place: School', g: 'Where', k: 'home' },
  { t: 'telegram', d: 'Answer me on Telegram', g: 'Send it by', k: 'work', pin: 1 },
  { t: 'email', d: 'Write it as an email', g: 'Send it by', k: 'work', pin: 1 },
  { t: 'push', d: 'Answer as a notification', g: 'Send it by', k: 'work' },
  { t: 'discord', d: 'Answer on Discord', g: 'Send it by', k: 'work' },
  { t: 'lagos', d: 'Your saved place: Lagos', g: 'Where', k: 'home' },
  { t: 'calendar', d: 'Only look in my calendar', g: 'Only look in', k: 'mute' },
  { t: 'gmail', d: 'Only look in my mail', g: 'Only look in', k: 'mute' },
  { t: 'autopilot', d: 'Only look at what I’m watching', g: 'Only look in', k: 'mute' },
  { t: 'tobi', d: 'Tobi’s Annie', g: 'Friends', k: 'fam' },
  { t: 'ada', d: 'Ada’s Annie', g: 'Friends', k: 'fam' },
];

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
  let mode = null, q = '', more = false, sel = 0, rows = [], tokenAt = 0, cmd = null; const tags = [];

  const sync = () => { form.classList.toggle('has', !!inp.value.trim() || !!cmd || tags.length > 0); };
  const hint = () => { inp.placeholder = cmd?.a ? cmd.a[0].toUpperCase() + cmd.a.slice(1) + '…' : tags.length ? 'Say what you need…' : base; };

  const chips = () => {
    chipsEl.innerHTML = (cmd ? `<button type="button" class="chip" data-k="cmd" aria-label="Remove /${cmd.c}">/${cmd.c}<i>✕</i></button>` : '') + tags.map((t) => `<button type="button" class="chip" data-k="${t.k}" data-tag="${t.t}" aria-label="Remove #${t.t}">#${t.t}<i>✕</i></button>`).join('');
    chipsEl.hidden = !cmd && !tags.length; hint(); sync();
  };
  chipsEl.addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (!b) return; if (b.dataset.tag) tags.splice(tags.findIndex((t) => t.t === b.dataset.tag), 1); else cmd = null; chips(); inp.focus(); detect(); });

  const list = () => {
    if (mode === '/') {
      const all = CMDS.filter((c) => !(c.c === 'stop' && !working()));
      const hit = q ? rank(all, q, (c) => c.c, (c) => c.d) : null;
      if (hit) return { flat: hit };
      const pins = all.filter((c) => c.pin); if (working()) pins.unshift(CMDS.find((c) => c.c === 'stop'));
      return more ? { groups: ['Plan', 'Check', 'Annie'].map((g) => [g, all.filter((c) => c.g === g)]) } : { flat: pins, more: all.length - pins.length };
    }
    const all = TAGS.filter((t) => !tags.some((x) => x.t === t.t));
    const hit = q ? rank(all, q, (t) => t.t, (t) => t.d) : null;
    if (hit) return { flat: hit };
    return more ? { groups: ['How urgent', 'Where', 'Send it by', 'Only look in', 'Friends'].map((g) => [g, all.filter((t) => t.g === g)]).filter(([, l]) => l.length) } : { flat: all.filter((t) => t.pin), more: all.filter((t) => !t.pin).length };
  };

  const row = (x, i) => mode === '/'
    ? `<button type="button" role="option" id="cr${i}" class="cr" data-i="${i}" aria-selected="${i === sel}" data-g="${x.g}"><span class="tile">${ico(x.ic)}</span><span class="tx"><b>/${x.c}</b><small>${esc(x.d)}</small></span>${x.a || x.now ? '' : '<i class="arg go">runs now</i>'}</button>`
    : `<button type="button" role="option" id="cr${i}" class="cr" data-i="${i}" aria-selected="${i === sel}" data-k="${x.k}"><span class="tile hash">#</span><span class="tx"><b>${x.t}</b><small>${esc(x.d)}</small></span></button>`;

  const draw = () => {
    const L = list(); rows = L.flat || L.groups.flatMap(([, l]) => l);
    if (!rows.length) { pnl.innerHTML = `<p class="none">${mode === '/' ? 'No shortcut called' : 'No tag called'} “${esc(q)}”. Keep typing to ask Annie directly.</p>`; sel = -1; return; }
    sel = Math.min(Math.max(sel, 0), rows.length - 1);
    let i = 0, h = `<p class="cap">${mode === '/' ? (q ? 'Shortcuts' : more ? 'All shortcuts' : 'Shortcuts') : (q ? 'Tags' : more ? 'All tags' : 'Tags: how and where I answer')}</p><div class="rows">`;
    if (L.flat) h += L.flat.map((x) => row(x, i++)).join(''); else h += L.groups.map(([g, l]) => `<p class="grp">${g}</p>` + l.map((x) => row(x, i++)).join('')).join('');
    h += '</div>';
    if (L.more) h += `<button type="button" class="more" data-more>${L.more} more ${mode === '/' ? 'shortcuts' : 'tags'}<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></button>`;
    if (web) h += `<p class="keys"><kbd>↑</kbd><kbd>↓</kbd> choose <kbd>Enter</kbd> pick <kbd>Esc</kbd> close</p>`;
    pnl.innerHTML = h;
  };
  const show = () => { draw(); pnl.hidden = false; requestAnimationFrame(() => pnl.classList.add('on')); inp.setAttribute('aria-expanded', 'true'); if (sel >= 0) inp.setAttribute('aria-activedescendant', 'cr' + sel); pnl.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }); };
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
      if (x.a) { cmd = x; inp.value = ''; close(); chips(); inp.focus(); }
      else if (x.ui && clean) { inp.value = ''; close(); sync(); clean(); }
      else { inp.value = '/' + x.c; close(); form.requestSubmit(); }
    } else {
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
    const b = e.target.closest('.cr'); if (b) pick(+b.dataset.i);
  });
  pnl.addEventListener('pointermove', (e) => { const b = e.target.closest('.cr'); if (b && +b.dataset.i !== sel) { sel = +b.dataset.i; pnl.querySelectorAll('.cr').forEach((n, k) => n.setAttribute('aria-selected', k === sel)); } });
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
  return { open: (m, s = '') => { inp.value = m === '/' ? '/' + s : ' #' + s; inp.focus(); detect(); }, close, more: () => { more = true; sel = 0; draw(); }, state: () => ({ mode, q, cmd: cmd?.c, tags: tags.map((t) => t.t), rows: rows.length }) };
}
