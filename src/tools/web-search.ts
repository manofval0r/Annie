import { isUrlAllowed } from "../core/policy.js";
import { sanitiseExternalData } from "../core/sanitise.js";
import { validateBrowseUrl } from "./browser.js";

export interface WebSearchItem {
  title: string;
  url: string;
  domain: string;
  snippet: string;
}

export interface WebSearchResponse {
  query: string;
  abstract?: string;
  results: WebSearchItem[];
  source: string;
}

function decodeEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function unwrapDdgUrl(rawHref: string): string | null {
  const cleaned = decodeEntities(rawHref);
  try {
    if (cleaned.startsWith("//duckduckgo.com/l/?") || cleaned.includes("uddg=")) {
      const full = cleaned.startsWith("//") ? `https:${cleaned}` : cleaned;
      const u = new URL(full);
      const target = u.searchParams.get("uddg");
      if (target && /^https?:\/\//i.test(target)) return target;
    }
    if (/^https?:\/\//i.test(cleaned)) return cleaned;
  } catch {
    // ignore malformed URL
  }
  return null;
}

export function parseDuckDuckGoHtml(html: string, limit = 6): WebSearchItem[] {
  const results: WebSearchItem[] = [];
  const blockRe = /<a[^>]+class="[^"]*result__a[^"]*"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?(?:<a[^>]+class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>|<div[^>]+class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/div>)?/gi;

  let m: RegExpExecArray | null;
  while ((m = blockRe.exec(html)) && results.length < limit) {
    const url = unwrapDdgUrl(m[1]);
    if (!url) continue;
    let domain = "";
    try {
      domain = new URL(url).hostname.replace(/^www\./, "");
    } catch {
      continue;
    }
    const title = sanitiseExternalData(decodeEntities(m[2])).clean.slice(0, 140);
    const rawSnippet = decodeEntities(m[3] || m[4] || "");
    const snippet = sanitiseExternalData(rawSnippet).clean.slice(0, 260);
    if (!title) continue;
    if (results.some((r) => r.url === url)) continue;
    results.push({ title, url, domain, snippet });
  }
  return results;
}

/** Optional keyed search (Tavily free tier: no card). Returns [] on any problem so the free tiers take over. */
async function searchTavily(query: string, apiKey: string, signal?: AbortSignal): Promise<WebSearchItem[]> {
  const url = "https://api.tavily.com/search";
  if (!apiKey || !isUrlAllowed(url).allowed) return [];
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ query, max_results: 6, search_depth: "basic" }),
      signal: signal ?? AbortSignal.timeout(8_000),
      redirect: "manual",
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { results?: Array<{ title?: string; url?: string; content?: string }> };
    const out: WebSearchItem[] = [];
    for (const item of data.results ?? []) {
      if (out.length >= 6) break;
      if (!item?.url || !item.title || !/^https:\/\//i.test(item.url)) continue;
      let domain = "";
      try {
        domain = new URL(item.url).hostname.replace(/^www\./, "");
      } catch {
        continue;
      }
      if (out.some((r) => r.url === item.url)) continue;
      out.push({
        title: sanitiseExternalData(decodeEntities(item.title)).clean.slice(0, 140),
        url: item.url,
        domain,
        snippet: sanitiseExternalData(decodeEntities(item.content || "")).clean.slice(0, 260),
      });
    }
    return out;
  } catch {
    return [];
  }
}

/** Optional keyed search (Brave free plan: one request a second). Returns [] on any problem so the free tiers take over. */
async function searchBrave(query: string, apiKey: string, signal?: AbortSignal): Promise<WebSearchItem[]> {
  if (!apiKey) return [];
  const url = `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query).replace(/%20/g, "+")}&count=6&safesearch=moderate`;
  if (!isUrlAllowed(url).allowed) return [];
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json", "X-Subscription-Token": apiKey },
      signal: signal ?? AbortSignal.timeout(8_000),
      redirect: "manual",
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { web?: { results?: Array<{ title?: string; url?: string; description?: string }> } };
    const out: WebSearchItem[] = [];
    for (const item of data.web?.results ?? []) {
      if (out.length >= 6) break;
      if (!item?.url || !item.title || !/^https:\/\//i.test(item.url)) continue;
      let domain = "";
      try {
        domain = new URL(item.url).hostname.replace(/^www\./, "");
      } catch {
        continue;
      }
      if (out.some((r) => r.url === item.url)) continue;
      const strip = (s: string) => decodeEntities(s.replace(/<[^>]*>/g, ""));
      out.push({
        title: sanitiseExternalData(strip(item.title)).clean.slice(0, 140),
        url: item.url,
        domain,
        snippet: sanitiseExternalData(strip(item.description || "")).clean.slice(0, 260),
      });
    }
    return out;
  } catch {
    return [];
  }
}

/** Optional keyed search (Exa: meaning-based search, free monthly credit). Returns [] on any problem so the free tiers take over. */
async function searchExa(query: string, apiKey: string, signal?: AbortSignal): Promise<WebSearchItem[]> {
  const url = "https://api.exa.ai/search";
  if (!apiKey || !isUrlAllowed(url).allowed) return [];
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": apiKey },
      body: JSON.stringify({ query, type: "auto", contents: { highlights: true } }),
      signal: signal ?? AbortSignal.timeout(10_000),
      redirect: "manual",
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { results?: Array<{ title?: string; url?: string; highlights?: string[] }> };
    const out: WebSearchItem[] = [];
    for (const item of data.results ?? []) {
      if (out.length >= 6) break;
      if (!item?.url || !item.title || !/^https:\/\//i.test(item.url)) continue;
      let domain = "";
      try {
        domain = new URL(item.url).hostname.replace(/^www\./, "");
      } catch {
        continue;
      }
      if (out.some((r) => r.url === item.url)) continue;
      out.push({
        title: sanitiseExternalData(decodeEntities(item.title)).clean.slice(0, 140),
        url: item.url,
        domain,
        snippet: sanitiseExternalData(decodeEntities((item.highlights ?? []).join("\n"))).clean.slice(0, 260),
      });
    }
    return out;
  } catch {
    return [];
  }
}

export async function searchWebOpen(
  query: string,
  signal?: AbortSignal,
  options?: { searxngUrl?: string; tavilyKey?: string; braveKey?: string; exaKey?: string }
): Promise<WebSearchResponse> {
  const cleanQuery = query.trim().slice(0, 200);
  if (!cleanQuery) return { query: "", results: [], source: "duckduckgo" };

  let abstract: string | undefined;
  let results: WebSearchItem[] = [];

  // -1. Tavily (hosted, free monthly credits, only when a key is configured)
  const tavily = await searchTavily(cleanQuery, (options?.tavilyKey ?? process.env.TAVILY_API_KEY ?? "").trim(), signal);
  if (tavily.length > 0) return { query: cleanQuery, results: tavily, source: "Tavily" };

  // -0.5 Brave (hosted, free plan, only when a key is configured)
  const brave = await searchBrave(cleanQuery, (options?.braveKey ?? process.env.BRAVE_API_KEY ?? "").trim(), signal);
  if (brave.length > 0) return { query: cleanQuery, results: brave, source: "Brave" };

  // -0.25 Exa (hosted, free monthly credit, only when a key is configured)
  const exa = await searchExa(cleanQuery, (options?.exaKey ?? process.env.EXA_API_KEY ?? "").trim(), signal);
  if (exa.length > 0) return { query: cleanQuery, results: exa, source: "Exa" };

  // 0. Optional Self-Hosted SearXNG JSON API (unthrottled multi-engine metasearch when SEARXNG_URL is configured)
  const searxBase = (options?.searxngUrl || process.env.SEARXNG_URL || "").trim().replace(/\/+$/, "");
  if (searxBase) {
    const searxUrl = `${searxBase}/search?q=${encodeURIComponent(cleanQuery)}&format=json&safesearch=1`;
    if (validateBrowseUrl(searxUrl).ok) {
      try {
        const res = await fetch(searxUrl, {
          headers: { Accept: "application/json", "User-Agent": "AnnieLifeAdmin/1.0" },
          signal: signal ?? AbortSignal.timeout(7_000),
          redirect: "manual",
        });
        if (res.ok) {
          const data = (await res.json()) as {
            results?: Array<{ title?: string; url?: string; content?: string }>;
          };
          for (const item of data.results ?? []) {
            if (results.length >= 6) break;
            if (!item?.url || !/^https?:\/\//i.test(item.url) || !item.title) continue;
            let domain = "";
            try {
              domain = new URL(item.url).hostname.replace(/^www\./, "");
            } catch {
              continue;
            }
            if (results.some((r) => r.url === item.url)) continue;
            results.push({
              title: sanitiseExternalData(decodeEntities(item.title)).clean.slice(0, 140),
              url: item.url,
              domain,
              snippet: sanitiseExternalData(decodeEntities(item.content || "")).clean.slice(0, 260),
            });
          }
          if (results.length > 0) {
            return { query: cleanQuery, results, source: "SearXNG Open Metasearch" };
          }
        }
      } catch {
        // fall through cleanly to DuckDuckGo / HN / Wiki
      }
    }
  }

  // 1. DuckDuckGo HTML endpoint (zero-key open web search)
  const htmlUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(cleanQuery)}`;
  if (isUrlAllowed(htmlUrl).allowed) {
    try {
      const res = await fetch(htmlUrl, {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; AnnieLifeAdmin/1.0; +https://anny-bre.pages.dev)",
          Accept: "text/html",
        },
        signal: signal ?? AbortSignal.timeout(8_000),
        redirect: "manual",
      });
      if (res.ok) {
        const html = (await res.text()).slice(0, 180_000);
        results = parseDuckDuckGoHtml(html, 6);
      }
    } catch {
      // fall through to Instant Answer API
    }
  }

  // 2. DuckDuckGo Instant Answer JSON API (fast summary / fallback if HTML throttles)
  const apiUrl = `https://api.duckduckgo.com/?q=${encodeURIComponent(cleanQuery)}&format=json&no_html=1&skip_disambig=1`;
  if (isUrlAllowed(apiUrl).allowed) {
    try {
      const res = await fetch(apiUrl, {
        headers: { Accept: "application/json" },
        signal: signal ?? AbortSignal.timeout(6_000),
        redirect: "manual",
      });
      if (res.ok) {
        const data = (await res.json()) as {
          AbstractText?: string;
          AbstractURL?: string;
          Heading?: string;
          RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
        };
        if (data.AbstractText) {
          abstract = sanitiseExternalData(data.AbstractText).clean.slice(0, 450);
          if (results.length === 0 && data.AbstractURL) {
            let domain = "duckduckgo.com";
            try {
              domain = new URL(data.AbstractURL).hostname.replace(/^www\./, "");
            } catch {
              // ignore
            }
            results.push({
              title: sanitiseExternalData(data.Heading || cleanQuery).clean,
              url: data.AbstractURL,
              domain,
              snippet: abstract.slice(0, 220),
            });
          }
        }
        if (results.length < 3 && Array.isArray(data.RelatedTopics)) {
          for (const rt of data.RelatedTopics) {
            if (!rt?.Text || !rt?.FirstURL || results.length >= 5) continue;
            let domain = "duckduckgo.com";
            try {
              domain = new URL(rt.FirstURL).hostname.replace(/^www\./, "");
            } catch {
              continue;
            }
            const clean = sanitiseExternalData(rt.Text).clean;
            results.push({
              title: clean.split(" - ")[0]?.slice(0, 120) || cleanQuery,
              url: rt.FirstURL,
              domain,
              snippet: clean.slice(0, 220),
            });
          }
        }
      }
    } catch {
      // keep whatever HTML results we already have
    }
  }

  // 2.5. Google News RSS Search (free, zero-key, last-30-days fresh dated results, never blocked on CF Workers)
  if (results.length < 4) {
    const gnewsUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(cleanQuery)}+when%3A30d&hl=en&gl=US&ceid=US:en`;
    if (isUrlAllowed(gnewsUrl).allowed) {
      try {
        const r = await fetch(gnewsUrl, {
          headers: { "User-Agent": "AnnieLifeAdmin/1.0", Accept: "application/rss+xml, application/xml, text/xml" },
          signal: signal ?? AbortSignal.timeout(6_000),
          redirect: "manual",
        });
        if (r.ok) {
          const xml = (await r.text()).slice(0, 180_000);
          const itemRe = /<item>([\s\S]*?)<\/item>/gi;
          let m: RegExpExecArray | null;
          while ((m = itemRe.exec(xml)) && results.length < 8) {
            const block = m[1];
            const rawTitle = block.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i)?.[1] || "";
            const rawLink = block.match(/<link>([\s\S]*?)<\/link>/i)?.[1]?.trim() || "";
            const rawPubDate = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1]?.trim() || "";
            const rawSource = block.match(/<source[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/source>/i)?.[1] || "";
            if (!rawTitle || !/^https?:\/\//i.test(rawLink)) continue;
            if (results.some((x) => x.url === rawLink)) continue;
            const title = sanitiseExternalData(decodeEntities(rawTitle)).clean.slice(0, 150);
            const sourceName = sanitiseExternalData(decodeEntities(rawSource)).clean.slice(0, 60) || "Google News";
            const dateTag = rawPubDate ? rawPubDate.slice(0, 16) : "";
            results.push({
              title,
              url: rawLink,
              domain: sourceName,
              snippet: [dateTag, sourceName, title].filter(Boolean).join(" · ").slice(0, 240),
            });
          }
        }
      } catch {
        // fall through to Wiki / HN
      }
    }
  }

  // 3. Fallback: Wikipedia Search + HN Algolia (never rate-limited on Cloudflare Edge IPs)
  if (results.length < 3) {
    const [wikiRes, hnRes] = await Promise.all([
      (async () => {
        const wUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleanQuery)}&srlimit=3&utf8=1&format=json`;
        if (!isUrlAllowed(wUrl).allowed) return [];
        const r = await fetch(wUrl, { headers: { "User-Agent": "AnnieLifeAdmin/1.0" }, signal: signal ?? AbortSignal.timeout(5_000), redirect: "manual" }).catch(() => null);
        if (!r?.ok) return [];
        const d = (await r.json()) as { query?: { search?: Array<{ title: string; snippet: string }> } };
        return (d.query?.search ?? []).map((s) => ({
          title: sanitiseExternalData(s.title).clean,
          url: `https://en.wikipedia.org/wiki/${encodeURIComponent(s.title.replace(/ /g, "_"))}`,
          domain: "en.wikipedia.org",
          snippet: sanitiseExternalData(decodeEntities(s.snippet)).clean.slice(0, 220),
        }));
      })(),
      (async () => {
        const isFrontPageNews = /\b(?:tech\s+news|any\s+news|latest\s+news|hacker\s*news|y\s*combinator)\b/i.test(cleanQuery);
        const isRecencyQuery = /\b(?:latest|update|updates|recent|today|new|news)\b/i.test(cleanQuery);
        const hUrl = isFrontPageNews
          ? "https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=6"
          : isRecencyQuery
            ? `https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(cleanQuery)}&tags=story&hitsPerPage=4`
            : `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(cleanQuery)}&tags=story&hitsPerPage=4`;
        if (!isUrlAllowed(hUrl).allowed) return [];
        const r = await fetch(hUrl, { signal: signal ?? AbortSignal.timeout(5_000), redirect: "manual" }).catch(() => null);
        if (!r?.ok) return [];
        const d = (await r.json()) as {
          hits?: Array<{ title?: string; url?: string; objectID?: string; story_text?: string; points?: number; created_at?: string }>;
        };
        return (d.hits ?? [])
          .filter((h) => h.title)
          .map((h) => {
            const url = h.url && /^https?:\/\//i.test(h.url) ? h.url : `https://news.ycombinator.com/item?id=${h.objectID}`;
            let domain = "news.ycombinator.com";
            try {
              domain = new URL(url).hostname.replace(/^www\./, "");
            } catch {
              // ignore
            }
            const dateTag = h.created_at ? h.created_at.slice(0, 10) : "";
            const meta = [dateTag, h.points ? `${h.points} pts` : ""].filter(Boolean).join(" · ");
            const fallbackSnippet = meta ? `${meta} — Discussion on ${domain}` : `Discussion on ${domain}`;
            return {
              title: sanitiseExternalData(h.title || "").clean.slice(0, 140),
              url,
              domain,
              snippet: sanitiseExternalData(decodeEntities(h.story_text || fallbackSnippet)).clean.slice(0, 220),
            };
          });
      })(),
    ]);

    for (const item of [...hnRes, ...wikiRes]) {
      if (results.length >= 6) break;
      if (!results.some((r) => r.url === item.url)) results.push(item);
    }
  }

  return { query: cleanQuery, abstract, results, source: results.some((r) => r.domain === "en.wikipedia.org" || r.domain === "news.ycombinator.com") ? "Open Web Search (DDG · HN · Wiki)" : "DuckDuckGo Open Search" };
}
