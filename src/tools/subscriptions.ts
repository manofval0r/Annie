import * as chrono from "chrono-node";

export interface ExtractedSubscription {
  vendor: string;
  amount: number;
  currency: string;
  cadence: "monthly" | "yearly" | "weekly";
  nextRenewalAt: string | null;
}

export interface StoredSubscription {
  id: string;
  vendor: string;
  amount: number;
  currency: string;
  cadence: string;
  nextRenewalAt: string | null;
}

const CURRENCY_SYM_MAP: Record<string, string> = { "$": "USD", "€": "EUR", "£": "GBP", "₦": "NGN" };

/**
 * Extracts recurring subscription details (vendor, amount, currency, cadence, renewal date)
 * from a billing email, PDF notice, or chat message.
 */
export function extractSubscriptionFromText(
  rawText: string,
  fallbackVendor?: string,
  now = new Date()
): ExtractedSubscription | null {
  const text = rawText.trim();
  if (!text) return null;

  // Match "$19.99", "EUR 95", "120 EUR/year", "£9.99/mo"
  const symMatch = text.match(/([$€£₦])\s*(\d+(?:[.,]\d{1,2})?)/);
  const codeMatch = text.match(/\b(\d+(?:[.,]\d{1,2})?)\s*(USD|EUR|GBP|NGN|CAD)\b|\b(USD|EUR|GBP|NGN|CAD)\s*(\d+(?:[.,]\d{1,2})?)\b/i);

  let amount = 0;
  let currency = "USD";
  if (symMatch) {
    currency = CURRENCY_SYM_MAP[symMatch[1]] || "USD";
    amount = Number(symMatch[2].replace(",", "."));
  } else if (codeMatch) {
    const rawAmt = codeMatch[1] || codeMatch[4];
    const rawCur = codeMatch[2] || codeMatch[3];
    amount = Number(rawAmt.replace(",", "."));
    currency = rawCur.toUpperCase();
  }
  if (!Number.isFinite(amount) || amount <= 0) return null;

  const lower = text.toLowerCase();
  const cadence: "monthly" | "yearly" | "weekly" =
    /\b(?:year|yearly|annual|annually|\/yr|\/year)\b/.test(lower)
      ? "yearly"
      : /\b(?:week|weekly|\/wk|\/week)\b/.test(lower)
        ? "weekly"
        : "monthly";

  // Extract vendor name from common patterns ("Netflix renewal", "from Spotify", "Annual Gym Renewal")
  let vendor = fallbackVendor?.trim() || "";
  if (!vendor) {
    const fromMatch = text.match(/\b(?:from|for)\s+([A-Z][A-Za-z0-9.& -]{1,28}?)(?:\s+(?:subscription|renewal|plan|invoice|bill|membership)|[,.:!\n]|$)/);
    const leadMatch = text.match(/\b([A-Z][A-Za-z0-9.&-]{1,22}(?:\s+[A-Z][A-Za-z0-9.&-]{1,18})?)\s+(?:subscription|renewal|plan|membership|invoice|bill)\b/);
    vendor = (fromMatch?.[1] || leadMatch?.[1] || "Subscription").trim();
  }

  const parsedDate = chrono.parseDate(text, now, { forwardDate: true });
  const nextRenewalAt =
    parsedDate && Number.isFinite(parsedDate.getTime()) && parsedDate.getTime() > now.getTime() - 86400_000
      ? parsedDate.toISOString()
      : null;

  return { vendor: vendor.slice(0, 60), amount, currency, cadence, nextRenewalAt };
}

/**
 * Normalizes monthly/yearly/weekly subscriptions into a monthly burn total per currency.
 */
export function computeMonthlyBurn(subs: Array<{ amount: number; currency: string; cadence: string }>): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const s of subs) {
    const monthly =
      s.cadence === "yearly"
        ? s.amount / 12
        : s.cadence === "weekly"
          ? (s.amount * 52) / 12
          : s.amount;
    const cur = (s.currency || "USD").toUpperCase();
    totals[cur] = Math.round(((totals[cur] || 0) + monthly) * 100) / 100;
  }
  return totals;
}

export interface CalendarSlotEvent {
  title: string;
  start: string;
  durationMin?: number;
}

/**
 * Detects whether a target event overlaps any existing event (default 60m duration)
 * and computes the nearest open slot immediately after contiguous busy blocks.
 */
export function findCalendarConflict(
  events: CalendarSlotEvent[],
  targetIso: string,
  durationMin = 60
): { conflictTitle: string; conflictStart: string; suggestedNextFreeIso: string } | null {
  const targetStart = Date.parse(targetIso);
  if (!Number.isFinite(targetStart)) return null;
  const durMs = durationMin * 60_000;
  const targetEnd = targetStart + durMs;

  const intervals = events
    .map((e) => {
      const s = Date.parse(e.start);
      if (!Number.isFinite(s)) return null;
      const d = (e.durationMin ?? 60) * 60_000;
      return { title: e.title, startIso: e.start, start: s, end: s + d };
    })
    .filter((x): x is { title: string; startIso: string; start: number; end: number } => Boolean(x))
    .sort((a, b) => a.start - b.start);

  const hit = intervals.find((ev) => targetStart < ev.end && targetEnd > ev.start);
  if (!hit) return null;

  // Walk forward past any back-to-back overlapping intervals to find the first free slot
  let candidateStart = hit.end;
  for (const ev of intervals) {
    if (candidateStart < ev.end && candidateStart + durMs > ev.start) {
      candidateStart = ev.end;
    }
  }

  return {
    conflictTitle: hit.title,
    conflictStart: hit.startIso,
    suggestedNextFreeIso: new Date(candidateStart).toISOString(),
  };
}
