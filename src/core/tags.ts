/**
 * The `#` tags: how a request goes, never what to do. They are read from the message and enforced
 * by the Worker, so they hold whatever the language model does with the words.
 */
export type SendTo = "push" | "telegram" | "email" | "discord";

export interface Tags {
  when: "now" | "later" | null;
  send: SendTo[];
  length: "short" | "detail" | null;
  ask: boolean;
  draft: boolean;
  private: boolean;
  repeat: "daily" | "weekdays" | "weekly" | null;
}

/** Old names still work when typed. */
export const TAG_ALIASES: Readonly<Record<string, string>> = { urgent: "now", quiet: "later", push: "phone" };

const SEND: Record<string, SendTo> = { phone: "push", telegram: "telegram", email: "email", discord: "discord" };

export const noTags = (): Tags => ({ when: null, send: [], length: null, ask: false, draft: false, private: false, repeat: null });

/**
 * Splits a message into its tags and the words left over. Only known tags are removed, so
 * "post #marketing ideas" keeps its hashtag. A `#` inside a web address is not a tag.
 * Where only one of a family makes sense, the last one written wins.
 */
export function readTags(message: string): { tags: Tags; text: string } {
  const tags = noTags();
  const text = message
    .replace(/(^|\s)#([a-z][a-z0-9_-]{0,31})(?![a-z0-9_-])/gi, (whole, lead: string, raw: string) => {
      const lower = raw.toLowerCase();
      const name = TAG_ALIASES[lower] ?? lower;
      if (name === "now" || name === "later") tags.when = name;
      else if (SEND[name]) {
        if (!tags.send.includes(SEND[name])) tags.send.push(SEND[name]);
      } else if (name === "short" || name === "detail") tags.length = name;
      else if (name === "ask" || name === "draft" || name === "private") tags[name] = true;
      else if (name === "daily" || name === "weekdays" || name === "weekly") tags.repeat = name;
      else return whole;
      return lead;
    })
    .replace(/[ \t]{2,}/g, " ")
    .trim();
  return { tags, text };
}

/** Whether carrying out this intent would change or send something, as opposed to only looking. */
const ACTS: ReadonlySet<string> = new Set([
  "schedule_reminder", "delete_reminder", "manage_automation", "watch_url", "gmail_action",
  "book_venue", "peer_coordinate", "remember_note", "link_channel", "triage_renewal",
]);

export function acts(intent: string, params: Record<string, unknown>): boolean {
  const action = String(params.action ?? "").toLowerCase();
  if ((intent === "watch_url" || intent === "manage_automation") && (action === "list" || action === "check")) return false;
  return ACTS.has(intent);
}

/** With #draft nothing may leave: these would, so they are refused rather than run. */
export function sendsDespiteDraft(intent: string, params: Record<string, unknown>): boolean {
  if (intent === "peer_coordinate" || intent === "book_venue") return true;
  return intent === "gmail_action" && !/draft|reply|send|compose/i.test(String(params.action ?? "draft"));
}

export const withoutAsk = (message: string): string => message.replace(/(^|\s)#ask(?![a-z0-9_-])/gi, "$1").trim();

/** A line or two: the first two sentences, without cutting a card's list or a link in half. */
export function shorten(reply: string): string {
  const first = reply.split(/\n\s*\n/)[0].trim();
  // Split only after punctuation followed by a space, so "30.5" stays whole.
  const out = first.split(/(?<=[.!?])\s+/).slice(0, 2).join(" ").trim();
  return out.length <= 280 ? out : `${out.slice(0, 277).replace(/\s+\S*$/, "")}...`;
}

/** Pulls out `#home`-style tags that name one of the person's saved places. */
export function readPlace(message: string, places: ReadonlyArray<string>): { place: string | null; text: string } {
  const byTag = new Map(places.map((p) => [p.toLowerCase().replace(/[^a-z0-9_-]/g, ""), p]));
  let place: string | null = null;
  const text = message
    .replace(/(^|\s)#([a-z][a-z0-9_-]{0,31})(?![a-z0-9_-])/gi, (whole, lead: string, raw: string) => {
      const found = byTag.get(raw.toLowerCase());
      if (!found) return whole;
      place = found;
      return lead;
    })
    .replace(/[ \t]{2,}/g, " ")
    .trim();
  return { place, text };
}

/** The same wall-clock time in the person's zone, one day, weekday or week later. */
export function nextOccurrence(iso: string, repeat: "daily" | "weekdays" | "weekly", timeZone: string): string {
  const wall = (ms: number) => {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
        .formatToParts(new Date(ms))
        .map((x) => [x.type, x.value])
    );
    return Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute));
  };
  const start = Date.parse(iso);
  let target = wall(start) + (repeat === "weekly" ? 7 : 1) * 86_400_000;
  if (repeat === "weekdays") while ([0, 6].includes(new Date(target).getUTCDay())) target += 86_400_000;
  // Move by the wall-clock difference, then correct once for a clock change in between.
  let next = start + (target - wall(start));
  next += target - wall(next);
  return new Date(next).toISOString();
}

export const hasDeliveryTags = (t: Tags): boolean => t.when !== null || t.send.length > 0 || t.repeat !== null;

const SEND_NAME: Record<SendTo, string> = { push: "your phone", telegram: "Telegram", email: "your email", discord: "Discord" };

export function sendNames(list: ReadonlyArray<SendTo>): string {
  const names = list.map((s) => SEND_NAME[s]);
  return names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** One line saying what was actually done with a reply's delivery tags. Empty when there is nothing to say. */
export function deliveryReceipt(sent: ReadonlyArray<SendTo>, failed: ReadonlyArray<SendTo>): string {
  const parts: string[] = [];
  if (sent.length) parts.push(`Sent to ${sendNames(sent)}.`);
  if (failed.length) parts.push(`I couldn't reach ${sendNames(failed)}: connect it in Settings.`);
  return parts.join(" ");
}

/** The same for something that will happen later: a reminder or a routine. */
export function scheduleReceipt(tags: Tags): string {
  const parts: string[] = [];
  if (tags.send.length) parts.push(`I'll send it to ${sendNames(tags.send)}.`);
  if (tags.when === "now") parts.push("It will buzz you even in quiet hours.");
  if (tags.when === "later") parts.push("No buzz: it goes in your morning brief.");
  if (tags.repeat) parts.push(tags.repeat === "daily" ? "It repeats every day." : tags.repeat === "weekdays" ? "It repeats on weekdays." : "It repeats every week.");
  return parts.join(" ");
}
