// What hangs off the chat: the drawer behind it, attachments, and the empty chat. The drawer does not
// cover the chat. It pushes the whole screen down and the chat stays in view below it, so turning the
// dial shows you each message as you pass it.
import { badge } from './badge.js';
import { ICON } from './pill.js';
import { hello } from './empty.js';
import * as Dial from './dial.js';

const tool = (id, icon, name, cls = '') => `<button class="tool ${cls}" data-do="${id}">${ICON[icon]}<span>${name}</span></button>`;
export const drawerHtml = `<div id="drawer" role="dialog" aria-label="This chat" inert>
  <label class="finder">${ICON.find}<input type="search" placeholder="Find something you said" aria-label="Find in this chat" autocomplete="off" enterkeyhint="next"><span class="hits" aria-live="polite"></span></label>
  ${Dial.html}
  <div class="dtools">${tool('json', 'json', 'Export')}${tool('copy', 'copy', 'Copy')}${tool('fold', 'fold', 'Fold')}${tool('clean', 'page', 'New')}${tool('clear', 'bin', 'Clear', 'd')}</div></div>`;
export const topHtml = `<div class="topill" data-tab="chat"><button data-menu aria-label="Chat menu" aria-expanded="false">${ICON.menu}</button><button data-settings aria-label="Settings">${ICON.gear}</button></div>`;
export const attachHtml = `<button type="button" class="attach" aria-label="Attach a file" aria-expanded="false">${ICON.clip}</button>`;
const ASKS = [['sun', 'Brief me for today'], ['cal', 'What’s on this week?'], ['bell', 'Remind me to call mum at 6'], ['coin', 'Convert $100 to naira']];
export const emptyHtml = `<div id="empty"><button class="b earlier" hidden></button><div class="estage"><canvas></canvas></div><p class="hello"></p><h2>What should I handle?</h2><div class="asks">${ASKS.map(([s, t]) => `<button data-ask="${t}"><canvas data-s="${s}" width="9" height="9"></canvas><span>${t}</span></button>`).join('')}</div></div>`;

const size = (n) => (n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB');
export function mount(phone, { chat, openSettings, send, pixels }) {
  const $ = (s, r = phone) => r.querySelector(s), screen = $('#screen'), drawer = $('#drawer'), btn = $('[data-menu]'), form = $('.dockrow'), empty = $('#empty'), files = $('.files'), tools = $('#drawer .dtools'); let blank = null, undo = null, kept = null, isOpen = false;
  const shown = () => [...chat.querySelectorAll('.turn')], plain = tools.innerHTML;

  // ---- the drawer, and the dial in it ----
  let want = null, gl = 0; const glide = () => { gl = 0; if (want === null) return; const d = want - chat.scrollTop; if (Math.abs(d) < 1) { want = null; return; } chat.scrollTop += Math.abs(d) < 3 ? d : d * .2; gl = requestAnimationFrame(glide); };
  const dial = Dial.mount($('.dial'), { list: () => shown().filter((t) => t.offsetParent).map((el) => ({ el, group: el.dataset.g || 'Just chatting', text: $('.me', el)?.textContent || '', when: el.dataset.at || 'Just now', minor: el.classList.contains('small') })), onTurn: (m) => { want = Math.max(0, m.el.offsetTop - 14); if (matchMedia('(prefers-reduced-motion: reduce)').matches) { chat.scrollTop = want; want = null; } else if (!gl) gl = requestAnimationFrame(glide); } });
  const reset = () => { tools.classList.remove('sure'); tools.innerHTML = plain; tools.querySelector('[data-do=fold]').setAttribute('aria-pressed', chat.classList.contains('folded')); };
  const open = (o) => {
    if (o && blank) { setBlank(null); chat.scrollTop = chat.scrollHeight; }
    if (o === isOpen) return; isOpen = o; if (o) { reset(); $('.finder input').value = ''; $('.hits').textContent = ''; const y = chat.scrollTop + 40, l = shown().filter((t) => t.offsetParent); let i = 0; l.forEach((t, k) => { if (t.offsetTop <= y) i = k; }); dial.open(i); want = null; } else document.activeElement?.blur?.();
    phone.style.setProperty('--push', o ? drawer.offsetHeight - screen.offsetTop + 'px' : '0px'); phone.classList.toggle('menu', o); drawer.inert = !o; btn.setAttribute('aria-expanded', o); btn.setAttribute('aria-label', o ? 'Close menu' : 'Chat menu');
  };
  btn.onclick = () => open(!isOpen); $('[data-settings]').onclick = () => { open(false); openSettings(); };
  // Tapping or pushing the chat back up closes the drawer.
  let sy = null; const veil = $('.veil'); veil.onpointerdown = (e) => { sy = e.clientY; veil.setPointerCapture(e.pointerId); phone.classList.add('held'); }; veil.onpointermove = (e) => { if (sy !== null) phone.style.setProperty('--lift', Math.min(0, e.clientY - sy) + 'px'); }; veil.onpointerup = veil.onpointercancel = (e) => { const d = sy === null ? 0 : e.clientY - sy; sy = null; phone.classList.remove('held'); phone.style.setProperty('--lift', '0px'); if (e.type === 'pointerup' && (Math.abs(d) < 6 || d < -60)) open(false); };
  addEventListener('keydown', (e) => { if (e.key === 'Escape') open(false); });
  $('.finder input').oninput = (e) => { const n = dial.find(e.target.value.trim().toLowerCase()); $('.hits').textContent = n === null ? '' : n ? `${n} found` : 'Nothing'; }; $('.finder input').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); dial.step(1); } };

  // ---- the empty chat ----
  const setBlank = (why) => { blank = why; chat.classList.toggle('blank', !!why); empty.hidden = !why; $('.hello').textContent = hello() + ', Tola'; const e = $('.earlier'); e.hidden = why !== 'clean'; e.textContent = `${shown().length} earlier messages`; chat.scrollTop = 0; };
  $('.earlier').onclick = () => { setBlank(null); chat.scrollTop = chat.scrollHeight; };
  $('.asks').onclick = (e) => { const b = e.target.closest('button'); if (b) send(b.dataset.ask); };

  // ---- the tools ----
  const say = (r, text) => { const s = r.querySelector('span'), was = s.textContent; s.textContent = text; r.classList.add('done'); setTimeout(() => { s.textContent = was; r.classList.remove('done'); }, 1900); };
  const data = () => shown().map((t) => ({ group: t.dataset.g, prompt: $('.me', t)?.textContent, reply: $('.say', t)?.textContent || $('.card h3', t)?.textContent || '' }));
  tools.addEventListener('click', async (e) => {
    const r = e.target.closest('button'); if (!r) return; const what = r.dataset.do;
    if (what === 'json') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ version: '1.0.0', exported_at: new Date().toISOString(), turns: data() }, null, 2)], { type: 'application/json' })); a.download = `annie-chat-${new Date().toISOString().slice(0, 10)}.json`; a.click(); URL.revokeObjectURL(a.href); say(r, 'Exported'); }
    if (what === 'copy') { try { await navigator.clipboard.writeText(data().map((d) => `You: ${d.prompt}\nAnnie: ${d.reply}`).join('\n\n')); say(r, 'Copied'); } catch { say(r, 'Blocked'); } }
    if (what === 'fold') { const on = chat.classList.toggle('folded'); r.setAttribute('aria-pressed', on); dial.open(Math.min(dial.index, 1e4)); }
    if (what === 'clean') { open(false); setBlank('clean'); }
    if (what === 'clear') { tools.classList.add('sure'); tools.innerHTML = '<b>Clear every message?</b><button class="b d" data-do="yes">Clear</button><button class="b" data-do="no">Keep</button>'; }
    if (what === 'no') reset();
    if (what === 'yes') { kept = [...chat.querySelectorAll('.turn,.grp2')]; kept.forEach((t) => t.remove()); open(false); setBlank('clear'); toast('Chat cleared', 'Undo', () => { kept.forEach((t) => chat.append(t)); setBlank(null); }); }
  });
  const toast = (text, act, fn) => { const t = $('.toast'); clearTimeout(undo); t.innerHTML = `<span>${text}</span><button>${act}</button>`; t.classList.add('on'); t.querySelector('button').onclick = () => { fn(); t.classList.remove('on'); }; undo = setTimeout(() => t.classList.remove('on'), 5200); };

  // ---- attachments ----
  const attach = $('.attach'), tray = $('.tray'); let held = [];
  const trayOpen = (o) => { tray.classList.toggle('on', o); tray.inert = !o; attach.setAttribute('aria-expanded', o); };
  attach.onclick = () => trayOpen(!tray.classList.contains('on')); addEventListener('pointerdown', (e) => { if (!e.target.closest?.('.tray,.attach')) trayOpen(false); });
  const list = () => { files.innerHTML = held.map((f, i) => `<div class="file">${f.url ? `<img src="${f.url}" alt="">` : ICON.page}<span><b></b><small>${f.size}</small></span><button type="button" data-x="${i}" aria-label="Remove">${ICON.menu}</button></div>`).join(''); files.querySelectorAll('.file b').forEach((b, i) => { b.textContent = held[i].name; }); form.classList.toggle('full', !!held.length); };
  tray.addEventListener('change', (e) => { for (const f of e.target.files) held.push({ name: f.name, size: size(f.size), url: f.type.startsWith('image/') ? URL.createObjectURL(f) : null }); held = held.slice(0, 4); e.target.value = ''; trayOpen(false); list(); $('#ask').focus({ preventScroll: true }); });
  files.onclick = (e) => { const b = e.target.closest('[data-x]'); if (b) { held.splice(+b.dataset.x, 1); list(); } };
  setBlank(null); pixels(empty);
  return { open, dial, setBlank, get blank() { return blank; }, get isOpen() { return isOpen; }, files: { get any() { return held.length > 0; }, take() { const h = held; held = []; list(); return h; } }, toast };
}
