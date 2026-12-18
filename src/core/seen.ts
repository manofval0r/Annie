/** Who is signed in and from where, so the Devices screen can list sessions and sign them out. */

interface Stmt {
  bind(...v: unknown[]): Stmt;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}
export interface SeenDb {
  prepare(q: string): Stmt;
}

export interface Seen {
  id: string;
  userId: string;
  channel: string;
  name: string;
  kind: string;
  place: string | null;
}

export interface SeenRow {
  id: string;
  channel: string;
  name: string;
  kind: string;
  place: string | null;
  created_at: number;
  last_active: number;
}

const DAY = 24 * 3600_000;
/** Writing the last-active time on every request is waste; this is close enough to read "just now". */
const FRESH_MS = 5 * 60_000;
const ready = new WeakSet<object>();

export async function ensureSeen(db: SeenDb): Promise<void> {
  if (ready.has(db)) return;
  await db
    .prepare(
      "CREATE TABLE IF NOT EXISTS seen_sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, channel TEXT NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL, place TEXT, push_ref TEXT, created_at INTEGER NOT NULL, last_active INTEGER NOT NULL, revoked_at INTEGER)"
    )
    .run();
  await db.prepare("CREATE INDEX IF NOT EXISTS idx_seen_sessions_user ON seen_sessions (user_id, last_active)").run();
  ready.add(db);
}

/** Notes that a session was used. Returns false when it has been signed out. */
export async function see(db: SeenDb, s: Seen, now = Date.now()): Promise<boolean> {
  await ensureSeen(db);
  const row = await db
    .prepare("SELECT revoked_at, last_active, name, place FROM seen_sessions WHERE id = ?")
    .bind(s.id)
    .first<{ revoked_at: number | null; last_active: number; name: string; place: string | null }>();
  if (row?.revoked_at) return false;
  // A token from before sessions had ids cannot be told apart once "sign out everywhere else" was used.
  if (!row && s.id.startsWith("l-")) {
    const cut = await db.prepare("SELECT 1 AS x FROM seen_sessions WHERE id = ?").bind(`cut:${s.userId}`).first();
    if (cut) return false;
  }
  if (row && now - row.last_active < FRESH_MS && row.name === s.name) return true;
  await db
    .prepare(
      `INSERT INTO seen_sessions (id, user_id, channel, name, kind, place, created_at, last_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, place = COALESCE(excluded.place, place), last_active = excluded.last_active`
    )
    .bind(s.id, s.userId, s.channel, s.name, s.kind, s.place, now, now)
    .run();
  if (!row) await db.prepare("DELETE FROM seen_sessions WHERE last_active < ?").bind(now - 90 * DAY).run();
  return true;
}

/** Sessions whose token could still be valid: a web cookie lasts 7 days, the app's refresh token 60. */
export async function liveSessions(db: SeenDb, userId: string, now = Date.now()): Promise<SeenRow[]> {
  await ensureSeen(db);
  const { results } = await db
    .prepare(
      `SELECT id, channel, name, kind, place, created_at, last_active FROM seen_sessions
       WHERE user_id = ? AND revoked_at IS NULL AND channel IN ('app', 'web') AND last_active > CASE channel WHEN 'app' THEN ? ELSE ? END
       ORDER BY last_active DESC LIMIT 30`
    )
    .bind(userId, now - 60 * DAY, now - 7 * DAY)
    .all<SeenRow>();
  return results;
}

/** Remembers which push address a session registered, so signing it out also stops its alerts. */
export async function linkPush(db: SeenDb, sessionId: string, ref: string): Promise<void> {
  await ensureSeen(db);
  await db.prepare("UPDATE seen_sessions SET push_ref = ? WHERE id = ?").bind(ref, sessionId).run();
}

/** Ends a session: its tokens stop working at once and it gets no more alerts. False if it is not this user's. */
export async function signOut(db: SeenDb, userId: string, sessionId: string, now = Date.now()): Promise<boolean> {
  await ensureSeen(db);
  const row = await db
    .prepare("SELECT push_ref FROM seen_sessions WHERE id = ? AND user_id = ? AND revoked_at IS NULL AND channel IN ('app', 'web')")
    .bind(sessionId, userId)
    .first<{ push_ref: string | null }>();
  if (!row) return false;
  await db.prepare("UPDATE seen_sessions SET revoked_at = ?, last_active = ? WHERE id = ?").bind(now, now, sessionId).run();
  await db.prepare("DELETE FROM app_sessions WHERE id = ? AND user_id = ?").bind(sessionId, userId).run().catch(() => {});
  if (row.push_ref) {
    await db.prepare("DELETE FROM device_tokens WHERE user_id = ? AND token = ?").bind(userId, row.push_ref).run().catch(() => {});
    await db.prepare("DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?").bind(userId, row.push_ref).run().catch(() => {});
  }
  return true;
}

export async function signOutOthers(db: SeenDb, userId: string, keepId: string, now = Date.now()): Promise<number> {
  await ensureSeen(db);
  const { results } = await db
    .prepare("SELECT id FROM seen_sessions WHERE user_id = ? AND id != ? AND revoked_at IS NULL AND channel IN ('app', 'web')")
    .bind(userId, keepId)
    .all<{ id: string }>();
  for (const r of results) await signOut(db, userId, r.id, now);
  // Phones that have not been seen since this was added, and old cookies.
  await db.prepare("DELETE FROM app_sessions WHERE user_id = ? AND id != ?").bind(userId, keepId).run().catch(() => {});
  await db
    .prepare("INSERT OR REPLACE INTO seen_sessions (id, user_id, channel, name, kind, created_at, last_active, revoked_at) VALUES (?, ?, 'cut', '', '', ?, ?, ?)")
    .bind(`cut:${userId}`, userId, now, now, now)
    .run();
  return results.length;
}

/** "Chrome on Windows" from a browser's user agent. */
export function browserName(userAgent: string): string {
  const ua = userAgent || "";
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "";
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  return browser && os ? `${browser} on ${os}` : browser || os || "Web browser";
}

/** City and country only, from Cloudflare. Never an address or coordinates. */
export function placeOf(cf: { city?: string; country?: string } | undefined): string | null {
  if (!cf?.country || cf.country === "XX" || cf.country === "T1") return null;
  let country = cf.country;
  try {
    country = new Intl.DisplayNames(["en"], { type: "region" }).of(cf.country) ?? cf.country;
  } catch {
    // keep the code
  }
  return cf.city ? `${cf.city}, ${country}` : country;
}
