import { isUrlAllowed } from "../core/policy.js";

export interface CurrencyConversion {
  amount: number;
  from: string;
  to: string;
  converted: number;
  rate: number;
  date: string;
  source: string;
}

const SYMBOL_TO_CODE: Record<string, string> = {
  "$": "USD",
  "€": "EUR",
  "£": "GBP",
  "¥": "JPY",
  "₦": "NGN",
  dollar: "USD",
  dollars: "USD",
  usd: "USD",
  euro: "EUR",
  euros: "EUR",
  eur: "EUR",
  pound: "GBP",
  pounds: "GBP",
  gbp: "GBP",
  naira: "NGN",
  ngn: "NGN",
  yen: "JPY",
  jpy: "JPY",
  cad: "CAD",
  aud: "AUD",
  chf: "CHF",
  inr: "INR",
  kes: "KES",
  ghs: "GHS",
  zar: "ZAR",
};

export function parseCurrencyQuery(text: string): { amount: number; from: string; to: string } | null {
  const m = text.match(
    /(?:convert|how\s+much\s+is|exchange)?\s*([$€£¥₦])?\s*(\d+(?:[.,]\d+)?)\s*([a-zA-Z]{3}|dollars?|euros?|pounds?|naira|yen)?\s+(?:to|in|into)\s+([$€£¥₦]|[a-zA-Z]{3}|dollars?|euros?|pounds?|naira|yen)\b/i
  );
  if (!m) return null;
  const amount = Number(m[2].replace(",", "."));
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const rawFrom = (m[3] || m[1] || "USD").toLowerCase();
  const rawTo = m[4].toLowerCase();
  const from = SYMBOL_TO_CODE[rawFrom] ?? rawFrom.toUpperCase();
  const to = SYMBOL_TO_CODE[rawTo] ?? rawTo.toUpperCase();
  if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) return null;
  return { amount, from, to };
}

export async function convertCurrency(
  amount: number,
  from: string,
  to: string,
  signal?: AbortSignal
): Promise<CurrencyConversion> {
  const f = from.toUpperCase();
  const t = to.toUpperCase();
  if (f === t) {
    return { amount, from: f, to: t, converted: amount, rate: 1, date: new Date().toISOString().slice(0, 10), source: "Identity" };
  }

  // 1. Primary: Frankfurter (ECB zero-key)
  const ffUrl = `https://api.frankfurter.app/latest?amount=${encodeURIComponent(String(amount))}&from=${encodeURIComponent(f)}&to=${encodeURIComponent(t)}`;
  if (isUrlAllowed(ffUrl).allowed) {
    try {
      const res = await fetch(ffUrl, { signal: signal ?? AbortSignal.timeout(6_000), redirect: "manual" });
      if (res.ok) {
        const data = (await res.json()) as { date?: string; rates?: Record<string, number> };
        const converted = data.rates?.[t];
        if (typeof converted === "number" && Number.isFinite(converted)) {
          return {
            amount,
            from: f,
            to: t,
            converted,
            rate: converted / amount,
            date: data.date || new Date().toISOString().slice(0, 10),
            source: "Frankfurter (ECB)",
          };
        }
      }
    } catch {
      // fall through to open.er-api.com (covers NGN, KES, GHS, ZAR, 160+ currencies)
    }
  }

  // 2. Fallback: open.er-api.com (160+ global currencies including NGN, zero-key)
  const erUrl = `https://open.er-api.com/v6/latest/${encodeURIComponent(f)}`;
  if (!isUrlAllowed(erUrl).allowed) throw new Error("Currency host not allowed");
  const res = await fetch(erUrl, { signal: signal ?? AbortSignal.timeout(6_000), redirect: "manual" });
  if (!res.ok) throw new Error(`Exchange rate API returned HTTP ${res.status}`);
  const data = (await res.json()) as { time_last_update_utc?: string; rates?: Record<string, number> };
  const rate = data.rates?.[t];
  if (typeof rate !== "number" || !Number.isFinite(rate)) {
    throw new Error(`Unsupported currency pair: ${f} -> ${t}`);
  }
  return {
    amount,
    from: f,
    to: t,
    converted: Number((amount * rate).toFixed(2)),
    rate,
    date: new Date().toISOString().slice(0, 10),
    source: "Open ExchangeRate API",
  };
}
