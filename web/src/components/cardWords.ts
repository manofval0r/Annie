export function safeHref(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed.startsWith("/auth/") || trimmed.startsWith("/api/")) return trimmed;
  try {
    const u = new URL(trimmed);
    if (u.protocol === "https:" || u.protocol === "http:" || u.protocol === "mailto:") {
      return u.toString();
    }
  } catch {
    // reject malformed or unsafe URLs
  }
  return null;
}

/** A sender or a folder is worth a heading. Anything else is the person's own words coming back at them. The app does the same (ui.rs). */
export function emailHeading(label: string | undefined, count: number): string {
  if (!label || label === "Unread") return `${count} unread`;
  if (/^(Recent|Promotions|Updates|Social|Starred|Jobs|Bills & Orders|From \S+)$/.test(label)) return label;
  return `${count} email${count === 1 ? "" : "s"}`;
}

const KINDS: Record<string, string> = {
  commute: "Time to go", cron_routine: "Repeating task", holiday_greeting: "Holiday greeting", scheduled_message: "Scheduled message",
  condition_watch: "Alert", agent_task: "Task for Annie", webhook_routine: "Webhook",
};

/** What an automation is called. The server often names it with the start of the request, which is already on screen. */
export function automationTitle(title: string, kind: string, asked = ""): string {
  const plain = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  return title && !plain(asked).startsWith(plain(title)) ? title : KINDS[kind] ?? "Automation";
}
