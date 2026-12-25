import { sanitiseExternalData } from "../core/sanitise.js";

/**
 * Reads schema.org JSON-LD that many cinema, shop, event and news pages publish.
 * Structured data is exact (times, prices) where plain page text is messy, and it needs no browser.
 * Everything here comes from the page, so every value is cleaned and capped.
 */
export interface StructuredItem {
  type: string;
  name?: string;
  startDate?: string;
  endDate?: string;
  location?: string;
  price?: string;
  currency?: string;
  availability?: string;
  url?: string;
}

const WANTED_TYPES = new Set([
  "Movie",
  "ScreeningEvent",
  "Event",
  "Product",
  "Offer",
  "Article",
  "NewsArticle",
  "MovieTheater",
  "Restaurant",
  "LocalBusiness",
  "Flight",
]);

const MAX_ITEMS = 20;
const MAX_VALUE = 120;
const MAX_BLOCK_CHARS = 200_000;

function clean(value: unknown): string | undefined {
  if (typeof value !== "string" && typeof value !== "number") return undefined;
  const out = sanitiseExternalData(String(value)).clean.replace(/\s+/g, " ").trim().slice(0, MAX_VALUE);
  return out || undefined;
}

function asArray<T>(v: T | T[] | undefined | null): T[] {
  return v === undefined || v === null ? [] : Array.isArray(v) ? v : [v];
}

function typeOf(node: Record<string, unknown>): string | undefined {
  return asArray(node["@type"] as string | string[]).find((t) => typeof t === "string" && WANTED_TYPES.has(t));
}

function placeName(loc: unknown): string | undefined {
  if (typeof loc === "string") return clean(loc);
  if (!loc || typeof loc !== "object") return undefined;
  const o = loc as Record<string, unknown>;
  const addr = o.address && typeof o.address === "object" ? (o.address as Record<string, unknown>) : undefined;
  const parts = [o.name, addr?.streetAddress, addr?.addressLocality].map(clean).filter(Boolean);
  return parts.length ? parts.join(", ").slice(0, MAX_VALUE) : undefined;
}

function toItem(node: Record<string, unknown>, type: string): StructuredItem {
  const offer = asArray(node.offers as Record<string, unknown> | Record<string, unknown>[])[0] ?? (type === "Offer" ? node : undefined);
  const availability = clean(offer?.availability);
  return {
    type,
    name: clean(node.name ?? node.headline),
    startDate: clean(node.startDate ?? node.datePublished),
    endDate: clean(node.endDate),
    location: placeName(node.location),
    price: clean(offer?.price),
    currency: clean(offer?.priceCurrency),
    availability: availability?.split("/").pop(),
    url: typeof node.url === "string" && node.url.startsWith("https://") ? node.url.slice(0, 200) : undefined,
  };
}

function walk(node: unknown, out: StructuredItem[], depth = 0): void {
  if (out.length >= MAX_ITEMS || depth > 4 || !node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const n of node) walk(n, out, depth + 1);
    return;
  }
  const obj = node as Record<string, unknown>;
  const type = typeOf(obj);
  if (type) out.push(toItem(obj, type));
  if (obj["@graph"]) walk(obj["@graph"], out, depth + 1);
}

export function parseJsonLdBlocks(blocks: string[]): StructuredItem[] {
  const out: StructuredItem[] = [];
  for (const raw of blocks) {
    if (out.length >= MAX_ITEMS) break;
    if (!raw || raw.length > MAX_BLOCK_CHARS) continue;
    try {
      walk(JSON.parse(raw), out);
    } catch {
      // Broken JSON-LD is common. Skip it.
    }
  }
  return out.slice(0, MAX_ITEMS);
}

export function extractJsonLdFromHtml(html: string): StructuredItem[] {
  const blocks: string[] = [];
  const re = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) && blocks.length < 10) blocks.push(m[1].trim());
  return parseJsonLdBlocks(blocks);
}

/** Short lines the model can read, e.g. "ScreeningEvent: Dune at Cinema Lekki, 2026-12-18T19:30 (4500 NGN, InStock)". */
export function formatStructured(items: StructuredItem[], max = 8): string {
  return items
    .slice(0, max)
    .map((i) => {
      const bits = [i.name, i.location ? `at ${i.location}` : "", i.startDate].filter(Boolean).join(" ");
      const money = i.price ? ` (${i.price}${i.currency ? ` ${i.currency}` : ""}${i.availability ? `, ${i.availability}` : ""})` : "";
      return `${i.type}: ${bits}${money}`;
    })
    .join("\n");
}
