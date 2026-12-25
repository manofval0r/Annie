/** Two things that slip through an inbox: people who never answered, and promises made in sent mail. No model is used. */
import { sanitiseExternalData } from "../core/sanitise.js";
import { emailText, type GmailPart } from "./gmail-read.js";

export type Catch = "waiting" | "promised";

/** "Who hasn't replied to me?" or "What did I promise people?" */
export function askedCatch(text: string): Catch | null {
  if (/\b(?:who|which (?:people|emails?)|anyone|anybody)\b.{0,30}\b(?:has ?n.?t|have ?n.?t|did ?n.?t|not|never|yet to)\b.{0,20}\b(?:repl(?:y|ied)|respond(?:ed)?|answer(?:ed)?|(?:got(?:ten)?|get) back)\b|\b(?:waiting (?:on|for)|still owed?)\b.{0,20}\b(?:repl(?:y|ies)|response|answer)s?\b/i.test(text)) return "waiting";
  if (/\bwhat (?:did|have) i (?:promised?|said? i(?:'d| would|'ll))\b|\b(?:my|any) promises\b|\bdid i promise\b/i.test(text)) return "promised";
  return null;
}

interface Mail {
  id: string;
  labelIds?: string[];
  internalDate?: string;
  payload?: GmailPart & { headers?: Array<{ name: string; value: string }> };
}
export interface Caught {
  id: string;
  to: string;
  subject: string;
  at: number;
  /** Their own words, copied. */
  said: string;
}

const head = (m: Mail, n: string) => m.payload?.headers?.find((h) => h.name.toLowerCase() === n)?.value ?? "";
/** What was written this time, without the older mail quoted under it. */
const own = (m: Mail) => emailText(m.payload).split(/\bOn .{6,120}? wrote:|-{3,} ?(?:Original|Forwarded) message|\bFrom: .{3,80} Sent:/i)[0];
const sentences = (text: string) => text.split(/(?<=[.?!])\s+/).map((s) => s.trim()).filter((s) => s.length > 6 && s.length < 260);

const ASKS = /\?$|\b(?:please (?:send|let|confirm|share|reply|advise|review|sign)|let me know|looking forward to (?:your|hearing)|could you|can you|kindly)\b/i;
const PROMISES = /\b(?:i(?:'|’)ll|i will|i(?:'|’)m going to|let me)\b/i;
const WHEN = /\b(?:today|tonight|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day|this (?:week|evening|afternoon|weekend)|next (?:week|month)|by|before|end of|shortly|soon|\d{1,2}(?:st|nd|rd|th)|in (?:a|an|\d+) (?:hour|day|week)s?)\b/i;
const ROBOT = /no-?reply|do-?not-?reply|mailer-daemon|notifications?@|support@.*\.zendesk/i;

export function catchIn(kind: Catch, threads: Mail[][]): Caught[] {
  const out: Caught[] = [];
  for (const mails of threads) {
    const last = mails.at(-1);
    const mine = (m: Mail) => m.labelIds?.includes("SENT") ?? false;
    const look = kind === "waiting" ? (last && mine(last) ? [last] : []) : mails.filter(mine);
    for (const m of look) {
      const to = head(m, "to");
      // Mail to themselves, or to a machine, gets no answer.
      if (!to || ROBOT.test(to) || (/<([^>]+)>/.exec(head(m, "from"))?.[1] ?? head(m, "from")).toLowerCase() === (/<([^>]+)>/.exec(to)?.[1] ?? to).toLowerCase()) continue;
      const said = sentences(own(m)).find((s) => (kind === "waiting" ? ASKS.test(s) : PROMISES.test(s) && WHEN.test(s) && !/\blet me know\b/i.test(s)));
      if (!said) continue;
      const clean = (s: string, n: number) => sanitiseExternalData(s).clean.slice(0, n);
      out.push({ id: m.id, to: clean(to.replace(/<[^>]+>/g, "").replace(/"/g, "").trim() || to.replace(/[<>]/g, ""), 60), subject: clean(head(m, "subject") || "no subject", 100), at: Number(m.internalDate ?? 0), said: clean(said, 200) });
    }
  }
  // The oldest wait is the one to chase first; the newest promise is the one still open.
  return out.sort((a, b) => (kind === "waiting" ? a.at - b.at : b.at - a.at)).slice(0, 8);
}

/** Null when Gmail wants a new sign-in. Throws when Gmail could not be read, so nobody is told "nothing found". */
export async function readCatch(token: string, kind: Catch): Promise<Caught[] | null> {
  const get = (path: string) => fetch(`https://gmail.googleapis.com/gmail/v1/users/me/threads${path}`, { headers: { Authorization: `Bearer ${token}` }, redirect: "manual", signal: AbortSignal.timeout(10_000) });
  const list = await get(`?q=${encodeURIComponent(kind === "waiting" ? "in:sent newer_than:14d older_than:2d" : "in:sent newer_than:14d")}&maxResults=15`);
  if (list.status === 401) return null;
  if (!list.ok) throw new Error(`Gmail answered ${list.status}`);
  const ids = ((await list.json()) as { threads?: Array<{ id: string }> }).threads ?? [];
  const threads = await Promise.all(
    ids.map(async ({ id }) => {
      const res = await get(`/${encodeURIComponent(id)}?format=full`);
      if (!res.ok) throw new Error(`Gmail answered ${res.status}`);
      return ((await res.json()) as { messages?: Mail[] }).messages ?? [];
    })
  );
  return catchIn(kind, threads);
}

export function catchAnswer(kind: Catch, found: Caught[], now: Date): string {
  if (!found.length) return kind === "waiting" ? "I found nobody who owes you an answer. I looked at your sent mail from the past two weeks (15 conversations at most), and left out the last two days." : "I found no promise with a date. I looked at your sent mail from the past two weeks (15 conversations at most).";
  const ago = (at: number) => {
    const d = Math.floor((now.getTime() - at) / 86_400_000);
    return d < 1 ? "today" : d === 1 ? "yesterday" : `${d} days ago`;
  };
  const lines = found.map((f, i) => `${i + 1}. **${f.to}**, ${ago(f.at)}: “${f.said}” _(${f.subject})_`);
  return `${kind === "waiting" ? "These people have not answered you yet:" : "In your sent mail you said:"}\n\n${lines.join("\n")}`;
}

/** Several addresses asked for the same thing. Null when it is not that. */
export function askedQuotes(text: string): string[] | null {
  const to = [...new Set((text.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) ?? []).map((a) => a.toLowerCase()))];
  return to.length > 1 && to.length <= 8 && /\b(?:quotes?|quotations?|prices?|rates?|estimates?|availability)\b/i.test(text) && /\b(?:ask|e-?mail|get|request|contact|write|send|message)\b/i.test(text) ? to : null;
}
