import { Buffer } from "node:buffer";
import { ensurePlanTables } from "../core/plans.js";

type Db = Parameters<typeof ensurePlanTables>[0];
export interface GmailPart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailPart[];
}

const PLACE: Record<string, number> = { second: 1, "2nd": 1, third: 2, "3rd": 2, fourth: 3, "4th": 3, fifth: 4, "5th": 4, sixth: 5, "6th": 5 };

/** Which email one asks to have read, counting from the top of the last list. Null if not one email. */
export function askedEmail(text: string): { place: number; from: string } | null {
  const m = text.match(
    /\b(?:summari[sz]e|sum up|gist of|tl;?dr|what does|what's in|read|open)\b.{0,30}?\b(this|that|the|latest|last|newest|first|1st|second|2nd|third|3rd|fourth|4th|fifth|5th|sixth|6th)\s+(?:(?:latest|newest|last|unread)\s+)?e-?mail\b(?:\s+from\s+([\w.@-]{2,40}))?/i
  );
  return m ? { place: PLACE[m[1].toLowerCase()] ?? 0, from: m[2] ?? "" } : null;
}

/** "Summarise it" or "what does the second one say", straight after talk of email. */
export function followUpEmail(text: string, previous: string | undefined): { place: number; from: string } | null {
  if (!previous || !/\be-?mails?\b|\binbox\b|\bgmail\b/i.test(previous)) return null;
  const m = text
    .trim()
    .match(/^(?:please\s+)?(?:summari[sz]e|read|open|tell me (?:more )?about|what does)\s+(?:it|that(?: one)?|this(?: one)?|the (first|second|third|fourth|fifth|sixth|latest|last) one)(?:\s+say)?[.?!]*$/i);
  return m ? { place: PLACE[(m[1] ?? "").toLowerCase()] ?? 0, from: "" } : null;
}

function find(part: GmailPart | undefined, type: string): string {
  if (!part) return "";
  if (part.mimeType === type && part.body?.data) return Buffer.from(part.body.data, "base64url").toString("utf8");
  for (const p of part.parts ?? []) {
    const found = find(p, type);
    if (found) return found;
  }
  return "";
}

/** The words of an email: its plain text, or its HTML with the markup taken off. */
export function emailText(payload: GmailPart | undefined): string {
  const text =
    find(payload, "text/plain") ||
    find(payload, "text/html")
      .replace(/<(style|script|head)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&");
  return text.replace(/https?:\/\/\S{60,}/g, "(link)").replace(/\s+/g, " ").trim();
}

/** Remembers the list just shown, so "the second email" means something. */
export async function rememberShown(db: Db, userId: string, ids: string[]): Promise<void> {
  await ensurePlanTables(db);
  await db.prepare("INSERT INTO shown_emails (user_id, ids) VALUES (?, ?) ON CONFLICT (user_id) DO UPDATE SET ids = excluded.ids").bind(userId, JSON.stringify(ids)).run();
}

export async function shownEmails(db: Db, userId: string): Promise<string[]> {
  await ensurePlanTables(db);
  const row = await db.prepare("SELECT ids FROM shown_emails WHERE user_id = ?").bind(userId).first<{ ids: string }>();
  return row ? (JSON.parse(row.ids) as string[]) : [];
}
