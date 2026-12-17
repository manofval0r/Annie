// What hangs off the chat: the menu that drops from the top right, attachments, and the empty chat.
// The app's server already does export, topics, folding and clearing; find and copy happen on the phone.
import { badge, toggle } from './badge.js';
import { ICON, slide } from './pill.js';
import { hello } from './empty.js';

const row = (id, icon, name, line, extra = '', cls = '') => `<button class="mrow ${cls}" data-do="${id}">${ICON[icon]}<span><b>${name}</b><small>${line}</small></span>${extra}</button>`;
export const TOPICS = { weather: 'Briefs', brief: 'Briefs', holiday: 'Briefs', approval: 'Mail', reminder: 'Calendar', calendar: 'Calendar', currency: 'General' };
export const drawerHtml = `<div id="drawer" role="dialog" aria-label="Chat menu" inert><div class="dhead"><h2>This chat</h2><p></p></div>
  <label class="finder">${ICON.find}<input type="search" placeholder="Find something you said" aria-label="Find in this chat" autocomplete="off"><span class="hits" aria-live="polite"></span></label>
  <div class="topics" role="group" aria-label="Show">${['All', 'Calendar', 'Mail', 'Briefs', 'General'].map((t, i) => `<button data-t="${t}" aria-pressed="${!i}">${t}</button>`).join('')}</div>
  <div class="card menu">${row('json', 'json', 'Export as JSON', 'Every message, in one file')}${row('copy', 'copy', 'Copy as text', 'Ready to paste anywhere')}<div class="mrow" data-do="fold">${ICON.fold}<span><b>Fold small talk</b><small>Hide “thanks” and “ok”</small></span>${toggle(true, 'Fold small talk')}</div>${row('clean', 'page', 'Start on a clean page', 'Earlier chats stay one tap away')}${row('clear', 'bin', 'Clear this chat', 'Annie keeps what she has remembered', '', 'd')}</div></div>`;
export const topHtml = `<div class="topill" data-tab="chat"><button data-menu aria-label="Chat menu" aria-expanded="false">${ICON.menu}</button><button data-settings aria-label="Settings">${ICON.gear}</button></div>`;
export const attachHtml = `<button type="button" class="attach" aria-label="Attach a file" aria-expanded="false">${ICON.clip}</button>`;
const ASKS = [['sun', 'Brief me for today'], ['cal', 'What’s on this week?'], ['bell', 'Remind me to call mum at 6'], ['coin', 'Convert $100 to naira']];
export const emptyHtml = `<div id="empty"><button class="b earlier" hidden></button><div class="estage"><canvas></canvas></div><p class="hello"></p><h2>What should I handle?</h2><div class="asks">${ASKS.map(([s, t]) => `<button data-ask="${t}"><canvas data-s="${s}" width="9" height="9"></canvas><span>${t}</span></button>`).join('')}</div></div>`;

const size = (n) => (n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB');
export function mount(phone, { chat, turns, openSettings, send, pixels }) {
  const $ = (s, r = phone) => r.querySelector(s), drawer = $('#drawer'), scrim = $('#scrim'), btn = $('[data-menu]'), form = $('.dockrow'), empty = $('#empty'), files = $('.files'); let blank = null, undo = null, kept = [];
  const shown = () => [...chat.querySelectorAll('.turn')], count = () => shown().length;
  slide($('.topics'));
  const line = () => { $('.dhead p').textContent = `${count()} things asked since 3 December`; };
  const open = (o) => { if (o) line(); drawer.classList.toggle('on', o); scrim.classList.toggle('on', o); drawer.inert = !o; btn.setAttribute('aria-expanded', o); btn.setAttribute('aria-label', o ? 'Close menu' : 'Chat menu'); phone.classList.toggle('menu', o); if (!o) back(drawer.querySelector('.mrow.sure')); };
  btn.onclick = () => open(!drawer.classList.contains('on')); $('[data-settings]').onclick = () => { open(false); openSettings(); };
  scrim.addEventListener('click', () => open(false)); addEventListener('keydown', (e) => { if (e.key === 'Escape') open(false); });

  // ---- find, and show one topic ----
  let topic = 'All', words = '';
  const sift = () => { let n = 0; for (const t of shown()) { const ok = (topic === 'All' || (TOPICS[t.id.slice(2)] || 'General') === topic) && (!words || t.textContent.toLowerCase().includes(words)); t.classList.toggle('off', !ok); n += ok; } $('.hits').textContent = words ? (n ? `${n} found` : 'Nothing') : ''; chat.scrollTop = 0; chat.classList.toggle('sifted', topic !== 'All' || !!words); $('.sift').innerHTML = topic !== 'All' || words ? `<button class="b">Showing ${words ? '“' + words.replace(/[<&]/g, '') + '”' : topic}<i>Show all</i></button>` : ''; };
  $('.topics').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; topic = b.dataset.t; $('.topics').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); sift(); };
  $('.finder input').oninput = (e) => { words = e.target.value.trim().toLowerCase(); sift(); };
  const all = () => { words = ''; topic = 'All'; $('.finder input').value = ''; $('.topics').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x.dataset.t === 'All')); sift(); };
  $('.sift').onclick = all;

  // ---- the empty chat ----
  const setBlank = (why) => { blank = why; chat.classList.toggle('blank', !!why); empty.hidden = !why; $('.hello').textContent = hello() + ', Tola'; const e = $('.earlier'); e.hidden = why !== 'clean'; e.textContent = `${count()} earlier chats`; phone.dataset.blank = why || ''; chat.scrollTop = 0; };
  $('.earlier').onclick = () => { setBlank(null); chat.scrollTop = chat.scrollHeight; };
  $('.asks').onclick = (e) => { const b = e.target.closest('button'); if (b) send(b.dataset.ask); };

  // ---- what the rows do ----
  const say = (r, text, st = 'ok') => { const s = r.querySelector('small'); r._was ??= s.innerHTML; s.innerHTML = badge(st, text); clearTimeout(r._t); r._t = setTimeout(() => { s.innerHTML = r._was; }, 2600); };
  const back = (r) => { if (!r) return; r.classList.remove('sure'); r.innerHTML = r._html; };
  const data = () => shown().filter((t) => !t.classList.contains('off')).map((t) => ({ topic: TOPICS[t.id.slice(2)] || 'General', prompt: $('.me', t)?.textContent, reply: $('.say', t)?.textContent || $('.card h3', t)?.textContent || '' }));
  drawer.addEventListener('click', async (e) => {
    const r = e.target.closest('.mrow'); if (!r) return; const what = r.dataset.do;
    if (r.classList.contains('sure')) { if (e.target.closest('.yes')) { kept = shown(); kept.forEach((t) => t.remove()); all(); open(false); setBlank('clear'); toast('Chat cleared', 'Undo', () => { kept.forEach((t) => chat.append(t)); setBlank(null); }); } else if (e.target.closest('.no')) back(r); return; }
    if (what === 'json') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ version: '1.0.0', exported_at: new Date().toISOString(), turns: data() }, null, 2)], { type: 'application/json' })); a.download = `annie-chat-${new Date().toISOString().slice(0, 10)}.json`; a.click(); URL.revokeObjectURL(a.href); say(r, 'Exported'); }
    if (what === 'copy') { const t = data().map((d) => `You: ${d.prompt}\nAnnie: ${d.reply}`).join('\n\n'); try { await navigator.clipboard.writeText(t); say(r, 'Copied'); } catch { say(r, 'Couldn’t copy', 'wait'); } }
    if (what === 'fold') { const t = r.querySelector('.tog'); t.setAttribute('aria-checked', t.getAttribute('aria-checked') !== 'true'); }
    if (what === 'clean') { open(false); setBlank('clean'); }
    if (what === 'clear') { r._html = r.innerHTML; r.classList.add('sure'); r.innerHTML = '<b>Clear every message?</b><i class="b d yes">Clear</i><i class="b no">Keep</i>'; }
  });
  const toast = (text, act, fn) => { const t = $('.toast'); clearTimeout(undo); t.innerHTML = `<span>${text}</span><button>${act}</button>`; t.classList.add('on'); t.querySelector('button').onclick = () => { fn(); t.classList.remove('on'); }; undo = setTimeout(() => t.classList.remove('on'), 5200); };

  // ---- attachments ----
  const attach = $('.attach'), tray = $('.tray'); let held = [];
  const trayOpen = (o) => { tray.classList.toggle('on', o); tray.inert = !o; attach.setAttribute('aria-expanded', o); };
  attach.onclick = () => trayOpen(!tray.classList.contains('on')); addEventListener('pointerdown', (e) => { if (!e.target.closest?.('.tray,.attach')) trayOpen(false); });
  const list = () => { files.innerHTML = held.map((f, i) => `<div class="file">${f.url ? `<img src="${f.url}" alt="">` : ICON.page}<span><b></b><small>${f.size}</small></span><button type="button" data-x="${i}" aria-label="Remove">${ICON.menu}</button></div>`).join(''); files.querySelectorAll('.file b').forEach((b, i) => { b.textContent = held[i].name; }); form.classList.toggle('full', !!held.length); };
  tray.addEventListener('change', (e) => { for (const f of e.target.files) held.push({ name: f.name, size: size(f.size), url: f.type.startsWith('image/') ? URL.createObjectURL(f) : null }); held = held.slice(0, 4); e.target.value = ''; trayOpen(false); list(); $('#ask').focus({ preventScroll: true }); });
  files.onclick = (e) => { const b = e.target.closest('[data-x]'); if (b) { held.splice(+b.dataset.x, 1); list(); } };
  setBlank(null); pixels(empty); pixels(drawer);
  return { open, setBlank, sift: all, get blank() { return blank; }, files: { get any() { return held.length > 0; }, take() { const h = held; held = []; list(); return h; }, hold(h) { held = h; list(); } }, toast };
}
