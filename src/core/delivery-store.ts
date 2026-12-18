/** Remembers the delivery tags of things that fire later, and holds what waits for the morning brief. */
import type { SendTo, Tags } from "./tags.js";

interface Stmt {
  bind(...v: unknown[]): Stmt;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta?: { changes?: number } }>;
}
export interface TagDb {
  prepare(q: string): Stmt;
}

export type Delivery = Pick<Tags, "when" | "send" | "repeat"> & { place: string | null };

export interface Held {
  id: string;
  user_id: string;
  title: string;
  body: string;
  url: string | null;
  channels: string[];
}

export async function ensureTagTables(db: TagDb): Promise<void> {
  await db
    .prepare("CREATE TABLE IF NOT EXISTS delivery_tags (ref_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, when_tag TEXT, send_json TEXT NOT NULL DEFAULT '[]', repeat_tag TEXT, place TEXT)")
    .run();
  await db
    .prepare("CREATE TABLE IF NOT EXISTS quiet_digest_queue (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, url TEXT, channels_json TEXT NOT NULL DEFAULT '[\"push\"]', deliver_after TEXT NOT NULL, created_at TEXT NOT NULL)")
    .run();
}

/** Messages tagged #ask, kept until the person says yes. */
async function ensureAsks(db: TagDb): Promise<void> {
  await db.prepare("CREATE TABLE IF NOT EXISTS pending_asks (approval_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, text TEXT NOT NULL, created_at TEXT NOT NULL)").run();
}

export async function saveAsk(db: TagDb, approvalId: string, userId: string, text: string, now: Date): Promise<void> {
  await ensureAsks(db);
  await db.prepare("INSERT INTO pending_asks (approval_id, user_id, text, created_at) VALUES (?, ?, ?, ?)").bind(approvalId, userId, text, now.toISOString()).run();
}

export async function peekAsk(db: TagDb, approvalId: string, userId: string): Promise<string | null> {
  await ensureAsks(db);
  const row = await db.prepare("SELECT text FROM pending_asks WHERE approval_id = ? AND user_id = ?").bind(approvalId, userId).first<{ text: string }>();
  return row?.text ?? null;
}

/** Takes the held message out, so it can only be run once. */
export async function takeAsk(db: TagDb, approvalId: string, userId: string): Promise<string | null> {
  await ensureAsks(db);
  const row = await db.prepare("SELECT text FROM pending_asks WHERE approval_id = ? AND user_id = ?").bind(approvalId, userId).first<{ text: string }>();
  await db.prepare("DELETE FROM pending_asks WHERE approval_id = ? AND user_id = ?").bind(approvalId, userId).run();
  return row?.text ?? null;
}

export async function saveDelivery(db: TagDb, refId: string, userId: string, tags: Delivery): Promise<void> {
  await ensureTagTables(db);
  await db
    .prepare("INSERT OR REPLACE INTO delivery_tags (ref_id, user_id, when_tag, send_json, repeat_tag, place) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(refId, userId, tags.when, JSON.stringify(tags.send), tags.repeat, tags.place)
    .run();
}

export async function loadDelivery(db: TagDb, refId: string): Promise<Delivery> {
  const row = await db
    .prepare("SELECT when_tag, send_json, repeat_tag, place FROM delivery_tags WHERE ref_id = ?")
    .bind(refId)
    .first<{ when_tag: string | null; send_json: string; repeat_tag: string | null; place: string | null }>()
    .catch(() => null);
  let send: SendTo[] = [];
  try {
    send = JSON.parse(row?.send_json || "[]") as SendTo[];
  } catch {
    // a damaged row means "no preference"
  }
  const r = row?.repeat_tag;
  return {
    when: row?.when_tag === "now" || row?.when_tag === "later" ? row.when_tag : null,
    send,
    repeat: r === "daily" || r === "weekdays" || r === "weekly" ? r : null,
    place: row?.place ?? null,
  };
}

export async function holdForBrief(
  db: TagDb,
  item: { id: string; userId: string; title: string; body: string; url?: string; channels: ReadonlyArray<string> },
  deliverAfter: string,
  now: Date
): Promise<void> {
  await ensureTagTables(db);
  await db
    .prepare("INSERT OR REPLACE INTO quiet_digest_queue (id, user_id, title, body, url, channels_json, deliver_after, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(item.id, item.userId, item.title, item.body, item.url ?? null, JSON.stringify(item.channels), deliverAfter, now.toISOString())
    .run();
}

/**
 * Takes what is due out of the queue, grouped by person. Each row is deleted as it is taken, so two
 * heartbeats running at once never send the same thing twice.
 */
export async function takeDueHeld(db: TagDb, now: Date, onlyUserId: string | null): Promise<Map<string, Held[]>> {
  const out = new Map<string, Held[]>();
  const due = await db
    .prepare("SELECT id, user_id, title, body, url, channels_json FROM quiet_digest_queue WHERE deliver_after <= ?1 AND (?2 IS NULL OR user_id = ?2) ORDER BY created_at LIMIT 100")
    .bind(now.toISOString(), onlyUserId)
    .all<{ id: string; user_id: string; title: string; body: string; url: string | null; channels_json: string }>()
    .catch(() => ({ results: [] as never[] }));
  for (const r of due.results) {
    const gone = await db.prepare("DELETE FROM quiet_digest_queue WHERE id = ?").bind(r.id).run();
    if (!gone.meta?.changes) continue;
    let channels: string[] = [];
    try {
      channels = JSON.parse(r.channels_json) as string[];
    } catch {
      channels = ["push"];
    }
    const list = out.get(r.user_id) ?? [];
    list.push({ id: r.id, user_id: r.user_id, title: r.title, body: r.body, url: r.url, channels });
    out.set(r.user_id, list);
  }
  return out;
}
