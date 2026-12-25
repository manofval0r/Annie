/** Sign-in for the Android app: one-time codes, short access tokens and rotating refresh tokens. */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { hmacSign } from "./session.js";

const ACCESS_PREFIX = "annie_at";
const REFRESH_PREFIX = "annie_rt";
export const ACCESS_TTL_SECONDS = 15 * 60;
const CODE_TTL_MS = 2 * 60_000;
const SESSION_TTL_MS = 60 * 24 * 3600_000;
/** How long the previous refresh token still works, for a phone that never received the new one. */
const RETRY_WINDOW_MS = 2 * 60_000;

export interface AppAuthDb {
  prepare(query: string): {
    bind(...values: unknown[]): {
      first<T>(): Promise<T | null>;
      run(): Promise<unknown>;
    };
  };
}

export interface AppGrant {
  userId: string;
  refreshToken: string;
}

const sha256 = (s: string, encoding: "hex" | "base64url") => createHash("sha256").update(s, "utf8").digest(encoding);

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a, "utf8");
  const y = Buffer.from(b, "utf8");
  return x.length === y.length && timingSafeEqual(x, y);
}

export function signAccessToken(userId: string, nowMs = Date.now(), sessionId?: string): string {
  const payload = Buffer.from(JSON.stringify({ uid: userId, exp: nowMs + ACCESS_TTL_SECONDS * 1000, sid: sessionId }), "utf8").toString("base64url");
  return `${ACCESS_PREFIX}.${payload}.${hmacSign(`${ACCESS_PREFIX}.${payload}`)}`;
}

export function verifyAccessToken(token: string, nowMs = Date.now()): string | null {
  const [prefix, payload, sig, ...rest] = token.split(".");
  if (prefix !== ACCESS_PREFIX || !payload || !sig || rest.length) return null;
  if (!safeEqual(sig, hmacSign(`${ACCESS_PREFIX}.${payload}`))) return null;
  const { uid, exp } = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { uid: string; exp: number };
  return exp > nowMs ? uid : null;
}

/** The app's token from an Authorization header, or null when the header holds some other kind. */
export function appTokenFromHeader(authorization: string | undefined): string | null {
  const token = /^Bearer\s+(\S+)\s*$/i.exec(authorization ?? "")?.[1];
  return token?.startsWith(`${ACCESS_PREFIX}.`) ? token : null;
}

/** An S256 challenge is always 43 base64url characters. */
export function isPkceChallenge(value: string | undefined): value is string {
  return /^[A-Za-z0-9_-]{43}$/.test(value ?? "");
}

export async function createLoginCode(db: AppAuthDb, userId: string, challenge: string, nowMs = Date.now()): Promise<string> {
  await db.prepare("DELETE FROM app_login_codes WHERE expires_at <= ?").bind(nowMs).run();
  const code = randomBytes(32).toString("base64url");
  await db
    .prepare("INSERT INTO app_login_codes (code_hash, user_id, challenge, expires_at) VALUES (?, ?, ?, ?)")
    .bind(sha256(code, "hex"), userId, challenge, nowMs + CODE_TTL_MS)
    .run();
  return code;
}

/** Deleting the row is what spends the code, so two callers can't both use it and a wrong guess burns it. */
export async function redeemLoginCode(db: AppAuthDb, code: string, verifier: string, nowMs = Date.now()): Promise<AppGrant | null> {
  const row = await db
    .prepare("DELETE FROM app_login_codes WHERE code_hash = ? RETURNING user_id, challenge, expires_at")
    .bind(sha256(code, "hex"))
    .first<{ user_id: string; challenge: string; expires_at: number }>();
  if (!row || row.expires_at <= nowMs || !safeEqual(sha256(verifier, "base64url"), row.challenge)) return null;

  await db.prepare("DELETE FROM app_sessions WHERE expires_at <= ?").bind(nowMs).run();
  const id = randomBytes(16).toString("hex");
  await db
    .prepare("INSERT INTO app_sessions (id, user_id, generation, created_at, rotated_at, expires_at) VALUES (?, ?, 0, ?, ?, ?)")
    .bind(id, row.user_id, nowMs, nowMs, nowMs + SESSION_TTL_MS)
    .run();
  return { userId: row.user_id, refreshToken: refreshTokenFor(id, 0) };
}

/** Derived, not stored: the same session and generation always give the same token, so a retry is harmless. */
function refreshTokenFor(sessionId: string, generation: number): string {
  const body = `${REFRESH_PREFIX}.${sessionId}.${generation}`;
  return `${body}.${hmacSign(body)}`;
}

/** The app_sessions row a refresh token belongs to. */
export function refreshSessionId(token: string): string | null {
  return parseRefreshToken(token)?.id ?? null;
}

function parseRefreshToken(token: string): { id: string; generation: number } | null {
  const [prefix, id, gen, sig, ...rest] = token.split(".");
  if (prefix !== REFRESH_PREFIX || !id || !gen || !sig || rest.length) return null;
  return safeEqual(sig, hmacSign(`${prefix}.${id}.${gen}`)) ? { id, generation: Number(gen) } : null;
}

export async function refreshAppSession(db: AppAuthDb, refreshToken: string, nowMs = Date.now()): Promise<AppGrant | null> {
  const t = parseRefreshToken(refreshToken);
  if (!t) return null;
  const next = t.generation + 1;
  const rotated = await db
    .prepare(
      `UPDATE app_sessions SET generation = ?, rotated_at = ?, expires_at = ?
       WHERE id = ? AND generation = ? AND expires_at > ? RETURNING user_id`
    )
    .bind(next, nowMs, nowMs + SESSION_TTL_MS, t.id, t.generation, nowMs)
    .first<{ user_id: string }>();
  if (rotated) return { userId: rotated.user_id, refreshToken: refreshTokenFor(t.id, next) };

  const row = await db
    .prepare("SELECT user_id, generation, rotated_at FROM app_sessions WHERE id = ?")
    .bind(t.id)
    .first<{ user_id: string; generation: number; rotated_at: number }>();
  if (row?.generation === next && nowMs - row.rotated_at <= RETRY_WINDOW_MS) {
    return { userId: row.user_id, refreshToken: refreshTokenFor(t.id, next) };
  }
  // Expired, or an old token came back: someone may have a copy, so end the session.
  await db.prepare("DELETE FROM app_sessions WHERE id = ?").bind(t.id).run();
  return null;
}

export async function revokeAppSession(db: AppAuthDb, refreshToken: string): Promise<void> {
  const t = parseRefreshToken(refreshToken);
  if (t) await db.prepare("DELETE FROM app_sessions WHERE id = ?").bind(t.id).run();
}
