/**
 * What Annie last put in front of the person: the actual emails, pages and events, with what is needed to open
 * them again. "The Rive email", "that one" and "the second one" point at these, so they are looked up here first
 * and never searched for.
 */
import { ensurePlanTables } from "./plans.js";

type Db = Parameters<typeof ensurePlanTables>[0];

export interface Shown {
  kind: "email" | "page" | "event";
  title: string;
  /** Gmail's id, for an email. */
  id?: string;
  url?: string;
  from?: string;
  when?: string;
  text?: string;
}

const KEEP_LISTS = 3;
const KEEP_MS = 24 * 3600_000;

/** Newest list first. */
export async function onScreen(db: Db, userId: string, now: Date): Promise<Shown[][]> {
  await ensurePlanTables(db);
  const row = await db.prepare("SELECT lists, at FROM on_screen WHERE user_id = ?").bind(userId).first<{ lists: string; at: string }>();
  if (!row || now.getTime() - Date.parse(row.at) > KEEP_MS) return [];
  try {
    return JSON.parse(row.lists) as Shown[][];
  } catch {
    return [];
  }
}

export async function putOnScreen(db: Db, userId: string, items: Shown[], now: Date): Promise<void> {
  if (!items.length) return;
  const list = items.slice(0, 8).map((i) => ({ ...i, title: i.title.slice(0, 120), ...(i.text ? { text: i.text.slice(0, 200) } : {}) }));
  // Opening one email of a list keeps the list: "the second one" still means the second of it.
  const older = (await onScreen(db, userId, now)).filter((l) => JSON.stringify(l.map((i) => i.id ?? i.url ?? i.title)) !== JSON.stringify(list.map((i) => i.id ?? i.url ?? i.title)));
  await db
    .prepare("INSERT INTO on_screen (user_id, lists, at) VALUES (?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET lists = excluded.lists, at = excluded.at")
    .bind(userId, JSON.stringify([list, ...older].slice(0, KEEP_LISTS)), now.toISOString())
    .run();
}

/** The lists as the model sees them, each item with a name it can open: "E1", "P2". */
export function describeShown(lists: Shown[][]): { text: string; refs: Map<string, Shown> } {
  const refs = new Map<string, Shown>();
  const seen = new Set<string>();
  const lines: string[] = [];
  const letter = { email: "E", page: "P", event: "C" } as const;
  const count = { email: 0, page: 0, event: 0 };
  for (const item of lists.flat()) {
    const key = item.id ?? item.url ?? item.title;
    if (seen.has(key) || refs.size >= 14) continue;
    seen.add(key);
    const ref = `${letter[item.kind]}${++count[item.kind]}`;
    refs.set(ref, item);
    lines.push(`${ref} ${item.kind}: ${[item.from, item.title, item.when, item.url].filter(Boolean).join(" | ")}`);
  }
  return { text: lines.join("\n"), refs };
}

const ORDER: Array<[RegExp, number]> = [
  [/\b(?:first|1st|top) (?:one|e-?mail|result|link|mail)\b|#1\b/i, 0],
  [/\b(?:second|2nd) (?:one|e-?mail|result|link|mail)\b|#2\b/i, 1],
  [/\b(?:third|3rd) (?:one|e-?mail|result|link|mail)\b|#3\b/i, 2],
  [/\b(?:fourth|4th) (?:one|e-?mail|result|link|mail)\b|#4\b/i, 3],
  [/\b(?:fifth|5th) (?:one|e-?mail|result|link|mail)\b|#5\b/i, 4],
  [/\b(?:sixth|6th) (?:one|e-?mail|result|link|mail)\b|#6\b/i, 5],
];
/** Asking to read or hear about something, and not to do something with it. */
const READ = /^(?:(?:please|ok(?:ay)?|so|and|now|yes|can you|could you|i want you to|i meant|no,?)[\s,]+)*(?:tell me|read|open|show me|summari[sz]e|sum up|explain|more (?:on|about)|what(?:'s| is| does| did| about)|details?|go (?:deeper|in-?depth)|break down|give me|the )/i;
const ACTS = /\b(?:remind|repl(?:y|ies)|respond|forward|delete|archive|send|draft|write|add|book|cancel|unsubscribe|calendar|watch|compare|pdf|docx?|every|similar|other|others|all|list|unread|search|find|look)\b/i;
const FILLER = new Set("the a an my me this that it its is are was be of to in on from for with and or about more tell read open show summarize summarise sum up explain details detail what whats does did say said says email emails mail message one ones please can could you i want okay ok so now yes no meant latest last newest recent most give go deeper break down again just got sent info".split(" "));

const words = (s: string) => s.toLowerCase().replace(/[’']s\b/g, "").match(/[\p{L}\p{N}]{2,}/gu) ?? [];

/** One letter wrong, missing or swapped still counts, for words long enough that it cannot be another word. */
export function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (a[i] === b[i] && i < a.length) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}

/**
 * The single thing on screen that a message points at, or null when it does not clearly point at one. "The Rive
 * emails" is a request for a list, and a name nothing on screen carries is a new question.
 */
export function pointedAt(message: string, lists: Shown[][]): Shown | null {
  const text = message.trim();
  if (!lists.length || !text || text.length > 160) return null;
  const exact = text.match(/^open email:\s*(.+)$/i);
  if (exact) return lists.flat().find((i) => i.kind === "email" && i.title.toLowerCase() === exact[1].trim().toLowerCase()) ?? null;
  // "And the third?", straight after a list: that one of it.
  const bare = text.match(/^(?:and|ok(?:ay)?|now|what about|how about|and what about)?[\s,]*(?:the\s+)?(first|second|third|fourth|fifth|sixth|1st|2nd|3rd|4th|5th|6th)(?:\s+one)?[?.!]*$/i);
  if (bare) {
    const at = ORDER.findIndex(([re]) => re.test(`${bare[1]} one`));
    return (lists.find((l) => l.length > Math.max(at, 1)) ?? lists[0])[at] ?? null;
  }
  if (!READ.test(text) || ACTS.test(text) || /\be-?mails\b|\bmessages\b|\bones\b/i.test(text)) return null;
  const wantsEmail = /\be-?mail\b|\bmail\b|\bmessage\b/i.test(text);
  const latest = lists[0];
  const place = ORDER.find(([re]) => re.test(text))?.[1];
  const pool = (list: Shown[]) => (wantsEmail ? list.filter((i) => i.kind === "email") : list);
  const said = words(text.replace(/#\d/g, "")).filter((w) => !FILLER.has(w) && !/^(?:first|second|third|fourth|fifth|sixth|top|result|link|\dst|\dnd|\drd|\dth)$/.test(w));
  // An email opened from a list does not replace the list that "the second one" counts in.
  if (place !== undefined && !said.length) return (lists.map(pool).find((l) => l.length > Math.max(place, 1)) ?? pool(latest))[place] ?? null;
  if (/\blast one\b/i.test(text) && !said.length) return pool(latest).at(-1) ?? null;
  if (!said.length) {
    // "Tell me more about it", "open that email": the only one, or the newest, which is the one she named.
    const points = /\b(?:it|that|this)\b/i.test(text) || (wantsEmail && /\b(?:the|latest|last|newest)\b/i.test(text));
    const from = lists.map(pool).find((l) => l.length);
    return points && from && (from.length === 1 || from[0].kind === "email") ? from[0] : null;
  }
  // Every word they used to name it has to be on it; the newest such thing is meant.
  for (const list of lists) {
    const hit = pool(list).find((i) => {
      const on = words(`${i.from ?? ""} ${i.title}`);
      return said.every((w) => on.some((o) => sameWord(w, o)));
    });
    if (hit && (wantsEmail || /\bthe\b|\bthat\b|\bone\b/i.test(text))) return hit;
  }
  return null;
}
