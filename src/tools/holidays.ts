import { isUrlAllowed } from "../core/policy.js";
import { sanitiseExternalData } from "../core/sanitise.js";

export interface PublicHoliday {
  date: string;
  name: string;
}

const holidayCache = new Map<string, PublicHoliday[]>();

/**
 * Fetches upcoming public holidays within 14 days from keyless Nager.Date API.
 */
export async function fetchUpcomingHolidays(
  countryCode: string,
  now = new Date(),
  signal?: AbortSignal
): Promise<PublicHoliday[]> {
  const cc = countryCode.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(cc)) return [];

  const year = now.getUTCFullYear();
  const cacheKey = `${year}-${cc}`;
  let all = holidayCache.get(cacheKey);

  if (!all) {
    const url = `https://date.nager.at/api/v3/PublicHolidays/${year}/${cc}`;
    const check = isUrlAllowed(url);
    if (!check.allowed) throw new Error(`SSRF blocked Nager.Date: ${check.reason}`);

    const t = AbortSignal.timeout(5_000);
    const combined = signal ? AbortSignal.any([signal, t]) : t;
    try {
      const res = await fetch(url, { signal: combined, redirect: "error" });
      if (!res.ok) return [];
      const rows = (await res.json()) as Array<{ date?: string; name?: string; localName?: string }>;
      all = rows
        .filter((r) => typeof r.date === "string" && (r.name || r.localName))
        .map((r) => ({
          date: r.date!,
          name: sanitiseExternalData(r.name || r.localName || "").clean.slice(0, 60),
        }));
      holidayCache.set(cacheKey, all);
    } catch (err) {
      if (signal?.aborted) throw err;
      return [];
    }
  }

  const startMs = now.getTime();
  const endMs = startMs + 14 * 24 * 3600_000;
  return all.filter((h) => {
    const ms = Date.parse(h.date);
    return Number.isFinite(ms) && ms >= startMs - 24 * 3600_000 && ms <= endMs;
  });
}
