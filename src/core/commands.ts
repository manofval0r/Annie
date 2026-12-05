export type CommandCategory = "Life Admin" | "Integrations" | "Mascot" | "Safety";

export interface SlashCommandDef {
  command: string; // lowercase, without leading '/'
  description: string;
  category: CommandCategory;
  argsHint?: string;
  /** Whether to register as a native Telegram/Discord bot slash command */
  registerRemote?: boolean;
}

export const SLASH_COMMANDS: ReadonlyArray<SlashCommandDef> = [
  // Life Admin & Autopilot
  { command: "brief", description: "Daily briefing: weather, calendar, inbox & holidays", category: "Life Admin", registerRemote: true },
  { command: "remind", description: "Schedule a reminder + .ics + Google Calendar sync", category: "Life Admin", argsHint: "<what & when>", registerRemote: true },
  { command: "automate", description: "Create a recurring cron, commute, holiday, or condition routine", category: "Life Admin", argsHint: "<routine in plain English>", registerRemote: true },
  { command: "autopilot", description: "List all active automations, watchers & holds", category: "Life Admin", registerRemote: true },
  { command: "quiet", description: "Toggle Quiet Hours (22:00–07:00) + Morning Digest", category: "Life Admin", argsHint: "[on|off]", registerRemote: true },

  // Integrations & External Agents
  { command: "mail", description: "Unread inbox summary or search Gmail", category: "Integrations", argsHint: "[query]", registerRemote: true },
  { command: "cal", description: "View Google Calendar or plan your month", category: "Integrations", argsHint: "[today|week|month]", registerRemote: true },
  { command: "ask-friend", description: "Coordinate availability & tickets with a friend's Annie", category: "Integrations", argsHint: "<friend & plan>", registerRemote: true },
  { command: "watch", description: "Monitor a URL for changes or list active watchers", category: "Integrations", argsHint: "<https://...>", registerRemote: true },
  { command: "browse", description: "Visit a live webpage with headless Chromium", category: "Integrations", argsHint: "<https://...>", registerRemote: true },
  { command: "subs", description: "Show Subscription Radar & monthly burn", category: "Integrations", registerRemote: true },
  { command: "remember", description: "Save a note or fact to Annie's bi-temporal memory", category: "Integrations", argsHint: "<note>", registerRemote: true },
  { command: "recall", description: "Search saved memories", category: "Integrations", argsHint: "<query>", registerRemote: true },

  // Mascot Skills
  { command: "cat", description: "Control Annie's pixel cat (nap, zoomies, status, or toggle)", category: "Mascot", argsHint: "[nap|zoomies|status]", registerRemote: true },

  // Safety & UI
  { command: "stop", description: "Emergency kill switch — abort active run immediately", category: "Safety", registerRemote: true },
  { command: "clean", description: "Return to the calm landing canvas (hide chat history)", category: "Safety", registerRemote: false },
];

export interface HashTagDef {
  tag: string; // without leading '#'
  category: "Channels" | "Urgency" | "Places" | "Scope";
  description: string;
}

export const STATIC_HASH_TAGS: ReadonlyArray<HashTagDef> = [
  { tag: "telegram", category: "Channels", description: "Deliver alert or reply via Telegram" },
  { tag: "push", category: "Channels", description: "Deliver via browser Web Push" },
  { tag: "discord", category: "Channels", description: "Deliver via saved Discord webhook" },
  { tag: "email", category: "Channels", description: "Draft or send via Gmail" },
  { tag: "quiet", category: "Urgency", description: "Hold for Morning Digest during Quiet Hours" },
  { tag: "urgent", category: "Urgency", description: "Bypass Quiet Hours and notify immediately" },
  { tag: "nutm", category: "Places", description: "NUTM, Lagos destination context" },
  { tag: "lagos", category: "Places", description: "Lagos location & weather context" },
  { tag: "home", category: "Places", description: "Your saved Home place" },
  { tag: "school", category: "Places", description: "Your saved School place" },
  { tag: "calendar", category: "Scope", description: "Scope search/task to Google Calendar" },
  { tag: "gmail", category: "Scope", description: "Scope search/task to Gmail" },
  { tag: "autopilot", category: "Scope", description: "Scope to Autopilot routines" },
];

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
