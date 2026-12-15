/**
 * Redraws public/og-image.png (link preview) and the PNG app icons from the real
 * mascot component and public/favicon.svg, so they never drift from the app.
 *
 *   cd web && npx tsx scripts/share-assets.ts
 *
 * Needs Chrome or Edge (set CHROME_PATH if it is somewhere unusual) and a network
 * connection for the Nunito font. Run it only when the mascot or the wording changes.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AnnieMascot } from "../src/components/AnnieMascot";

const publicDir = resolve(import.meta.dirname, "../../public");
const chrome = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].find((p) => p && existsSync(p));
if (!chrome) throw new Error("Chrome not found. Set CHROME_PATH.");

const tmp = mkdtempSync(join(tmpdir(), "annie-share-"));

function shoot(name: string, width: number, height: number, head: string, body: string) {
  const html = join(tmp, `${name}.html`);
  const out = join(publicDir, name);
  writeFileSync(
    html,
    `<!doctype html><meta charset="utf-8">${head}<style>*{margin:0;box-sizing:border-box}
html,body{width:${width}px;height:${height}px;overflow:hidden;background:#0D0E11}svg{display:block}</style>${body}`,
  );
  execFileSync(chrome!, [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    "--force-device-scale-factor=1",
    "--virtual-time-budget=60000",
    `--user-data-dir=${join(tmp, "profile")}`,
    `--window-size=${width},${height}`,
    `--screenshot=${out}`,
    pathToFileURL(html).href,
  ], { stdio: "ignore" });
  console.log(`${name} ${width}x${height} ${Math.round(statSync(out).size / 1024)} KB`);
}

// The mascot is a 32x32 pixel grid, so keep SCALE a whole number or it blurs.
const SCALE = 18;
const cat = renderToStaticMarkup(createElement(AnnieMascot, { size: 32 * SCALE, interactive: false }));

shoot(
  "og-image.png",
  1200,
  630,
  `<link href="https://fonts.googleapis.com/css2?family=Nunito:wght@700;800&display=block" rel="stylesheet">
<style>
body{font-family:Nunito;position:relative}
button{all:unset;display:block}
.glow{position:absolute;inset:0;background:radial-gradient(400px circle at 874px 325px,#3A3F48,#1A1C20 62%,#0D0E11 100%)}
.cat{position:absolute;left:640px;top:27px}
.text{position:absolute;left:80px;top:0;height:630px;width:590px;display:flex;flex-direction:column;justify-content:center}
h1{font-size:176px;font-weight:800;line-height:1;letter-spacing:-.03em;color:#F4F6F8}
p{margin-top:28px;font-size:52px;font-weight:700;line-height:1.2;color:#D6DCE2}
</style>`,
  `<div class="glow"></div><div class="cat">${cat}</div>
<div class="text"><h1>Annie</h1><p>Reminders, calendar,<br>email and bills,<br>all in one chat</p></div>`,
);

// The favicon is a 16x16 grid. Square corners here: phones round them themselves.
const favicon = readFileSync(join(publicDir, "favicon.svg"), "utf8").replace(' rx="3"', "");
for (const [name, size] of [["apple-touch-icon.png", 180], ["icon-192.png", 192], ["icon-512.png", 512]] as const) {
  const px = Math.floor(size / 16) * 16;
  shoot(name, size, size, "", `<div style="padding:${(size - px) / 2}px">${favicon.replace("<svg ", `<svg width="${px}" height="${px}" `)}</div>`);
}

rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
