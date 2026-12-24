import { sanitiseExternalData } from "../core/sanitise.js";

export type ExpenseCategory =
  | "Software"
  | "Groceries"
  | "Utilities"
  | "Dining"
  | "Transport"
  | "Travel"
  | "Entertainment"
  | "Other";

export interface ExtractedExpense {
  vendor: string;
  amount: number;
  currency: string;
  category: ExpenseCategory;
  occurredAt: string;
}

const CURRENCY_SYMBOL_MAP: Record<string, string> = {
  $: "USD",
  "€": "EUR",
  "£": "GBP",
  "₦": "NGN",
};

const CATEGORY_RULES: Array<[ExpenseCategory, RegExp]> = [
  ["Transport", /\b(uber|bolt|lyft|indrive|fuel|petrol|parking|transit|metro|bus|taxi)\b/i],
  ["Dining", /\b(restaurant|cafe|coffee|starbucks|lunch|dinner|breakfast|pizza|burger|chicken|kfc|mcdonald|chowdeck|glovo|doordash|ubereats)\b/i],
  ["Groceries", /\b(supermarket|grocery|groceries|shoprite|spar|walmart|tesco|aldi|lidl|market|carrefour|costco)\b/i],
  ["Utilities", /\b(electric|electricity|ekedc|ikedc|water|internet|broadband|mtn|airtel|glo|vodafone|verizon|power|gas\s+bill|dstv|gotv)\b/i],
  ["Software", /\b(openai|anthropic|github|cloudflare|vercel|aws|google\s+cloud|notion|figma|spotify|apple\.com|icloud|adobe|microsoft|chatgpt|cursor|stripe)\b/i],
  ["Travel", /\b(airline|flight|hotel|airbnb|booking\.com|expedia|delta|lufthansa|british\s+airways|air\s+peace)\b/i],
  ["Entertainment", /\b(netflix|cinema|movie|imax|ticket|concert|playstation|xbox|steam|youtube\s+premium|prime\s+video)\b/i],
];

export function categorizeExpense(text: string): ExpenseCategory {
  for (const [cat, re] of CATEGORY_RULES) {
    if (re.test(text)) return cat;
  }
  return "Other";
}

/**
 * Fast, zero-token regex + heuristic receipt/debit-alert extractor.
 * Rejects text without a clear monetary amount so newsletters/spam never hit the ledger.
 */
export function extractExpenseFromText(rawText: string, now = new Date()): ExtractedExpense | null {
  const clean = sanitiseExternalData(rawText).clean.replace(/\s+/g, " ").trim();
  if (!clean) return null;

  // Match symbol-prefixed ($24.50, ₦15,400, €19.99) or ISO-code amounts (NGN 12,500.00, 45 USD)
  const symMatch = clean.match(/([$€£₦])\s*(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/);
  const codeBefore = clean.match(/\b(USD|EUR|GBP|NGN|CAD|AUD)\s*(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\b/i);
  const codeAfter = clean.match(/\b(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\s*(USD|EUR|GBP|NGN|CAD|AUD)\b/i);

  let amount = 0;
  let currency = "USD";
  if (symMatch) {
    currency = CURRENCY_SYMBOL_MAP[symMatch[1]] || "USD";
    amount = Number(symMatch[2].replace(/,/g, ""));
  } else if (codeBefore) {
    currency = codeBefore[1].toUpperCase();
    amount = Number(codeBefore[2].replace(/,/g, ""));
  } else if (codeAfter) {
    currency = codeAfter[2].toUpperCase();
    amount = Number(codeAfter[1].replace(/,/g, ""));
  } else {
    return null;
  }

  if (!Number.isFinite(amount) || amount <= 0 || amount > 100_000_000) return null;

  const vendorMatch =
    clean.match(/\b(?:at|from|to|merchant|vendor|on)\s+([A-Z][A-Za-z0-9&'.-]{1,30}(?:\s+[A-Z0-9][A-Za-z0-9&'.-]{0,20}){0,2})/) ||
    clean.match(/^([A-Z][A-Za-z0-9&'.-]{1,28})\s+(?:receipt|invoice|payment|order|charge)/i) ||
    // "on fuel", "for lunch yesterday": most things people buy have no capital letter.
    clean.match(/\b(?:at|on|for|to)\s+(?:the\s+|my\s+|some\s+|an?\s+)?([a-z][a-z0-9&'-]*(?:\s+(?!today|yesterday|this|last|at|on|for|from|with)[a-z0-9&'-]+){0,2})/i);
  const vendor = (vendorMatch?.[1] || clean.split(/[:\-–—]/)[0] || "Expense").trim().slice(0, 50).replace(/^./, (c) => c.toUpperCase());

  const dateMatch = clean.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  const occurredAt = dateMatch ? `${dateMatch[1]}T12:00:00.000Z` : new Date(now.getTime() - (/\byesterday\b/i.test(clean) ? 86_400_000 : 0)).toISOString();

  return {
    vendor,
    amount,
    currency,
    category: categorizeExpense(clean),
    occurredAt,
  };
}

/** "I spent 4500 on lunch": with no currency said, it is the one they live with. Not "2 hours" or a year. */
export function spentSaid(text: string, home: string, now = new Date()): ExtractedExpense | null {
  if (text.includes("?") || !/^\s*(?:please\s+)?(?:(?:today|yesterday|so|ok(?:ay)?)[,\s]+)?(?:(?:i|i've|we)\s+)?(?:just\s+)?(?:spent|paid|log\s+(?:an?\s+)?expense|debit\s+alert)\b/i.test(text)) return null;
  const said = extractExpenseFromText(text, now);
  if (said) return said;
  const bare = /\b(?:spent|paid|expense)\s+(?:about\s+)?(\d[\d,]*(?:\.\d{1,2})?)(k)?(?:\s+naira)?\s+(?:on|at|for|to)\b/i.exec(text);
  return bare ? extractExpenseFromText(text.replace(`${bare[1]}${bare[2] ?? ""}`, `${home} ${Number(bare[1].replace(/,/g, "")) * (bare[2] ? 1000 : 1)}`), now) : null;
}

/** Which days "how much have I spent" is about. Null when it is not that question. */
export function askedSpending(text: string): "today" | "this month" | "last month" | null {
  if (!/\bhow much (?:money )?(?:did|have|do|did we|have we) (?:i|we)\b.{0,20}\bsp(?:ent|end|ending)\b|\b(?:my|show|total) (?:expenses|spending|spend)\b|\bspending summary\b|\bmonthly spend\b/i.test(text) || /\b(?:budget|week|year|in (?:january|february|march|april|may|june|july|august|september|october|november|december))\b/i.test(text)) return null;
  return /\btoday\b/i.test(text) ? "today" : /\blast month\b/i.test(text) ? "last month" : "this month";
}

export const moneyText = (amount: number, currency: string) =>
  new Intl.NumberFormat("en-NG", { style: "currency", currency, currencyDisplay: "narrowSymbol", maximumFractionDigits: 2, trailingZeroDisplay: "stripIfInteger" } as Intl.NumberFormatOptions).format(amount);

export function evaluateBudgetStatus(
  spent: number,
  monthlyLimit: number
): { status: "ok" | "warning_80" | "exceeded_100"; pct: number } {
  if (monthlyLimit <= 0) return { status: "ok", pct: 0 };
  const pct = Math.round((spent / monthlyLimit) * 100);
  if (spent >= monthlyLimit) return { status: "exceeded_100", pct };
  if (spent >= monthlyLimit * 0.8) return { status: "warning_80", pct };
  return { status: "ok", pct };
}
