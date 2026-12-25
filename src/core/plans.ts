/** The slice of D1 used here. */
interface Statement {
  bind(...values: unknown[]): Statement;
  first<T = unknown>(): Promise<T | null>;
  all<T = unknown>(): Promise<{ results?: T[] }>;
  run(): Promise<unknown>;
}
interface D1Database {
  prepare(query: string): Statement;
}

/**
 * Model tokens a day and a week on each plan. A reply costs about 2,000 to 3,000. These are generous
 * for one person testing: a free Groq key carries about 200,000 a day for everyone, with Gemini
 * behind it, and built-in rules answer when both run out. Commands that need no model cost nothing.
 */
export const PLANS = {
  base: { day: 80_000, week: 400_000 },
  pro: { day: 200_000, week: 1_000_000 },
  max: { day: 500_000, week: 2_500_000 },
} as const;
export type Plan = keyof typeof PLANS;

/** How many different emails one account may put on the waitlist. */
const WAITLIST_PER_USER = 5;

const ready = new WeakSet<D1Database>();
export async function ensurePlanTables(db: D1Database): Promise<void> {
  if (ready.has(db)) return;
  await db.prepare("CREATE TABLE IF NOT EXISTS user_plans (email TEXT PRIMARY KEY, plan TEXT NOT NULL, owner INTEGER NOT NULL DEFAULT 0)").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS usage_days (user_id TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (user_id, day))").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS waitlist (email TEXT PRIMARY KEY, user_id TEXT NOT NULL, plan TEXT NOT NULL, created_at TEXT NOT NULL)").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS preferred_names (user_id TEXT PRIMARY KEY, name TEXT NOT NULL)").run();
  // No longer written; kept so that deleting an account still clears what older versions put here.
  await db.prepare("CREATE TABLE IF NOT EXISTS shown_emails (user_id TEXT PRIMARY KEY, ids TEXT NOT NULL)").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS on_screen (user_id TEXT PRIMARY KEY, lists TEXT NOT NULL, at TEXT NOT NULL)").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS settled (user_id TEXT PRIMARY KEY, topic TEXT NOT NULL, facts TEXT NOT NULL, at TEXT NOT NULL)").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS documents (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT NOT NULL, format TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL)").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS about_me (user_id TEXT PRIMARY KEY, city TEXT NOT NULL, cinema TEXT NOT NULL, state TEXT NOT NULL DEFAULT '')").run();
  // Tables made before there was a state. It fails when the column is there, which is fine.
  await db.prepare("ALTER TABLE about_me ADD COLUMN state TEXT NOT NULL DEFAULT ''").run().catch(() => {});
  await db.prepare("CREATE TABLE IF NOT EXISTS saved_logins (user_id TEXT NOT NULL, site TEXT NOT NULL, username_enc TEXT NOT NULL, password_enc TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (user_id, site))").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS list_items (user_id TEXT NOT NULL, list TEXT NOT NULL, item TEXT NOT NULL COLLATE NOCASE, created_at TEXT NOT NULL, PRIMARY KEY (user_id, list, item))").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS recent_files (user_id TEXT PRIMARY KEY, block TEXT NOT NULL, created_at TEXT NOT NULL)").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS open_browsers (user_id TEXT PRIMARY KEY, session_id TEXT NOT NULL, sites TEXT NOT NULL, task TEXT NOT NULL, code TEXT NOT NULL, live_enc TEXT NOT NULL, expires_at TEXT NOT NULL, day TEXT NOT NULL, times INTEGER NOT NULL)").run();
  ready.add(db);
}

/** Plans belong to a signed-in email; guests are always on base. */
export async function planOf(db: D1Database, userId: string): Promise<{ plan: Plan; owner: boolean }> {
  await ensurePlanTables(db);
  const row = await db
    .prepare("SELECT p.plan, p.owner FROM users u JOIN user_plans p ON p.email = lower(u.email) WHERE u.id = ? AND u.is_sandbox = 0")
    .bind(userId)
    .first<{ plan: string; owner: number }>();
  const plan = row && row.plan in PLANS ? (row.plan as Plan) : "base";
  return { plan, owner: row?.owner === 1 };
}

const DAY_MS = 86_400_000;
const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Days are UTC and weeks start on Monday. */
export async function usageOf(db: D1Database, userId: string, now = new Date()) {
  const { plan, owner } = await planOf(db, userId);
  const midnight = Date.parse(`${dayOf(now.getTime())}T00:00:00Z`);
  const monday = midnight - ((now.getUTCDay() + 6) % 7) * DAY_MS;
  const row = await db
    .prepare("SELECT COALESCE(SUM(CASE WHEN day = ? THEN n END), 0) AS today, COALESCE(SUM(n), 0) AS week FROM usage_days WHERE user_id = ? AND day >= ?")
    .bind(dayOf(midnight), userId, dayOf(monday))
    .first<{ today: number; week: number }>();
  return {
    plan,
    owner,
    day: { used: Number(row?.today ?? 0), limit: PLANS[plan].day, resetsAt: new Date(midnight + DAY_MS).toISOString() },
    week: { used: Number(row?.week ?? 0), limit: PLANS[plan].week, resetsAt: new Date(monday + 7 * DAY_MS).toISOString() },
  };
}

/** Which limit is used up, if either. */
export async function spentUp(db: D1Database, userId: string, now = new Date()): Promise<"day" | "week" | null> {
  const u = await usageOf(db, userId, now);
  if (u.week.used >= u.week.limit) return "week";
  return u.day.used >= u.day.limit ? "day" : null;
}

export async function addTokens(db: D1Database, userId: string, tokens: number, now = new Date()): Promise<void> {
  if (!(tokens > 0)) return;
  await ensurePlanTables(db);
  await db
    .prepare("INSERT INTO usage_days (user_id, day, n) VALUES (?, ?, ?) ON CONFLICT (user_id, day) DO UPDATE SET n = n + excluded.n")
    .bind(userId, dayOf(now.getTime()), Math.round(tokens))
    .run();
}

/** What Annie calls this person. Kept by account id, so two people may share a name. */
export async function preferredName(db: D1Database, userId: string): Promise<string | null> {
  await ensurePlanTables(db);
  const row = await db.prepare("SELECT name FROM preferred_names WHERE user_id = ?").bind(userId).first<{ name: string }>();
  return row?.name ?? null;
}

export async function setPreferredName(db: D1Database, userId: string, raw: string): Promise<string | null> {
  const name = raw.replace(/[\p{Cc}\s]+/gu, " ").trim().slice(0, 40);
  if (!name) return null;
  await ensurePlanTables(db);
  await db.prepare("INSERT INTO preferred_names (user_id, name) VALUES (?, ?) ON CONFLICT (user_id) DO UPDATE SET name = excluded.name").bind(userId, name).run();
  return name;
}

const PLAN_NAMES: Record<Plan, string> = { base: "Base", pro: "Pro", max: "Max" };

/** The plan and how much of it is left, in words. */
export function planLine(u: Awaited<ReturnType<typeof usageOf>>): string {
  const left = (a: { used: number; limit: number }) => `${Math.max(0, Math.round((1 - a.used / a.limit) * 100))}%`;
  const top = u.plan === "max" ? " It is the highest plan, so never suggest upgrading." : "";
  return `The person is on the ${PLAN_NAMES[u.plan]} plan, with ${left(u.day)} of today's usage and ${left(u.week)} of this week's left.${top}`;
}

/** "What plan am I on?" and the like, answered from the record rather than by a model. */
export const asksAboutPlan = (text: string) =>
  /^(?:(?:what|which) plan (?:am i on|do i have|is this)|what(?:'s| is) my (?:plan|usage)|how much (?:usage|of my (?:plan|limit)) (?:do i have |is )?left)\s*[?.!]*$/i.test(text.trim());

export async function joinWaitlist(db: D1Database, userId: string, email: string, plan: string): Promise<"ok" | "bad" | "full"> {
  const address = email.trim().toLowerCase();
  if (address.length > 254 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(address) || (plan !== "pro" && plan !== "max")) return "bad";
  await ensurePlanTables(db);
  const mine = await db.prepare("SELECT COUNT(*) AS n FROM waitlist WHERE user_id = ? AND email <> ?").bind(userId, address).first<{ n: number }>();
  if (Number(mine?.n ?? 0) >= WAITLIST_PER_USER) return "full";
  // Whoever added an address first keeps it, so nobody can rewrite another person's entry.
  await db
    .prepare("INSERT INTO waitlist (email, user_id, plan, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (email) DO UPDATE SET plan = excluded.plan WHERE waitlist.user_id = excluded.user_id")
    .bind(address, userId, plan, new Date().toISOString())
    .run();
  return "ok";
}

export async function waitlist(db: D1Database): Promise<Array<{ email: string; plan: string; createdAt: string }>> {
  await ensurePlanTables(db);
  const rows = await db.prepare("SELECT email, plan, created_at AS createdAt FROM waitlist ORDER BY created_at DESC LIMIT 500").all<{ email: string; plan: string; createdAt: string }>();
  return rows.results ?? [];
}

export interface About {
  state: string;
  city: string;
  cinema: string;
}

const STATES = /^(?:abia|adamawa|akwa ibom|anambra|bauchi|bayelsa|benue|borno|cross river|delta|ebonyi|edo|ekiti|enugu|gombe|imo|jigawa|kaduna|kano|katsina|kebbi|kogi|kwara|lagos|nasarawa|niger|ogun|ondo|osun|oyo|plateau|rivers|sokoto|taraba|yobe|zamfara|fct|abuja|federal capital territory)(?: state)?$/i;
/** Where they live, for the weather and "near me": the city, or else the state. "Rivers" alone would be looked up anywhere. */
export function homeOf(about: Pick<About, "city" | "state">): string {
  if (about.city) return about.city;
  return /^(?:fct|abuja|federal capital territory)\b/i.test(about.state) ? "Abuja, Nigeria" : STATES.test(about.state) ? `${about.state}, Nigeria` : about.state;
}

export async function aboutMe(db: Parameters<typeof ensurePlanTables>[0], userId: string): Promise<About> {
  await ensurePlanTables(db);
  const row = await db.prepare("SELECT state, city, cinema FROM about_me WHERE user_id = ?").bind(userId).first<About>();
  return row ?? { state: "", city: "", cinema: "" };
}

export async function saveAboutMe(db: Parameters<typeof ensurePlanTables>[0], userId: string, about: { state?: unknown; city?: unknown; cinema?: unknown }): Promise<About> {
  const was = await aboutMe(db, userId);
  const clean = (v: unknown, old: string) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 60) : old);
  const next = { state: clean(about.state, was.state), city: clean(about.city, was.city), cinema: clean(about.cinema, was.cinema) };
  await db.prepare("INSERT INTO about_me (user_id, state, city, cinema) VALUES (?, ?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET state = excluded.state, city = excluded.city, cinema = excluded.cinema").bind(userId, next.state, next.city, next.cinema).run();
  return next;
}
