import { Cron } from "croner";
import { XMLParser } from "fast-xml-parser";
import { z } from "zod";
import { validateBrowseUrl } from "./browser.js";
import { sanitiseExternalData } from "../core/sanitise.js";

export type AutomationKind =
  | "commute"
  | "cron_routine"
  | "holiday_greeting"
  | "scheduled_message"
  | "condition_watch"
  | "agent_task"
  | "webhook_routine";

export type AutomationTrigger =
  | { type: "once"; runAt: string }
  | { type: "interval"; everyMinutes: number; anchorAt: string; skipHolidaysCountry?: string }
  | { type: "cron"; expr: string; skipHolidaysCountry?: string }
  | { type: "holiday"; countryCode: string; majorOnly: boolean; sendHour: number }
  | { type: "webhook" };

export interface AutomationPreAlert {
  offsetMinutes: number;
  channels: Array<"push" | "telegram">;
  message: string;
}

export type PredicateOp = ">" | "<" | ">=" | "<=" | "==" | "contains" | "changed";

export interface AutomationCondition {
  source: "open_meteo" | "frankfurter" | "http_json" | "rss";
  url?: string;
  lat?: number;
  lon?: number;
  base?: string;
  symbol?: string;
  jsonPath?: string;
  op: PredicateOp;
  value?: string | number;
}

export type AutomationAction =
  | {
      type: "launch_maps";
      destination: string;
      travelMode?: "driving" | "walking" | "transit" | "bicycling";
      mapsUrl: string;
      channels: Array<"push" | "telegram">;
      message?: string;
    }
  | {
      type: "send_message";
      channel: "telegram" | "discord_webhook" | "email";
      target: string;
      subject?: string;
      bodyTemplate: string;
      tone?: string;
    }
  | {
      type: "notify";
      channels: Array<"push" | "telegram">;
      message: string;
      url?: string;
    }
  | {
      type: "agent_task";
      prompt: string;
      allowedTools: string[];
      deliverVia: Array<"push" | "telegram">;
    };

export interface AutomationSpec {
  id: string;
  userId: string;
  kind: AutomationKind;
  title: string;
  timezone: string;
  trigger: AutomationTrigger;
  preAlerts: AutomationPreAlert[];
  condition?: AutomationCondition | null;
  action: AutomationAction;
  status: "active" | "paused" | "completed";
  approvalRequired: boolean;
  webhookToken?: string | null;
  nextRunAt: string | null;
  preAlertSentFor?: string | null;
  lastRunAt?: string | null;
  lastValue?: string | null;
  lastResult?: string | null;
  runsToday?: number;
  runsDay?: string | null;
  createdAt: string;
}

export interface MajorHoliday {
  date: string; // YYYY-MM-DD
  name: string;
  localName: string;
  global: boolean;
  types: string[];
}

const DISCORD_WEBHOOK_RE = /^https:\/\/(?:discord\.com|discordapp\.com)\/api\/webhooks\/\d+\/[A-Za-z0-9._-]+$/;

export function isValidDiscordWebhookUrl(url: string): boolean {
  return DISCORD_WEBHOOK_RE.test(url.trim());
}

/**
 * Builds a zero-key Google Maps universal directions URL that launches native
 * Google Maps in turn-by-turn navigation mode on iOS/Android or falls back to web.
 */
export function buildMapsDirectionsUrl(
  destination: string,
  travelMode: "driving" | "walking" | "transit" | "bicycling" = "driving"
): string {
  const cleanDest = destination.trim().slice(0, 180);
  const params = new URLSearchParams({
    api: "1",
    destination: cleanDest,
    travelmode: travelMode,
    dir_action: "navigate",
  });
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function generateWebhookToken(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function normalizeTimezone(tz?: string): string {
  const candidate = (tz || "").trim();
  if (!candidate) return "UTC";
  try {
    Intl.DateTimeFormat("en-US", { timeZone: candidate });
    return candidate;
  } catch {
    return "UTC";
  }
}

export async function fetchMajorHolidaysForYear(
  countryCode: string,
  year: number,
  majorOnly = true
): Promise<MajorHoliday[]> {
  const cc = countryCode.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(cc) || !Number.isInteger(year) || year < 2020 || year > 2100) return [];
  const url = `https://date.nager.at/api/v3/PublicHolidays/${year}/${cc}`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(6_000), redirect: "manual" });
    if (!res.ok || res.status === 204) return [];
    const rows = (await res.json()) as unknown;
    if (!Array.isArray(rows)) return [];
    const parsed: MajorHoliday[] = rows
      .filter((r): r is Record<string, unknown> => Boolean(r) && typeof (r as { date?: unknown }).date === "string")
      .map((r) => ({
        date: String(r.date),
        name: sanitiseExternalData(String(r.name || r.localName || "")).clean.slice(0, 80),
        localName: sanitiseExternalData(String(r.localName || r.name || "")).clean.slice(0, 80),
        global: r.global !== false,
        types: Array.isArray(r.types) ? r.types.map(String) : ["Public"],
      }))
      .filter((h) => Boolean(h.name));
    if (!majorOnly) return parsed;
    const major = parsed.filter((h) => h.global && h.types.includes("Public"));
    return major.length > 0 ? major : parsed;
  } catch {
    return [];
  }
}

function toLocalDateStr(ms: number, timezone: string): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date(ms));
    const y = parts.find((p) => p.type === "year")?.value ?? "2026";
    const m = parts.find((p) => p.type === "month")?.value ?? "01";
    const d = parts.find((p) => p.type === "day")?.value ?? "01";
    return `${y}-${m}-${d}`;
  } catch {
    return new Date(ms).toISOString().slice(0, 10);
  }
}

/**
 * Computes the next ISO execution timestamp for any AutomationTrigger.
 * Enforces minimum interval bounds (5 min standard, 60 min for LLM agent_task)
 * and optionally skips public holiday dates when skipHolidaysCountry is configured.
 */
export function computeNextRun(
  trigger: AutomationTrigger,
  timezone: string,
  afterMs: number,
  options?: {
    isAgentTask?: boolean;
    holidayDates?: Set<string>;
    upcomingHolidays?: MajorHoliday[];
  }
): string | null {
  const tz = normalizeTimezone(timezone);
  const skipSet = options?.holidayDates;

  if (trigger.type === "webhook") return null;

  if (trigger.type === "once") {
    const targetMs = Date.parse(trigger.runAt);
    if (!Number.isFinite(targetMs) || targetMs <= afterMs) return null;
    return new Date(targetMs).toISOString();
  }

  if (trigger.type === "interval") {
    const minMinutes = options?.isAgentTask ? 60 : 5;
    const stepMinutes = Math.max(minMinutes, Math.min(365 * 24 * 60, Math.round(trigger.everyMinutes)));
    const stepMs = stepMinutes * 60_000;
    const anchorMs = Date.parse(trigger.anchorAt);
    let candidateMs = Number.isFinite(anchorMs) ? anchorMs : afterMs + stepMs;
    if (candidateMs <= afterMs) {
      const stepsBehind = Math.floor((afterMs - candidateMs) / stepMs) + 1;
      candidateMs += stepsBehind * stepMs;
    }
    for (let i = 0; i < 30 && skipSet?.has(toLocalDateStr(candidateMs, tz)); i++) {
      candidateMs += stepMs;
    }
    return new Date(candidateMs).toISOString();
  }

  if (trigger.type === "cron") {
    try {
      const job = new Cron(trigger.expr.trim(), { timezone: tz });
      let cursor = new Date(afterMs);
      for (let i = 0; i < 30; i++) {
        const next = job.nextRun(cursor);
        if (!next) return null;
        if (options?.isAgentTask && next.getTime() - afterMs < 55 * 60_000) {
          cursor = new Date(next.getTime() + 60_000);
          continue;
        }
        if (!skipSet?.has(toLocalDateStr(next.getTime(), tz))) {
          return next.toISOString();
        }
        cursor = new Date(next.getTime() + 60_000);
      }
      return null;
    } catch {
      return null;
    }
  }

  if (trigger.type === "holiday") {
    const holidays = options?.upcomingHolidays ?? [];
    const sendHour = Math.max(0, Math.min(23, Math.round(trigger.sendHour ?? 8)));
    const hh = String(sendHour).padStart(2, "0");
    for (const h of holidays) {
      const ms = Date.parse(`${h.date}T${hh}:00:00Z`);
      if (Number.isFinite(ms) && ms > afterMs) {
        return new Date(ms).toISOString();
      }
    }
    return null;
  }

  return null;
}

/**
 * Extracts a value from a plain JSON object using a dot-separated path (e.g. "rates.USD" or "hourly.precipitation_probability.0").
 * Zero eval() / zero new Function() — 100% Cloudflare Workers safe.
 */
export function extractJsonPath(obj: unknown, path: string): unknown {
  const parts = path.split(".").filter(Boolean);
  let cur: unknown = obj;
  for (const part of parts) {
    if (cur === null || cur === undefined || typeof cur !== "object") return undefined;
    if (part === "__proto__" || part === "constructor" || part === "prototype") return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

export function evaluatePredicate(
  actual: unknown,
  op: PredicateOp,
  expected?: string | number,
  lastValue?: string | null
): boolean {
  if (op === "changed") {
    const serialized = actual === undefined ? "" : String(actual);
    return Boolean(serialized) && serialized !== (lastValue ?? "");
  }
  if (actual === undefined || actual === null) return false;
  if (op === "contains") {
    return String(actual).toLowerCase().includes(String(expected ?? "").toLowerCase());
  }
  if (op === "==") {
    return String(actual).toLowerCase() === String(expected ?? "").toLowerCase();
  }
  const numA = Number(actual);
  const numB = Number(expected);
  if (!Number.isFinite(numA) || !Number.isFinite(numB)) return false;
  if (op === ">") return numA > numB;
  if (op === "<") return numA < numB;
  if (op === ">=") return numA >= numB;
  if (op === "<=") return numA <= numB;
  return false;
}

/**
 * Evaluates a declarative condition against Open-Meteo, Frankfurter FX, RSS/Atom, or any SSRF-validated public JSON URL.
 */
export async function evaluateCondition(
  condition: AutomationCondition,
  lastValue?: string | null
): Promise<{ matched: boolean; currentValue: string; summary: string }> {
  try {
    if (condition.source === "open_meteo") {
      const lat = Number.isFinite(condition.lat) ? Number(condition.lat) : 6.5244; // default Lagos
      const lon = Number.isFinite(condition.lon) ? Number(condition.lon) : 3.3792;
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,precipitation&hourly=precipitation_probability&forecast_days=1`;
      const res = await fetch(url, { signal: AbortSignal.timeout(6_000), redirect: "manual" });
      if (!res.ok) return { matched: false, currentValue: "", summary: "Weather fetch failed" };
      const data = (await res.json()) as Record<string, unknown>;
      const path = condition.jsonPath || "hourly.precipitation_probability.0";
      const val = extractJsonPath(data, path);
      const matched = evaluatePredicate(val, condition.op, condition.value, lastValue);
      return {
        matched,
        currentValue: val === undefined ? "" : String(val),
        summary: `Open-Meteo ${path} = ${String(val ?? "n/a")}`,
      };
    }

    if (condition.source === "frankfurter") {
      const base = (condition.base || "USD").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3);
      const symbol = (condition.symbol || "EUR").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3);
      const url = `https://api.frankfurter.dev/v1/latest?base=${base}&symbols=${symbol}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(6_000), redirect: "manual" });
      if (!res.ok) return { matched: false, currentValue: "", summary: "FX fetch failed" };
      const data = (await res.json()) as { rates?: Record<string, number> };
      const rate = data?.rates?.[symbol];
      const matched = evaluatePredicate(rate, condition.op, condition.value, lastValue);
      return {
        matched,
        currentValue: rate === undefined ? "" : String(rate),
        summary: `${base}/${symbol} = ${String(rate ?? "n/a")}`,
      };
    }

    if (!condition.url) return { matched: false, currentValue: "", summary: "Missing URL" };
    const check = validateBrowseUrl(condition.url);
    if (!check.ok) return { matched: false, currentValue: "", summary: `Blocked URL: ${check.reason}` };

    const res = await fetch(check.url.toString(), {
      signal: AbortSignal.timeout(7_000),
      redirect: "manual",
      headers: { "User-Agent": "Annie-Autopilot/1.0" },
    });
    if (!res.ok) return { matched: false, currentValue: "", summary: `HTTP ${res.status}` };

    if (condition.source === "rss") {
      const xml = (await res.text()).slice(0, 200_000);
      const parser = new XMLParser({ ignoreAttributes: false });
      const doc = parser.parse(xml) as Record<string, unknown>;
      const rssChannel = (doc.rss as Record<string, unknown> | undefined)?.channel as Record<string, unknown> | undefined;
      const items = (rssChannel?.item ?? (doc.feed as Record<string, unknown> | undefined)?.entry ?? []) as unknown;
      const list = Array.isArray(items) ? items : items ? [items] : [];
      const first = (list[0] ?? {}) as Record<string, unknown>;
      const title = sanitiseExternalData(String(first.title ?? "")).clean.slice(0, 140);
      const matched = evaluatePredicate(title, condition.op, condition.value, lastValue);
      return { matched, currentValue: title, summary: `Latest feed item: ${title || "none"}` };
    }

    const json = (await res.json()) as unknown;
    const val = condition.jsonPath ? extractJsonPath(json, condition.jsonPath) : JSON.stringify(json).slice(0, 200);
    const matched = evaluatePredicate(val, condition.op, condition.value, lastValue);
    return {
      matched,
      currentValue: val === undefined ? "" : String(val),
      summary: `${condition.jsonPath || "value"} = ${String(val ?? "n/a")}`,
    };
  } catch {
    return { matched: false, currentValue: "", summary: "Condition check error" };
  }
}

export async function dispatchDiscordWebhook(webhookUrl: string, content: string): Promise<{ ok: boolean; error?: string }> {
  if (!isValidDiscordWebhookUrl(webhookUrl)) {
    return { ok: false, error: "Invalid Discord webhook URL (must be https://discord.com/api/webhooks/...)" };
  }
  try {
    const res = await fetch(webhookUrl.trim(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "Annie",
        content: content.slice(0, 1900),
      }),
      signal: AbortSignal.timeout(6_000),
      redirect: "manual",
    });
    return res.ok ? { ok: true } : { ok: false, error: `Discord HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Discord request failed" };
  }
}

export function buildHolidayGreeting(holidayName: string, tone = "simple"): string {
  if (tone === "simple") {
    return `Happy ${holidayName}, team. Wishing everyone a restful day.`;
  }
  return `Happy ${holidayName}! Hope everyone enjoys the holiday.`;
}

/**
 * Deterministic compiler for high-signal elastic automation prompts so common
 * multi-stage routines work reliably even without LLM tool-calling variance.
 */
/** "Tell me when Doomsday comes out" names the thing to follow. */
export function followedRelease(text: string): string | null {
  const m = text.trim().match(/^(?:please\s+)?(?:tell|alert|ping|notify|let)\s+me(?:\s+know)?\s+when\s+(.{2,60}?)\s+(?:comes?\s+out|is\s+out|is\s+released|releases|opens(?:\s+in\s+cinemas)?|drops)\b/i);
  return m ? m[1].replace(/^["']|["']$/g, "") : null;
}

export function compileAutomationFromText(
  rawText: string,
  now = new Date(),
  timezone = "UTC"
): Omit<AutomationSpec, "id" | "userId" | "createdAt"> | null {
  const text = rawText.trim();
  const tz = normalizeTimezone(timezone);
  const release = followedRelease(text);
  if (release) {
    const trigger: AutomationTrigger = { type: "cron", expr: "0 9 * * *" };
    return {
      kind: "agent_task",
      title: `Waiting for ${release}`.slice(0, 76),
      timezone: tz,
      trigger,
      preAlerts: [],
      condition: null,
      action: {
        type: "agent_task",
        prompt: `Search the web: is "${release}" out yet, or does it have a release date? Give the date and any showtimes. If nothing is new, say so in one line.`,
        allowedTools: ["web_search"],
        deliverVia: ["push", "telegram"],
      },
      status: "active",
      approvalRequired: false,
      webhookToken: null,
      nextRunAt: computeNextRun(trigger, tz, now.getTime(), { isAgentTask: true }),
    };
  }

  // 1. Public holiday team greeting routine
  if (/\b(?:every|each)\s+(?:major\s+)?public\s+holiday\b/i.test(text) && /\b(?:send|message|greet|greeting|post|text|email)\b/i.test(text)) {
    const channel: "discord_webhook" | "telegram" | "email" = /\bdiscord\b/i.test(text)
      ? "discord_webhook"
      : /\bemail|mail\b/i.test(text)
        ? "email"
        : "telegram";
    const ccMatch = text.match(/\b(NG|US|GB|UK|CA|GH|KE|ZA|IN|DE|FR)\b/);
    const countryCode = ccMatch ? (ccMatch[1] === "UK" ? "GB" : ccMatch[1]) : /\blagos|nigeria|abuja\b/i.test(text) ? "NG" : "NG";
    const majorOnly = !/\ball\s+holidays?\b/i.test(text);
    const targetMatch = text.match(/https:\/\/(?:discord\.com|discordapp\.com)\/api\/webhooks\/[^\s]+/i);
    const emailMatch = text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
    const target = targetMatch?.[0] || emailMatch?.[0] || "team";
    const tone = /\bsimple|not\s+too?\s+glamorous|minimal|short\b/i.test(text) ? "simple" : "warm";
    return {
      kind: "holiday_greeting",
      title: `Public holiday team greeting (${countryCode})`,
      timezone: tz,
      trigger: { type: "holiday", countryCode, majorOnly, sendHour: 8 },
      preAlerts: [],
      condition: null,
      action: {
        type: "send_message",
        channel,
        target,
        subject: "Happy Public Holiday",
        bodyTemplate: "Happy {{holiday}}, team. Wishing everyone a restful day.",
        tone,
      },
      status: "active",
      approvalRequired: !/\bauto(?:\s|-)?send|without\s+asking\b/i.test(text),
      webhookToken: null,
      nextRunAt: null,
    };
  }

  // 2. Recurring interval commute / maps launch (e.g. "every 3 days go to NUTM, Lagos and launch maps + 5 min heads up")
  const everyMatch = text.match(/\bevery\s+(\d+|two|three|four|five|six|seven|other)\s+(day|days|hour|hours|week|weeks|minute|minutes)\b/i);
  if (everyMatch) {
    const wordMap: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, other: 2 };
    const n = wordMap[everyMatch[1].toLowerCase()] ?? Number(everyMatch[1]);
    const unit = everyMatch[2].toLowerCase();
    const mult = unit.startsWith("week") ? 7 * 1440 : unit.startsWith("day") ? 1440 : unit.startsWith("hour") ? 60 : 1;
    const everyMinutes = Math.max(5, n * mult);

    const preAlertMatch = text.match(/(\d+|five|ten|fifteen|thirty)\s*(?:min|mins|minute|minutes)\s*(?:heads?\s*up|before|early|prior)/i);
    const preWordMap: Record<string, number> = { five: 5, ten: 10, fifteen: 15, thirty: 30 };
    const preMins = preAlertMatch ? (preWordMap[preAlertMatch[1].toLowerCase()] ?? Number(preAlertMatch[1])) : 0;

    const channels: Array<"push" | "telegram"> = [];
    if (/\btelegram|text\s+me\b/i.test(text)) channels.push("telegram");
    if (/\bnotif|push|alert|remind\b/i.test(text) || channels.length === 0) channels.push("push");

    const skipHolidays = /\bskip\s+(?:public\s+)?holidays?\b/i.test(text) ? "NG" : undefined;
    const hasMaps = /\bmaps?\b|directions?\b|navigate\b/i.test(text);
    const destMatch = text.match(/\b(?:go\s+to|head\s+to|commute\s+to|directions?\s+to|visit)\s+([A-Za-z0-9 ,.&'-]{2,80}?)(?:\s+and\b|\s+also\b|\s+with\b|\s+using\b|$)/i);

    const anchorAt = new Date(now.getTime() + Math.min(everyMinutes, 60) * 60_000).toISOString();
    const trigger: AutomationTrigger = {
      type: "interval",
      everyMinutes,
      anchorAt,
      ...(skipHolidays ? { skipHolidaysCountry: skipHolidays } : {}),
    };

    if (hasMaps && destMatch?.[1]) {
      const destination = destMatch[1].trim().replace(/[,.]+$/, "");
      const mapsUrl = buildMapsDirectionsUrl(destination, "driving");
      return {
        kind: "commute",
        title: `Go to ${destination} (every ${n} ${unit})`,
        timezone: tz,
        trigger,
        preAlerts:
          preMins > 0
            ? [
                {
                  offsetMinutes: preMins,
                  channels,
                  message: `Heads up (${preMins}m): time to head to ${destination}. Directions ready.`,
                },
              ]
            : [],
        condition: null,
        action: {
          type: "launch_maps",
          destination,
          travelMode: "driving",
          mapsUrl,
          channels,
          message: `Time to head to ${destination}. Tap to launch Maps directions.`,
        },
        status: "active",
        approvalRequired: false,
        webhookToken: null,
        nextRunAt: computeNextRun(trigger, tz, now.getTime()),
      };
    }

    // Generic recurring notification / cron routine
    const title = text.slice(0, 80);
    return {
      kind: "cron_routine",
      title,
      timezone: tz,
      trigger,
      preAlerts:
        preMins > 0
          ? [{ offsetMinutes: preMins, channels, message: `Heads up (${preMins}m): ${title}` }]
          : [],
      condition: null,
      action: { type: "notify", channels, message: title },
      status: "active",
      approvalRequired: false,
      webhookToken: null,
      nextRunAt: computeNextRun(trigger, tz, now.getTime()),
    };
  }

  // 3. Weather rain alert ("text me on telegram if it's going to rain in Lagos before 7am")
  if (/\b(?:if\s+it'?s?\s+(?:going\s+to\s+)?rain|rain\s+in\b|umbrella\s+alert|rain\s+forecast)\b/i.test(text) && /\b(?:text|notify|alert|ping|remind|telegram|push)\b/i.test(text)) {
    const channels: Array<"push" | "telegram"> = [];
    if (/\btelegram|text\s+me\b/i.test(text)) channels.push("telegram");
    if (/\bpush|notif|alert\b/i.test(text) || channels.length === 0) channels.push("push");
    const hourMatch = text.match(/\b(?:before|at|by)\s+(\d{1,2})\s*(am|pm)?\b/i);
    let hour = 6;
    if (hourMatch) {
      let h = Number(hourMatch[1]);
      if (hourMatch[2]?.toLowerCase() === "pm" && h < 12) h += 12;
      if (hourMatch[2]?.toLowerCase() === "am" && h === 12) h = 0;
      hour = Math.max(0, Math.min(23, h - 1));
    }
    const trigger: AutomationTrigger = { type: "cron", expr: `0 ${hour} * * *` };
    return {
      kind: "condition_watch",
      title: text.slice(0, 76),
      timezone: tz,
      trigger,
      preAlerts: [],
      condition: {
        source: "open_meteo",
        lat: 6.5244,
        lon: 3.3792,
        jsonPath: "hourly.precipitation_probability.0",
        op: ">=",
        value: 50,
      },
      action: { type: "notify", channels, message: "Rain alert: >=50% chance of rain ahead. Grab an umbrella." },
      status: "active",
      approvalRequired: false,
      webhookToken: null,
      nextRunAt: computeNextRun(trigger, tz, now.getTime()),
    };
  }

  // 4. FX threshold alert ("ping me on discord when EUR/USD drops below 1.05")
  const fxMatch = text.match(/\b([A-Z]{3})\s*(?:\/|to)\s*([A-Z]{3})\b.*?\b(drops?\s+below|below|under|<|rises?\s+above|above|over|>)\s*(\d+(?:\.\d+)?)\b/i);
  if (fxMatch) {
    const base = fxMatch[1].toUpperCase();
    const symbol = fxMatch[2].toUpperCase();
    const isBelow = /below|under|</i.test(fxMatch[3]);
    const threshold = Number(fxMatch[4]);
    const trigger: AutomationTrigger = {
      type: "interval",
      everyMinutes: 60,
      anchorAt: new Date(now.getTime() + 60 * 60_000).toISOString(),
    };
    const isDiscord = /\bdiscord\b/i.test(text);
    const webhookMatch = text.match(/https:\/\/(?:discord\.com|discordapp\.com)\/api\/webhooks\/[^\s]+/i);
    const action: AutomationAction = isDiscord
      ? {
          type: "send_message",
          channel: "discord_webhook",
          target: webhookMatch?.[0] || "team",
          bodyTemplate: `FX Alert: ${base}/${symbol} crossed ${isBelow ? "below" : "above"} ${threshold}.`,
        }
      : {
          type: "notify",
          channels: /\btelegram\b/i.test(text) ? ["telegram", "push"] : ["push"],
          message: `FX Alert: ${base}/${symbol} crossed ${isBelow ? "below" : "above"} ${threshold}.`,
        };
    return {
      kind: "condition_watch",
      title: `Watch ${base}/${symbol} ${isBelow ? "<" : ">"} ${threshold}`,
      timezone: tz,
      trigger,
      preAlerts: [],
      condition: { source: "frankfurter", base, symbol, op: isBelow ? "<" : ">", value: threshold },
      action,
      status: "active",
      approvalRequired: false,
      webhookToken: null,
      nextRunAt: computeNextRun(trigger, tz, now.getTime()),
    };
  }

  // 5. Inbound webhook trigger request
  if (/\b(?:inbound\s+webhook|webhook\s+trigger|webhook\s+url|trigger\s+from\s+(?:zapier|shortcuts|github))\b/i.test(text)) {
    const token = generateWebhookToken();
    return {
      kind: "webhook_routine",
      title: text.slice(0, 72),
      timezone: tz,
      trigger: { type: "webhook" },
      preAlerts: [],
      condition: null,
      action: {
        type: "notify",
        channels: ["push", "telegram"],
        message: `Webhook triggered: ${text.slice(0, 120)}`,
      },
      status: "active",
      approvalRequired: false,
      webhookToken: token,
      nextRunAt: null,
    };
  }

  return null;
}

const CompiledTriggerSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("once"), runAt: z.string().min(10) }),
  z.object({
    type: z.literal("interval"),
    everyMinutes: z.number().min(5).max(525600),
    anchorAt: z.string().optional(),
    skipHolidaysCountry: z.string().length(2).optional(),
  }),
  z.object({
    type: z.literal("cron"),
    expr: z.string().min(5).max(64),
    skipHolidaysCountry: z.string().length(2).optional(),
  }),
  z.object({
    type: z.literal("holiday"),
    countryCode: z.string().length(2),
    majorOnly: z.boolean().optional(),
    sendHour: z.number().int().min(0).max(23).optional(),
  }),
  z.object({ type: z.literal("webhook") }),
]);

const CompiledConditionSchema = z.object({
  source: z.enum(["open_meteo", "frankfurter", "http_json", "rss"]),
  url: z.string().optional(),
  lat: z.number().optional(),
  lon: z.number().optional(),
  base: z.string().optional(),
  symbol: z.string().optional(),
  jsonPath: z.string().optional(),
  op: z.enum([">", "<", ">=", "<=", "==", "contains", "changed"]),
  value: z.union([z.string(), z.number()]).optional(),
});

const CompiledActionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("launch_maps"),
    destination: z.string().min(2).max(180),
    travelMode: z.enum(["driving", "walking", "transit", "bicycling"]).optional(),
    channels: z.array(z.enum(["push", "telegram"])).min(1).optional(),
    message: z.string().max(300).optional(),
  }),
  z.object({
    type: z.literal("send_message"),
    channel: z.enum(["telegram", "discord_webhook", "email"]),
    target: z.string().min(1).max(240),
    subject: z.string().max(140).optional(),
    bodyTemplate: z.string().min(1).max(1200),
    tone: z.string().max(40).optional(),
  }),
  z.object({
    type: z.literal("notify"),
    channels: z.array(z.enum(["push", "telegram"])).min(1).optional(),
    message: z.string().min(1).max(400),
    url: z.string().optional(),
  }),
  z.object({
    type: z.literal("agent_task"),
    prompt: z.string().min(3).max(500),
    allowedTools: z.array(z.string()).max(6).optional(),
    deliverVia: z.array(z.enum(["push", "telegram"])).min(1).optional(),
  }),
]);

const CompiledAutomationSchema = z.object({
  kind: z.enum(["commute", "cron_routine", "holiday_greeting", "scheduled_message", "condition_watch", "agent_task", "webhook_routine"]),
  title: z.string().min(2).max(90),
  timezone: z.string().optional(),
  trigger: CompiledTriggerSchema,
  preAlerts: z
    .array(
      z.object({
        offsetMinutes: z.number().int().min(1).max(180),
        channels: z.array(z.enum(["push", "telegram"])).min(1).optional(),
        message: z.string().min(1).max(240),
      })
    )
    .max(2)
    .optional(),
  condition: CompiledConditionSchema.nullable().optional(),
  action: CompiledActionSchema,
  approvalRequired: z.boolean().optional(),
});

/**
 * Validates and normalizes an LLM-compiled JSON automation payload into a safe AutomationSpec.
 * Rejects SSRF condition/action URLs, invalid cron expressions, and enforces safe defaults.
 */
export function validateCompiledAutomation(
  raw: unknown,
  now = new Date(),
  defaultTimezone = "UTC"
): Omit<AutomationSpec, "id" | "userId" | "createdAt"> | null {
  const parsed = CompiledAutomationSchema.safeParse(raw);
  if (!parsed.success) return null;
  const d = parsed.data;
  const tz = normalizeTimezone(d.timezone || defaultTimezone);

  // SSRF check on condition URLs
  let condition: AutomationCondition | null = null;
  if (d.condition) {
    if ((d.condition.source === "http_json" || d.condition.source === "rss") && (!d.condition.url || !validateBrowseUrl(d.condition.url).ok)) {
      return null;
    }
    condition = d.condition;
  }

  let trigger: AutomationTrigger;
  if (d.trigger.type === "interval") {
    trigger = {
      type: "interval",
      everyMinutes: d.trigger.everyMinutes,
      anchorAt: d.trigger.anchorAt || new Date(now.getTime() + Math.min(d.trigger.everyMinutes, 60) * 60_000).toISOString(),
      ...(d.trigger.skipHolidaysCountry ? { skipHolidaysCountry: d.trigger.skipHolidaysCountry.toUpperCase() } : {}),
    };
  } else if (d.trigger.type === "holiday") {
    trigger = {
      type: "holiday",
      countryCode: d.trigger.countryCode.toUpperCase(),
      majorOnly: d.trigger.majorOnly ?? true,
      sendHour: d.trigger.sendHour ?? 8,
    };
  } else {
    trigger = d.trigger;
  }

  let action: AutomationAction;
  if (d.action.type === "launch_maps") {
    action = {
      type: "launch_maps",
      destination: d.action.destination,
      travelMode: d.action.travelMode ?? "driving",
      mapsUrl: buildMapsDirectionsUrl(d.action.destination, d.action.travelMode ?? "driving"),
      channels: d.action.channels ?? ["push", "telegram"],
      message: d.action.message,
    };
  } else if (d.action.type === "notify") {
    const safeUrl = d.action.url && validateBrowseUrl(d.action.url).ok ? d.action.url : undefined;
    action = {
      type: "notify",
      channels: d.action.channels ?? ["push"],
      message: d.action.message,
      ...(safeUrl ? { url: safeUrl } : {}),
    };
  } else if (d.action.type === "agent_task") {
    action = {
      type: "agent_task",
      prompt: d.action.prompt,
      allowedTools: d.action.allowedTools ?? ["calendar", "web_search", "subscriptions"],
      deliverVia: d.action.deliverVia ?? ["push", "telegram"],
    };
  } else {
    action = d.action;
  }

  const nextRunAt =
    trigger.type === "webhook" || trigger.type === "holiday"
      ? null
      : computeNextRun(trigger, tz, now.getTime(), { isAgentTask: action.type === "agent_task" });
  if (trigger.type === "cron" && !nextRunAt) return null;

  return {
    kind: d.kind,
    title: d.title.trim(),
    timezone: tz,
    trigger,
    preAlerts: (d.preAlerts ?? []).map((p) => ({
      offsetMinutes: p.offsetMinutes,
      channels: p.channels ?? ["push"],
      message: p.message,
    })),
    condition,
    action,
    status: "active",
    approvalRequired: d.approvalRequired ?? action.type === "send_message",
    webhookToken: trigger.type === "webhook" ? generateWebhookToken() : null,
    nextRunAt,
  };
}

/**
 * Checks whether `now` falls inside a user's quiet-hours window [startHour, endHour)
 * in their IANA timezone. Supports both overnight (22 -> 7) and daytime (13 -> 15) spans.
 */
export function isWithinQuietHours(
  now: Date,
  timezone: string,
  quietStartHour: number,
  quietEndHour: number
): boolean {
  const tz = normalizeTimezone(timezone);
  const start = ((Math.floor(quietStartHour) % 24) + 24) % 24;
  const end = ((Math.floor(quietEndHour) % 24) + 24) % 24;
  if (start === end) return false;
  let localHour = now.getUTCHours();
  try {
    const hourStr = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hour: "numeric",
      hour12: false,
    }).format(now);
    const parsed = Number(hourStr);
    if (Number.isFinite(parsed)) localHour = parsed % 24;
  } catch {
    // fallback to UTC hour
  }
  if (start > end) {
    return localHour >= start || localHour < end;
  }
  return localHour >= start && localHour < end;
}

/**
 * Computes the next ISO timestamp when the user's Quiet Hours end (local `quietEndHour`:00)
 * using croner in the user's IANA timezone.
 */
export function computeQuietEndIso(now: Date, timezone: string, quietEndHour: number): string {
  const tz = normalizeTimezone(timezone);
  const h = ((Math.floor(quietEndHour) % 24) + 24) % 24;
  try {
    const job = new Cron(`0 ${h} * * *`, { timezone: tz });
    const next = job.nextRun(now);
    if (next) return next.toISOString();
  } catch {
    // fallback below
  }
  return new Date(now.getTime() + 8 * 3600_000).toISOString();
}

/**
 * Formats a batch of held overnight alerts into one concise Morning Digest message.
 */
export function formatMorningDigest(items: Array<{ title: string; body: string }>): { title: string; body: string } {
  if (items.length === 1) {
    return { title: `Morning Digest: ${items[0].title}`, body: items[0].body.slice(0, 260) };
  }
  const lines = items.slice(0, 6).map((it) => `• ${it.title}: ${it.body.slice(0, 80)}`);
  const extra = items.length > 6 ? `\n+${items.length - 6} more in Autopilot.` : "";
  return {
    title: `Morning Digest (${items.length} overnight updates)`,
    body: `${lines.join("\n")}${extra}`,
  };
}

/**
 * Applies a natural-language edit-in-place patch to an existing AutomationSpec
 * (e.g. "make the heads-up 15 minutes", "change it to every 2 days", "move to 7am").
 */
export function applyAutomationPatch(
  spec: AutomationSpec,
  patchText: string,
  now = new Date()
): { updated: AutomationSpec; summary: string } | null {
  const text = patchText.trim();
  const next: AutomationSpec = {
    ...spec,
    trigger: { ...spec.trigger },
    preAlerts: spec.preAlerts.map((p) => ({ ...p })),
  };
  const changes: string[] = [];

  // 1. Update pre-alert / heads-up offset
  const preMatch = text.match(/\b(\d+|five|ten|fifteen|twenty|thirty)\s*(?:min|mins|minute|minutes)\b/i);
  if (preMatch && /\bheads?[\s-]*up|before|prior|early|pre-?alert\b/i.test(text)) {
    const wordMap: Record<string, number> = { five: 5, ten: 10, fifteen: 15, twenty: 20, thirty: 30 };
    const mins = Math.max(1, Math.min(180, wordMap[preMatch[1].toLowerCase()] ?? Number(preMatch[1])));
    if (next.preAlerts.length > 0) {
      next.preAlerts[0] = {
        ...next.preAlerts[0],
        offsetMinutes: mins,
        message: next.preAlerts[0].message.replace(/\(\d+m\)/, `(${mins}m)`),
      };
    } else {
      next.preAlerts = [{ offsetMinutes: mins, channels: ["push", "telegram"], message: `Heads up (${mins}m): ${next.title}` }];
    }
    changes.push(`heads-up set to ${mins}m`);
  }

  // 2. Update interval cadence ("every 2 days", "every 4 hours")
  const everyMatch = text.match(/\bevery\s+(\d+|two|three|four|five|six|seven)\s+(day|days|hour|hours|week|weeks|minute|minutes)\b/i);
  if (everyMatch) {
    const wordMap: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7 };
    const n = wordMap[everyMatch[1].toLowerCase()] ?? Number(everyMatch[1]);
    const unit = everyMatch[2].toLowerCase();
    const mult = unit.startsWith("week") ? 7 * 1440 : unit.startsWith("day") ? 1440 : unit.startsWith("hour") ? 60 : 1;
    const everyMinutes = Math.max(5, n * mult);
    next.trigger = {
      type: "interval",
      everyMinutes,
      anchorAt: new Date(now.getTime() + Math.min(everyMinutes, 60) * 60_000).toISOString(),
    };
    changes.push(`cadence set to every ${n} ${unit}`);
  }

  // 3. Update time-of-day ("to 7am", "at 9:30pm")
  const timeMatch = text.match(/\b(?:to|at)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
  if (timeMatch) {
    let h = Number(timeMatch[1]);
    const m = timeMatch[2] ? Number(timeMatch[2]) : 0;
    const ap = timeMatch[3].toLowerCase();
    if (ap === "pm" && h < 12) h += 12;
    if (ap === "am" && h === 12) h = 0;
    if (next.trigger.type === "cron") {
      const parts = next.trigger.expr.trim().split(/\s+/);
      if (parts.length === 5) {
        parts[0] = String(m);
        parts[1] = String(h);
        next.trigger = { ...next.trigger, expr: parts.join(" ") };
      }
    } else if (next.trigger.type === "holiday") {
      next.trigger = { ...next.trigger, sendHour: h };
    } else {
      next.trigger = { type: "cron", expr: `${m} ${h} * * *` };
    }
    changes.push(`time set to ${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`);
  }

  if (changes.length === 0) return null;
  next.nextRunAt = computeNextRun(next.trigger, next.timezone, now.getTime(), {
    isAgentTask: next.action.type === "agent_task",
  });
  return { updated: next, summary: changes.join(", ") };
}

/**
 * Respectful OpenStreetMap Nominatim geocoder (called only on D1 geocode_cache miss,
 * compliant with Nominatim <= 1 req/s & descriptive User-Agent policy).
 */
export async function placesNear(kind: string, lat: number, lon: number): Promise<Array<{ name: string; lat: number; lon: number }>> {
  const box = [lon - 0.015, lat + 0.015, lon + 0.015, lat - 0.015].map((n) => n.toFixed(4)).join(",");
  const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=5&bounded=1&viewbox=${box}&q=${encodeURIComponent(kind)}`, {
    headers: { "User-Agent": "Annie-LifeAdmin/1.0 (https://anny-bre.pages.dev)" },
    signal: AbortSignal.timeout(6_000),
    redirect: "manual",
  }).catch(() => null);
  if (!res?.ok) return [];
  const rows = (await res.json().catch(() => [])) as Array<{ lat?: string; lon?: string; display_name?: string; type?: string }>;
  return (Array.isArray(rows) ? rows : [])
    .filter((r) => r.type === kind && Number.isFinite(Number(r.lat)) && Number.isFinite(Number(r.lon)))
    .slice(0, 3)
    .map((r) => ({ name: sanitiseExternalData((r.display_name ?? kind).split(",").slice(0, 3).join(",")).clean.slice(0, 80), lat: Number(r.lat), lon: Number(r.lon) }));
}

export async function geocodePlaceNominatim(
  query: string
): Promise<{ lat: number; lon: number; displayName: string } | null> {
  const clean = query.trim().slice(0, 100);
  if (clean.length < 2) return null;
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(clean)}`;
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Annie-LifeAdmin/1.0 (https://anny-bre.pages.dev)" },
      signal: AbortSignal.timeout(5_000),
      redirect: "manual",
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{ lat?: string; lon?: string; display_name?: string }>;
    const first = rows?.[0];
    const lat = Number(first?.lat);
    const lon = Number(first?.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    return {
      lat,
      lon,
      displayName: sanitiseExternalData(String(first?.display_name || clean)).clean.slice(0, 120),
    };
  } catch {
    return null;
  }
}
