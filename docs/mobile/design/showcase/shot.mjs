// node shot.mjs <out dir> <file prefix> '<json list of shots>'
// Each shot: {name, w, h, dpr, js, wait, clip?}. Drives a throwaway Chrome, so no dependency is needed.
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [out, listFile] = process.argv.slice(2), here = dirname(fileURLToPath(import.meta.url));
const shots = JSON.parse(readFileSync(listFile, 'utf8')); mkdirSync(out, { recursive: true });
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--no-first-run', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'shot-'))}`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let page; for (let i = 0; i < 60 && !page; i++) { await sleep(300); try { page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch { /* not up yet */ } }
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
let id = 0; const wait = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)?.(d); wait.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') console.log('PAGE ERROR', d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); else if (d.method === 'Runtime.consoleAPICalled') console.log('console', d.params.type, d.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 900)); };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send('Runtime.enable'); await send('Page.enable');
try {
  let size = '';
  for (const s of shots) {
    const key = `${s.w}x${s.h}x${s.dpr || 1}`;
    if (key !== size) { size = key; await send('Emulation.setDeviceMetricsOverride', { width: s.w, height: s.h, deviceScaleFactor: s.dpr || 1, mobile: false }); await send('Page.navigate', { url: pathToFileURL(join(here, process.env.PAGE || 'showcase.html')).href }); await sleep(3500); }
    const r = await send('Runtime.evaluate', { expression: `(async()=>{while(!window.annie)await new Promise(r=>setTimeout(r,200));${s.js || ''}})()`, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) console.log('EVAL', s.name, r.result.exceptionDetails.exception?.description);
    const val = r.result?.result?.value; if (s.save && typeof val === 'string' && val.startsWith('data:')) { writeFileSync(s.save, Buffer.from(val.split(',')[1], 'base64')); console.log('saved', s.save); } /* savePng */ else if (val !== undefined) console.log(s.name || 'raw', JSON.stringify(val).slice(0, 4000));
    await sleep(s.wait ?? 700);
    if (s.name) { const p = await send('Page.captureScreenshot', { format: 'png', ...(s.clip ? { clip: { ...s.clip, scale: 1 } } : {}) }); writeFileSync(join(out, s.name + '.png'), Buffer.from(p.result.data, 'base64')); }
  }
} finally { chrome.kill(); }
process.exit(0);
