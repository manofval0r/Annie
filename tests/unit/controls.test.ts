import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clockMinutes, focusUntil, quietChange } from "../../src/core/controls.js";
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

afterEach(() => vi.useRealTimers());

function setup() {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-03-10T12:00:00Z"));
  const db = makeD1();
  const env = { DB: db } as never;
  const cookie = `annie_session=${signSessionToken("usr-a")}`;
  db.sql.exec("INSERT INTO users (id, email, name, created_at) VALUES ('usr-a', 'a@example.test', 'A', '2026-01-01')");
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
    return ((await res.json()) as { reply: string }).reply;
  };
  const beat = () => (worker as unknown as { scheduled: (c: unknown, e: unknown, x: unknown) => Promise<void> }).scheduled(null, env, null);
  const all = (q: string) => db.sql.prepare(q).all() as Array<Record<string, unknown>>;
  return { db, say, beat, all };
}

describe("reading times", () => {
  it("understands clock words and spans", () => {
    expect(clockMinutes("9:30pm")).toBe(21 * 60 + 30);
    expect(clockMinutes("12am")).toBe(0);
    expect(clockMinutes("25")).toBeNull();
    const now = new Date("2026-03-10T12:00:00Z");
    expect(focusUntil("45m", now, "UTC")?.toISOString()).toBe("2026-03-10T12:45:00.000Z");
    expect(focusUntil("", now, "UTC")?.toISOString()).toBe("2026-03-10T13:00:00.000Z");
    expect(focusUntil("until 5pm", now, "UTC")?.toISOString()).toBe("2026-03-10T17:00:00.000Z");
    expect(focusUntil("until 9am", now, "UTC")?.toISOString()).toBe("2026-03-11T09:00:00.000Z");
    expect(focusUntil("forever", now, "UTC")).toBeNull();
    expect(focusUntil("900h", now, "UTC")).toBeNull();
  });

  it("reads quiet hours both ways", () => {
    expect(quietChange("10pm-6am")).toEqual({ enabled: true, start: 22, end: 6 });
    expect(quietChange("from 23 to 7")).toEqual({ enabled: true, start: 23, end: 7 });
    expect(quietChange("off")).toEqual({ enabled: false });
    expect(quietChange("7 to 7")).toBeNull();
    expect(quietChange("later")).toBeNull();
  });
});

describe("/quiet sets the hours", () => {
  it("saves them", async () => {
    const { say, all } = setup();
    expect(await say("/quiet 23 to 6")).toContain("23:00 to 06:00");
    expect(all("SELECT quiet_enabled, quiet_start, quiet_end FROM user_preferences")).toEqual([{ quiet_enabled: 1, quiet_start: 23, quiet_end: 6 }]);
    await say("/quiet off");
    expect(all("SELECT quiet_enabled FROM user_preferences")[0].quiet_enabled).toBe(0);
  });
});

describe("/focus", () => {
  it("holds a reminder until it ends, but lets #now through", async () => {
    const { db, say, beat, all } = setup();
    await say("remind me to stretch tomorrow at 9am");
    await say("remind me to leave tomorrow at 9am #now");
    db.sql.exec("UPDATE reminders SET notify_at = '2026-03-10T12:01:00Z'");
    expect(await say("/focus 1h")).toContain("13:00");
    vi.setSystemTime(new Date("2026-03-10T12:02:00Z"));
    await beat();
    const held = all("SELECT title, deliver_after FROM quiet_digest_queue");
    expect(held).toHaveLength(1);
    expect(String(held[0].title).toLowerCase()).toContain("stretch");
    expect(held[0].deliver_after).toBe("2026-03-10T13:00:00.000Z");
    vi.setSystemTime(new Date("2026-03-10T13:01:00Z"));
    await beat();
    expect(all("SELECT id FROM quiet_digest_queue")).toHaveLength(0);
  });
});

describe("/undo", () => {
  it("takes back the last thing set up, once", async () => {
    const { say, all } = setup();
    await say("remind me to stretch tomorrow at 9am");
    expect(await say("/undo")).toContain("Taken back");
    expect(all("SELECT status FROM reminders")[0].status).toBe("cancelled");
    expect(await say("/undo")).toContain("nothing");
  });

  it("removes a routine", async () => {
    const { say, all } = setup();
    await say("/automate every day at 8am remind me to drink water");
    expect(all("SELECT id FROM automations")).toHaveLength(1);
    await say("/undo");
    expect(all("SELECT id FROM automations")).toHaveLength(0);
  });
});

describe("/pause", () => {
  it("pauses by name or all, and resumes", async () => {
    const { say, all } = setup();
    await say("/automate every day at 8am remind me to drink water");
    expect(await say("/pause zzz")).toContain("matches that");
    expect(await say("/pause water")).toContain("Paused 1");
    expect(all("SELECT status FROM automations")[0].status).toBe("paused");
    expect(await say("/pause resume all")).toContain("Resumed 1");
    expect(all("SELECT status FROM automations")[0].status).toBe("active");
  });
});

describe("/focus off", () => {
  it("releases what focus was holding", async () => {
    const { db, say, beat, all } = setup();
    await say("remind me to stretch tomorrow at 9am");
    db.sql.exec("UPDATE reminders SET notify_at = '2026-03-10T12:01:00Z'");
    await say("/focus 2h");
    vi.setSystemTime(new Date("2026-03-10T12:02:00Z"));
    await beat();
    expect(all("SELECT id FROM quiet_digest_queue")).toHaveLength(1);
    await say("/focus off");
    await beat();
    expect(all("SELECT id FROM quiet_digest_queue")).toHaveLength(0);
  });
});
