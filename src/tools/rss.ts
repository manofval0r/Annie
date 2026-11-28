import { XMLParser } from "fast-xml-parser";
import { isPrivateHost } from "../core/policy.js";
import { sanitiseExternalData } from "../core/sanitise.js";

const MAX_RSS_BYTES = 256 * 1024; // 256 KB cap

export interface FeedItem {
  title: string;
  link: string;
}

/**
 * Fetches and summarises an HTTPS RSS 2.0 or Atom feed via MIT `fast-xml-parser`.
 * Enforces HTTPS-only, blocks private/loopback SSRF hosts, disables redirects,
 * caps payload size, and runs every item through Annie's Trap-Pack sanitiser.
 */
export async function fetchRssSummary(
  rawUrl: string,
  signal?: AbortSignal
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
  if (parsed.username || parsed.password) {
    return { summary: "Feed URL must not contain embedded credentials.", items: [] };
  }
  if (isPrivateHost(parsed.hostname)) {
    return { summary: `Blocked private host for RSS feed: ${parsed.hostname}`, items: [] };
  }

  const t = AbortSignal.timeout(6_000);
  const combined = signal ? AbortSignal.any([signal, t]) : t;

  try {
    const res = await fetch(parsed.toString(), {
      headers: { "User-Agent": "AnnieAgent/1.0 (+https://github.com/manofval0r/Annie)" },
      signal: combined,
      redirect: "error",
    });
    if (!res.ok) {
      return { summary: `Could not read feed (HTTP ${res.status}).`, items: [] };
    }
    const xml = (await res.text()).slice(0, MAX_RSS_BYTES);
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: "@_",
      processEntities: false,
    });
    const doc = parser.parse(xml) as {
      rss?: { channel?: { title?: string; item?: unknown } };
      feed?: { title?: string; entry?: unknown };
    };

    let feedTitle = parsed.hostname;
    let rawItems: Array<{ title?: unknown; link?: unknown }> = [];

    if (doc.rss?.channel) {
      feedTitle = String(doc.rss.channel.title || feedTitle);
      const it = doc.rss.channel.item;
      rawItems = Array.isArray(it) ? it : it ? [it] : [];
    } else if (doc.feed) {
      feedTitle = String(doc.feed.title || feedTitle);
      const en = doc.feed.entry;
      rawItems = Array.isArray(en) ? en : en ? [en] : [];
    } else {
      return { summary: "URL did not return a valid RSS 2.0 or Atom feed.", items: [] };
    }

    const safeFeedTitle = sanitiseExternalData(feedTitle).clean.slice(0, 60) || parsed.hostname;
    const items: FeedItem[] = rawItems
      .slice(0, 5)
      .map((entry) => {
        const rawTitle =
          typeof entry.title === "object" && entry.title && "#text" in entry.title
            ? String((entry.title as { "#text": unknown })["#text"])
            : String(entry.title || "");
        const rawLink =
          typeof entry.link === "string"
            ? entry.link
            : typeof entry.link === "object" && entry.link && "@_href" in entry.link
              ? String((entry.link as { "@_href": unknown })["@_href"])
              : "";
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
