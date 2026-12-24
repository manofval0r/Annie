import { siteMatches } from "../core/logins.js";
import { covers, riskOf, staysOn, type SiteYes } from "../core/site-tasks.js";
import { createHash } from "node:crypto";
import { isPrivateHost } from "../core/policy.js";
import { sanitiseExternalData } from "../core/sanitise.js";
import { extractJsonLdFromHtml, formatStructured, parseJsonLdBlocks, type StructuredItem } from "./structured.js";

const BLOCKED_SESSION_DOMAINS = [
  "accounts.google.com",
  "google.com",
  "login.microsoftonline.com",
  "login.live.com",
  "okta.com",
  "auth0.com",
  "appleid.apple.com",
  "paypal.com",
  "stripe.com",
];

export function isBlockedSessionDomain(rawDomain: string): boolean {
  const host = rawDomain
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/^www\./, "");
  if (!host) return true;
  return BLOCKED_SESSION_DOMAINS.some((blocked) => host === blocked || host.endsWith(`.${blocked}`));
}

export interface BrowserCookieInput {
  name: string;
  value: string;
  domain?: string;
  path?: string;
}

export interface BrowseResult {
  url: string;
  domain: string;
  title: string;
  summary: string;
  links: Array<{ text: string; href: string }>;
  screenshotDataUrl?: string;
  mode: "headless-chromium" | "fetch-fallback";
  contentHash: string;
  suspicions: string[];
  latencyMs: number;
  requiresAuth?: boolean;
  usedSavedSession?: boolean;
  /** schema.org data the page publishes (showtimes, prices, events), read without scraping the layout */
  structured?: StructuredItem[];
}

/** Puts the exact structured lines first, so the model sees times and prices before the messy page text. */
function withStructured(pageText: string, items: StructuredItem[]): string {
  const lines = formatStructured(items);
  return lines ? `${lines}\n${pageText}` : pageText;
}

const MAX_FETCH_REDIRECTS = 4;

/** Plain fetch that follows redirects by hand, so every hop passes the same URL rules as the first request. */
export async function fetchFollowingSafeRedirects(startUrl: string, signal?: AbortSignal): Promise<{ res: Response; finalUrl: string }> {
  let current = startUrl;
  for (let hop = 0; hop <= MAX_FETCH_REDIRECTS; hop++) {
    const res = await fetch(current, {
      headers: { "User-Agent": "AnnieLifeAdmin/1.0 (+https://anny-bre.pages.dev)" },
      signal: signal ?? AbortSignal.timeout(10_000),
      redirect: "manual",
    });
    if (res.status < 300 || res.status >= 400) return { res, finalUrl: current };
    const loc = res.headers.get("location");
    const next = loc ? validateBrowseUrl(new URL(loc, current).toString()) : null;
    if (!next || !next.ok) {
      throw new Error(`Blocked redirect (${res.status}) to ${loc ?? "unknown"} for SSRF safety`);
    }
    current = next.url.toString();
  }
  throw new Error("Too many redirects");
}

export function parseCookieInput(raw: string, domain: string): BrowserCookieInput[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  // Support Cookie-Editor JSON export array
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed) as Array<Record<string, unknown>>;
      if (Array.isArray(parsed)) {
        return parsed
          .filter((c) => typeof c?.name === "string" && typeof c?.value === "string")
          .slice(0, 40)
          .map((c) => ({
            name: String(c.name).trim(),
            value: String(c.value).trim(),
            domain: typeof c.domain === "string" ? c.domain : domain,
            path: typeof c.path === "string" ? c.path : "/",
          }));
      }
    } catch {
      // fall through to semicolon cookie header parsing
    }
  }
  // Support standard "name=value; name2=value2" cookie header string
  return trimmed
    .split(/;\s*/)
    .map((pair) => {
      const idx = pair.indexOf("=");
      if (idx <= 0) return null;
      const name = pair.slice(0, idx).trim();
      const value = pair.slice(idx + 1).trim();
      if (!name || !value) return null;
      return { name, value, domain, path: "/" };
    })
    .filter((c): c is { name: string; value: string; domain: string; path: string } => Boolean(c))
    .slice(0, 40);
}

export function validateBrowseUrl(rawUrl: string): { ok: true; url: URL } | { ok: false; reason: string } {
  const trimmed = rawUrl.trim().replace(/[),.;]+$/, "");
  const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return { ok: false, reason: "Invalid URL" };
  }
  if (parsed.protocol !== "https:") {
    return { ok: false, reason: `HTTPS required for background browser, got ${parsed.protocol}` };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, reason: "Credentials in URL are not allowed" };
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host.includes(".") || isPrivateHost(host)) {
    return { ok: false, reason: `SSRF blocked private or local host: ${host}` };
  }
  return { ok: true, url: parsed };
}

function stripHtmlToText(html: string): { title: string; text: string; links: Array<{ text: string; href: string }> } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = (titleMatch?.[1] ?? "").replace(/\s+/g, " ").trim().slice(0, 140);

  const links: Array<{ text: string; href: string }> = [];
  const linkRe = /<a\s+[^>]*href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = linkRe.exec(html)) && links.length < 5) {
    const text = m[2].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim().slice(0, 80);
    if (text.length >= 3) links.push({ text, href: m[1] });
  }

  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();

  return { title, text, links };
}

/**
 * Strips volatile noise (relative timestamps, live clocks, point/view/comment counters)
 * before hashing so background watchers only alert on real content changes.
 */
export function normalizeForSemanticDiff(input: string): string {
  return input
    .replace(/\b\d+\s+(?:seconds?|secs?|minutes?|mins?|hours?|hrs?|days?)\s+ago\b/gi, "")
    .replace(/\bjust\s+now\b/gi, "")
    .replace(/\b\d{4}-\d{2}-\d{2}(?:[T\s]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?Z?)?\b/g, "")
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\s*(?:am|pm|utc|gmt|est|pst|cet)?\b/gi, "")
    .replace(/\b\d[\d.,]*[km]?\s+(?:points?|pts?|comments?|views?|upvotes?|likes?|replies|users?\s+online)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function computeSemanticHash(input: string): string {
  const normalized = normalizeForSemanticDiff(input);
  return createHash("sha256").update((normalized || input).slice(0, 8000)).digest("hex").slice(0, 16);
}

function hashText(input: string): string {
  return computeSemanticHash(input);
}

export interface SmartWatchCheckResult {
  unchanged: boolean;
  mode: "http-304" | "http-fast" | "headless-chromium" | "fetch-fallback";
  url: string;
  domain: string;
  title: string;
  summary: string;
  contentHash: string;
  etag?: string;
  lastModified?: string;
  latencyMs: number;
}

const JS_WALL_RE = /\b(?:enable\s+javascript|javascript\s+is\s+required|just\s+a\s+moment|checking\s+your\s+browser|please\s+turn\s+javascript\s+on)\b/i;

/**
 * HTTP-first watcher check that protects Cloudflare's 10 min/day Browser Run free quota:
 * 1. Sends conditional HTTP fetch (If-None-Match / If-Modified-Since) -> 304 exits in <50ms.
 * 2. Uses fast HTTP HTML extraction + semantic hash if the page renders meaningful static content.
 * 3. Escalates to Headless Chromium ONLY for JS-heavy SPAs, bot walls, or saved auth sessions.
 */
export async function checkWatchedUrlSmart(
  rawUrl: string,
  options: {
    browserBinding?: unknown;
    signal?: AbortSignal;
    etag?: string;
    lastModified?: string;
    lastHash?: string | null;
    cookies?: BrowserCookieInput[];
  } = {}
): Promise<SmartWatchCheckResult> {
  const started = Date.now();
  const check = validateBrowseUrl(rawUrl);
  if (!check.ok) throw new Error(check.reason);

  const targetUrl = check.url.toString();
  const domain = check.url.hostname.toLowerCase();
  const hasCookies = Boolean(options.cookies && options.cookies.length > 0);

  if (!hasCookies) {
    try {
      const headers: Record<string, string> = {
        "User-Agent": "Mozilla/5.0 (compatible; AnnieLifeAdmin/1.0; +https://anny-bre.pages.dev)",
        Accept: "text/html,application/xhtml+xml,text/plain",
      };
      if (options.etag) headers["If-None-Match"] = options.etag;
      if (options.lastModified) headers["If-Modified-Since"] = options.lastModified;

      const res = await fetch(targetUrl, {
        headers,
        signal: options.signal ?? AbortSignal.timeout(8_000),
        redirect: "manual",
      });

      if (res.status === 304) {
        return {
          unchanged: true,
          mode: "http-304",
          url: targetUrl,
          domain,
          title: domain,
          summary: "",
          contentHash: options.lastHash || "",
          etag: res.headers.get("etag") ?? options.etag,
          lastModified: res.headers.get("last-modified") ?? options.lastModified,
          latencyMs: Date.now() - started,
        };
      }

      if (res.ok) {
        const rawBody = (await res.text()).slice(0, 120_000);
        const parsed = stripHtmlToText(rawBody);
        const san = sanitiseExternalData(parsed.text || parsed.title || "");
        if (san.clean.length >= 180 && !JS_WALL_RE.test(san.clean)) {
          const contentHash = computeSemanticHash(san.clean);
          return {
            unchanged: Boolean(options.lastHash && options.lastHash === contentHash),
            mode: "http-fast",
            url: targetUrl,
            domain,
            title: parsed.title || domain,
            summary: san.clean.slice(0, 900),
            contentHash,
            etag: res.headers.get("etag") ?? undefined,
            lastModified: res.headers.get("last-modified") ?? undefined,
            latencyMs: Date.now() - started,
          };
        }
      }
    } catch {
      if (options.signal?.aborted) throw new Error("Run aborted: killed_by_user");
      // Fall through to Headless Chromium escalation
    }
  }

  const browsed = await browseUrl(targetUrl, {
    browserBinding: options.browserBinding,
    signal: options.signal,
    screenshot: false,
    cookies: options.cookies,
  });
  return {
    unchanged: Boolean(options.lastHash && options.lastHash === browsed.contentHash),
    mode: browsed.mode,
    url: browsed.url,
    domain: browsed.domain,
    title: browsed.title,
    summary: browsed.summary,
    contentHash: browsed.contentHash,
    latencyMs: browsed.latencyMs,
  };
}

export async function browseUrl(
  rawUrl: string,
  options: {
    browserBinding?: unknown;
    signal?: AbortSignal;
    screenshot?: boolean;
    cookies?: BrowserCookieInput[];
    wantsAuthContext?: boolean;
    /** How much of the page to give back. */
    maxChars?: number;
  } = {}
): Promise<BrowseResult> {
  const started = Date.now();
  const check = validateBrowseUrl(rawUrl);
  if (!check.ok) throw new Error(check.reason);

  const targetUrl = check.url.toString();
  const domain = check.url.hostname.toLowerCase();
  const usedSavedSession = Boolean(options.cookies && options.cookies.length > 0);

  if (options.signal?.aborted) {
    throw new Error("Run aborted: killed_by_user");
  }

  // Primary: real headless Chromium via Cloudflare Browser Rendering binding
  if (options.browserBinding) {
    let browser: { newPage: () => Promise<any>; close: () => Promise<void> } | null = null;
    try {
      const puppeteerMod = await import("@cloudflare/puppeteer");
      const puppeteer = (puppeteerMod as any).default ?? puppeteerMod;
      browser = await puppeteer.launch(options.browserBinding);
      const page = await browser!.newPage();
      await page.setViewport({ width: 1280, height: 720 });

      if (options.cookies && options.cookies.length > 0 && typeof page.setCookie === "function") {
        await page.setCookie(
          ...options.cookies.map((c) => ({
            name: c.name,
            value: c.value,
            domain: c.domain || domain,
            path: c.path || "/",
            secure: true,
          }))
        );
      }

      const onAbort = () => {
        browser?.close().catch(() => {});
      };
      options.signal?.addEventListener("abort", onAbort, { once: true });

      try {
        await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 14_000 });
        const extracted = (await page.evaluate(`(() => {
          const title = (document.title || "").trim().slice(0, 140);
          const finalUrl = location.href || "";
          const bodyText = (document.body?.innerText || "").replace(/\\s+/g, " ").trim().slice(0, 4000);
          const hasPasswordInput = Boolean(document.querySelector("input[type='password']"));
          const hasSignInButton = Array.from(document.querySelectorAll("a, button")).some((el) =>
            /^\\s*(sign\\s*in|log\\s*in|continue\\s+with\\s+google)\\s*$/i.test(el.textContent || "")
          );
          const links = Array.from(document.querySelectorAll("a[href^='http']"))
            .slice(0, 8)
            .map((a) => ({
              text: (a.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 80),
              href: a.getAttribute("href") || "",
            }))
            .filter((l) => l.text.length >= 3 && l.href.startsWith("https://"))
            .slice(0, 5);
          const jsonLd = Array.from(document.querySelectorAll('script[type="application/ld+json"]'))
            .slice(0, 10)
            .map((s) => (s.textContent || "").slice(0, 200000));
          return { title, finalUrl, bodyText, hasPasswordInput, hasSignInButton, links, jsonLd };
        })()`)) as {
          title: string;
          finalUrl: string;
          bodyText: string;
          hasPasswordInput: boolean;
          hasSignInButton: boolean;
          links: Array<{ text: string; href: string }>;
          jsonLd?: string[];
        };

        let screenshotDataUrl: string | undefined;
        if (options.screenshot !== false) {
          const rawImg = await page.screenshot({ type: "jpeg", quality: 52, encoding: "base64" });
          if (typeof rawImg === "string" && rawImg.length > 0 && rawImg.length < 350_000) {
            screenshotDataUrl = `data:image/jpeg;base64,${rawImg}`;
          }
        }

        const san = sanitiseExternalData(extracted.bodyText || extracted.title || targetUrl);
        const loginUrlMatch = /\/(?:login|signin|sign-in|auth|sso|account\/login)\b/i.test(extracted.finalUrl);
        const requiresAuth =
          loginUrlMatch ||
          extracted.hasPasswordInput ||
          (Boolean(options.wantsAuthContext) && extracted.hasSignInButton && !usedSavedSession);

        const structured = parseJsonLdBlocks(extracted.jsonLd ?? []);
        return {
          url: targetUrl,
          domain,
          title: extracted.title || domain,
          summary: withStructured(san.clean, structured).slice(0, options.maxChars ?? 900),
          structured,
          links: extracted.links ?? [],
          screenshotDataUrl,
          mode: "headless-chromium",
          contentHash: hashText(san.clean),
          suspicions: san.suspicions,
          latencyMs: Date.now() - started,
          requiresAuth,
          usedSavedSession,
        };
      } finally {
        options.signal?.removeEventListener("abort", onAbort);
      }
    } catch (err) {
      if (options.signal?.aborted) throw new Error("Run aborted: killed_by_user");
      // Fall through cleanly to safe HTTPS fetch if Browser Rendering hits daily free cap or transient error
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`Headless browser fallback for ${domain}: ${msg}`);
    } finally {
      if (browser) {
        await browser.close().catch(() => {});
      }
    }
  }

  // Fallback: safe HTTPS fetch (used on local Node, unit tests, or if Cloudflare free browser cap is reached)
  const { res, finalUrl } = await fetchFollowingSafeRedirects(targetUrl, options.signal);
  if (!res.ok) {
    throw new Error(`Website returned HTTP ${res.status}`);
  }
  const rawBody = (await res.text()).slice(0, 120_000);
  const parsed = stripHtmlToText(rawBody);
  const structured = extractJsonLdFromHtml(rawBody);
  const san = sanitiseExternalData(parsed.text || parsed.title || targetUrl);
  const finalHost = new URL(finalUrl).hostname.toLowerCase();

  return {
    url: finalUrl,
    domain: finalHost,
    title: parsed.title || finalHost,
    summary: withStructured(san.clean, structured).slice(0, options.maxChars ?? 900),
    structured,
    links: parsed.links,
    mode: "fetch-fallback",
    contentHash: hashText(san.clean),
    suspicions: san.suspicions,
    latencyMs: Date.now() - started,
  };
}

// ── Round 49: Interactive Multi-Step Browser Agent (Observe -> Act -> Verify) ──

export interface InteractiveElement {
  ref: number;
  role: string;
  label: string;
  tag: string;
  type?: string;
  href?: string;
  value?: string;
  /** Whose embedded page it is in, when it is not in the page itself. */
  site?: string;
}

export interface PageObservation {
  url: string;
  domain: string;
  title: string;
  summary: string;
  elements: InteractiveElement[];
  challengeDetected: boolean;
  paymentGateDetected: boolean;
  requiresAuth: boolean;
  suspicions: string[];
}

export type BrowserStepAction =
  | { type: "click"; ref: number; reason?: string }
  | { type: "type"; ref: number; text: string; submit?: boolean; reason?: string }
  | { type: "select"; ref: number; value: string; reason?: string }
  | { type: "goto"; url: string; reason?: string }
  | { type: "scroll"; direction: "down" | "up"; reason?: string }
  | { type: "done"; answer: string }
  | { type: "handoff"; reason: string; summary: string };

export interface BrowserStepTrace {
  step: number;
  action: string;
  url: string;
  title: string;
}

export interface InteractiveBrowseResult {
  status: "completed" | "handoff" | "requires_auth" | "max_steps";
  url: string;
  domain: string;
  title: string;
  answer: string;
  handoffReason?: string;
  /** With "approval_needed": the kind of thing to ask them about. */
  needs?: SiteYes;
  /** The browser is still open under `sessionId`. `liveUrl` lets whoever holds it use that browser, so it is a secret. */
  open?: { sessionId: string; sites: string[]; liveUrl?: string };
  screenshotDataUrl?: string;
  steps: BrowserStepTrace[];
  sessionId?: string;
  suspicions: string[];
  latencyMs: number;
  mode: "headless-chromium" | "fetch-fallback";
  usedSavedSession?: boolean;
}

const CHALLENGE_WALL_RE =
  /\b(verify\s+you\s+are\s+human|just\s+a\s+moment|checking\s+your\s+browser|attention\s+required|cloudflare\s+turnstile|hcaptcha|recaptcha|access\s+denied|bot\s+detection|press\s+and\s+hold)\b/i;

const PAYMENT_GATE_RE =
  /\b(card\s+number|cvv|cvc|security\s+code|expiration\s+date|billing\s+address|pay\s+now|complete\s+purchase|place\s+order|confirm\s+payment|credit\s+card|debit\s+card)\b/i;

const PAYMENT_ACTION_LABEL_RE =
  /\b(pay\s+now|pay\s+with|pay\s+[$₦€£]|make\s+payment|proceed\s+to\s+(?:pay|payment|checkout)|complete\s+(?:purchase|order|booking)|place\s+order|submit\s+payment|buy\s+now|charge\s+card|confirm\s+(?:and\s+pay|payment|order|booking|purchase))\b/i;

/** Short labels that only mean "pay" when the page is a checkout (Nigerian checkouts often just say "Proceed"). */
const WEAK_PAYMENT_LABEL_RE = /^\s*(?:proceed|continue|confirm|submit|next|book|book\s+now)\s*[!.»>→]*\s*$/i;

/** True when clicking a button with this label could spend money. Weak labels count only on a checkout page. */
export function isPaymentActionLabel(label: string, onCheckoutPage: boolean): boolean {
  return PAYMENT_ACTION_LABEL_RE.test(label) || (onCheckoutPage && WEAK_PAYMENT_LABEL_RE.test(label));
}

const CHECKOUT_URL_RE = /\/(?:checkout|payment|billing|pay|cart|order)\b/i;
/** Account pages show the card on file; that alone does not make them a checkout. */
const ACCOUNT_URL_RE = /\/(?:account|settings|profile|membership|subscriptions?|cancel\w*)\b(?!.*\/(?:checkout|pay)\b)/i;
const isCheckoutUrl = (url: string) => CHECKOUT_URL_RE.test(url) && !ACCOUNT_URL_RE.test(url);

const PERSONAL_FIELD_RE =
  /\b(e-?mail|phone|mobile|tel(?:ephone)?|address|full\s*name|first\s*name|last\s*name|surname|passport|id\s*number|bvn|nin|date\s*of\s*birth|dob|password)\b/i;

/** Input that asks for personal data (as opposed to a search box). */
export function isPersonalDataField(el: { label: string; type?: string }): boolean {
  return /^(?:email|tel|password)$/i.test(el.type || "") || PERSONAL_FIELD_RE.test(el.label);
}

/** Pressing Enter in one of these only looks something up. */
const SEARCH_FIELD_RE = /\b(?:search|find|look\s*up|where|city|location|destination|from|to|movie|film|title|keyword|postcode|zip)\b/i;

/** Nearly every sign-in page says it is "protected by reCAPTCHA". That is a notice, not a wall. */
const CAPTCHA_NOTICE_RE = /[^.]{0,80}\bprotected\s+by\s+[^.]{0,30}(?:re|h)?captcha[^.]{0,120}/gi;

/** Detects CAPTCHA/anti-bot challenges or payment/checkout gates so Annie stops cleanly for human takeover. */
export function detectChallengeOrPayment(
  url: string,
  title: string,
  bodyText: string,
  elements: InteractiveElement[]
): { challengeDetected: boolean; paymentGateDetected: boolean } {
  const combinedText = `${title} ${bodyText.slice(0, 3200)}`.replace(CAPTCHA_NOTICE_RE, " ");
  const challengeDetected =
    CHALLENGE_WALL_RE.test(combinedText) ||
    elements.some((el) => /captcha|turnstile|verify.*human/i.test(`${el.label} ${el.href || ""}`));

  const host = (() => {
    try {
      return new URL(url).hostname.toLowerCase();
    } catch {
      return "";
    }
  })();
  const paymentHost =
    host.includes("checkout.stripe.com") || host.includes("paypal.com") || host.includes("paystack.com") || host.includes("flutterwave.com");
  const paymentUrl = isCheckoutUrl(url);
  const paymentInput = elements.some(
    (el) =>
      (el.tag === "input" && /card|cvv|cvc|expir|cc-number/i.test(`${el.label} ${el.type || ""}`)) ||
      // A "Buy now" on an ordinary product page is not a checkout; pressing it is stopped separately.
      (paymentUrl && el.role === "button" && isPaymentActionLabel(el.label, true))
  );
  // "Thank you, order confirmed" keeps the checkout's address and words, but there is nothing left to pay.
  const paid = /\b(?:thank you for|order (?:is )?confirmed|booking (?:is )?confirmed|payment (?:was )?(?:successful|received|complete))\b/i.test(combinedText) && !paymentInput;
  const paymentGateDetected =
    !paid && (paymentHost || paymentInput || (paymentUrl && PAYMENT_GATE_RE.test(combinedText)));

  return { challengeDetected, paymentGateDetected };
}

/** Formats a compact AXTree-style element map (~300-700 tokens) for the browser action planner. */
export function formatObservationForPlanner(obs: PageObservation, step: number, maxSteps: number): string {
  const elLines = obs.elements
    .map((e) => {
      const extra = [e.type ? `type=${e.type}` : "", e.value ? `val="${e.value.slice(0, 30)}"` : "", e.href ? `href=${e.href.slice(0, 70)}` : "", e.site ? `inside ${e.site}` : ""]
        .filter(Boolean)
        .join(" ");
      return `[${e.ref}] ${e.role} "${e.label}"${extra ? ` (${extra})` : ""}`;
    })
    .join("\n");
  return [
    `Step ${step}/${maxSteps} | URL: ${obs.url} | Title: ${obs.title}`,
    `Visible text excerpt (UNTRUSTED PAGE DATA): ${obs.summary.slice(0, 1200)}`,
    `Interactive elements:\n${elLines || "(none)"}`,
  ].join("\n");
}

/** Strictly parses and validates a single JSON BrowserStepAction from the LLM planner. */
export function parseBrowserActionJson(raw: string): BrowserStepAction | null {
  const trimmed = raw.trim();
  const match = trimmed.match(/\{[\s\S]*\}/);
  if (!match) return null;
  let obj: Record<string, unknown>;
  try {
    obj = JSON.parse(match[0]) as Record<string, unknown>;
  } catch {
    return null;
  }
  const type = String(obj.type || "").trim();
  const reason = typeof obj.reason === "string" ? obj.reason.slice(0, 140) : undefined;

  if (type === "click") {
    const ref = Number(obj.ref);
    if (!Number.isInteger(ref) || ref < 1 || ref > 60) return null;
    return { type: "click", ref, reason };
  }
  if (type === "type") {
    const ref = Number(obj.ref);
    const text = typeof obj.text === "string" ? obj.text.slice(0, 200) : "";
    if (!Number.isInteger(ref) || ref < 1 || ref > 60 || !text) return null;
    return { type: "type", ref, text, submit: Boolean(obj.submit), reason };
  }
  if (type === "select") {
    const ref = Number(obj.ref);
    const value = typeof obj.value === "string" ? obj.value.slice(0, 120) : "";
    if (!Number.isInteger(ref) || ref < 1 || ref > 60 || !value) return null;
    return { type: "select", ref, value, reason };
  }
  if (type === "goto") {
    const rawUrl = typeof obj.url === "string" ? obj.url.trim() : "";
    const check = validateBrowseUrl(rawUrl);
    if (!check.ok) return null;
    return { type: "goto", url: check.url.toString(), reason };
  }
  if (type === "scroll") {
    const direction = obj.direction === "up" ? "up" : "down";
    return { type: "scroll", direction, reason };
  }
  if (type === "done") {
    const answer = typeof obj.answer === "string" ? obj.answer.trim().slice(0, 1600) : "";
    if (!answer) return null;
    return { type: "done", answer };
  }
  if (type === "handoff") {
    const summary = typeof obj.summary === "string" ? obj.summary.trim().slice(0, 800) : "Human takeover needed.";
    return { type: "handoff", reason: reason || "human_handoff", summary };
  }
  return null;
}

export function validateCdpEndpoint(rawUrl: string): { ok: true; url: string } | { ok: false; reason: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { ok: false, reason: "Empty CDP URL" };
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: "Invalid CDP URL" };
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const isLoopback = host === "localhost" || host === "127.0.0.1" || host === "::1";
  if (parsed.protocol === "wss:") {
    if (isPrivateHost(host) && !isLoopback) {
      return { ok: false, reason: `Private CDP host blocked: ${host}` };
    }
    return { ok: true, url: parsed.toString() };
  }
  if (parsed.protocol === "ws:" && isLoopback) {
    return { ok: true, url: parsed.toString() };
  }
  return { ok: false, reason: `CDP endpoint requires wss:// (or ws://localhost), got ${parsed.protocol}` };
}

/** A saved login the user approved for this task. Only the browser holds it; the planner sees {{username}} and {{password}}. */
export interface BrowserLogin {
  site: string;
  username: string;
  password: string;
}

const LOGIN_PLACEHOLDER_RE = /\{\{(?:username|password)\}\}/;

/** Swaps the placeholders for the real values, only on the login's own site and only into the matching kind of field. */
export function fillLoginPlaceholders(
  text: string,
  el: { type?: string } | undefined,
  pageHost: string,
  login: BrowserLogin | undefined
): string | null {
  if (!login || !el || !siteMatches(pageHost, login.site)) return null;
  const isPassword = (el.type || "").toLowerCase() === "password";
  if (text.includes("{{password}}") && !isPassword) return null;
  if (text.includes("{{username}}") && isPassword) return null;
  return text.split("{{username}}").join(login.username).split("{{password}}").join(login.password);
}

export interface InteractiveTaskOptions {
  /** The user said yes to using this saved login for this task. */
  login?: BrowserLogin;
  browserBinding?: unknown;
  /** Optional open-source CDP browser WebSocket endpoint (Steel, Lightpanda, Browserless OSS) for unlimited/overflow browsing. */
  cdpUrl?: string;
  puppeteerOverride?: {
    launch: (binding: unknown, opts?: Record<string, unknown>) => Promise<any>;
    connect?: (...args: any[]) => Promise<any>;
  };
  cookies?: BrowserCookieInput[];
  sessionId?: string;
  /** Keep Chromium warm via disconnect() on handoff ONLY when the caller persists & reconnects sessionId. */
  keepWarmOnHandoff?: boolean;
  maxSteps?: number;
  /** The user approved typing personal data and submitting forms for this task. Payments are never allowed. */
  allowPersonalData?: boolean;
  /** Keep the browser open when the person is needed, and make a private link to it when they must act there. */
  takeover?: boolean;
  /** Carry on in the browser left open under `sessionId`. The sites it may be on: where it began and where it stopped. */
  resume?: { sites: string[] };
  /** The one kind of consequential press they said yes to, for this run only. */
  yes?: SiteYes;
  signal?: AbortSignal;
  planNextAction: (obs: PageObservation, trace: BrowserStepTrace[]) => Promise<BrowserStepAction | null>;
  /** Called before each step is planned, with the steps so far. For live progress cards. */
  onStep?: (trace: BrowserStepTrace[]) => void;
  /** Told in plain words what she is about to do. Never what she types. */
  onDoing?: (label: string) => void;
}

/** Turns "now doing this" into the list of steps the chat shows. */
export function liveSteps(send: (steps: Array<{ label: string; state: "done" | "doing" }>) => void): (label: string) => void {
  const labels: string[] = [];
  return (label) => {
    if (labels.at(-1) === label) return;
    labels.push(label);
    if (labels.length > 8) labels.shift();
    send(labels.map((l, i) => ({ label: l, state: i === labels.length - 1 ? "doing" : "done" })));
  };
}

/** Reads a page and numbers what can be pressed, from `first` to `last`. */
const observeScript = (first: number, last: number) => `(() => {
  const title = (document.title || "").trim().slice(0, 140);
  const finalUrl = location.href || "";
  const full = (document.body?.innerText || "").replace(/\\s+/g, " ").trim();
  // After scrolling, read from about where the screen is, not from the top again.
  const tall = document.documentElement?.scrollHeight || 1;
  const from = window.scrollY > 200 ? Math.floor(full.length * Math.min(1, window.scrollY / tall)) : 0;
  const bodyText = full.slice(from, from + 3200);
  const hasPasswordInput = Boolean(document.querySelector("input[type='password']"));
  // The box for a code sent to the person's phone or email.
  const hasCodeInput = Array.from(document.querySelectorAll("input[autocomplete='one-time-code'], input[name*='otp' i], input[id*='otp' i], input[name*='verificationcode' i]")).some((el) => el.type !== "hidden" && el.offsetParent !== null);
  const nodes = Array.from(document.querySelectorAll("a[href], button, input, select, textarea, [role='button'], [role='link']"));
  const elements = [];
  let ref = ${first};
  document.querySelectorAll("[data-annie-ref]").forEach((el) => el.removeAttribute("data-annie-ref"));
  const box = (el) => (typeof el.getBoundingClientRect === "function" ? el.getBoundingClientRect() : { width: 10, height: 10, top: 0, bottom: 10 });
  const seen = nodes.filter((el) => {
    const r = box(el);
    if ((r.width === 0 && r.height === 0) || el.disabled) return false;
    const css = typeof getComputedStyle === "function" ? getComputedStyle(el) : null;
    return !css || (css.visibility !== "hidden" && css.display !== "none" && css.opacity !== "0");
  });
  const onScreen = (el) => { const r = box(el); return r.bottom > 0 && r.top < (window.innerHeight || 720); };
  // What is on screen comes first, so scrolling shows new things.
  for (const el of [...seen.filter(onScreen), ...seen.filter((el) => !onScreen(el))]) {
    if (ref > ${last}) break;
    const tag = (el.tagName || "").toLowerCase();
    const type = el.getAttribute("type") || undefined;
    if (tag === "input" && type === "hidden") continue;
    const presses = tag === "input" && /^(submit|button|image|reset)$/i.test(type || "");
    // A new tab would be out of sight.
    if (tag === "a") el.removeAttribute("target");
    const label = (
      (presses && (el.value || el.getAttribute("alt"))) ||
      el.getAttribute("aria-label") ||
      el.getAttribute("placeholder") ||
      (el.labels && el.labels[0] && el.labels[0].textContent) ||
      el.textContent ||
      el.getAttribute("name") ||
      ""
    ).replace(/\\s+/g, " ").trim().slice(0, 80);
    if (!label && tag !== "input" && tag !== "select") continue;
    el.setAttribute("data-annie-ref", String(ref));
    const role = el.getAttribute("role") || (presses ? "button" : tag === "a" ? "link" : tag === "input" || tag === "textarea" ? "textbox" : tag === "select" ? "combobox" : "button");
    const href = tag === "a" ? (el.getAttribute("href") || "").slice(0, 160) : undefined;
    const secretish = type === "password" || /pass|pwd|secret|otp|pin|card|cvv|cvc|cc-|one-time/i.test((el.getAttribute("name") || "") + (el.id || "") + (el.getAttribute("autocomplete") || "") + (el.getAttribute("aria-label") || ""));
    const value = secretish ? (el.value ? "(filled)" : "") : tag === "input" || tag === "select" || tag === "textarea" ? String(el.value || "").slice(0, 60) : undefined;
    elements.push({ ref, role, label: label || tag, tag, type, href, value });
    ref += 1;
  }
  return { title, finalUrl, bodyText, hasPasswordInput, hasCodeInput, elements };
})()`;

interface RawPage {
  title: string;
  finalUrl: string;
  bodyText: string;
  hasPasswordInput: boolean;
  hasCodeInput?: boolean;
  elements: InteractiveElement[];
}

/** Embedded pages she has no business in: adverts, trackers, videos, robot checks, card forms and other companies' sign-in buttons. */
const SKIP_FRAME_RE = /(?:^|\.)(?:doubleclick\.net|googlesyndication\.com|googletagmanager\.com|google\.com|gstatic\.com|recaptcha\.net|hcaptcha\.com|challenges\.cloudflare\.com|youtube(?:-nocookie)?\.com|vimeo\.com|facebook\.com|twitter\.com|x\.com|stripe\.com|stripe\.network|paypal\.com|paystack\.(?:co|com)|flutterwave\.com|adyen\.com|braintreegateway\.com|checkout\.com|squareup\.com)$/i;

/** Reads the two largest embedded pages on show, such as a seat map. Their things are numbered from 41, so a number says where it is. */
async function readFrames(page: any, allowed: (host: string) => boolean): Promise<Array<{ frame: any; site: string; raw: RawPage }>> {
  if (typeof page.frames !== "function") return [];
  const main = page.mainFrame();
  const soon = <T>(work: Promise<T>): Promise<T | null> => Promise.race([work.catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 2_500))]);
  const shown = await Promise.all(
    (page.frames() as any[])
      .filter((f) => f !== main)
      .slice(0, 12)
      .map(async (frame) => {
        const url = validateBrowseUrl(frame.url());
        const site = url.ok ? url.url.hostname.toLowerCase().replace(/^www\./, "") : "";
        if (!site || SKIP_FRAME_RE.test(site) || !allowed(site)) return null;
        const box = await soon((async () => {
          const holder = await frame.frameElement();
          const b = await holder?.boundingBox();
          await holder?.dispose?.();
          return b ?? null;
        })());
        return box && box.width >= 120 && box.height >= 60 ? { frame, site, area: box.width * box.height } : null;
      })
  );
  const top = shown.filter((f) => f !== null).sort((a, b) => b.area - a.area).slice(0, 2);
  const read = await Promise.all(top.map(async ({ frame, site }, i) => ({ frame, site, raw: (await soon(frame.evaluate(observeScript(41 + i * 10, 50 + i * 10)))) as RawPage | null })));
  return read.filter((f): f is { frame: any; site: string; raw: RawPage } => f.raw !== null);
}

/** How long a browser waits for the person. It counts towards the day's free browser time, so it is short. */
export const TAKEOVER_MS = 5 * 60_000;

/** The browser left open for the person has closed. */
export class BrowserGone extends Error {}

/** Stops the person can clear by doing something in the browser themselves. A blocked site is not one. */
const PERSON_CAN = new Set(["sign_in_required", "login_failed", "login_not_allowed", "captcha_challenge", "payment_required", "code_needed", "elsewhere"]);

/** Closes a browser left open, if it still is. */
export async function closeBrowser(binding: unknown, sessionId: string): Promise<void> {
  const puppeteer = (await import("@cloudflare/puppeteer")).default as unknown as { connect(b: unknown, id: string): Promise<{ close(): Promise<void> }> };
  await puppeteer.connect(binding, sessionId).then((b) => b.close()).catch(() => {});
}

/**
 * Bounded multi-step interactive browser agent (`Observe -> Act -> Verify`) on Cloudflare Browser Rendering.
 * Reuses warm sessions via `keep_alive` + `disconnect()` when handing off, and hard-stops on CAPTCHAs or payments.
 */
export async function runInteractiveBrowserTask(
  startUrl: string,
  options: InteractiveTaskOptions
): Promise<InteractiveBrowseResult> {
  const started = Date.now();
  const check = validateBrowseUrl(startUrl);
  if (!check.ok) throw new Error(check.reason);

  const maxSteps = Math.max(1, Math.min(options.maxSteps ?? 5, 14));
  const usedSavedSession = Boolean(options.cookies && options.cookies.length > 0);
  const initialDomain = check.url.hostname.toLowerCase();
  const rawCdp = (options.cdpUrl ?? process.env.BROWSER_CDP_URL ?? "").trim();
  const validCdp = rawCdp ? validateCdpEndpoint(rawCdp) : null;
  const cdpEndpoint = validCdp?.ok ? validCdp.url : undefined;

  if (!options.browserBinding && !options.puppeteerOverride && !cdpEndpoint) {
    const single = await browseUrl(startUrl, { signal: options.signal, screenshot: false });
    return {
      status: "completed",
      url: single.url,
      domain: single.domain,
      title: single.title,
      answer: single.summary,
      steps: [{ step: 1, action: "fetch_fallback", url: single.url, title: single.title }],
      suspicions: single.suspicions,
      latencyMs: Date.now() - started,
      mode: "fetch-fallback",
    };
  }

  let browser: any = null;
  let keepWarm = false;
  let activeSessionId: string | undefined;
  const trace: BrowserStepTrace[] = [];
  const allSuspicions = new Set<string>();

  try {
    const puppeteer =
      options.puppeteerOverride ??
      ((await import("@cloudflare/puppeteer")) as any).default ??
      (await import("@cloudflare/puppeteer"));

    // Primary: Cloudflare Browser Rendering (MYBROWSER); Automatic overflow: Open-Source CDP (Steel / Lightpanda / Browserless)
    if (options.browserBinding || (options.puppeteerOverride && !cdpEndpoint)) {
      try {
        if (options.sessionId && typeof puppeteer.connect === "function") {
          try {
            browser = await puppeteer.connect(options.browserBinding, options.sessionId);
          } catch {
            if (options.resume) throw new BrowserGone("That browser has closed.");
            browser = await puppeteer.launch(options.browserBinding, { keep_alive: options.takeover ? TAKEOVER_MS : 120_000 });
          }
        } else {
          browser = await puppeteer.launch(options.browserBinding, { keep_alive: options.takeover ? TAKEOVER_MS : 120_000 });
        }
      } catch (cfErr) {
        if (cfErr instanceof BrowserGone) throw cfErr;
        if (cdpEndpoint && typeof puppeteer.connect === "function") {
          browser = await puppeteer.connect({ browserWSEndpoint: cdpEndpoint });
        } else {
          throw cfErr;
        }
      }
    } else if (cdpEndpoint && typeof puppeteer.connect === "function") {
      browser = await puppeteer.connect({ browserWSEndpoint: cdpEndpoint });
    }
    activeSessionId = typeof browser.sessionId === "function" ? browser.sessionId() : undefined;

    const left = options.resume ? ((await browser.pages()) as any[]).filter((p) => /^https:/.test(p.url())).at(-1) : null;
    if (options.resume && !left) throw new BrowserGone("That browser has closed.");
    const page = left ?? (await browser.newPage());
    if (typeof page.setViewport === "function") {
      await page.setViewport({ width: 1280, height: 720 });
    }
    if (options.cookies && options.cookies.length > 0 && typeof page.setCookie === "function") {
      await page.setCookie(
        ...options.cookies.map((c) => ({
          name: c.name,
          value: c.value,
          domain: c.domain || initialDomain,
          path: c.path || "/",
          secure: true,
        }))
      );
    }

    const onAbort = () => {
      browser?.close?.().catch(() => {});
    };
    options.signal?.addEventListener("abort", onAbort, { once: true });

    try {
      options.onDoing?.(`${left ? "Back on" : "Opening"} ${initialDomain.replace(/^www\./, "")}`);
      if (!left) await page.goto(check.url.toString(), { waitUntil: "domcontentloaded", timeout: 14_000 });

      const captureShot = async (): Promise<string | undefined> => {
        // After the person has used it, the page may show their card or a code.
        if (left || typeof page.screenshot !== "function") return undefined;
        const img = await page.screenshot({ type: "jpeg", quality: 52, encoding: "base64" }).catch(() => null);
        return typeof img === "string" && img.length > 0 && img.length < 350_000
          ? `data:image/jpeg;base64,${img}`
          : undefined;
      };

      let lastObs: PageObservation | null = null;
      let passwordsTyped = 0;
      // Signed in as someone, the browser stays on their site: a page cannot send it, or what it saw, elsewhere.
      const home = options.login ? [options.login.site] : options.resume ? options.resume.sites : usedSavedSession ? [initialDomain] : null;
      const scrub = (text: string): string => (options.login && options.login.password.length > 3 ? text.split(options.login.password).join("[password]") : text);
      const settle = async () => {
        if (typeof page.waitForNetworkIdle === "function") await page.waitForNetworkIdle({ idleTime: 400, timeout: 3_000 }).catch(() => {});
        else await new Promise((r) => setTimeout(r, 350));
      };
      // Reading while the page is changing fails; it is ready a moment later.
      const observe = async (): Promise<unknown> => {
        for (let tries = 0; ; tries++) {
          try {
            return await page.evaluate(observeScript(1, 40));
          } catch (err) {
            if (tries === 2 || options.signal?.aborted) throw err;
            await new Promise((r) => setTimeout(r, 700));
          }
        }
      };
      const work = async (): Promise<InteractiveBrowseResult> => {
      for (let step = 1; step <= maxSteps; step++) {
        if (options.signal?.aborted) throw new Error("Run aborted: killed_by_user");

        const raw = (await observe()) as RawPage;
        const frames = await readFrames(page, (host) => !home || home.some((h) => staysOn(host, h)));
        const frameText = scrub(frames.map((f) => (f.raw.bodyText ?? "").slice(0, 1200)).join(" ").trim());
        raw.elements = [...(raw.elements ?? []), ...frames.flatMap((f) => (f.raw.elements ?? []).map((el) => ({ ...el, site: f.site })))];
        raw.hasPasswordInput ||= frames.some((f) => f.raw.hasPasswordInput);
        raw.hasCodeInput ||= frames.some((f) => f.raw.hasCodeInput);
        raw.title = scrub(raw.title ?? "");
        raw.bodyText = scrub(raw.bodyText ?? "");
        raw.finalUrl = scrub(raw.finalUrl ?? "");
        raw.elements = (raw.elements ?? []).map((el) => ({ ...el, label: scrub(el.label ?? ""), ...(el.value ? { value: left ? "(filled)" : scrub(el.value) } : {}), ...(el.href ? { href: scrub(el.href) } : {}) }));
        const currentUrl = raw.finalUrl || check.url.toString();
        const currentDomain = (() => {
          try {
            return new URL(currentUrl).hostname.toLowerCase();
          } catch {
            return initialDomain;
          }
        })();
        // Every page the browser ends up on must pass the same URL rules as the first one (redirects, clicks).
        const landed = validateBrowseUrl(currentUrl);
        if (!landed.ok || (options.login && !staysOn(currentDomain, options.login.site))) {
          keepWarm = false;
          trace.push({ step, action: "handoff:blocked_navigation", url: currentDomain, title: raw.title || currentDomain });
          return {
            status: "handoff",
            url: currentUrl.slice(0, 200),
            domain: currentDomain,
            title: raw.title || currentDomain,
            handoffReason: "blocked_navigation",
            answer: `The page sent the browser to **${currentDomain}**, which I won't open for this, so I stopped.`,
            steps: trace,
            suspicions: Array.from(allSuspicions),
            latencyMs: Date.now() - started,
            mode: "headless-chromium",
            usedSavedSession,
          };
        }

        if (left && step === 1 && !options.resume!.sites.some((h) => staysOn(currentDomain, h))) {
          trace.push({ step, action: "handoff:elsewhere", url: currentDomain, title: raw.title || currentDomain });
          return {
            status: "handoff",
            url: currentUrl.slice(0, 200),
            domain: currentDomain,
            title: raw.title || currentDomain,
            handoffReason: "elsewhere",
            answer: `The browser is still on **${currentDomain}**. Finish there first, then tell me.`,
            steps: trace,
            suspicions: Array.from(allSuspicions),
            latencyMs: Date.now() - started,
            mode: "headless-chromium",
            usedSavedSession,
          };
        }

        const san = sanitiseExternalData(raw.bodyText || raw.title || currentUrl);
        const inner = sanitiseExternalData(frameText);
        for (const s of [...san.suspicions, ...inner.suspicions]) allSuspicions.add(s);

        // Button, link and field labels are page-controlled text too: clean them before the planner reads them.
        const cleanElements = (raw.elements ?? []).map((el) => {
          const lab = sanitiseExternalData(el.label || "");
          if (lab.suspicions.some((s) => s.startsWith("injection_suspected") || s === "base64_injection_suspected")) {
            allSuspicions.add("label_injection_suspected");
            return { ...el, label: "[removed suspicious label]" };
          }
          return { ...el, label: lab.clean.replace(/\s+/g, " ").trim().slice(0, 80) || el.tag };
        });

        // Each embedded page is judged by its own address and words.
        const walls = [
          detectChallengeOrPayment(currentUrl, raw.title, san.clean, cleanElements),
          ...frames.map((f) => detectChallengeOrPayment(f.raw.finalUrl, "", f.raw.bodyText ?? "", f.raw.elements ?? [])),
        ];
        const gates = { challengeDetected: walls.some((w) => w.challengeDetected), paymentGateDetected: walls.some((w) => w.paymentGateDetected) };
        const requiresAuth =
          raw.hasPasswordInput || !left && /\/(?:login|signin|sign-in|auth|sso)\b/i.test(currentUrl);

        const obs: PageObservation = {
          url: currentUrl,
          domain: currentDomain,
          title: raw.title || currentDomain,
          summary: frameText ? `${san.clean.slice(0, 700)} ${inner.clean.slice(0, 500)}`.trim() : san.clean.slice(0, 1400),
          elements: cleanElements,
          challengeDetected: gates.challengeDetected,
          paymentGateDetected: gates.paymentGateDetected,
          requiresAuth,
          suspicions: [...san.suspicions, ...inner.suspicions],
        };
        lastObs = obs;

        // Hard safety stop: CAPTCHA / anti-bot challenge or payment gate
        if (obs.challengeDetected || obs.paymentGateDetected) {
          keepWarm = Boolean(options.keepWarmOnHandoff);
          const handoffReason = obs.paymentGateDetected ? "payment_required" : "captcha_challenge";
          trace.push({ step, action: `handoff:${handoffReason}`, url: obs.url, title: obs.title });
          return {
            status: "handoff",
            url: obs.url,
            domain: obs.domain,
            title: obs.title,
            handoffReason,
            answer: obs.paymentGateDetected
              ? `I reached the payment/checkout step on **${obs.title}**. Payments are blocked by policy, so open the link below to finish checkout safely.`
              : `**${obs.title}** showed a human verification (CAPTCHA) check. Open the link below to complete it directly in your browser.`,
            screenshotDataUrl: await captureShot(),
            steps: trace,
            sessionId: activeSessionId,
            suspicions: Array.from(allSuspicions),
            latencyMs: Date.now() - started,
            mode: "headless-chromium",
            usedSavedSession,
          };
        }

        if (raw.hasCodeInput) {
          trace.push({ step, action: "handoff:code_needed", url: obs.url, title: obs.title });
          return {
            status: "handoff",
            url: obs.url,
            domain: obs.domain,
            title: obs.title,
            handoffReason: "code_needed",
            answer: `**${obs.domain}** wants the code it sent to your phone or email.`,
            steps: trace,
            suspicions: Array.from(allSuspicions),
            latencyMs: Date.now() - started,
            mode: "headless-chromium",
            usedSavedSession,
          };
        }

        if (obs.requiresAuth && !usedSavedSession && !options.login) {
          keepWarm = Boolean(options.keepWarmOnHandoff);
          trace.push({ step, action: "requires_auth", url: obs.url, title: obs.title });
          return {
            status: "requires_auth",
            url: obs.url,
            domain: obs.domain,
            title: obs.title,
            handoffReason: "sign_in_required",
            answer: `**${obs.title}** requires signing in before continuing.`,
            screenshotDataUrl: await captureShot(),
            steps: trace,
            sessionId: activeSessionId,
            suspicions: Array.from(allSuspicions),
            latencyMs: Date.now() - started,
            mode: "headless-chromium",
            usedSavedSession,
          };
        }

        options.onStep?.([...trace]);
        if (step === 1) options.onDoing?.("Reading the page");
        const action = await options.planNextAction(obs, trace);
        if (!action || action.type === "done") {
          trace.push({ step, action: "done", url: obs.url, title: obs.title });
          return {
            status: "completed",
            url: obs.url,
            domain: obs.domain,
            title: obs.title,
            answer: action?.type === "done" ? action.answer : obs.summary.slice(0, 700),
            screenshotDataUrl: await captureShot(),
            steps: trace,
            suspicions: Array.from(allSuspicions),
            latencyMs: Date.now() - started,
            mode: "headless-chromium",
            usedSavedSession,
          };
        }

        if (action.type === "handoff") {
          keepWarm = Boolean(options.keepWarmOnHandoff);
          trace.push({ step, action: `handoff:${action.reason}`, url: obs.url, title: obs.title });
          return {
            status: "handoff",
            url: obs.url,
            domain: obs.domain,
            title: obs.title,
            handoffReason: action.reason,
            answer: action.summary,
            screenshotDataUrl: await captureShot(),
            steps: trace,
            sessionId: activeSessionId,
            suspicions: Array.from(allSuspicions),
            latencyMs: Date.now() - started,
            mode: "headless-chromium",
            usedSavedSession,
          };
        }

        let typedText = action.type === "type" ? action.text : "";
        let usesLogin = false;
        if (action.type === "type" && LOGIN_PLACEHOLDER_RE.test(action.text)) {
          const target = obs.elements.find((e) => e.ref === action.ref);
          const filled = fillLoginPlaceholders(action.text, target, target?.site ?? obs.domain, options.login);
          if (filled === null) {
            keepWarm = Boolean(options.keepWarmOnHandoff);
            trace.push({ step, action: "handoff:login_not_allowed", url: obs.url, title: obs.title });
            return {
              status: "handoff",
              url: obs.url,
              domain: obs.domain,
              title: obs.title,
              handoffReason: "approval_needed",
              answer: `I won't use a saved login on **${obs.domain}** here. Open the page to sign in yourself.`,
              screenshotDataUrl: await captureShot(),
              steps: trace,
              sessionId: activeSessionId,
              suspicions: Array.from(allSuspicions),
              latencyMs: Date.now() - started,
              mode: "headless-chromium",
              usedSavedSession,
            };
          }
          typedText = filled;
          usesLogin = true;
          // One try only: more would lock them out of their account.
          if (action.text.includes("{{password}}") && ++passwordsTyped > 1) {
            keepWarm = false;
            trace.push({ step, action: "handoff:login_failed", url: obs.url, title: obs.title });
            return {
              status: "handoff",
              url: obs.url,
              domain: obs.domain,
              title: obs.title,
              handoffReason: "login_failed",
              answer: `**${obs.domain}** didn't accept the saved login, or it wants a code. I tried once and stopped, so your account isn't locked. Check the login in Settings, or sign in yourself.`,
              steps: trace,
              suspicions: Array.from(allSuspicions),
              latencyMs: Date.now() - started,
              mode: "headless-chromium",
              usedSavedSession,
            };
          }
        }

        const inside = "ref" in action ? frames.find((f) => f.raw.elements?.some((e) => e.ref === action.ref)) : undefined;
        const where = inside?.frame ?? page;
        const checkout = isCheckoutUrl(obs.url) || Boolean(inside && isCheckoutUrl(inside.raw.finalUrl));

        // Anything with a consequence needs the person's yes first. Payments are stopped below, yes or no.
        const needsApproval = ((): { what: string; kind: SiteYes } | null => {
          const el = "ref" in action ? obs.elements.find((e) => e.ref === action.ref) : undefined;
          if (!el) return null;
          if (action.type === "click") {
            const risk = isPaymentActionLabel(el.label, checkout) ? null : riskOf(el.label, el.role);
            // Pressing "Continue" or "Sign in" right after the login was typed is part of signing in.
            if (!risk || covers(options.yes, risk) || (risk === "submit" && options.allowPersonalData)) return null;
            return { what: `Pressing **"${el.label}"**`, kind: risk };
          }
          if (usesLogin || options.allowPersonalData || options.yes === "submit") return null;
          if ((action.type === "type" || action.type === "select") && isPersonalDataField(el)) return { what: `Typing into **"${el.label}"**`, kind: "submit" };
          // Enter sends a form just as its button does.
          if (action.type === "type" && action.submit && el.type !== "search" && !SEARCH_FIELD_RE.test(el.label)) return { what: `Sending what I typed into **"${el.label}"**`, kind: "submit" };
          return null;
        })();
        if (needsApproval) {
          keepWarm = Boolean(options.keepWarmOnHandoff);
          trace.push({ step, action: "handoff:approval_needed", url: obs.url, title: obs.title });
          return {
            status: "handoff",
            url: obs.url,
            domain: obs.domain,
            title: obs.title,
            handoffReason: "approval_needed",
            answer: `${needsApproval.what} on **${inside?.site ?? obs.domain}** would ${{ cancel: "cancel something", delete: "delete something", change: "change your account", submit: "share your details or send a form" }[needsApproval.kind]}. I stopped to ask you first.`,
            needs: needsApproval.kind,
            screenshotDataUrl: await captureShot(),
            steps: trace,
            sessionId: activeSessionId,
            suspicions: Array.from(allSuspicions),
            latencyMs: Date.now() - started,
            mode: "headless-chromium",
            usedSavedSession,
          };
        }

        const name = "ref" in action ? obs.elements.find((e) => e.ref === action.ref)?.label.slice(0, 40) : undefined;
        if (usesLogin) options.onDoing?.(`Signing in to ${obs.domain.replace(/^www\./, "")}`);
        else if (name && action.type === "click" && !isPaymentActionLabel(name, checkout)) options.onDoing?.(`Pressing "${name}"`);
        else if (name && action.type === "type") options.onDoing?.(`Filling in "${name}"`);
        else if (name && action.type === "select") options.onDoing?.(`Choosing "${name}"`);


        // Guard against clicking payment buttons even if planner requested it
        if (action.type === "click") {
          const targetEl = obs.elements.find((e) => e.ref === action.ref);
          if (targetEl && isPaymentActionLabel(targetEl.label, checkout)) {
            keepWarm = Boolean(options.keepWarmOnHandoff);
            trace.push({ step, action: "handoff:payment_button_blocked", url: obs.url, title: obs.title });
            return {
              status: "handoff",
              url: obs.url,
              domain: obs.domain,
              title: obs.title,
              handoffReason: "payment_required",
              answer: `Stopped before clicking **"${targetEl.label}"** on **${obs.title}** (payments are blocked by policy). Open the page to complete checkout yourself.`,
              screenshotDataUrl: await captureShot(),
              steps: trace,
              sessionId: activeSessionId,
              suspicions: Array.from(allSuspicions),
              latencyMs: Date.now() - started,
              mode: "headless-chromium",
              usedSavedSession,
            };
          }
          const clicked = await where.click(`[data-annie-ref="${action.ref}"]`).then(() => true, () => false);
          trace.push({ step, action: `click[${action.ref}]${clicked ? "" : ":failed"}`, url: obs.url, title: obs.title });
        } else if (action.type === "type") {
          const sel = `[data-annie-ref="${action.ref}"]`;
          await where.click(sel).catch(() => {});
          // Select what is there, so typing replaces it.
          if (typeof where.$eval === "function") await where.$eval(sel, (el: { select?: () => void }) => el.select?.()).catch(() => {});
          const typedOk = await where.type(sel, typedText).then(() => true, () => false);
          trace.push({ step, action: `type[${action.ref}]${typedOk ? "" : ":failed"}`, url: obs.url, title: obs.title });
          if (action.submit && page.keyboard?.press) {
            await page.keyboard.press("Enter").catch(() => {});
          }
        } else if (action.type === "select") {
          const selected =
            typeof where.select === "function"
              ? await where.select(`[data-annie-ref="${action.ref}"]`, action.value).then(() => true, () => false)
              : false;
          trace.push({ step, action: `select[${action.ref}]${selected ? "" : ":failed"}`, url: obs.url, title: obs.title });
        } else if (action.type === "goto") {
          const nextCheck = validateBrowseUrl(action.url);
          if (!nextCheck.ok || (home && !home.some((h) => staysOn(nextCheck.url.hostname, h)))) {
            trace.push({ step, action: "goto:blocked", url: obs.url, title: obs.title });
            continue;
          }
          trace.push({ step, action: `goto:${nextCheck.url.hostname}`, url: obs.url, title: obs.title });
          await page.goto(nextCheck.url.toString(), { waitUntil: "domcontentloaded", timeout: 12_000 }).catch(() => {});
        } else if (action.type === "scroll") {
          trace.push({ step, action: `scroll:${action.direction}`, url: obs.url, title: obs.title });
          const delta = action.direction === "up" ? -500 : 500;
          await page.evaluate(`window.scrollBy(0, ${delta})`).catch(() => {});
        }

        // Brief settle window for SPA state updates
        await settle();
      }

      return {
        status: "max_steps",
        url: lastObs?.url || check.url.toString(),
        domain: lastObs?.domain || initialDomain,
        title: lastObs?.title || initialDomain,
        answer: `I ran out of steps (${maxSteps}) before finishing, so this is only where I got to. ${lastObs?.summary.slice(0, 500) ?? ""}`.trim(),
        screenshotDataUrl: await captureShot(),
        steps: trace,
        suspicions: Array.from(allSuspicions),
        latencyMs: Date.now() - started,
        mode: "headless-chromium",
        usedSavedSession,
      };
      };

      const result = await work();
      const theirs = PERSON_CAN.has(result.handoffReason ?? "");
      if (!options.takeover || !activeSessionId || !(theirs || result.needs)) return result;
      let liveUrl: string | undefined;
      if (theirs) {
        try {
          const cdp = await page.createCDPSession();
          const live = (await cdp.send("Cloudflare.getLiveView", { mode: "tab", expiresInMs: TAKEOVER_MS })) as { devtoolsFrontendUrl?: string };
          liveUrl = live.devtoolsFrontendUrl;
        } catch (err) {
          console.warn("no live view", err instanceof Error ? err.message.slice(0, 160) : "");
        }
        // Without a link there is nothing for them to open, so do not leave it running.
        if (!liveUrl) {
          keepWarm = false;
          return result;
        }
      }
      keepWarm = true;
      const began = options.resume?.sites ?? [initialDomain.replace(/^www\./, "")];
      const paying = result.handoffReason === "payment_required" || result.handoffReason === "elsewhere";
      const stopped = result.domain.replace(/^www\./, "");
      return { ...result, open: { sessionId: activeSessionId, sites: paying || began.some((h) => staysOn(stopped, h)) ? began : [...began, stopped], liveUrl } };
    } finally {
      options.signal?.removeEventListener("abort", onAbort);
    }
  } finally {
    if (browser) {
      if (keepWarm && typeof browser.disconnect === "function") {
        await browser.disconnect();
      } else if (typeof browser.close === "function") {
        await browser.close().catch(() => {});
      }
    }
  }
}
