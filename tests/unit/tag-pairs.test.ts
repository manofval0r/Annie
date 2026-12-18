import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveDelivery } from "../../src/core/delivery-store.js";
import { signSessionToken } from "../../src/core/session.js";
import worker from "../../src/worker.js";

function makeD1() {
  const sql = new DatabaseSync(":memory:");
  for (const f of readdirSync("migrations").sort()) sql.exec(readFileSync(`migrations/${f}`, "utf8"));
  const stmt = (query: string, args: unknown[] = []) => ({
    bind: (...v: unknown[]) => stmt(query, v),
    first: async () => (sql.prepare(query).get(...(args as never[])) as never) ?? null,
    all: async () => ({ results: sql.prepare(query).all(...(args as never[])) as never[] }),
    run: async () => ({ meta: { changes: Number(sql.prepare(query).run(...(args as never[])).changes) } }),
  });
  return { sql, prepare: (q: string) => stmt(q) };
}

const HOOK = "https://discord.com/api/webhooks/123/abc";
let posts: string[] = [];
let fetched: string[] = [];
const realFetch = globalThis.fetch;

beforeEach(() => {
  posts = [];
  fetched = [];
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    fetched.push(url);
    if (url.startsWith(HOOK)) {
      posts.push(String(init?.body));
      return new Response(null, { status: 204 });
    }
    if (url.startsWith("https://router.project-osrm.org/")) {
      return Response.json({ routes: [{ duration: 1500, distance: 2000 }] });
    }
    return new Response("{}", { status: 404 });
  }) as never;
});
afterEach(() => {
  globalThis.fetch = realFetch;
  vi.useRealTimers();
});

function setup() {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-03-10T12:00:00Z"));
  const db = makeD1();
  const env = { DB: db } as never;
  const cookie = `annie_session=${signSessionToken("usr-a")}`;
  db.sql.exec("INSERT INTO users (id, email, name, created_at) VALUES ('usr-a', 'a@example.test', 'A', '2026-01-01')");
  db.sql.prepare("INSERT INTO notification_channels (id, user_id, channel, label, target, created_at) VALUES ('c1', 'usr-a', 'discord_webhook', 't', ?, '2026-01-01')").run(HOOK);
  db.sql.exec("INSERT INTO saved_places (id, user_id, label, address, lat, lon) VALUES ('p1', 'usr-a', 'home', 'x', 6.5, 3.3), ('p2', 'usr-a', 'school', 'y', 6.6, 3.4)");
  let n = 0;
  const say = async (text: string) => {
    const res = await worker.fetch(
      new Request("https://annie.test/message", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({ text, senderId: "x", messageId: `m${++n}`, timeZone: "UTC" }),
      }),
      env
    );
    return (await res.json()) as { reply: string; receipt?: string };
  };
  const beat = () => (worker as unknown as { scheduled: (c: unknown, e: unknown, x: unknown) => Promise<void> }).scheduled(null, env, null);
  const all = (q: string) => db.sql.prepare(q).all() as Array<Record<string, unknown>>;
  return { db, say, beat, all };
}

describe("a place on /cal", () => {
  it("says how long it takes and when to leave for what comes next", async () => {
    const { say } = setup();
    await say("remind me to sit the exam today at 4pm");
    const out = await say("/cal today #school");
    expect(out.reply).toContain("25 minutes");
    expect(out.reply).toContain("Leave by **15:35**");
  });

  it("says so when the travel time cannot be worked out", async () => {
    const { db, say } = setup();
    db.sql.exec("DELETE FROM saved_places WHERE label = 'home'");
    const out = await say("/cal today #school");
    expect(out.reply).toContain("couldn't work out the travel time");
  });
});

describe("a place on a routine", () => {
  it("adds the travel time to its alert", async () => {
    const { say, beat, db } = setup();
    await say("/automate every day at 1pm remind me to leave for class #school #discord");
    db.sql.exec("UPDATE automations SET next_run_at = '2026-03-10T11:59:00Z'");
    await beat();
    expect(posts.join(" ")).toContain("25 minutes to school");
  });
});

describe("repeat on a watcher", () => {
  async function watched(repeat: "daily" | "weekly", checkedAgoHours: number) {
    const ctx = setup();
    const at = new Date(Date.now() - checkedAgoHours * 3600_000).toISOString();
    ctx.db.sql
      .prepare("INSERT INTO background_tasks (id, user_id, url, label, channel, sender_id, status, last_hash, last_snippet, last_checked_at, change_count, created_at) VALUES ('wt-1', 'usr-a', 'https://example.com/page', 'p', 'web', 'x', 'active', 'h', 's', ?, 0, ?)")
      .run(at, at);
    await saveDelivery(ctx.db, "wt-1", "usr-a", { when: null, send: [], repeat, place: null });
    await ctx.beat();
    return fetched.some((u) => u.startsWith("https://example.com/page"));
  }

  it("leaves the page alone until the next day or week", async () => {
    expect(await watched("daily", 2)).toBe(false);
    expect(await watched("weekly", 48)).toBe(false);
  });

  it("checks again once that time has passed", async () => {
    expect(await watched("daily", 25)).toBe(true);
  });
});
