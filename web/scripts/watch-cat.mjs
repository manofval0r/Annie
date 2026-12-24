// Is the roaming cat ever missing? node scripts/watch-cat.mjs [width height]
// Needs `npx vite --port 5237` running and Chrome installed. Opens the real app with a made-up server, uses it
// (send, stream, a card, scrolling, tabs, a resize) and looks at the cat's own pixels after every painted frame.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [w = 412, h = 860] = process.argv.slice(2).map(Number);
const port = 9300 + Math.floor(Math.random() * 500), dir = mkdtempSync(join(tmpdir(), "cat-"));
const chrome = spawn(process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", "--no-first-run", "--mute-audio", "--use-angle=d3d11", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader", `--window-size=${w},${h}`, `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Runs in the page before the app: the server's answers, and the watcher.
const inPage = () => {
  localStorage.setItem("annie-onboarded", "1");
  window.EventSource = window.WebSocket = class extends EventTarget { close() {} send() {} };
  const long = "Here is what I found for you. ".repeat(6);
  const day = (n) => new Date(Date.now() - n * 3600e3).toISOString();
  const old = (n, card) => [{ id: `u${n}`, role: "user", text: `Question ${n}`, ts: day(20 - n), groupName: "Plans" }, { id: `a${n}`, role: "annie", text: long, ts: day(20 - n), groupName: "Plans", uiCard: card }];
  const bell = { type: "reminder", reminderId: "r1", title: "Call mum", at: day(-3), when: "Today" };
  const messages = location.hash === "#empty" ? [] : [...old(1, bell), ...old(2), ...old(3, { type: "weather", place: "Lagos", tempC: 31, rainProbability: 10, summary: "Sunny" }), ...old(4, bell), ...old(5), ...old(6, { type: "currency", amount: 1, from: "USD", to: "NGN", converted: 1543, rate: 1543, date: "24 Dec", source: "Frankfurter" })];
  const json = (o) => new Response(JSON.stringify(o), { headers: { "content-type": "application/json" } });
  const real = window.fetch;
  window.fetch = async (url, init) => {
    const at = String(url);
    if (at.startsWith("/message")) return new Response(new ReadableStream({ async start(c) {
      const say = (event, data) => c.enqueue(new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)), wait = (ms) => new Promise((r) => setTimeout(r, ms));
      await wait(500); say("progress", { steps: [{ label: "Searching the web", state: "doing" }] }); await wait(1800);
      say("progress", { steps: [{ label: "Searching the web", state: "done" }] });
      for (const word of long.repeat(2).split(" ")) { say("delta", { text: `${word} ` }); await wait(35); }
      say("done", { runId: "run-1", text: long.repeat(2), reply: long.repeat(2), uiCard: bell }); c.close();
    } }), { headers: { "content-type": "text/event-stream" } });
    if (at === "/api/messages") return json({ messages });
    if (at === "/api/me") return json({ userId: "u", authenticated: false, name: "Guest", email: null });
    return at.startsWith("/api/") ? json({}) : real(url, init);
  };
  const w = (window.catLog = { step: "load", frames: [] });
  let made; Object.defineProperty(window, "AnnieCat", { get: () => made, set: (v) => { const { create } = v; made = { ...v, create: (o) => (window.cat = create(o)) }; }, configurable: true });
  const small = document.createElement("canvas"), g = small.getContext("2d", { willReadFrequently: true });
  const look = () => {
    const layer = document.querySelector("canvas.z-\\[25\\]"), s = window.cat?.state; if (!layer || !s) return;
    small.width = Math.ceil(layer.width / 6); small.height = Math.ceil(layer.height / 6); g.drawImage(layer, 0, 0, small.width, small.height);
    const d = g.getImageData(0, 0, small.width, small.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 60) n++;
    const hero = [...document.querySelectorAll("[data-other-cat]:not(.living)")].some((e) => { const r = e.getBoundingClientRect(); return r.width && r.bottom > 0 && r.top < innerHeight; });
    w.frames.push({ hero, t: Math.round(performance.now()), step: w.step, seen: n, a: +getComputedStyle(layer).opacity, x: s.x, y: s.y, mode: s.mode, surf: s.surf, exit: s.exiting });
  };
  const after = new MessageChannel(); after.port1.onmessage = look;             // after the frame has been painted
  const tick = () => { after.port2.postMessage(0); requestAnimationFrame(tick); }; requestAnimationFrame(tick);
};

try {
  let page;
  for (let i = 0; i < 60 && !page; i++) { await sleep(300); try { page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page"); } catch { /* not up yet */ } }
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
  let id = 0; const wait = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)?.(d); wait.delete(d.id); } };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const run = async (expression) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description); return r.result.result.value; };
  const size = (width, height) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 2, mobile: width < 768 });
  await send("Page.enable"); await size(w, h);
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `(${inPage})()` });
  let shot = 0; const step = async (name, ms, js) => { await run(`catLog.step = ${JSON.stringify(name)}; ${js ?? ""}; 0`); await sleep(ms); if (process.env.SHOTS) writeFileSync(join(process.env.SHOTS, `cat-${shot++}.png`), Buffer.from((await send("Page.captureScreenshot")).result.data, "base64")); };
  const ask = `(() => { const b = document.querySelector("[data-cat-dock] input, [data-cat-dock] textarea"); Object.getOwnPropertyDescriptor(Object.getPrototypeOf(b), "value").set.call(b, "What is on?"); b.dispatchEvent(new Event("input", { bubbles: true })); setTimeout(() => (b.form ?? b.closest("form")).requestSubmit(), 200); })()`;
  const tab = (name) => `[...document.querySelectorAll("nav button, aside button")].find((b) => b.getClientRects().length && b.textContent.trim().startsWith(${JSON.stringify(name)}))?.click()`;
  const scroll = (to) => `(() => { const s = document.querySelector("[data-cat-scroll]"), a = s.scrollTop, b = ${to}, t0 = performance.now(); const go = () => { const k = Math.min(1, (performance.now() - t0) / 1200); s.scrollTop = a + (b - a) * k; if (k < 1) requestAnimationFrame(go); }; go(); })()`;
  for (const start of ["#empty", ""]) {
    await send("Page.navigate", { url: `http://localhost:5237/?${start.length}${start}` });
    for (let i = 0; i < 150 && !(await run("!!window.cat").catch(() => false)); i++) await sleep(200);
    const from = start ? "empty chat" : "old chat";
    if (!start) { await run(`[...document.querySelectorAll("button")].find((b) => b.textContent.includes("earlier conversation"))?.click()`); await sleep(500); }
    await step(`${from}: rest`, 6000);
    await step(`${from}: send, think, stream, card`, 9000, ask);
    if (!start) {
      await step("scroll up", 4000, scroll("0")); await step("scroll down", 5000, scroll("s.scrollHeight"));
      await step("tab Integrations", 4000, tab("Integrations")); await step("tab Activity", 3500, tab("Activity")); await step("tab Chat", 5000, tab("Chat"));
      await run("catLog.step = 'resize'"); for (let i = 1; i <= 8; i++) { await size(w, h - i * 20); await sleep(120); } await sleep(1500);
    }
    const frames = await run("catLog.frames");
    const by = Map.groupBy(frames, (f) => f.step);
    for (const [name, list] of by) {
      let gap = 0, longest = 0, gaps = 0, cut = 0; const why = new Set();
      list.forEach((f, i) => {
        const gone = !f.hero && (f.seen < 3 || f.a < 0.95);
        if (gone) { if (!gap) gaps++; gap += i ? f.t - list[i - 1].t : 16; longest = Math.max(longest, gap); why.add(f.a < 0.95 ? "faded" : f.exit ? "walked off the side" : `not drawn (${f.mode}, y ${f.y})`); } else gap = 0;
        // Her place moving with the page under her is not a jump of hers.
        const rode = i && f.surf === list[i - 1].surf && f.mode !== "air" && f.mode !== "jump";
        if (i && !rode && !f.hero && !list[i - 1].hero && Math.hypot(f.x - list[i - 1].x, f.y - list[i - 1].y) > 60 + (f.t - list[i - 1].t) * 2.2) { cut++; why.add(`cut ${list[i - 1].mode}/${list[i - 1].surf} ${list[i - 1].x},${list[i - 1].y} to ${f.mode}/${f.surf} ${f.x},${f.y}`); }
      });
      console.log(`${gaps || cut ? "BAD" : "ok "} ${name}: ${list.length} frames, missing ${gaps}x (longest ${longest} ms), cuts ${cut}`, [...why].slice(0, 5).join("; "));
    }
  }
} finally { chrome.kill(); await sleep(500); try { rmSync(dir, { recursive: true, force: true }); } catch { /* Chrome still closing */ } }
process.exit(0);
