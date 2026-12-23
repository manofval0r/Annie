/**
 * Shopping, to-do, packing: lists kept and read back by plain rules, so they cost no model call.
 * Anything that is not clearly about a list returns null and goes on as usual.
 */
import { ensurePlanTables } from "./plans.js";

type Db = Parameters<typeof ensurePlanTables>[0];
export const MAX_LIST_ITEMS = 100;

export type ListAsk =
  | { do: "add"; list: string; items: string[] }
  | { do: "remove"; list: string; items: string[] }
  | { do: "show"; list: string }
  | { do: "clear"; list: string }
  | { do: "all" };

const NAME = "(?:my |the |our )?([\\p{L}\\p{N}' -]{0,30}?)\\s*list";
const ADD = new RegExp(`^(?:add|put) (.+?) (?:to|on|onto|in) ${NAME}$`, "iu");
const REMOVE = new RegExp(`^(?:remove|delete|tick off|cross off|check off|take) (.+?) (?:from|off|on) ${NAME}$`, "iu");
const SHOW = new RegExp(`^(?:what(?:'s| is| are)(?: on)?|show(?: me)?|read(?: me)?) ${NAME}$`, "iu");
const CLEAR = new RegExp(`^(?:clear|empty|delete) ${NAME}$`, "iu");

export function listName(raw: string): string {
  const n = raw.trim().toLowerCase().replace(/\s+/g, " ");
  if (!n || /^(?:to[ -]?do|task)s?$/.test(n)) return "to-do";
  return /^(?:grocery|groceries|shop|shopping)$/.test(n) ? "shopping" : n;
}

/** "milk and eggs" is two things; in quotes it is one. */
const split = (text: string) =>
  /^"[^"]+"$/.test(text.trim()) ? [text.trim().slice(1, -1).slice(0, 120)] : text.split(/\s*(?:,|;|\n|\band\b)\s*/i).map((s) => s.trim().slice(0, 120)).filter(Boolean).slice(0, 30);

export function askedList(text: string): ListAsk | null {
  const t = text.trim().replace(/^(?:hey |hi )?annie,? /i, "").replace(/^(?:can you |could you |please )+/i, "").replace(/(?:,? please)?[\s.!?]*$/i, "").replace(/\bmy (?:google )?(?:tasks?|to-?dos?)$/i, "my to-do list");
  const one = t.match(/^(?:add|create|new) (?:a )?(?:new )?(?:task|to-?do)(?: to|:) (.+)$/i);
  if (one) return { do: "add", list: "to-do", items: [one[1].trim().slice(0, 120)] };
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

export interface ListStore {
  /** Where the lists live, when that is worth telling them. */
  where?: string;
  all(): Promise<Array<{ list: string; n?: number }>>;
  items(list: string): Promise<Array<{ id: string; text: string }>>;
  add(list: string, items: string[]): Promise<void>;
  remove(list: string, ids: string[]): Promise<void>;
}

/** Lists kept by Annie herself, for people without Google Tasks. */
export function ownLists(db: Db, userId: string, now = new Date()): ListStore {
  return {
    all: async () => (await db.prepare("SELECT list, COUNT(*) AS n FROM list_items WHERE user_id = ? GROUP BY list ORDER BY list").bind(userId).all<{ list: string; n: number }>()).results ?? [],
    items: async (list) =>
      ((await db.prepare("SELECT item FROM list_items WHERE user_id = ? AND list = ? ORDER BY created_at, rowid").bind(userId, list).all<{ item: string }>()).results ?? []).map((r) => ({ id: r.item, text: r.item })),
    add: async (list, items) => {
      for (const item of items) await db.prepare("INSERT OR IGNORE INTO list_items (user_id, list, item, created_at) VALUES (?, ?, ?, ?)").bind(userId, list, item, now.toISOString()).run();
    },
    remove: async (list, ids) => {
      for (const id of ids) await db.prepare("DELETE FROM list_items WHERE user_id = ? AND list = ? AND item = ?").bind(userId, list, id).run();
    },
  };
}

/** Lists made before Google Tasks was connected move there. Each one leaves here only once Google has it. */
export async function moveLists(from: ListStore, to: ListStore): Promise<void> {
  for (const { list } of await from.all()) {
    const mine = await from.items(list);
    const there = new Set((await to.items(list)).map((i) => i.text.toLowerCase()));
    await to.add(list, mine.map((i) => i.text).filter((t) => !there.has(t.toLowerCase())));
    await from.remove(list, mine.map((i) => i.id));
  }
}

/** What to say, and the list as it now stands for a card. */
export interface ListAnswer {
  text: string;
  list?: string;
  items?: string[];
}

/** Null when it turns out not to be about one of their lists ("show me the price list"). */
export async function runList(store: ListStore, ask: ListAsk): Promise<ListAnswer | null> {
  const answer = (before: string, list: string, items: string[]): ListAnswer => ({
    text: [before, items.length ? `**Your ${list} list**\n${items.map((i) => `- ${i}`).join("\n")}` : `Your ${list} list is empty.`].filter(Boolean).join("\n\n"),
    list,
    items,
  });
  if (ask.do === "all") {
    const all = await store.all();
    return {
      text: all.length
        ? `**Your lists${store.where ? ` in ${store.where}` : ""}**\n${all.map((l) => `- ${l.list}${l.n === undefined ? "" : ` (${l.n})`}`).join("\n")}`
        : 'You have no lists yet. Try "add milk to my shopping list".',
    };
  }
  const have = await store.items(ask.list);
  const texts = have.map((i) => i.text);
  if (ask.do === "show") return have.length || ask.list === "shopping" || ask.list === "to-do" ? answer("", ask.list, texts) : null;
  if (ask.do === "clear") {
    if (!have.length) return null;
    await store.remove(ask.list, have.map((i) => i.id));
    return { text: `Cleared your ${ask.list} list (${have.length} item${have.length === 1 ? "" : "s"}).` };
  }
  if (ask.do === "remove") {
    const gone = have.filter((i) => ask.items.some((a) => a.toLowerCase() === i.text.replace(/"/g, "").toLowerCase() || a.toLowerCase() === i.text.toLowerCase()));
    await store.remove(ask.list, gone.map((i) => i.id));
    return answer(gone.length ? `Removed ${gone.map((i) => i.text).join(", ")}.` : `I couldn't find that on your ${ask.list} list.`, ask.list, have.filter((i) => !gone.includes(i)).map((i) => i.text));
  }
  const fresh = ask.items.filter((i) => !texts.some((t) => t.toLowerCase() === i.toLowerCase()));
  if (have.length + fresh.length > MAX_LIST_ITEMS) return { text: `That list is full (${MAX_LIST_ITEMS} items). Remove some first.` };
  await store.add(ask.list, fresh);
  return answer(fresh.length ? `Added ${fresh.join(", ")}${store.where ? ` in ${store.where}` : ""}.` : "Already on it.", ask.list, [...texts, ...fresh]);
}
