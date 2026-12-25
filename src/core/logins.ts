import { decryptSecret, encryptSecret } from "./crypto.js";
import { ensurePlanTables } from "./plans.js";

type Db = Parameters<typeof ensurePlanTables>[0];

export const MAX_LOGINS = 20;

export interface SavedLogin {
  site: string;
  username: string;
  password: string;
}

/** "https://www.Netflix.com/login" or "netflix.com" -> "netflix.com". Null when it is not a plain host name. */
export function normalizeSite(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let host = raw.trim().toLowerCase();
  if (!host) return null;
  if (/^[a-z][a-z0-9+.-]*:\/\//.test(host)) {
    try {
      host = new URL(host).hostname;
    } catch {
      return null;
    }
  }
  host = host.replace(/^www\./, "").replace(/\.$/, "");
  return /^(?=.{3,120}$)([a-z0-9-]+\.)+[a-z]{2,}$/.test(host) ? host : null;
}

/** A login for example.com may be used on example.com and its sub-domains, never anywhere else. */
export function siteMatches(pageHost: string, site: string): boolean {
  const host = pageHost.toLowerCase().replace(/^www\./, "");
  return host === site || host.endsWith(`.${site}`);
}

export async function listLogins(db: Db, userId: string): Promise<Array<{ site: string; username: string; savedAt: string }>> {
  await ensurePlanTables(db);
  const rows = await db.prepare("SELECT site, username_enc, created_at FROM saved_logins WHERE user_id = ? ORDER BY site").bind(userId).all<{ site: string; username_enc: string; created_at: string }>();
  return (rows.results ?? []).map((r) => ({ site: r.site, username: safeDecrypt(r.username_enc), savedAt: r.created_at }));
}

function safeDecrypt(blob: string): string {
  try {
    return decryptSecret(blob);
  } catch {
    return "";
  }
}

/** One login per site: saving again replaces it. */
export async function saveLogin(db: Db, userId: string, input: { site?: unknown; username?: unknown; password?: unknown }): Promise<{ ok: true; site: string } | { ok: false; error: string }> {
  const site = normalizeSite(input.site);
  if (!site) return { ok: false, error: "Give the website, like netflix.com" };
  const username = typeof input.username === "string" ? input.username.trim() : "";
  const password = typeof input.password === "string" ? input.password : "";
  if (!username || !password) return { ok: false, error: "Both the username and the password are needed" };
  if (username.length > 200 || password.length > 200) return { ok: false, error: "That is too long for a login" };
  await ensurePlanTables(db);
  const have = await db.prepare("SELECT COUNT(*) AS n, SUM(site = ?) AS same FROM saved_logins WHERE user_id = ?").bind(site, userId).first<{ n: number; same: number | null }>();
  if (Number(have?.n ?? 0) >= MAX_LOGINS && !Number(have?.same ?? 0)) return { ok: false, error: `You can keep ${MAX_LOGINS} logins. Delete one first.` };
  await db
    .prepare("INSERT INTO saved_logins (user_id, site, username_enc, password_enc, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (user_id, site) DO UPDATE SET username_enc = excluded.username_enc, password_enc = excluded.password_enc, created_at = excluded.created_at")
    .bind(userId, site, encryptSecret(username), encryptSecret(password), new Date().toISOString())
    .run();
  return { ok: true, site };
}

export async function deleteLogin(db: Db, userId: string, site: unknown): Promise<boolean> {
  const s = normalizeSite(site);
  if (!s) return false;
  await ensurePlanTables(db);
  const r = await db.prepare("DELETE FROM saved_logins WHERE user_id = ? AND site = ?").bind(userId, s).run();
  return Number((r as { meta?: { changes?: number } }).meta?.changes ?? 0) > 0;
}

/** For the browser only. The password is never returned by any route and never reaches the model. */
export async function loginForSite(db: Db, userId: string, pageHost: string): Promise<SavedLogin | null> {
  await ensurePlanTables(db);
  const rows = await db.prepare("SELECT site, username_enc, password_enc FROM saved_logins WHERE user_id = ?").bind(userId).all<{ site: string; username_enc: string; password_enc: string }>();
  const row = (rows.results ?? []).filter((r) => siteMatches(pageHost, r.site)).sort((a, b) => b.site.length - a.site.length)[0];
  if (!row) return null;
  try {
    return { site: row.site, username: decryptSecret(row.username_enc), password: decryptSecret(row.password_enc) };
  } catch {
    return null;
  }
}
