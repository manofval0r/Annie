// Draws the card objects for the phone app: node scripts/render-objects.mjs <out dir> [kind ...]
// Needs `npx vite --port 5237` running (or OBJECTS_URL) and Chrome installed. Writes <kind>/<phase>-NNN.png, which
// scripts/pack-objects.py turns into animated WebP. No dependency: it talks to Chrome directly.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// The entrance plays once, then the loop. Seconds on the object's own clock.
const KINDS = { list: [1, 6], bell: [4.5, 4.5 + (2 * Math.PI) / 5.2], mail: [3.2, 5.7], calendar: [0, 0], coin: [3.2, 5.7], naira: [3.2, 5.7], page: [1.2, 6.65], clock: [3, 7], sand: [1.6, 4.1] };
const ENTER = 20, LOOP = 20; // frames a second
const [out, ...only] = process.argv.slice(2);
const kinds = only.length ? only : Object.keys(KINDS);
const port = 9300 + Math.floor(Math.random() * 500), dir = mkdtempSync(join(tmpdir(), "objects-"));
const chrome = spawn(process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", "--no-first-run", "--use-angle=d3d11", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader", `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  let page;
  for (let i = 0; i < 60 && !page; i++) { await sleep(300); try { page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page"); } catch { /* not up yet */ } }
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
  let id = 0; const wait = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)?.(d); wait.delete(d.id); } };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const evaluate = async (expression) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description); return r.result.result.value; };
  await send("Page.navigate", { url: process.env.OBJECTS_URL || "http://localhost:5237/objects.html" });
  for (let i = 0; i < 100 && !(await evaluate("window.ready === true").catch(() => false)); i++) await sleep(200);
  for (const kind of kinds) {
    const [from, to] = KINDS[kind], at = join(out, kind); mkdirSync(at, { recursive: true });
    const shoot = async (phase, a, b, fps) => { const n = Math.max(1, Math.round((b - a) * fps)); for (let i = 0; i < n; i++) writeFileSync(join(at, `${phase}-${String(i).padStart(3, "0")}.png`), Buffer.from((await evaluate(`frame("${kind}", ${a + ((b - a) * i) / n})`)).split(",")[1], "base64")); return n; };
    console.log(kind, ...(to ? [await shoot("enter", 0, from, ENTER), await shoot("loop", from, to, LOOP)] : [await shoot("still", 3, 3.01, 1)]));
  }
} finally { chrome.kill(); await sleep(500); try { rmSync(dir, { recursive: true, force: true }); } catch { /* Chrome still closing */ } }
process.exit(0);
