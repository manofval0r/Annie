import { randomBytes } from "node:crypto";
import { decryptSecret, encryptSecret } from "./crypto.js";
import { ensurePlanTables } from "./plans.js";
import { siteMatches } from "./logins.js";

type Db = Parameters<typeof ensurePlanTables>[0];

/** The free plan has ten browser minutes a day for everyone, and waiting for a person uses them. */
export const TAKEOVERS_A_DAY = 3;

export interface OpenBrowser {
  sessionId: string;
  sites: string[];
  task: string;
}

/** Whether this person may still be handed a browser today: a real account, within the day's count. */
export async function mayTakeOver(db: Db, userId: string, now: Date): Promise<boolean> {
  await ensurePlanTables(db);
  const known = await db.prepare("SELECT id FROM users WHERE id = ? AND is_sandbox = 0").bind(userId).first();
  if (!known) return false;
  const row = await db.prepare("SELECT times FROM open_browsers WHERE user_id = ? AND day = ?").bind(userId, now.toISOString().slice(0, 10)).first<{ times: number }>();
  return Number(row?.times ?? 0) < TAKEOVERS_A_DAY;
}

/** Remembers the open browser, one a person. Returns the code for their link, which is no use once it has expired. */
export async function keepBrowser(db: Db, userId: string, open: OpenBrowser & { liveUrl?: string }, now: Date, ms: number): Promise<string> {
  await ensurePlanTables(db);
  const code = randomBytes(24).toString("hex");
  const day = now.toISOString().slice(0, 10);
  await db
    .prepare(
      `INSERT INTO open_browsers (user_id, session_id, sites, task, code, live_enc, expires_at, day, times) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (user_id) DO UPDATE SET session_id = excluded.session_id, sites = excluded.sites, task = excluded.task, code = excluded.code, live_enc = excluded.live_enc, expires_at = excluded.expires_at,
         times = CASE WHEN day = excluded.day THEN times + excluded.times ELSE excluded.times END, day = excluded.day`
    )
    .bind(userId, open.sessionId, JSON.stringify(open.sites), open.task, code, open.liveUrl ? encryptSecret(open.liveUrl) : "", new Date(now.getTime() + ms).toISOString(), day, open.liveUrl ? 1 : 0)
    .run();
  return code;
}

/** Takes the person's open browser, once: two messages at the same time cannot both drive it. */
export async function claimBrowser(db: Db, userId: string, now: Date, site?: string): Promise<OpenBrowser | null> {
  await ensurePlanTables(db);
  const row = await db
    .prepare("SELECT session_id, sites, task FROM open_browsers WHERE user_id = ? AND session_id != '' AND expires_at > ?")
    .bind(userId, now.toISOString())
    .first<{ session_id: string; sites: string; task: string }>();
  if (!row) return null;
  const sites = JSON.parse(row.sites) as string[];
  if (site && !sites.some((s) => siteMatches(s, site) || siteMatches(site, s))) return null;
  const mine = await db.prepare("UPDATE open_browsers SET session_id = '', live_enc = '', code = '' WHERE user_id = ? AND session_id = ?").bind(userId, row.session_id).run();
  return Number((mine as { meta?: { changes?: number } }).meta?.changes ?? 0) === 1 ? { sessionId: row.session_id, sites, task: row.task } : null;
}

/** Where a link leads: the site to name on the page, and the browser itself. Null once used up or expired. */
export async function browserByCode(db: Db, code: string, now: Date): Promise<{ site: string; liveUrl: string } | null> {
  if (!/^[a-f0-9]{48}$/.test(code)) return null;
  await ensurePlanTables(db);
  const row = await db.prepare("SELECT sites, live_enc FROM open_browsers WHERE code = ? AND live_enc != '' AND expires_at > ?").bind(code, now.toISOString()).first<{ sites: string; live_enc: string }>();
  if (!row) return null;
  const liveUrl = decryptSecret(row.live_enc);
  return /^https:\/\/live\.browser\.run\//.test(liveUrl) ? { site: (JSON.parse(row.sites) as string[]).at(-1) ?? "", liveUrl } : null;
}

/** "I'm done, carry on". Only means the browser when one is waiting. */
export const saysDone = (text: string) => /^(?:ok(?:ay)?,? )?(?:i'?m done|i am done|done|all done|finished|i(?:'ve| have)? (?:signed in|logged in|paid|finished))(?:[,.]? (?:please )?(?:carry on|continue|go on))?[.!]?$/i.test(text.trim());
export const saysLeave = (text: string) => /^(?:no,? )?(?:leave it|close the browser|stop the browser)[.!]?$/i.test(text.trim());

/** "I'll sign in myself on netflix.com: <task>", for someone who would rather not use the saved login. */
export function signsInAlone(text: string): { site: string; task: string } | null {
  const m = text.match(/^i'?ll sign in myself on ([a-z0-9.-]+\.[a-z]{2,}):\s*([\s\S]+)$/i);
  return m ? { site: m[1].toLowerCase(), task: m[2].trim() } : null;
}
