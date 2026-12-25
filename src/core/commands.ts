import { TAG_ALIASES } from "./tags.js";

export type CommandCategory = "Life Admin" | "Integrations" | "Mascot" | "Safety";

export interface SlashCommandDef {
  command: string; // lowercase, without leading '/'
  description: string;
  category: CommandCategory;
  argsHint?: string;
  /** Whether to register as a native Telegram/Discord bot slash command */
  registerRemote?: boolean;
  /** The plain wording and layout the apps show in their shortcut menu. */
  plain: string;
  group: "Today" | "Get done" | "Memory" | "Control Annie";
  /** What it will do, for the line shown before sending. */
  will: string;
  /** The tag families that do something with this command. */
  takes: ReadonlyArray<TagFamily>;
  /** What to type after it, in a few words. Absent when it needs nothing. */
  args?: string;
  pinned?: boolean;
  /** Runs at once when picked, with nothing to fill in. */
  runsNow?: boolean;
  /** Done on the screen, never sent as a message. */
  screenAction?: boolean;
}

export const SLASH_COMMANDS: ReadonlyArray<SlashCommandDef> = [
  { command: "brief", description: "Daily briefing: weather, calendar, inbox & holidays", category: "Life Admin", registerRemote: true, plain: "Today at a glance", group: "Today", pinned: true, runsNow: true, will: "Brief you on today", takes: ["send", "answer"] },
  { command: "cal", description: "View Google Calendar or plan your month", category: "Integrations", argsHint: "[today|week|month]", registerRemote: true, plain: "Your calendar", group: "Today", args: "today, week or month", pinned: true, will: "Check your calendar", takes: ["send","answer","place"] },
  { command: "mail", description: "Unread inbox summary or search Gmail", category: "Integrations", argsHint: "[query]", registerRemote: true, plain: "Your inbox, or search it", group: "Today", args: "what to find", pinned: true, will: "Check your mail", takes: ["send", "answer", "private"] },
  { command: "remind", description: "Schedule a reminder + .ics + Google Calendar sync", category: "Life Admin", argsHint: "<what & when>", registerRemote: true, plain: "Set a reminder", group: "Get done", args: "what and when", pinned: true, will: "Set a reminder", takes: ["when", "send", "repeat", "place", "private"] },
  { command: "watch", description: "Monitor a URL for changes or list active watchers", category: "Integrations", argsHint: "<https://...>", registerRemote: true, plain: "Tell me when a page changes", group: "Get done", args: "a web address", pinned: true, will: "Watch that page", takes: ["when","send","repeat"] },
  { command: "automate", description: "Create a recurring cron, commute, holiday, or condition routine", category: "Life Admin", argsHint: "<routine in plain English>", registerRemote: true, plain: "Do something on repeat", group: "Get done", args: "what, and how often", will: "Set that up to repeat", takes: ["when","send","repeat","place","answer"] },
  { command: "ask-friend", description: "Coordinate availability & tickets with a friend's Annie", category: "Integrations", argsHint: "<friend & plan>", registerRemote: true, plain: "Plan with a friend’s Annie", group: "Get done", args: "friend and plan", will: "Ask your friend’s Annie", takes: ["when","send","answer"] },
  { command: "browse", description: "Visit a live webpage with headless Chromium", category: "Integrations", argsHint: "<https://...>", registerRemote: true, plain: "Read a web page", group: "Get done", args: "a web address", will: "Read that page", takes: ["send", "answer", "private"] },
  { command: "remember", description: "Save a note or fact to Annie's bi-temporal memory", category: "Integrations", argsHint: "<note>", registerRemote: true, plain: "Keep a note", group: "Memory", args: "the note", will: "Keep that note", takes: [] },
  { command: "rule", description: "Standing rules Annie keeps to", category: "Integrations", argsHint: "[rule]", registerRemote: true, plain: "Something to always keep to", group: "Memory", args: "the rule", will: "Keep to that from now on", takes: [] },
  { command: "recall", description: "Search saved memories", category: "Integrations", argsHint: "<query>", registerRemote: true, plain: "Find a saved note", group: "Memory", args: "what to find", will: "Look through your notes", takes: ["send", "answer", "private"] },
  { command: "subs", description: "Show Subscription Radar & monthly burn", category: "Integrations", registerRemote: true, plain: "Subscriptions and costs", group: "Memory", runsNow: true, will: "Add up your subscriptions", takes: ["send", "answer"] },
  { command: "focus", description: "Hold everything except #now for a while", category: "Life Admin", argsHint: "[how long]", registerRemote: true, plain: "Hold everything for a while", group: "Control Annie", args: "how long, or until when", will: "Hold everything except #now", takes: [] },
  { command: "quiet", description: "Toggle Quiet Hours (22:00–07:00) + Morning Digest", category: "Life Admin", argsHint: "[on|off]", registerRemote: true, plain: "Set your quiet hours", group: "Control Annie", args: "from and to, or off", will: "Change your quiet hours", takes: [] },
  { command: "autopilot", description: "List all active automations, watchers & holds", category: "Life Admin", registerRemote: true, plain: "What I’m running for you", group: "Control Annie", runsNow: true, will: "Show what I’m running", takes: [] },
  { command: "pause", description: "Pause or resume a routine or watcher", category: "Life Admin", argsHint: "<which one|all>", registerRemote: true, plain: "Pause something I’m running", group: "Control Annie", args: "which one, or all", will: "Pause it until you resume", takes: [] },
  { command: "undo", description: "Take back the last thing Annie set up", category: "Safety", registerRemote: true, plain: "Take back my last action", group: "Control Annie", runsNow: true, will: "Take back the last thing I did", takes: [] },
  { command: "look", description: "Light, dark or system look", category: "Safety", argsHint: "[light|dark|system]", registerRemote: false, plain: "Light, dark or system", group: "Control Annie", args: "light, dark or system", will: "Change how the app looks", takes: [] },
  { command: "cat", description: "Control Annie's pixel cat (nap, zoomies, status, or toggle)", category: "Mascot", argsHint: "[nap|zoomies|status]", registerRemote: true, plain: "Play with the cat", group: "Control Annie", args: "nap or zoomies", will: "Play with the cat", takes: [] },
  { command: "clean", description: "Return to the calm landing canvas (hide chat history)", category: "Safety", registerRemote: false, plain: "Clear the screen", group: "Control Annie", screenAction: true, will: "Clear the screen", takes: [] },
  { command: "stop", description: "Emergency kill switch — abort active run immediately", category: "Safety", registerRemote: true, plain: "Stop what I’m doing", group: "Control Annie", runsNow: true, will: "Stop", takes: [] },
];

export type TagFamily = "when" | "send" | "answer" | "repeat" | "place" | "private";

export interface HashTagDef {
  tag: string; // without leading '#'
  family: TagFamily;
  /** The question it answers, used to group the menu. */
  group: string;
  description: string;
  /** Its part of the line shown before sending. */
  will: string;
  /** Only one tag of this family can be on a message. */
  onePerFamily: boolean;
  /** Tags sharing this value exclude each other. */
  excludes: string | null;
  pinned: boolean;
  /** False when nothing acts on the tag yet. The apps hide those. */
  live: boolean;
}

/** Tags that are the same for everyone. Places come from the account (see `buildCommandList`). */
export const STATIC_HASH_TAGS: ReadonlyArray<HashTagDef> = [
  { tag: "now", family: "when", group: "How loud", description: "Buzz me, even in quiet hours", will: "buzz you even in quiet hours", onePerFamily: true, excludes: null, pinned: true, live: true },
  { tag: "later", family: "when", group: "How loud", description: "No buzz. Put it in the morning brief", will: "hold it for your morning brief", onePerFamily: true, excludes: null, pinned: true, live: true },
  { tag: "phone", family: "send", group: "Send it to", description: "Notification on this phone", will: "notify your phone", onePerFamily: false, excludes: null, pinned: true, live: true },
  { tag: "telegram", family: "send", group: "Send it to", description: "Send it on Telegram", will: "send it on Telegram", onePerFamily: false, excludes: null, pinned: true, live: true },
  { tag: "email", family: "send", group: "Send it to", description: "Send it to my email", will: "email it to you", onePerFamily: false, excludes: null, pinned: true, live: true },
  { tag: "discord", family: "send", group: "Send it to", description: "Post it on Discord", will: "post it on Discord", onePerFamily: false, excludes: null, pinned: true, live: true },
  { tag: "short", family: "answer", group: "How I answer", description: "A line or two", will: "keep it short", onePerFamily: false, excludes: "len", pinned: true, live: true },
  { tag: "detail", family: "answer", group: "How I answer", description: "Everything you found", will: "give you the full detail", onePerFamily: false, excludes: "len", pinned: true, live: true },
  { tag: "ask", family: "answer", group: "How I answer", description: "Show the plan and wait for my yes", will: "wait for your yes before doing anything", onePerFamily: false, excludes: null, pinned: true, live: true },
  { tag: "draft", family: "answer", group: "How I answer", description: "Write it, send nothing", will: "only draft it, nothing gets sent", onePerFamily: false, excludes: null, pinned: true, live: true },
  { tag: "daily", family: "repeat", group: "Repeat", description: "Every day", will: "repeat every day", onePerFamily: true, excludes: null, pinned: true, live: true },
  { tag: "weekdays", family: "repeat", group: "Repeat", description: "Monday to Friday", will: "repeat on weekdays", onePerFamily: true, excludes: null, pinned: true, live: true },
  { tag: "weekly", family: "repeat", group: "Repeat", description: "Every week", will: "repeat every week", onePerFamily: true, excludes: null, pinned: true, live: true },
  { tag: "private", family: "private", group: "Privacy", description: "Don’t keep this in memory", will: "not remember this", onePerFamily: false, excludes: null, pinned: true, live: true },
];

export interface CommandList {
  commands: Array<{ command: string; description: string; group: string; args: string | null; pinned: boolean; runsNow: boolean; screenAction: boolean; will: string; takes: ReadonlyArray<TagFamily> }>;
  tags: HashTagDef[];
  aliases: Record<string, string>;
}

const TAG_SHAPE = /^[a-z][a-z0-9_-]{0,31}$/;

/** Turns a place label into a tag the parser accepts, or null if nothing usable is left. */
export function tagFromName(name: string): string | null {
  const t = name.toLowerCase().replace(/[^a-z0-9_-]/g, "").replace(/^[^a-z]+/, "").slice(0, 32);
  return TAG_SHAPE.test(t) ? t : null;
}

/** The shortcut and tag menu for one person: the shared list plus their saved places. */
export function buildCommandList(places: ReadonlyArray<string> = []): CommandList {
  const tags: HashTagDef[] = STATIC_HASH_TAGS.map((t) => ({ ...t }));
  const taken = new Set([...tags.map((t) => t.tag), ...Object.keys(TAG_ALIASES)]);
  for (const name of places) {
    const tag = tagFromName(name);
    if (!tag || taken.has(tag)) continue;
    taken.add(tag);
    const label = name.slice(0, 60);
    tags.push({ tag, family: "place", group: "Place", description: `Use my saved place: ${label}`, will: `use ${label}`, onePerFamily: true, excludes: null, pinned: tag === "home", live: true });
  }
  return {
    commands: SLASH_COMMANDS.map((c) => ({
      command: c.command, description: c.plain, group: c.group, args: c.args ?? null,
      pinned: Boolean(c.pinned), runsNow: Boolean(c.runsNow), screenAction: Boolean(c.screenAction), will: c.will, takes: c.takes,
    })),
    tags,
    aliases: { ...TAG_ALIASES },
  };
}

export interface ParsedSlashHash {
  command: string | null;
  args: string;
  tags: string[];
  channels: Array<"telegram" | "push" | "discord" | "email">;
  urgency: "quiet" | "urgent" | null;
  cleanText: string;
}

const CHANNEL_SET = new Set(["telegram", "push", "discord", "email"]);

/**
 * Parses a leading `/command` (including Telegram `/cmd@bot` suffix) and inline `#tags`
 * (only after whitespace or start-of-line, never URL fragments like `https://x.com#top`).
 */
export function parseSlashAndHash(rawText: string): ParsedSlashHash {
  const trimmed = rawText.trim();
  let command: string | null = null;
  let rest = trimmed;

  const cmdMatch = trimmed.match(/^\/([a-z][a-z0-9_-]{0,31})(?:@[A-Za-z0-9_]+)?(?:\s+([\s\S]*))?$/i);
  if (cmdMatch) {
    command = cmdMatch[1].toLowerCase().replace(/_/g, "-");
    rest = (cmdMatch[2] || "").trim();
  }

  const tags: string[] = [];
  const seen = new Set<string>();
  const withoutTags = rest
    .replace(/(^|\s)#([a-z][a-z0-9_-]{0,31})\b/gi, (_m, lead: string, rawTag: string) => {
      const t = rawTag.toLowerCase();
      if (!seen.has(t)) {
        seen.add(t);
        tags.push(t);
      }
      return lead;
    })
    .replace(/\s{2,}/g, " ")
    .trim();

  const channels = tags.filter((t): t is "telegram" | "push" | "discord" | "email" => CHANNEL_SET.has(t));
  const urgency: "quiet" | "urgent" | null = tags.includes("urgent") ? "urgent" : tags.includes("quiet") ? "quiet" : null;

  return {
    command,
    args: withoutTags,
    tags,
    channels,
    urgency,
    cleanText: withoutTags || rest,
  };
}

/**
 * Telegram `setMyCommands` payload (Telegram allows lowercase a-z, 0-9, underscore).
 */
export function buildTelegramCommandsPayload(): Array<{ command: string; description: string }> {
  return SLASH_COMMANDS.filter((c) => c.registerRemote).map((c) => ({
    command: c.command.replace(/-/g, "_"),
    description: c.description.slice(0, 100),
  }));
}

/**
 * Discord Global Application Commands payload (`PUT /applications/{id}/commands`).
 */
export function buildDiscordCommandsPayload(): Array<{
  name: string;
  description: string;
  options?: Array<{ name: string; description: string; type: number; required: boolean }>;
}> {
  // This one opens a form, which only Discord has.
  const form = { name: "expense", description: "Add something you spent" };
  return [form, ...SLASH_COMMANDS.filter((c) => c.registerRemote).map((c) => ({
    name: c.command.toLowerCase(),
    description: c.description.slice(0, 100),
    ...(c.argsHint
      ? {
          options: [
            {
              name: "input",
              description: c.argsHint,
              type: 3, // STRING
              required: false,
            },
          ],
        }
      : {}),
  }))];
}
