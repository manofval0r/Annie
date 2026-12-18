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
  group: "Plan" | "Check" | "Annie";
  /** What to type after it, in a few words. Absent when it needs nothing. */
  args?: string;
  pinned?: boolean;
  /** Runs at once when picked, with nothing to fill in. */
  runsNow?: boolean;
  /** Done on the screen, never sent as a message. */
  screenAction?: boolean;
}

export const SLASH_COMMANDS: ReadonlyArray<SlashCommandDef> = [
  // Life Admin & Autopilot
  { command: "brief", description: "Daily briefing: weather, calendar, inbox & holidays", category: "Life Admin", registerRemote: true, plain: "Today at a glance", group: "Check", pinned: true, runsNow: true, },
  { command: "remind", description: "Schedule a reminder + .ics + Google Calendar sync", category: "Life Admin", argsHint: "<what & when>", registerRemote: true, plain: "Set a reminder", group: "Plan", args: "what and when", pinned: true, },
  { command: "automate", description: "Create a recurring cron, commute, holiday, or condition routine", category: "Life Admin", argsHint: "<routine in plain English>", registerRemote: true, plain: "Do something on repeat", group: "Plan", args: "what, and how often", },
  { command: "autopilot", description: "List all active automations, watchers & holds", category: "Life Admin", registerRemote: true, plain: "What I’m watching for you", group: "Check", runsNow: true, },
  { command: "quiet", description: "Toggle Quiet Hours (22:00–07:00) + Morning Digest", category: "Life Admin", argsHint: "[on|off]", registerRemote: true, plain: "Quiet hours on or off", group: "Annie", args: "on or off", },

  // Integrations & External Agents
  { command: "cal", description: "View Google Calendar or plan your month", category: "Integrations", argsHint: "[today|week|month]", registerRemote: true, plain: "Your calendar", group: "Check", args: "today, week or month", pinned: true, },
  { command: "mail", description: "Unread inbox summary or search Gmail", category: "Integrations", argsHint: "[query]", registerRemote: true, plain: "Your inbox, or search it", group: "Check", args: "what to find", pinned: true, },
  { command: "ask-friend", description: "Coordinate availability & tickets with a friend's Annie", category: "Integrations", argsHint: "<friend & plan>", registerRemote: true, plain: "Plan with a friend’s Annie", group: "Plan", args: "friend and plan", },
  { command: "watch", description: "Monitor a URL for changes or list active watchers", category: "Integrations", argsHint: "<https://...>", registerRemote: true, plain: "Tell me when a page changes", group: "Plan", args: "a web address", pinned: true, },
  { command: "browse", description: "Visit a live webpage with headless Chromium", category: "Integrations", argsHint: "<https://...>", registerRemote: true, plain: "Read a web page", group: "Plan", args: "a web address", },
  { command: "subs", description: "Show Subscription Radar & monthly burn", category: "Integrations", registerRemote: true, plain: "Subscriptions and costs", group: "Check", runsNow: true, },
  { command: "remember", description: "Save a note or fact to Annie's bi-temporal memory", category: "Integrations", argsHint: "<note>", registerRemote: true, plain: "Keep a note", group: "Annie", args: "the note", },
  { command: "recall", description: "Search saved memories", category: "Integrations", argsHint: "<query>", registerRemote: true, plain: "Find a saved note", group: "Check", args: "what to find", },

  // Mascot Skills
  { command: "cat", description: "Control Annie's pixel cat (nap, zoomies, status, or toggle)", category: "Mascot", argsHint: "[nap|zoomies|status]", registerRemote: true, plain: "Play with the cat", group: "Annie", args: "nap or zoomies", },

  // Safety & UI
  { command: "stop", description: "Emergency kill switch — abort active run immediately", category: "Safety", registerRemote: true, plain: "Stop what I’m doing", group: "Annie", runsNow: true, },
  { command: "clean", description: "Return to the calm landing canvas (hide chat history)", category: "Safety", registerRemote: false, plain: "Clear the screen", group: "Annie", screenAction: true, },
];

export interface HashTagDef {
  tag: string; // without leading '#'
  description: string;
  group: "How urgent" | "Where" | "Send it by" | "Only look in" | "Friends";
  pinned?: boolean;
  /**
   * False when the tag is understood but nothing acts on it yet. The apps may hide those.
   * Channel tags only add "via <channel>" to a reminder or automation request.
   */
  live: boolean;
}

/** Tags that are the same for everyone. Places and friends come from the account (see `buildCommandList`). */
export const STATIC_HASH_TAGS: ReadonlyArray<HashTagDef> = [
  { tag: "urgent", group: "How urgent", description: "Tell me now, even in quiet hours", pinned: true, live: false },
  { tag: "quiet", group: "How urgent", description: "Save it for the morning brief", pinned: true, live: false },
  { tag: "telegram", group: "Send it by", description: "Answer me on Telegram", pinned: true, live: true },
  { tag: "email", group: "Send it by", description: "Write it as an email", pinned: true, live: true },
  { tag: "push", group: "Send it by", description: "Answer as a notification", live: true },
  { tag: "discord", group: "Send it by", description: "Answer on Discord", live: true },
  { tag: "calendar", group: "Only look in", description: "Only look in my calendar", live: false },
  { tag: "gmail", group: "Only look in", description: "Only look in my mail", live: false },
  { tag: "autopilot", group: "Only look in", description: "Only look at what I\u2019m watching", live: false },
];

export interface CommandList {
  commands: Array<{ command: string; description: string; group: string; args: string | null; pinned: boolean; runsNow: boolean; screenAction: boolean }>;
  tags: Array<{ tag: string; description: string; group: string; pinned: boolean; live: boolean }>;
}

const TAG_SHAPE = /^[a-z][a-z0-9_-]{0,31}$/;

/** Turns a place label or a friend's name into a tag the parser accepts, or null if nothing usable is left. */
export function tagFromName(name: string): string | null {
  const t = name.toLowerCase().replace(/[^a-z0-9_-]/g, "").replace(/^[^a-z]+/, "").slice(0, 32);
  return TAG_SHAPE.test(t) ? t : null;
}

/** The shortcut and tag menu for one person: the shared list plus their saved places and paired friends. */
export function buildCommandList(places: ReadonlyArray<string> = [], friends: ReadonlyArray<string> = []): CommandList {
  const tags: CommandList["tags"] = STATIC_HASH_TAGS.map((t) => ({ tag: t.tag, description: t.description, group: t.group, pinned: Boolean(t.pinned), live: t.live }));
  const taken = new Set(tags.map((t) => t.tag));
  const add = (names: ReadonlyArray<string>, group: HashTagDef["group"], describe: (n: string) => string, pin: (tag: string) => boolean) => {
    for (const n of names) {
      const tag = tagFromName(n);
      if (!tag || taken.has(tag)) continue;
      taken.add(tag);
      tags.push({ tag, description: describe(n.slice(0, 60)), group, pinned: pin(tag), live: false });
    }
  };
  add(places, "Where", (n) => `Use my saved place: ${n}`, (t) => t === "home");
  add(friends, "Friends", (n) => `Ask ${n}\u2019s Annie`, () => false);
  return {
    commands: SLASH_COMMANDS.map((c) => ({
      command: c.command, description: c.plain, group: c.group, args: c.args ?? null,
      pinned: Boolean(c.pinned), runsNow: Boolean(c.runsNow), screenAction: Boolean(c.screenAction),
    })),
    tags,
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
  return SLASH_COMMANDS.filter((c) => c.registerRemote).map((c) => ({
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
  }));
}
