import { randomBytes } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { sanitiseExternalData } from "./sanitise.js";
import { extractMemoryTopicKey } from "./semantic-memory.js";

export interface MemoryItem {
  id: number;
  category: string;
  content: string;
  createdAt: string;
}

export function rememberNote(
  db: DatabaseSync,
  userId: string,
  rawContent: string,
  category = "note"
): { saved: boolean; id?: number; content?: string; reason?: string } {
  const { clean } = sanitiseExternalData(rawContent);
  const content = clean.trim().slice(0, 1000);
  if (!content) {
    return { saved: false, reason: "Nothing safe to save after sanitisation" };
  }
  const safeCat = category.replace(/[^a-z0-9_-]/gi, "").slice(0, 32) || "note";
  const nowIso = new Date().toISOString();
  const topicKey = extractMemoryTopicKey(content);
  if (topicKey) {
    try {
      db.prepare(
        "UPDATE memories SET superseded_at = ? WHERE user_id = ? AND topic_key = ? AND superseded_at IS NULL"
      ).run(nowIso, userId, topicKey);
    } catch {
      // ignore if older SQLite DB lacks bi-temporal columns
    }
  }
  const info = db
    .prepare("INSERT INTO memories (user_id, category, content, topic_key, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(userId, safeCat, content, topicKey, nowIso);
  return { saved: true, id: Number(info.lastInsertRowid), content };
}

export function recallMemories(
  db: DatabaseSync,
  userId: string,
  rawQuery: string,
  limit = 5
): MemoryItem[] {
  const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.min(20, Math.floor(limit))) : 5;
  const tokens = rawQuery
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w))
    .slice(0, 8);

  if (tokens.length === 0) {
    return db
      .prepare(
        `SELECT id, category, content, created_at as createdAt
         FROM memories WHERE user_id = ? AND superseded_at IS NULL ORDER BY id DESC LIMIT ?`
      )
      .all(userId, safeLimit) as unknown as MemoryItem[];
  }

  const ftsQuery = tokens.map((t) => `"${t}"*`).join(" OR ");
  try {
    return db
      .prepare(
        `SELECT m.id, m.category, m.content, m.created_at as createdAt
         FROM memories_fts
         JOIN memories m ON memories_fts.rowid = m.id
         WHERE memories_fts MATCH ? AND m.user_id = ? AND m.superseded_at IS NULL
         ORDER BY bm25(memories_fts)
         LIMIT ?`
      )
      .all(ftsQuery, userId, safeLimit) as unknown as MemoryItem[];
  } catch {
    return [];
  }
}

const STOP_WORDS = new Set([
  "what", "whats", "was", "were", "where", "when", "who", "how",
  "the", "my", "me", "you", "your", "do", "did", "does", "can",
  "is", "are", "for", "about", "remember", "recall", "find", "note",
]);

export function getOrCreateCalendarToken(db: DatabaseSync, userId: string): string {
  const existing = db
    .prepare("SELECT token FROM calendar_tokens WHERE user_id = ?")
    .get(userId) as { token: string } | undefined;
  if (existing) return existing.token;

  const token = randomBytes(16).toString("hex");
  db.prepare(
    "INSERT OR IGNORE INTO calendar_tokens (token, user_id, created_at) VALUES (?, ?, ?)"
  ).run(token, userId, new Date().toISOString());

  const row = db
    .prepare("SELECT token FROM calendar_tokens WHERE user_id = ?")
    .get(userId) as { token: string };
  return row.token;
}

function escapeIcsText(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/\r\n|\r|\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

function fmtIcsUtc(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
}

export function buildCalendarFeed(db: DatabaseSync, token: string): string | null {
  const owner = db
    .prepare("SELECT user_id FROM calendar_tokens WHERE token = ?")
    .get(token) as { user_id: string } | undefined;
  if (!owner) return null;

  const reminders = db
    .prepare(
      `SELECT id, title, location_label as locationLabel, event_at as eventAt
       FROM reminders WHERE user_id = ? ORDER BY event_at ASC LIMIT 50`
    )
    .all(owner.user_id) as Array<{
    id: string;
    title: string;
    locationLabel: string | null;
    eventAt: string;
  }>;

  const nowStamp = fmtIcsUtc(new Date().toISOString());
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Annie Agentware 2026//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Annie Reminders",
  ];

  for (const r of reminders) {
    const startMs = Date.parse(r.eventAt);
    if (!Number.isFinite(startMs)) continue;
    const endIso = new Date(startMs + 60 * 60 * 1000).toISOString();
    lines.push(
      "BEGIN:VEVENT",
      `UID:${r.id}@annie.local`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART:${fmtIcsUtc(r.eventAt)}`,
      `DTEND:${fmtIcsUtc(endIso)}`,
      `SUMMARY:${escapeIcsText(r.title)}`
    );
    if (r.locationLabel) {
      lines.push(`LOCATION:${escapeIcsText(r.locationLabel)}`);
    }
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}
