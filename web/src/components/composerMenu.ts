import builtin from "./commands.json";

/** One shortcut ("/remind"). Same shape as GET /api/commands and docs/mobile/commands.json. */
export interface Cmd {
  command: string;
  description: string;
  group: string;
  args: string | null;
  pinned: boolean;
  runsNow: boolean;
  screenAction: boolean;
}
/** One tag ("#urgent"). */
export interface Tag {
  tag: string;
  description: string;
  group: string;
  pinned: boolean;
  /** false: the server reads it but nothing happens yet, so it is not offered. */
  live?: boolean;
}

/** Places and friends come from the account; these two are the safe defaults. */
const DEFAULT_PLACES: Tag[] = [
  { tag: "home", description: "Your saved place: Home", group: "Where", pinned: true, live: false },
  { tag: "school", description: "Your saved place: School", group: "Where", pinned: false, live: false },
];

export const BUILTIN_COMMANDS: Cmd[] = builtin.commands as Cmd[];
export const BUILTIN_TAGS: Tag[] = [...(builtin.tags as Tag[]), ...DEFAULT_PLACES];

/** Order tag groups the way the menu reads. */
const TAG_GROUPS = ["How urgent", "Where", "Send it by", "Only look in", "Friends"];
const CMD_GROUPS = ["Plan", "Check", "Annie"];

export type Row =
  | { kind: "cmd"; cmd: Cmd }
  | { kind: "tag"; tag: Tag }
  | { kind: "more"; count: number };

export interface Menu {
  rows: Row[];
  /** Section headings: index of the row they sit above -> text. */
  heads: Map<number, string>;
  title: string;
}

/** Names that start with what you typed, then names that contain it, then (from 3 letters) descriptions. At most 6. */
function rank<T>(all: T[], q: string, name: (x: T) => string, desc: (x: T) => string): T[] {
  const a = all.filter((x) => name(x).startsWith(q));
  const b = all.filter((x) => !a.includes(x) && name(x).includes(q));
  const c = q.length >= 3 ? all.filter((x) => !a.includes(x) && !b.includes(x) && desc(x).toLowerCase().includes(q)) : [];
  return [...a, ...b, ...c].slice(0, 6);
}

export function slashMenu(cmds: Cmd[], q: string, expanded: boolean): Menu {
  const heads = new Map<number, string>();
  if (q) {
    return { rows: rank(cmds, q, (c) => c.command, (c) => c.description).map((cmd) => ({ kind: "cmd", cmd })), heads, title: "Shortcuts" };
  }
  if (expanded) {
    const rows: Row[] = [];
    for (const g of CMD_GROUPS) {
      const inG = cmds.filter((c) => c.group === g);
      if (!inG.length) continue;
      heads.set(rows.length, g);
      inG.forEach((cmd) => rows.push({ kind: "cmd", cmd }));
    }
    return { rows, heads, title: "All shortcuts" };
  }
  const pins = cmds.filter((c) => c.pinned);
  return { rows: [...pins.map((cmd) => ({ kind: "cmd", cmd }) as Row), { kind: "more", count: cmds.length - pins.length }], heads, title: "Shortcuts" };
}

export function hashMenu(tags: Tag[], taken: string[], q: string, expanded: boolean): Menu {
  const heads = new Map<number, string>();
  const free = tags.filter((t) => t.live !== false && !taken.includes(t.tag));
  if (q) {
    return { rows: rank(free, q, (t) => t.tag, (t) => t.description).map((tag) => ({ kind: "tag", tag })), heads, title: "Send it by" };
  }
  if (expanded) {
    const rows: Row[] = [];
    for (const g of TAG_GROUPS) {
      const inG = free.filter((t) => t.group === g);
      if (!inG.length) continue;
      heads.set(rows.length, g);
      inG.forEach((tag) => rows.push({ kind: "tag", tag }));
    }
    return { rows, heads, title: "All tags" };
  }
  const pins = free.length <= 5 ? free : free.filter((t) => t.pinned).slice(0, 5);
  const rest = free.length - pins.length;
  const rows: Row[] = pins.map((tag) => ({ kind: "tag", tag }));
  if (rest > 0) rows.push({ kind: "more", count: rest });
  return { rows, heads, title: "Send it by" };
}

/** Accept a server list only if it has the shape we draw from. */
export function parseServerList(j: unknown): { cmds: Cmd[]; tags: Tag[] } | null {
  const o = j as { commands?: Cmd[]; tags?: Tag[] } | null;
  if (!o || !Array.isArray(o.commands) || !Array.isArray(o.tags)) return null;
  if (!o.commands.every((c) => c && typeof c.command === "string" && typeof c.description === "string")) return null;
  if (!o.tags.every((t) => t && typeof t.tag === "string" && typeof t.description === "string")) return null;
  return { cmds: o.commands, tags: o.tags };
}

/** Tag colour: red urgent, blue send-by, orange places, purple friends, grey the rest. */
export function tagTone(t: { tag: string; group: string }): "err" | "work" | "home" | "fam" | "mute" {
  if (t.tag === "urgent") return "err";
  if (t.group === "Send it by") return "work";
  if (t.group === "Where") return "home";
  if (t.group === "Friends") return "fam";
  return "mute";
}
