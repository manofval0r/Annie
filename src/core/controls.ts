/** The `/` commands that control Annie herself: focus, pause, undo, look and quiet hours. */
import type { TagDb } from "./delivery-store.js";

export async function ensureControlTables(db: TagDb): Promise<void> {
  await db.prepare("CREATE TABLE IF NOT EXISTS focus (user_id TEXT PRIMARY KEY, until TEXT NOT NULL)").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS last_actions (user_id TEXT PRIMARY KEY, kind TEXT NOT NULL, ref_id TEXT NOT NULL, label TEXT NOT NULL, created_at TEXT NOT NULL)").run();
}

/** "9pm", "21", "21:30" or "9:30 pm" as minutes after midnight. */
export function clockMinutes(word: string): number | null {
  const m = word.trim().toLowerCase().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (m[3]) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (m[3] === "pm" ? 12 : 0);
  }
  return h < 24 && min < 60 ? h * 60 + min : null;
}

function localMinutes(now: Date, timeZone: string): number {
  const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone, hourCycle: "h23", hour: "2-digit", minute: "2-digit" }).format(now).split(":").map(Number);
  return h * 60 + m;
}

/** When a `/focus` should end: "90m", "2 hours", "until 5pm". Null when it says nothing usable. */
export function focusUntil(args: string, now: Date, timeZone: string): Date | null {
  const text = args.trim().toLowerCase();
  if (!text) return new Date(now.getTime() + 3600_000);
  const span = text.match(/^(?:for\s+)?(\d{1,3})\s*(m|min|mins|minutes?|h|hr|hrs|hours?)$/);
  if (span) {
    const ms = Number(span[1]) * (span[2].startsWith("h") ? 3600_000 : 60_000);
    return ms > 0 && ms <= 24 * 3600_000 ? new Date(now.getTime() + ms) : null;
  }
  const until = text.match(/^(?:until|till|to)\s+(.+)$/);
  const at = clockMinutes(until ? until[1] : text);
  if (at === null || (!until && !/am|pm|:/.test(text))) return null;
  const ahead = (at - localMinutes(now, timeZone) + 1440) % 1440 || 1440;
  return new Date(now.getTime() + ahead * 60_000 - now.getUTCSeconds() * 1000 - now.getUTCMilliseconds());
}

/** "22 to 7" or "10pm-6am" as whole hours; "off" or "on" to switch. */
export function quietChange(args: string): { enabled: boolean; start?: number; end?: number } | null {
  const text = args.trim().toLowerCase();
  if (text === "off") return { enabled: false };
  if (text === "on" || text === "") return { enabled: true };
  const m = text.replace(/^from\s+/, "").match(/^(.+?)\s*(?:-|–|to|until|till)\s*(.+)$/);
  const start = m ? clockMinutes(m[1]) : null;
  const end = m ? clockMinutes(m[2]) : null;
  if (start === null || end === null) return null;
  const hour = (x: number) => Math.round(x / 60) % 24;
  return hour(start) === hour(end) ? null : { enabled: true, start: hour(start), end: hour(end) };
}

/** When focus ends for this person, or null if they are not focusing. */
export async function focusingUntil(db: TagDb, userId: string, now: Date): Promise<string | null> {
  const row = await db
    .prepare("SELECT until FROM focus WHERE user_id = ?")
    .bind(userId)
    .first<{ until: string }>()
    .catch(() => null);
  return row && Date.parse(row.until) > now.getTime() ? row.until : null;
}

export async function rememberAction(db: TagDb, userId: string, kind: "reminder" | "automation" | "watcher", refId: string, label: string, now: Date): Promise<void> {
  await ensureControlTables(db);
  await db
    .prepare("INSERT OR REPLACE INTO last_actions (user_id, kind, ref_id, label, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(userId, kind, refId, label.slice(0, 120), now.toISOString())
    .run();
}

async function pause(db: TagDb, userId: string, args: string): Promise<string> {
  let text = args.trim();
  const resume = /^(off|resume)\b/i.test(text);
  if (resume) text = text.replace(/^(off|resume)\s*/i, "");
  if (!text) return "Say which one, or `/pause all`. To start again: `/pause resume all`.";
  const all = text.toLowerCase() === "all";
  const from = resume ? "paused" : "active";
  const to = resume ? "active" : "paused";
  const like = `%${all ? "" : text.replace(/[%_]/g, "")}%`;
  let count = 0;
  for (const [table, column] of [["automations", "title"], ["background_tasks", "label"]] as const) {
    const res = await db
      .prepare(`UPDATE ${table} SET status = ? WHERE user_id = ? AND status = ? AND ${column} LIKE ?`)
      .bind(to, userId, from, like)
      .run()
      .catch(() => ({ meta: { changes: 0 } }));
    count += res.meta?.changes ?? 0;
  }
  if (!count) return resume ? "Nothing paused matches that." : "I'm not running anything that matches that.";
  const things = count === 1 ? "1 routine or watcher" : `${count} routines and watchers`;
  return resume ? `Resumed ${things}.` : `Paused ${things}. \`/pause resume ${all ? "all" : text}\` starts them again.`;
}

async function undo(db: TagDb, userId: string, now: Date): Promise<string> {
  await ensureControlTables(db);
  const last = await db
    .prepare("SELECT kind, ref_id, label, created_at FROM last_actions WHERE user_id = ?")
    .bind(userId)
    .first<{ kind: string; ref_id: string; label: string; created_at: string }>();
  if (!last || now.getTime() - Date.parse(last.created_at) > 24 * 3600_000) {
    return "There's nothing from the last day that I can take back. Messages already sent can't be unsent.";
  }
  const sql =
    last.kind === "reminder"
      ? "UPDATE reminders SET status = 'cancelled' WHERE id = ? AND user_id = ?"
      : last.kind === "automation"
        ? "DELETE FROM automations WHERE id = ? AND user_id = ?"
        : "UPDATE background_tasks SET status = 'stopped' WHERE id = ? AND user_id = ?";
  await db.prepare(sql).bind(last.ref_id, userId).run();
  await db.prepare("DELETE FROM last_actions WHERE user_id = ?").bind(userId).run();
  const calendar = last.kind === "reminder" ? " If it reached your calendar, remove it there too." : "";
  return `Taken back: **${last.label}**.${calendar}`;
}

export const CONTROL_COMMANDS: ReadonlySet<string> = new Set(["focus", "pause", "undo", "look", "quiet"]);

export async function runControl(db: TagDb, userId: string, command: string, args: string, now: Date, timeZone: string): Promise<string> {
  await ensureControlTables(db);
  if (command === "pause") return pause(db, userId, args);
  if (command === "undo") return undo(db, userId, now);
  if (command === "look") return "Pick light, dark or system in the app: Settings, then Look.";
  if (command === "focus") {
    if (/^(off|stop|end)$/i.test(args.trim())) {
      // Whatever was waiting for focus to end is due now.
      const until = await focusingUntil(db, userId, now);
      if (until) {
        await db.prepare("UPDATE quiet_digest_queue SET deliver_after = ? WHERE user_id = ? AND deliver_after = ?").bind(now.toISOString(), userId, until).run().catch(() => {});
      }
      await db.prepare("DELETE FROM focus WHERE user_id = ?").bind(userId).run();
      return "Focus is off.";
    }
    const until = focusUntil(args, now, timeZone);
    if (!until) return "Say how long, like `/focus 45m`, or until when, like `/focus until 5pm`.";
    await db.prepare("INSERT OR REPLACE INTO focus (user_id, until) VALUES (?, ?)").bind(userId, until.toISOString()).run();
    const at = until.toLocaleTimeString("en-GB", { timeZone, hour: "2-digit", minute: "2-digit" });
    return `Holding everything until **${at}**, except what you marked \`#now\`. \`/focus off\` ends it sooner.`;
  }
  const change = quietChange(args);
  if (!change) return "Say the hours, like `/quiet 22 to 7`, or `/quiet off`.";
  const row = await db
    .prepare("SELECT timezone, quiet_start, quiet_end FROM user_preferences WHERE user_id = ?")
    .bind(userId)
    .first<{ timezone: string; quiet_start: number; quiet_end: number }>()
    .catch(() => null);
  const start = change.start ?? row?.quiet_start ?? 22;
  const end = change.end ?? row?.quiet_end ?? 7;
  await db
    .prepare(
      `INSERT INTO user_preferences (user_id, timezone, quiet_enabled, quiet_start, quiet_end, updated_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET quiet_enabled = excluded.quiet_enabled, quiet_start = excluded.quiet_start, quiet_end = excluded.quiet_end, updated_at = excluded.updated_at`
    )
    .bind(userId, row?.timezone || timeZone, change.enabled ? 1 : 0, start, end, now.toISOString())
    .run();
  const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;
  return change.enabled ? `Quiet hours are **${hh(start)} to ${hh(end)}**. Anything held goes in your morning brief.` : "Quiet hours are off.";
}
