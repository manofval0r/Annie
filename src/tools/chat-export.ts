/**
 * A chat as one file: Markdown, plain text or JSON, each message with its time in the reader's own
 * zone. Made on the server so web, Android and every future client produce the same file.
 */
export type ChatFormat = "md" | "txt" | "json";
export type ChatRow = { role: string; text: string; channel: string | null; ts: string };

const MIME: Record<ChatFormat, string> = { md: "text/markdown", txt: "text/plain", json: "application/json" };

function zoneOr(tz: string): string {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: tz });
    return tz;
  } catch {
    return "UTC";
  }
}

/** "2026-12-20 14:05", which sorts and reads the same everywhere. */
function stamp(iso: string, timeZone: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("sv-SE", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(d);
}

/** Markdown read as it would look: no stars, hashes or table pipes. */
function plain(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, "$1 ($2)")
    .replace(/^\s*\|?[-: |]{3,}\|?\s*$\n?/gm, "")
    .replace(/^\|(.*)\|\s*$/gm, (_, row: string) => row.split("|").map((c) => c.trim()).join(" · "))
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*|__|`/g, "");
}

export function chatFile(rows: ChatRow[], format: ChatFormat, tz: string, now = new Date()): { name: string; type: string; body: string } {
  const timeZone = zoneOr(tz);
  const messages = rows.map((r) => ({
    at: r.ts,
    localTime: stamp(r.ts, timeZone),
    from: r.role === "user" ? "You" : "Annie",
    channel: r.channel ?? "web",
    text: r.text,
  }));
  const body =
    format === "json"
      ? JSON.stringify({ exportedAt: now.toISOString(), timeZone, messages }, null, 2)
      : format === "md"
        ? `# Chat with Annie\n\nTimes are in ${timeZone}.\n\n${messages.map((m) => `**${m.from}** · ${m.localTime} · ${m.channel}\n\n${m.text}`).join("\n\n---\n\n")}\n`
        : `Chat with Annie (times in ${timeZone})\n\n${messages.map((m) => `[${m.localTime}] ${m.from}: ${plain(m.text)}`).join("\n\n")}\n`;
  return { name: `annie-chat-${stamp(now.toISOString(), timeZone).slice(0, 10)}.${format}`, type: `${MIME[format]}; charset=utf-8`, body };
}
