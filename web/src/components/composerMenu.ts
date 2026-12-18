import builtin from "./commands.json" with { type: "json" };

/** One shortcut ("/remind"). Same shape as GET /api/commands. */
export interface Cmd {
  command: string;
  description: string;
  group: string;
  args: string | null;
  pinned: boolean;
  runsNow: boolean;
  screenAction: boolean;
  /** What it will do, for the line shown before sending. */
  will: string;
  /** The tag families that do something with this command. */
  takes: string[];
}
/** One tag ("#now"). */
export interface Tag {
  tag: string;
  description: string;
  family: string;
  group: string;
  will: string;
  onePerFamily: boolean;
  excludes: string | null;
  pinned: boolean;
  /** false: the server reads it but nothing happens yet, so it is not offered. */
  live?: boolean;
}

export const BUILTIN_COMMANDS: Cmd[] = builtin.commands as Cmd[];
export const BUILTIN_TAGS: Tag[] = builtin.tags as Tag[];

const FAMILIES = ["when", "send", "answer", "repeat", "place", "private"];
const CMD_GROUPS = ["Today", "Get done", "Memory", "Control Annie"];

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
  const title = "Do something";
  if (q) {
    return { rows: rank(cmds, q, (c) => c.command, (c) => c.description).map((cmd) => ({ kind: "cmd", cmd })), heads, title };
  }
  if (expanded) {
    const rows: Row[] = [];
    for (const g of CMD_GROUPS) {
      const inG = cmds.filter((c) => c.group === g);
      if (!inG.length) continue;
      heads.set(rows.length, g);
      inG.forEach((cmd) => rows.push({ kind: "cmd", cmd }));
    }
    return { rows, heads, title };
  }
  const pins = cmds.filter((c) => c.pinned);
  return { rows: [...pins.map((cmd) => ({ kind: "cmd", cmd }) as Row), { kind: "more", count: cmds.length - pins.length }], heads, title };
}

/** The tag board: every tag that does something here, grouped by the question it answers. */
export function hashMenu(tags: Tag[], taken: string[], q: string, cmd: Cmd | null): Menu {
  const heads = new Map<number, string>();
  const title = "Change how this goes";
  const free = tags.filter((t) => t.live !== false && !taken.includes(t.tag) && (!cmd || cmd.takes.includes(t.family)));
  if (q) {
    return { rows: rank(free, q, (t) => t.tag, (t) => t.description).map((tag) => ({ kind: "tag", tag })), heads, title };
  }
  const rows: Row[] = [];
  for (const family of FAMILIES) {
    const inF = free.filter((t) => t.family === family);
    if (!inF.length) continue;
    heads.set(rows.length, inF[0].group);
    inF.forEach((tag) => rows.push({ kind: "tag", tag }));
  }
  return { rows, heads, title };
}

/** Adds a tag, replacing whatever it cannot sit beside. */
export function addTag(taken: string[], tag: Tag, all: Tag[]): string[] {
  const clashes = (name: string) => {
    const other = all.find((t) => t.tag === name);
    if (name === tag.tag) return true;
    if (!other) return false;
    return (tag.onePerFamily && other.family === tag.family) || (Boolean(tag.excludes) && other.excludes === tag.excludes);
  };
  return [...taken.filter((n) => !clashes(n)), tag.tag];
}

/** The tags that still mean something once this command is chosen. */
export function keepTaken(taken: string[], cmd: Cmd, all: Tag[]): string[] {
  return taken.filter((n) => {
    const t = all.find((x) => x.tag === n);
    return !t || cmd.takes.includes(t.family);
  });
}

/** The sentence above the send button: what will happen if this is sent. */
export function willDo(cmd: Cmd | null, tags: Tag[]): string {
  if (!cmd && !tags.length) return "";
  const head = cmd ? cmd.will : "Answer you";
  const all = [head[0].toLowerCase() + head.slice(1), ...tags.map((t) => t.will)];
  return `I\u2019ll ${all.length > 1 ? `${all.slice(0, -1).join(", ")} and ${all[all.length - 1]}` : all[0]}.`;
}

/** Accept a server list only if it has the shape we draw from; an older server's is ignored. */
export function parseServerList(j: unknown): { cmds: Cmd[]; tags: Tag[] } | null {
  const o = j as { commands?: Cmd[]; tags?: Tag[] } | null;
  if (!o || !Array.isArray(o.commands) || !Array.isArray(o.tags) || !o.commands.length) return null;
  if (!o.commands.every((c) => c && typeof c.command === "string" && typeof c.description === "string" && Array.isArray(c.takes))) return null;
  if (!o.tags.every((t) => t && typeof t.tag === "string" && typeof t.description === "string" && typeof t.family === "string")) return null;
  return { cmds: o.commands, tags: o.tags };
}

/** Tag colour: red for now, blue send-to, purple answers, orange repeat and places, grey the rest. */
export function tagTone(t: { tag: string; family: string }): "err" | "work" | "home" | "fam" | "mute" {
  if (t.tag === "now") return "err";
  if (t.family === "send") return "work";
  if (t.family === "answer") return "fam";
  if (t.family === "repeat" || t.family === "place") return "home";
  return "mute";
}
