/** Reading one web page: its own words, without the menus, and the parts that matter to the question. */
import { sanitiseExternalData } from "../core/sanitise.js";
import { browseUrl, fetchFollowingSafeRedirects, validateBrowseUrl } from "./browser.js";
import { decodeHtmlEntities } from "../core/html.js";

export interface PageText {
  url: string;
  title: string;
  text: string;
}

/** The words of a page. Headings start with "## " and list items with "- ", so what is a headline stays one. */
export function pageWords(html: string): string {
  const body = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|template|head|nav|footer|iframe|select)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<h[1-4]\b[^>]*>/gi, "\n## ")
    .replace(/<li\b[^>]*>/gi, "\n- ")
    .replace(/<\/?(?:p|div|h[1-6]|li|tr|section|article|ul|ol|table)\b[^>]*>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  const lines = body
    .split("\n")
    .map((l) => decodeHtmlEntities(l))
    .filter((l) => /[\p{L}\p{N}]/u.test(l));
  return lines.filter((l, i) => l !== lines[i - 1]).join("\n");
}

/** The top of a long text, and what stands around each place the words of `find` appear. */
export function around(text: string, find: string, max = 3500): string {
  const want = (find.match(/[\p{L}\p{N}]{3,}/gu) ?? []).map((w) => w.toLowerCase());
  if (text.length <= max || !want.length) return text.slice(0, max);
  const lines = text.split("\n");
  const score = lines.map((l) => want.filter((w) => l.toLowerCase().includes(w)).length);
  const best = Math.max(...score);
  if (!best) return text.slice(0, max);
  const keep = new Set<number>();
  score.forEach((s, i) => {
    if (s >= Math.max(1, best - 1)) for (let n = Math.max(0, i - 2); n <= Math.min(lines.length - 1, i + 14); n++) keep.add(n);
  });
  const head = text.slice(0, 500);
  let out = "";
  let last = -1;
  for (const i of [...keep].sort((a, b) => a - b)) {
    if (out.length > max - head.length) break;
    out += `${last >= 0 && i > last + 1 ? "\n…" : ""}\n${lines[i]}`;
    last = i;
  }
  return `${head}\n…${out}`.slice(0, max);
}

/** The cleaner looks at 8 KB at a time, so a long page goes through it in pieces. */
function clean(text: string): string {
  const pieces: string[] = [""];
  for (const line of text.split("\n")) {
    if (pieces[pieces.length - 1].length + line.length > 4000) pieces.push("");
    pieces[pieces.length - 1] += `${line.slice(0, 4000)}\n`;
  }
  return pieces.map((p) => sanitiseExternalData(p).clean).join("\n");
}

/** Reads the page as sent; only a page that needs a browser to show its words costs browser time. */
export async function readPage(rawUrl: string, opts: { find?: string; browserBinding?: unknown; signal?: AbortSignal; maxChars?: number } = {}): Promise<PageText> {
  const check = validateBrowseUrl(rawUrl);
  if (!check.ok) throw new Error(check.reason);
  const max = opts.maxChars ?? 3500;
  try {
    const { res, finalUrl } = await fetchFollowingSafeRedirects(check.url.toString(), opts.signal);
    if (res.ok && /html|text|json/.test(res.headers.get("content-type") ?? "html")) {
      const html = (await res.text()).slice(0, 1_500_000);
      const text = clean(pageWords(html).slice(0, 80_000));
      const title = sanitiseExternalData(decodeHtmlEntities(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "")).clean.trim();
      if (text.length >= 300) return { url: finalUrl, title: title.slice(0, 160), text: around(text, opts.find ?? "", max) };
    }
  } catch (err) {
    if (!opts.browserBinding) throw err;
  }
  const seen = await browseUrl(check.url.toString(), { browserBinding: opts.browserBinding, screenshot: false, signal: opts.signal, maxChars: 4000 });
  return { url: seen.url, title: seen.title, text: around(seen.summary, opts.find ?? "", max) };
}
