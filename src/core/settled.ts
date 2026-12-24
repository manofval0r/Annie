/**
 * What a conversation is about and what has been settled in it, kept for a day so a short follow-up or a correction
 * lands. The agent gives it along with its answer, so it costs no extra call.
 */
import { ensurePlanTables } from "./plans.js";

type Db = Parameters<typeof ensurePlanTables>[0];
export interface Settled {
  topic: string;
  facts: string[];
}
const KEEP_MS = 24 * 3600_000;
const words = (t: string) => new Set(t.toLowerCase().match(/[\p{L}\d]{3,}/gu) ?? []);

/** Only facts whose words were really said: a note nobody made would steer every later answer. */
export function keepFacts(raw: unknown, said: string): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = words(said);
  return raw
    .filter((f): f is string => typeof f === "string" && f.trim().length > 3)
    .map((f) => f.replace(/\s+/g, " ").trim().slice(0, 140))
    .filter((f) => {
      const w = [...words(f)];
      // Every number, and nearly all the words.
      return (f.match(/\d+/g) ?? []).every((n) => said.includes(n)) && w.filter((x) => seen.has(x)).length >= w.length * 0.6;
    })
    .slice(0, 5);
}

export async function settled(db: Db, userId: string, now: Date): Promise<Settled | null> {
  await ensurePlanTables(db);
  const row = await db.prepare("SELECT topic, facts, at FROM settled WHERE user_id = ?").bind(userId).first<{ topic: string; facts: string; at: string }>();
  return row && now.getTime() - Date.parse(row.at) < KEEP_MS ? { topic: row.topic, facts: JSON.parse(row.facts) as string[] } : null;
}

export async function saveSettled(db: Db, userId: string, s: Settled, now: Date): Promise<void> {
  await ensurePlanTables(db);
  await db
    .prepare("INSERT INTO settled (user_id, topic, facts, at) VALUES (?, ?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET topic = excluded.topic, facts = excluded.facts, at = excluded.at")
    .bind(userId, s.topic, JSON.stringify(s.facts), now.toISOString())
    .run();
}

export const settledLine = (s: Settled | null) => (s ? `Talking about: ${s.topic}.${s.facts.length ? ` Settled so far (what they say now comes first): ${s.facts.join("; ")}.` : ""}` : "");
