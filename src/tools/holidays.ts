import { isUrlAllowed } from "../core/policy.js";
import { sanitiseExternalData } from "../core/sanitise.js";
import { nigeriaHolidays } from "./nigeria-holidays.js";

export interface PublicHoliday {
  date: string;
  name: string;
}

const MAX_CACHE_ENTRIES = 64;
const holidayCache = new Map<string, PublicHoliday[]>();

async function fetchYearHolidays(cc: string, year: number, signal?: AbortSignal): Promise<PublicHoliday[]> {
  if (cc === "NG") return nigeriaHolidays(year);
  const cacheKey = `${year}-${cc}`;
  const cached = holidayCache.get(cacheKey);
  if (cached) return cached;

  const url = `https://date.nager.at/api/v3/PublicHolidays/${year}/${cc}`;
  const check = isUrlAllowed(url);
  if (!check.allowed) throw new Error(`SSRF blocked Nager.Date: ${check.reason}`);

  const t = AbortSignal.timeout(5_000);
  const combined = signal ? AbortSignal.any([signal, t]) : t;
  try {
    const res = await fetch(url, { signal: combined, redirect: "manual" });
    if (!res.ok || res.status === 204) return [];
    const rows = (await res.json()) as unknown;
    if (!Array.isArray(rows)) return [];
    const parsed = rows
      .filter(
        (r): r is { date: string; name?: string; localName?: string } =>
          Boolean(r) && typeof (r as { date?: unknown }).date === "string"
      )
      .map((r) => ({
        date: r.date,
        name: sanitiseExternalData(r.name || r.localName || "").clean.slice(0, 60),
      }))
      .filter((r) => Boolean(r.name));

    if (holidayCache.size >= MAX_CACHE_ENTRIES) {
      const oldest = holidayCache.keys().next().value;
      if (oldest) holidayCache.delete(oldest);
    }
    holidayCache.set(cacheKey, parsed);
    return parsed;
  } catch (err) {
    if (signal?.aborted) throw err;
    return [];
  }
}

/**
 * Fetches upcoming public holidays within 14 days from keyless Nager.Date API,
 * including year-boundary rollover (Dec -> Jan).
 */
export async function fetchUpcomingHolidays(
  countryCode: string,
  now = new Date(),
  signal?: AbortSignal
): Promise<PublicHoliday[]> {
  const cc = countryCode.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(cc)) return [];

  const startDayMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const endDayMs = startDayMs + 14 * 24 * 3600_000;
  const startYear = now.getUTCFullYear();
  const endYear = new Date(endDayMs).getUTCFullYear();

  const years = endYear > startYear ? [startYear, endYear] : [startYear];
  const batches = await Promise.all(years.map((y) => fetchYearHolidays(cc, y, signal)));
  const all = batches.flat();

  return all.filter((h) => {
    const ms = Date.parse(`${h.date}T00:00:00Z`);
    return Number.isFinite(ms) && ms >= startDayMs && ms <= endDayMs;
  });
}

/** "Any holidays coming up?", or "what about Christmas?" straight after. Not "email me at Christmas". */
export function asksAboutHolidays(text: string, history: Array<{ role: string; text: string }> = []): boolean {
  const t = text.trim();
  if (t.length > 90) return false;
  if (/\b(?:public|bank|national)\s+holidays?\b|\bholidays?\s+(?:coming|soon|this|next)\b|\bnext\s+holiday\b/i.test(t)) {
    return !/\b(?:remind|send|message|every|skip|schedule|email)\b/i.test(t);
  }
  return /^(?:and\s+|what\s+about\s+|when(?:'s| is)\s+)(?:christmas|new year|easter|boxing day|eid)/i.test(t) && history.slice(-3).some((h) => /holiday/i.test(h.text));
}
