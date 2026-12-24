import { lookup } from "node:dns/promises";
import { XMLParser } from "fast-xml-parser";
import { isPrivateHost } from "../core/policy.js";
import { sanitiseExternalData } from "../core/sanitise.js";

const MAX_RSS_BYTES = 256 * 1024; // 256 KB cap

export interface FeedItem {
  title: string;
  link: string;
  /** The start of the piece, when the feed has one. */
  text?: string;
}

export type HostLookup = (hostname: string) => Promise<Array<{ address: string }>>;

const defaultLookup: HostLookup = (hostname) => lookup(hostname, { all: true });

function unwrapText(val: unknown): string {
  if (typeof val === "string" || typeof val === "number") return String(val);
  if (val && typeof val === "object" && "#text" in val) {
    return String((val as { "#text": unknown })["#text"] ?? "");
  }
  return "";
}

function extractLink(val: unknown): string {
  if (typeof val === "string") return val;
  if (Array.isArray(val)) {
    for (const item of val) {
      const found = extractLink(item);
      if (found) return found;
    }
    return "";
  }
  if (val && typeof val === "object" && "@_href" in val) {
    return String((val as { "@_href": unknown })["@_href"] ?? "");
  }
  return "";
}

async function readBoundedText(res: Response, maxBytes: number): Promise<string | null> {
  const cl = Number(res.headers?.get?.("content-length") || 0);
  if (Number.isFinite(cl) && cl > maxBytes) return null;

  if (!res.body) {
    const txt = await res.text();
    return Buffer.byteLength(txt, "utf8") > maxBytes ? null : txt;
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => {});
          return null;
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks).toString("utf8");
}

/**
 * Fetches and summarises an HTTPS RSS 2.0 or Atom feed via MIT `fast-xml-parser`.
 * Enforces HTTPS-only on port 443, resolves DNS to block private/loopback/CGNAT SSRF targets,
 * disables redirects, streams with a hard 256 KB cap, and sanitises all text.
 */
export async function fetchRssSummary(
  rawUrl: string,
  signal?: AbortSignal,
  hostLookup: HostLookup = defaultLookup
): Promise<{ summary: string; items: FeedItem[] }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { summary: "Invalid RSS/Atom URL.", items: [] };
  }
  if (parsed.protocol !== "https:") {
    return { summary: "RSS reader requires an https:// feed URL.", items: [] };
  }
  if (parsed.port && parsed.port !== "443") {
    return { summary: "RSS reader only allows standard HTTPS port 443.", items: [] };
  }
  if (parsed.username || parsed.password) {
    return { summary: "Feed URL must not contain embedded credentials.", items: [] };
  }
  if (isPrivateHost(parsed.hostname)) {
    return { summary: `Blocked private host for RSS feed: ${parsed.hostname}`, items: [] };
  }

  try {
    const resolved = await hostLookup(parsed.hostname);
    if (!resolved.length || resolved.some((r) => isPrivateHost(r.address))) {
      return { summary: `Blocked private DNS target for RSS feed: ${parsed.hostname}`, items: [] };
    }
  } catch (err) {
    // Cloudflare Workers does not implement node:dns lookup; Workers edge fetch already blocks private/RFC1918 ranges
    const msg = err instanceof Error ? err.message : String(err);
    const isWorkersNoDns = hostLookup === defaultLookup && /not\s+implemented|ERR_NOT_IMPLEMENTED/i.test(msg);
    if (!isWorkersNoDns) {
      return { summary: `Could not resolve RSS host: ${parsed.hostname}`, items: [] };
    }
  }

  const t = AbortSignal.timeout(6_000);
  const combined = signal ? AbortSignal.any([signal, t]) : t;

  try {
    const res = await fetch(parsed.toString(), {
      headers: { "User-Agent": "AnnieAgent/1.0 (+https://github.com/manofval0r/Annie)" },
      signal: combined,
      redirect: "manual",
    });
    if (!res.ok) {
      return { summary: `Could not read feed (HTTP ${res.status}).`, items: [] };
    }
    const xml = await readBoundedText(res, MAX_RSS_BYTES);
    if (xml === null) {
      return { summary: "RSS feed exceeds 256 KB size limit.", items: [] };
    }

    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: "@_",
      processEntities: false,
    });
    const doc = parser.parse(xml) as {
      rss?: { channel?: { title?: unknown; item?: unknown } };
      feed?: { title?: unknown; entry?: unknown };
    };

    let feedTitle = parsed.hostname;
    let rawItems: unknown[] = [];

    if (doc.rss?.channel) {
      feedTitle = unwrapText(doc.rss.channel.title) || feedTitle;
      const it = doc.rss.channel.item;
      rawItems = Array.isArray(it) ? it : it ? [it] : [];
    } else if (doc.feed) {
      feedTitle = unwrapText(doc.feed.title) || feedTitle;
      const en = doc.feed.entry;
      rawItems = Array.isArray(en) ? en : en ? [en] : [];
    } else {
      return { summary: "URL did not return a valid RSS 2.0 or Atom feed.", items: [] };
    }

    const safeFeedTitle = sanitiseExternalData(feedTitle).clean.slice(0, 60) || parsed.hostname;
    const items: FeedItem[] = rawItems
      .filter((entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === "object")
      .slice(0, 5)
      .map((entry) => {
        const rawTitle = unwrapText(entry.title);
        const rawLink = extractLink(entry.link);
        let safeLink = "";
        try {
          const u = new URL(rawLink);
          if (u.protocol === "https:" || u.protocol === "http:") safeLink = u.toString();
        } catch {
          // ignore bad link
        }
        return {
          title: sanitiseExternalData(rawTitle).clean.slice(0, 100),
          link: safeLink,
          text: sanitiseExternalData(unwrapText(entry.description).replace(/<[^>]+>/g, " ").replace(/The post .*$/s, "").replace(/\s+/g, " ")).clean.trim().slice(0, 220) || undefined,
        };
      })
      .filter((i) => Boolean(i.title));

    if (items.length === 0) {
      return { summary: `${safeFeedTitle}: no recent items found.`, items: [] };
    }
    const bullets = items.map((i) => `- ${i.title}`).join("\n");
    return { summary: `Latest from ${safeFeedTitle}:\n${bullets}`, items };
  } catch (err) {
    if (signal?.aborted) throw err;
    return { summary: "RSS feed fetch failed or timed out.", items: [] };
  }
}
