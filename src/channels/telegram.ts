import { timingSafeEqual } from "node:crypto";
import { isUrlAllowed } from "../core/policy.js";
import type { ActionButton, ChannelAdapter, NormalizedMessage } from "../core/types.js";

const TELEGRAM_BOT_TOKEN_RE = /^\d+:[A-Za-z0-9_-]+$/;

interface TelegramUpdate {
  message?: {
    message_id?: number;
    date?: number;
    text?: string;
    chat?: { id?: number | string };
  };
}

/** Converts Markdown pipe tables into mobile-friendly bullet lines for chat apps that don't render tables. */
export function flattenMarkdownTables(md: string): string {
  const lines = md.split(/\r?\n/);
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const next = lines[i + 1];
    const isTableHeader =
      line.trim().startsWith("|") &&
      line.trim().endsWith("|") &&
      typeof next === "string" &&
      /^\s*\|(?:\s*:?-{2,}:?\s*\|)+\s*$/.test(next);
    if (!isTableHeader) {
      out.push(line);
      i += 1;
      continue;
    }
    i += 2; // skip header + separator
    while (i < lines.length && lines[i].trim().startsWith("|") && lines[i].trim().endsWith("|")) {
      const cells = lines[i]
        .trim()
        .slice(1, -1)
        .split("|")
        .map((c) => c.trim())
        .filter(Boolean);
      if (cells.length === 1) {
        out.push(`• **${cells[0].replace(/\*\*/g, "")}**`);
      } else if (cells.length === 2) {
        out.push(`• **${cells[0].replace(/\*\*/g, "")}** — ${cells[1]}`);
      } else if (cells.length >= 3) {
        const [c1, c2, ...rest] = cells;
        // If first column is a short date (e.g. "Dec 18") and second is the title, put title first
        const firstIsDate = /^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|\d{4}-\d{2}-\d{2})/i.test(c1);
        if (firstIsDate) {
          out.push(`• **${c2.replace(/\*\*/g, "")}** (${c1}) — ${rest.join(" · ")}`);
        } else {
          out.push(`• **${c1.replace(/\*\*/g, "")}** (${c2}) — ${rest.join(" · ")}`);
        }
      }
      i += 1;
    }
  }
  return out.join("\n");
}

export function markdownToTelegramHtml(md: string): string {
  const normalized = flattenMarkdownTables(md)
    .replace(/^#{1,4}\s+(.+)$/gm, "**$1**")
    .replace(/^[-*]\s+/gm, "• ");
  // Escape HTML first, then convert safe Markdown constructs to Telegram HTML
  const escaped = normalized
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return escaped
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2">$1</a>')
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
    .replace(/(^|[\s(])\*([^*]+)\*/g, "$1<i>$2</i>");
}

function stripMarkdownPlain(md: string): string {
  return flattenMarkdownTables(md)
    .replace(/^#{1,4}\s+/gm, "")
    .replace(/^[-*]\s+/gm, "• ")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, "$1 ($2)")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1");
}

export type ParsedTelegramCallback =
  | { kind: "peer_approve" | "peer_decline"; id: string }
  | { kind: "apr_yes" | "apr_no"; id: string }
  | { kind: "turn_act"; id: string };

export function parseTelegramCallbackData(data?: string): ParsedTelegramCallback | null {
  if (!data) return null;
  const m = data.trim().match(/^(peer_approve|peer_decline|apr_yes|apr_no|turn_act):([A-Za-z0-9_-]{3,40})$/);
  if (!m) return null;
  return { kind: m[1] as ParsedTelegramCallback["kind"], id: m[2] };
}

export async function answerTelegramCallback(callbackQueryId: string, text: string): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token || !TELEGRAM_BOT_TOKEN_RE.test(token) || !callbackQueryId) return;
  const url = `https://api.telegram.org/bot${token}/answerCallbackQuery`;
  if (!isUrlAllowed(url).allowed) return;
  try {
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ callback_query_id: callbackQueryId, text: text.slice(0, 180) }),
      signal: AbortSignal.timeout(4_000),
      redirect: "manual",
    });
  } catch {
    // non-fatal
  }
}

export async function editTelegramMessage(chatId: string | number, messageId: number, text: string): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token || !TELEGRAM_BOT_TOKEN_RE.test(token) || !Number.isFinite(messageId)) return;
  const url = `https://api.telegram.org/bot${token}/editMessageText`;
  if (!isUrlAllowed(url).allowed) return;
  try {
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: String(chatId),
        message_id: messageId,
        text: markdownToTelegramHtml(text),
        parse_mode: "HTML",
      }),
      signal: AbortSignal.timeout(4_000),
      redirect: "manual",
    });
  } catch {
    // non-fatal
  }
}

/**
 * Sets an emoji reaction on a Telegram message (e.g. 👀 while working, 👍 when done).
 * Best-effort: never throws if Telegram rejects a reaction in a chat.
 */
export async function setTelegramReaction(chatId: string, messageId: number | string, emoji: string): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const numId = typeof messageId === "number" ? messageId : Number(String(messageId).replace(/^tg-/, ""));
  if (!token || !TELEGRAM_BOT_TOKEN_RE.test(token) || !Number.isFinite(numId) || numId <= 0) return;
  const url = `https://api.telegram.org/bot${token}/setMessageReaction`;
  if (!isUrlAllowed(url).allowed) return;
  try {
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        message_id: numId,
        reaction: [{ type: "emoji", emoji }],
      }),
      signal: AbortSignal.timeout(4_000),
      redirect: "manual",
    });
  } catch {
    // non-fatal
  }
}

/** Sends a file into a chat, so it opens in Telegram itself. */
export async function sendTelegramDocument(chatId: string, name: string, data: Uint8Array<ArrayBuffer>, mime: string): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return;
  const form = new FormData();
  form.append("chat_id", chatId);
  form.append("document", new Blob([data], { type: mime }), name);
  await fetch(`https://api.telegram.org/bot${token}/sendDocument`, { method: "POST", body: form, signal: AbortSignal.timeout(15_000) }).catch(() => {});
}

/** Green for yes and red for no, so an approval is hard to press by mistake. */
const toneOf = (label: string) => (/^(?:yes|approve|confirm|send)\b/i.test(label) ? { style: "success" } : /^(?:no|decline|cancel|don'?t)\b/i.test(label) ? { style: "danger" } : {});

/**
 * Shows the answer as it is written, in a private chat. Telegram drops a draft by itself, and the real message takes
 * its place, so a draft that fails to show loses nothing.
 */
export function telegramDraft(chatId: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  // A group has a negative number, and takes no drafts.
  const works = Boolean(token && TELEGRAM_BOT_TOKEN_RE.test(token)) && /^\d+$/.test(chatId);
  const draftId = Math.floor(Math.random() * 2_000_000_000) + 1;
  let last = 0;
  let off = !works;
  let written = "";
  const show = (text: string) => {
    if (off || !text.trim() || Date.now() - last < 1_000) return;
    last = Date.now();
    void fetch(`https://api.telegram.org/bot${token}/sendMessageDraft`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: Number(chatId), draft_id: draftId, text: stripMarkdownPlain(text).slice(0, 4000) }),
      signal: AbortSignal.timeout(4_000),
      redirect: "manual",
    })
      .then((r) => {
        if (!r.ok) off = true;
      })
      .catch(() => {
        off = true;
      });
  };
  return {
    step: (label = "") => show(label && `${label}…`),
    delta: (chunk: string) => show((written += chunk)),
    /** Nothing may be drawn over the real answer. */
    stop: () => {
      off = true;
    },
  };
}

export const telegramAdapter: ChannelAdapter = {
  channel: "telegram",

  verifySignature(headers: Headers): boolean {
    const expected = process.env.TELEGRAM_WEBHOOK_SECRET;
    if (!expected) return false; // fail closed when webhook secret is unset
    const provided = headers.get("x-telegram-bot-api-secret-token") || "";
    const a = Buffer.from(provided, "utf8");
    const b = Buffer.from(expected, "utf8");
    return a.length === b.length && timingSafeEqual(a, b);
  },

  normalize(rawPayload: unknown): NormalizedMessage {
    const update = rawPayload as TelegramUpdate;
    const msg = update?.message;
    const chatId = msg?.chat?.id;
    const text = msg?.text?.trim();
    if (!chatId || !text) {
      throw new Error("Telegram update missing chat.id or text");
    }
    return {
      channel: "telegram",
      senderId: String(chatId),
      text,
      messageId: `tg-${msg.message_id ?? Date.now()}`,
      timestamp: msg.date ? new Date(msg.date * 1000).toISOString() : new Date().toISOString(),
    };
  },

  async sendReply(senderId: string, text: string, buttons?: ActionButton[], choices?: string[]): Promise<void> {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    if (!token) return;
    if (!TELEGRAM_BOT_TOKEN_RE.test(token)) {
      throw new Error("Invalid TELEGRAM_BOT_TOKEN format");
    }
    const url = `https://api.telegram.org/bot${token}/sendMessage`;
    const check = isUrlAllowed(url);
    if (!check.allowed) throw new Error(`SSRF blocked Telegram: ${check.reason}`);

    const body: Record<string, unknown> = {
      chat_id: senderId,
      text: markdownToTelegramHtml(text),
      parse_mode: "HTML",
      disable_web_page_preview: true,
    };
    if (buttons && buttons.length > 0) {
      body.reply_markup = {
        inline_keyboard: [
          buttons.map((b) =>
            b.url?.startsWith("https://")
              ? { text: b.label, url: b.url }
              : { text: b.label, callback_data: b.action.slice(0, 64), ...toneOf(b.label) }
          ),
        ],
      };
    }
    // A tap on one of these sends its words, so a choice works here as it does in the app. They go away after one use.
    else if (choices?.length) body.reply_markup = { keyboard: choices.slice(0, 4).map((text) => [{ text, ...toneOf(text) }]), one_time_keyboard: true, resize_keyboard: true };
    else body.reply_markup = { remove_keyboard: true };

    let res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8_000),
      redirect: "manual",
    });
    if (res.status === 400) {
      // Fallback to clean plain text if Telegram rejects any HTML markup
      delete body.parse_mode;
      body.text = stripMarkdownPlain(text);
      res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(8_000),
        redirect: "manual",
      });
    }
    if (!res.ok) console.warn(`Telegram sendReply returned HTTP ${res.status}`);
  },
};
