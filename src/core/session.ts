import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const COOKIE_NAME = "annie_session";
const SESSION_TTL_MS = 7 * 24 * 3600_000; // 7 days

let ephemeralSessionSecret: string | null = null;

function getSessionSecret(): string {
  const configured = (process.env.ENCRYPTION_KEY || "").trim();
  if (configured.length >= 32) return configured;
  return (ephemeralSessionSecret ??= randomBytes(32).toString("hex"));
}

/** Signs with the session key. Other token kinds must prefix `data` so one can never pass as another. */
export function hmacSign(data: string): string {
  return createHmac("sha256", getSessionSecret()).update(data, "utf8").digest("base64url");
}

export function signSessionToken(userId: string, nowMs = Date.now()): string {
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, exp: nowMs + SESSION_TTL_MS, sid: `w-${randomBytes(12).toString("hex")}` }),
    "utf8"
  ).toString("base64url");
  return `${payload}.${hmacSign(payload)}`;
}

export function verifySessionToken(token: string, nowMs = Date.now()): string | null {
  const dot = token.indexOf(".");
  if (dot <= 0) return null;
  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = hmacSign(payload);
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      uid?: unknown;
      exp?: unknown;
    };
    if (typeof parsed.uid !== "string" || !parsed.uid || typeof parsed.exp !== "number") return null;
    if (parsed.exp <= nowMs) return null;
    return parsed.uid;
  } catch {
    return null;
  }
}

/**
 * The session behind a token already verified. One made before tokens carried an id gets a stable
 * "l-" id from the token itself, so it can still be listed and signed out.
 */
export function sessionIdOf(token: string): string {
  const parts = token.split(".");
  try {
    const { sid } = JSON.parse(Buffer.from(parts[parts.length - 2] ?? "", "base64url").toString("utf8")) as { sid?: unknown };
    if (typeof sid === "string" && sid) return sid;
  } catch {
    // no id in it
  }
  return `l-${createHash("sha256").update(token, "utf8").digest("hex").slice(0, 24)}`;
}

/** The session cookie's token, or null. */
export function sessionCookie(cookieHeader: string | undefined): string | null {
  return new RegExp(`(?:^|;)\\s*${COOKIE_NAME}=([^;]*)`).exec(cookieHeader ?? "")?.[1]?.trim() || null;
}

export function getSessionUserId(cookieHeader: string | undefined, nowMs = Date.now()): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const name = part.slice(0, eq).trim();
    if (name !== COOKIE_NAME) continue;
    const val = part.slice(eq + 1).trim();
    return verifySessionToken(val, nowMs);
  }
  return null;
}

/** Operator-only actions. A session is not enough: anyone can get a guest one. */
export function hasOperatorSecret(authorization: string | undefined): boolean {
  const secret = Buffer.from((process.env.TELEGRAM_WEBHOOK_SECRET || "").trim());
  const given = Buffer.from((authorization || "").replace(/^Bearer\s+/i, "").trim());
  return secret.length > 0 && given.length === secret.length && timingSafeEqual(given, secret);
}

export function buildSetSessionCookie(userId: string, isHttps: boolean): string {
  const token = signSessionToken(userId);
  const secure = isHttps ? "; Secure" : "";
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}${secure}`;
}

export function buildClearSessionCookie(isHttps: boolean): string {
  const secure = isHttps ? "; Secure" : "";
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

export function createGuestUserId(): string {
  return `guest-${randomBytes(8).toString("hex")}`;
}
