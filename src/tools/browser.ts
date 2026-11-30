import { createHash } from "node:crypto";
import { isPrivateHost } from "../core/policy.js";
import { sanitiseExternalData } from "../core/sanitise.js";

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

function hashText(input: string): string {
  return createHash("sha256").update(input.slice(0, 8000)).digest("hex").slice(0, 16);
}

export async function browseUrl(
  rawUrl: string,
  options: {
    browserBinding?: unknown;
    signal?: AbortSignal;
    screenshot?: boolean;
    cookies?: BrowserCookieInput[];
    wantsAuthContext?: boolean;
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
          return { title, finalUrl, bodyText, hasPasswordInput, hasSignInButton, links };
        })()`)) as {
          title: string;
          finalUrl: string;
          bodyText: string;
          hasPasswordInput: boolean;
          hasSignInButton: boolean;
          links: Array<{ text: string; href: string }>;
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

        return {
          url: targetUrl,
          domain,
          title: extracted.title || domain,
          summary: san.clean.slice(0, 900),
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
  const res = await fetch(targetUrl, {
    headers: { "User-Agent": "AnnieLifeAdmin/1.0 (+https://anny-bre.pages.dev)" },
    signal: options.signal ?? AbortSignal.timeout(10_000),
    redirect: "manual",
  });
  if (res.status >= 300 && res.status < 400) {
    const loc = res.headers.get("location");
    throw new Error(`Blocked redirect (${res.status}) to ${loc ?? "unknown"} for SSRF safety`);
  }
  if (!res.ok) {
    throw new Error(`Website returned HTTP ${res.status}`);
  }
  const rawBody = (await res.text()).slice(0, 120_000);
  const parsed = stripHtmlToText(rawBody);
  const san = sanitiseExternalData(parsed.text || parsed.title || targetUrl);

  return {
    url: targetUrl,
    domain,
    title: parsed.title || domain,
    summary: san.clean.slice(0, 900),
    links: parsed.links,
    mode: "fetch-fallback",
    contentHash: hashText(san.clean),
    suspicions: san.suspicions,
    latencyMs: Date.now() - started,
  };
}
