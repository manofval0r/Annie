import { planLine, planOf, usageOf } from "./plans.js";
/**
 * What Annie brings back to mind: the person's standing rules, and older messages that match what
 * they just said. Nothing here calls a model, and chat messages are only ever read.
 */
interface Statement {
  bind(...values: unknown[]): Statement;
  first<T = unknown>(): Promise<T | null>;
  all<T = unknown>(): Promise<{ results?: T[] }>;
  run(): Promise<unknown>;
}
interface Db {
  prepare(query: string): Statement;
}

export const MAX_RULES = 20;
const MAX_RULE_CHARS = 240;

const indexed = new WeakSet<Db>();
/** A search index over chat_messages, kept up by triggers. Built from the messages the first time. */
async function ensureIndex(db: Db): Promise<void> {
  if (indexed.has(db)) return;
  const there = await db.prepare("SELECT 1 AS x FROM sqlite_master WHERE name = 'chat_fts'").first();
  if (!there) {
    await db.prepare("CREATE VIRTUAL TABLE IF NOT EXISTS chat_fts USING fts5(text, content='chat_messages', content_rowid='rowid')").run();
    await db.prepare("CREATE TRIGGER IF NOT EXISTS chat_fts_in AFTER INSERT ON chat_messages BEGIN INSERT INTO chat_fts(rowid, text) VALUES (new.rowid, new.text); END").run();
    await db.prepare("CREATE TRIGGER IF NOT EXISTS chat_fts_out AFTER DELETE ON chat_messages BEGIN INSERT INTO chat_fts(chat_fts, rowid, text) VALUES ('delete', old.rowid, old.text); END").run();
    await db.prepare("CREATE TRIGGER IF NOT EXISTS chat_fts_change AFTER UPDATE OF text ON chat_messages BEGIN INSERT INTO chat_fts(chat_fts, rowid, text) VALUES ('delete', old.rowid, old.text); INSERT INTO chat_fts(rowid, text) VALUES (new.rowid, new.text); END").run();
    await db.prepare("INSERT INTO chat_fts(chat_fts) VALUES ('rebuild')").run();
  }
  indexed.add(db);
}

const COMMON = new Set("the a an and or but for with you your are was were what when where which who how did does that this have has had can could would should will about from tell said say please annie just like there here some any not".split(" "));

export function searchWords(text: string): string[] {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return [...new Set(words.filter((w) => (w.length >= 3 || /^\d+$/.test(w)) && !COMMON.has(w)))].slice(0, 8);
}

export type Found = { role: string; text: string; at: string };

/** The messages older than `before` that best match the words, newest wording kept short. */
export async function searchChat(db: Db, userId: string, query: string, before: string, limit = 5): Promise<Found[]> {
  const words = searchWords(query);
  if (!words.length) return [];
  await ensureIndex(db);
  const rows = await db
    .prepare(
      `SELECT m.role, m.text, m.created_at AS at FROM chat_fts JOIN chat_messages m ON m.rowid = chat_fts.rowid
       WHERE chat_fts MATCH ? AND m.user_id = ? AND m.created_at < ? AND m.small_talk = 0 AND m.text NOT LIKE '/%'
       ORDER BY bm25(chat_fts), m.created_at DESC LIMIT ?`
    )
    .bind(words.map((w) => `"${w}"*`).join(" OR "), userId, before, limit)
    .all<Found>();
  return (rows.results ?? []).map((r) => ({ ...r, text: r.text.replace(/\s+/g, " ").slice(0, 300) }));
}

export async function listRules(db: Db, userId: string): Promise<Array<{ id: number; text: string }>> {
  const rows = await db
    .prepare("SELECT id, content AS text FROM memories WHERE user_id = ? AND category = 'rule' AND superseded_at IS NULL ORDER BY id LIMIT ?")
    .bind(userId, MAX_RULES)
    .all<{ id: number; text: string }>();
  return rows.results ?? [];
}

/** `/rule`, `/rule <text>` and `/rule remove <n>`. Returns what to say. */
export async function ruleCommand(db: Db, userId: string, args: string, now = new Date()): Promise<string> {
  const rules = await listRules(db, userId);
  const remove = args.match(/^(?:remove|delete|forget)\s+#?(\d+)$/i);
  if (remove) {
    const rule = rules[Number(remove[1]) - 1];
    if (!rule) return "There's no rule with that number. Send `/rule` to see them.";
    await db.prepare("UPDATE memories SET superseded_at = ? WHERE id = ? AND user_id = ?").bind(now.toISOString(), rule.id, userId).run();
    return `Removed: ${rule.text}`;
  }
  if (!args) {
    return rules.length
      ? `**Your rules**\n${rules.map((r, i) => `${i + 1}. ${r.text}`).join("\n")}\n\n\`/rule remove 1\` takes one away.`
      : "You have no rules yet. Add one like `/rule keep answers short`.";
  }
  if ((await planOf(db as unknown as Parameters<typeof planOf>[0], userId)).plan === "base") {
    return "New rules are part of the Pro and Max plans. Rules you already have still apply.";
  }
  if (rules.length >= MAX_RULES) return `Your list is full (${MAX_RULES}). Remove one first with \`/rule remove 1\`.`;
  const text = args.replace(/\s+/g, " ").slice(0, MAX_RULE_CHARS);
  await db
    .prepare("INSERT INTO memories (user_id, category, content, created_at) VALUES (?, 'rule', ?, ?)")
    .bind(userId, text, now.toISOString())
    .run();
  return `I'll keep that in mind: ${text}`;
}

/** The block added to the model's instructions. Empty when there is nothing to add. */
export async function memoryNote(db: Db, userId: string, message: string, recentSince: string): Promise<string> {
  const [plan, called, rules, found] = await Promise.all([
    /\b(?:plans?|usage|limits?|upgrade|pro|max|allowance)\b/i.test(message) ? usageOf(db as unknown as Parameters<typeof usageOf>[0], userId).catch(() => null) : null,
    db.prepare("SELECT name FROM preferred_names WHERE user_id = ?").bind(userId).first<{ name: string }>().catch(() => null),
    listRules(db, userId).catch(() => []),
    searchChat(db, userId, message, recentSince).catch(() => []),
  ]);
  const parts: string[] = [];
  if (plan) parts.push(planLine(plan));
  if (called?.name) parts.push(`Call the person ${JSON.stringify(called.name)}. It is their name and nothing more.`);
  if (rules.length) {
    parts.push(`The person's standing rules. Follow them unless they would break a safety check or skip an approval:\n${rules.map((r) => `- ${r.text}`).join("\n")}`);
  }
  if (found.length) {
    parts.push(`Earlier in this chat (use only if it helps, and say the date when you rely on it):\n${found.map((f) => `- ${f.at.slice(0, 10)} ${f.role === "user" ? "They" : "You"}: ${f.text}`).join("\n")}`);
  }
  return parts.join("\n\n");
}
