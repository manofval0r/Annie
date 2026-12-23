/**
 * Shopping, to-do, packing: lists kept and read back by plain rules, so they cost no model call.
 * Anything that is not clearly about a list returns null and goes on as usual.
 */
import { ensurePlanTables } from "./plans.js";

type Db = Parameters<typeof ensurePlanTables>[0];
export const MAX_LIST_ITEMS = 200;

export type ListAsk =
  | { do: "add"; list: string; items: string[] }
  | { do: "remove"; list: string; items: string[] }
  | { do: "show"; list: string }
  | { do: "clear"; list: string }
  | { do: "all" };

const NAME = "(?:my |the |our )?([\\p{L}\\p{N}' -]{0,30}?)\\s*list";
const ADD = new RegExp(`^(?:add|put) (.+?) (?:to|on|onto|in) ${NAME}$`, "iu");
const REMOVE = new RegExp(`^(?:remove|delete|tick off|cross off|check off|take) (.+?) (?:from|off|on) ${NAME}$`, "iu");
const SHOW = new RegExp(`^(?:what(?:'s| is)(?: on)?|show(?: me)?|read(?: me)?) ${NAME}$`, "iu");
const CLEAR = new RegExp(`^(?:clear|empty|delete) ${NAME}$`, "iu");

function listName(raw: string): string {
  const n = raw.trim().toLowerCase().replace(/\s+/g, " ");
  if (!n || /^(?:to[ -]?do|task)s?$/.test(n)) return "to-do";
  return /^(?:grocery|groceries|shop|shopping)$/.test(n) ? "shopping" : n;
}

const split = (text: string) =>
  text.split(/\s*(?:,|;|\n|\band\b)\s*/i).map((s) => s.trim().slice(0, 120)).filter(Boolean).slice(0, 30);

export function askedList(text: string): ListAsk | null {
  const t = text.trim().replace(/^(?:hey |hi )?annie,? /i, "").replace(/^(?:can you |could you |please )+/i, "").replace(/(?:,? please)?[\s.!?]*$/i, "");
  if (/^(?:show (?:me )?|what are )?(?:all )?my lists$/i.test(t)) return { do: "all" };
  let m = t.match(ADD);
  if (m) return { do: "add", list: listName(m[2]), items: split(m[1]) };
  m = t.match(REMOVE);
  if (m) return { do: "remove", list: listName(m[2]), items: split(m[1]) };
  m = t.match(SHOW);
  if (m) return { do: "show", list: listName(m[1]) };
  m = t.match(CLEAR);
  return m ? { do: "clear", list: listName(m[1]) } : null;
}

/** What to say, or null when it turns out not to be about one of their lists ("show me the price list"). */
export async function runList(db: Db, userId: string, ask: ListAsk, now = new Date()): Promise<string | null> {
  await ensurePlanTables(db);
  const rows = async (list: string) =>
    (await db.prepare("SELECT item FROM list_items WHERE user_id = ? AND list = ? ORDER BY created_at, rowid").bind(userId, list).all<{ item: string }>()).results?.map((r) => r.item) ?? [];
  const shown = (list: string, items: string[]) => (items.length ? `**Your ${list} list**\n${items.map((i) => `- ${i}`).join("\n")}` : `Your ${list} list is empty.`);

  if (ask.do === "all") {
    const all = (await db.prepare("SELECT list, COUNT(*) AS n FROM list_items WHERE user_id = ? GROUP BY list ORDER BY list").bind(userId).all<{ list: string; n: number }>()).results ?? [];
    return all.length ? `**Your lists**\n${all.map((l) => `- ${l.list} (${l.n})`).join("\n")}` : 'You have no lists yet. Try "add milk to my shopping list".';
  }

  const items = await rows(ask.list);
  if (ask.do === "show") return items.length || ask.list === "shopping" || ask.list === "to-do" ? shown(ask.list, items) : null;
  if (ask.do === "clear") {
    if (!items.length) return null;
    await db.prepare("DELETE FROM list_items WHERE user_id = ? AND list = ?").bind(userId, ask.list).run();
    return `Cleared your ${ask.list} list (${items.length} item${items.length === 1 ? "" : "s"}).`;
  }
  if (ask.do === "remove") {
    const found = items.filter((i) => ask.items.some((a) => a.toLowerCase() === i.toLowerCase()));
    for (const item of found) await db.prepare("DELETE FROM list_items WHERE user_id = ? AND list = ? AND item = ?").bind(userId, ask.list, item).run();
    const left = shown(ask.list, items.filter((i) => !found.includes(i)));
    return found.length ? `Removed ${found.join(", ")}.\n\n${left}` : `I couldn't find that on your ${ask.list} list.\n\n${left}`;
  }
  const total = (await db.prepare("SELECT COUNT(*) AS n FROM list_items WHERE user_id = ?").bind(userId).first<{ n: number }>())?.n ?? 0;
  if (Number(total) + ask.items.length > MAX_LIST_ITEMS) return `Your lists are full (${MAX_LIST_ITEMS} items). Remove some first.`;
  for (const item of ask.items) {
    await db.prepare("INSERT OR IGNORE INTO list_items (user_id, list, item, created_at) VALUES (?, ?, ?, ?)").bind(userId, ask.list, item, now.toISOString()).run();
  }
  return `Added ${ask.items.join(", ")}.\n\n${shown(ask.list, await rows(ask.list))}`;
}
