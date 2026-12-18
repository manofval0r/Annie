import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
const realFetch = globalThis.fetch;

beforeEach(() => {
  posts = [];
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith(HOOK)) {
      posts.push(String(init?.body));
      return new Response(null, { status: 204 });
    }
    return new Response("{}", { status: 404 });
  }) as never;
});
afterEach(() => {
  globalThis.fetch = realFetch;
  vi.useRealTimers();
});

function setup() {
  const db = makeD1();
  const env = { DB: db } as never;
  const cookie = `annie_session=${signSessionToken("usr-a")}`;
  db.sql.exec("INSERT INTO users (id, email, name, created_at) VALUES ('usr-a', 'a@example.test', 'A', '2026-01-01')");
  db.sql.prepare("INSERT INTO notification_channels (id, user_id, channel, label, target, created_at) VALUES ('c1', 'usr-a', 'discord_webhook', 't', ?, '2026-01-01')").run(HOOK);
  db.sql.exec("INSERT INTO user_preferences (user_id, timezone, quiet_enabled, quiet_start, quiet_end, updated_at) VALUES ('usr-a', 'UTC', 1, 22, 7, '2026-01-01')");
  let n = 0;
  const say = async (text: string) => {
    const res = await worker.fetch(
      new Request("https://annie.test/message", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({ text, senderId: "x", messageId: `m${++n}` }),
      }),
      env
    );
    return (await res.json()) as { reply: string; receipt?: string };
  };
  const beat = () => (worker as unknown as { scheduled: (c: unknown, e: unknown, x: unknown) => Promise<void> }).scheduled(null, env, null);
  const all = (q: string) => db.sql.prepare(q).all() as Array<Record<string, unknown>>;
  return { db, say, beat, all };
}

describe("send tags on an answer", () => {
  it("delivers the reply there and says so", async () => {
    const { say } = setup();
    const out = await say("thanks #discord");
    expect(out.receipt).toBe("Sent to Discord.");
    expect(out.reply).toContain("_Sent to Discord._");
    expect(posts).toHaveLength(1);
  });

  it("says when a place is not connected, and still answers", async () => {
    const { say } = setup();
    const out = await say("thanks #telegram");
    expect(out.receipt).toBe("I couldn't reach Telegram: connect it in Settings.");
    expect(posts).toHaveLength(0);
  });

  it("does nothing extra without tags", async () => {
    const { say } = setup();
    const out = await say("thanks");
    expect(out.receipt).toBeUndefined();
    expect(posts).toHaveLength(0);
  });
});

describe("timing tags on a reminder", () => {
  async function remindAt9(tag: string) {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-03-10T12:00:00Z"));
    const s = setup();
    const out = await s.say(`remind me to stretch tomorrow at 9am ${tag}`);
    const [rem] = s.all("SELECT id, title, notify_at FROM reminders");
    return { ...s, out, rem };
  }

  it("keeps the tag out of the title and remembers it", async () => {
    const { out, rem, all } = await remindAt9("#later");
    expect(String(rem.title)).not.toContain("#");
    expect(out.receipt).toBe("No buzz: it goes in your morning brief.");
    expect(all("SELECT ref_id, when_tag FROM delivery_tags")).toEqual([{ ref_id: rem.id, when_tag: "later" }]);
  });

  it("#later holds it, then sends it once with the morning brief", async () => {
    const { rem, beat, all } = await remindAt9("#later #discord");
    vi.setSystemTime(new Date(Date.parse(String(rem.notify_at)) + 1000));
    await beat();
    expect(posts).toHaveLength(0);
    expect(all("SELECT id FROM quiet_digest_queue")).toHaveLength(1);
    vi.setSystemTime(new Date("2026-03-12T07:01:00Z"));
    await beat();
    await beat();
    expect(posts).toHaveLength(1);
    expect(all("SELECT id FROM quiet_digest_queue")).toHaveLength(0);
  });

  it("#now gets through quiet hours; without it the same alert waits", async () => {
    for (const [tag, sent] of [["#now #discord", 1], ["#discord", 0]] as const) {
      posts = [];
      const { db, beat, all } = await remindAt9(tag);
      // Move the alert into the night.
      db.sql.exec("UPDATE reminders SET notify_at = '2026-03-10T23:30:00Z'");
      vi.setSystemTime(new Date("2026-03-10T23:31:00Z"));
      await beat();
      expect(posts, tag).toHaveLength(sent);
      expect(all("SELECT id FROM quiet_digest_queue"), tag).toHaveLength(1 - sent);
      vi.useRealTimers();
    }
  });
});

describe("timing tags on a routine", () => {
  it("are remembered against the routine", async () => {
    const { say, all } = setup();
    const out = await say("/automate every day at 8am remind me to drink water #later");
    const [auto] = all("SELECT id, title FROM automations");
    expect(String(auto.title)).not.toContain("#");
    expect(all("SELECT ref_id, when_tag FROM delivery_tags")).toEqual([{ ref_id: auto.id, when_tag: "later" }]);
    expect(out.receipt).toContain("morning brief");
  });
});

describe("repeat and place tags on a reminder", () => {
  it("#daily keeps the reminder coming, at the same time each day", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-03-10T12:00:00Z"));
    const { say, beat, all } = setup();
    const out = await say("remind me to stretch tomorrow at 9am #daily #discord");
    expect(out.receipt).toContain("It repeats every day.");
    const [first] = all("SELECT event_at, notify_at FROM reminders");
    vi.setSystemTime(new Date(Date.parse(String(first.notify_at)) + 1000));
    await beat();
    await beat();
    const [next] = all("SELECT event_at, status FROM reminders");
    expect(next.status).toBe("scheduled");
    expect(Date.parse(String(next.event_at)) - Date.parse(String(first.event_at))).toBe(86_400_000);
    expect(posts).toHaveLength(1);
  });

  it("a saved place becomes the reminder's place", async () => {
    const { db, say, all } = setup();
    db.sql.exec("INSERT INTO saved_places (id, user_id, label, address, lat, lon) VALUES ('p1', 'usr-a', 'school', 'x', 1, 1)");
    await say("remind me to hand in the form tomorrow at 9am #school");
    const [r] = all("SELECT title, location_label FROM reminders");
    expect(r.location_label).toBe("school");
    expect(String(r.title)).not.toContain("#");
  });
});
