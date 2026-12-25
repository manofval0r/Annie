import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signSessionToken } from "../../src/core/session.js";
import { acts, sendsDespiteDraft, withoutAsk } from "../../src/core/tags.js";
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
let posts = 0;
const realFetch = globalThis.fetch;
beforeEach(() => {
  posts = 0;
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
    if (String(input).startsWith(HOOK)) {
      posts++;
      return new Response(null, { status: 204 });
    }
    return new Response("{}", { status: 404 });
  }) as never;
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

function setup() {
  const db = makeD1();
  const env = { DB: db } as never;
  const cookie = `annie_session=${signSessionToken("usr-a")}`;
  db.sql.exec("INSERT INTO users (id, email, name, created_at) VALUES ('usr-a', 'a@example.test', 'A', '2026-01-01')");
  db.sql.prepare("INSERT INTO notification_channels (id, user_id, channel, label, target, created_at) VALUES ('c1', 'usr-a', 'discord_webhook', 't', ?, '2026-01-01')").run(HOOK);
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
    return (await res.json()) as { reply: string; receipt?: string; status: string; followUps: string[] };
  };
  const count = (table: string) => {
    try {
      return Number((db.sql.prepare(`SELECT COUNT(*) AS c FROM ${table}`).get() as { c: number }).c);
    } catch {
      return 0;
    }
  };
  return { db, say, count };
}

describe("#ask", () => {
  it("does nothing until yes, then does it once", async () => {
    const { say, count } = setup();
    const first = await say("remind me to pay rent tomorrow at 9am #ask");
    expect(first.status).toBe("awaiting_approval");
    expect(count("reminders")).toBe(0);
    const yes = first.followUps[0];
    expect(yes).toMatch(/^YES apr-/);
    await say(yes);
    expect(count("reminders")).toBe(1);
    await say(yes);
    expect(count("reminders")).toBe(1);
  });

  it("does nothing after no", async () => {
    const { say, count } = setup();
    const first = await say("remind me to pay rent tomorrow at 9am #ask");
    await say(first.followUps[1]);
    await say(first.followUps[0]);
    expect(count("reminders")).toBe(0);
  });

  it("holds a delivery too, and keeps the other tags for after the yes", async () => {
    const { say } = setup();
    const first = await say("thanks #discord #ask");
    expect(posts).toBe(0);
    await say(first.followUps[0]);
    expect(posts).toBe(1);
  });

  it("answers a plain question straight away", async () => {
    const { say } = setup();
    expect((await say("thanks #ask")).status).toBe("completed");
  });
});

describe("#draft", () => {
  it("sends nothing, even with a send tag", async () => {
    const { say } = setup();
    const out = await say("thanks #discord #draft");
    expect(posts).toBe(0);
    expect(out.receipt).toBe("Draft only: nothing was sent.");
    expect(out.followUps).toEqual([]);
  });

  it("refuses what would contact someone", () => {
    expect(sendsDespiteDraft("peer_coordinate", {})).toBe(true);
    expect(sendsDespiteDraft("book_venue", {})).toBe(true);
    expect(sendsDespiteDraft("gmail_action", { action: "archive" })).toBe(true);
    expect(sendsDespiteDraft("gmail_action", { action: "draft_reply" })).toBe(false);
    expect(sendsDespiteDraft("schedule_reminder", {})).toBe(false);
  });
});

describe("#private", () => {
  it("leaves nothing in the history, the memory or the audit text", async () => {
    const { say, count, db } = setup();
    await say("thanks");
    const before = count("chat_messages");
    const out = await say("remember that my safe code is 4471 #private");
    expect(out.reply).toContain("haven't kept that note");
    expect(count("chat_messages")).toBe(before);
    expect(count("memories")).toBe(0);
    // Not the hashes: random hex can hold these digits by chance.
    const audit = db.sql.prepare("SELECT run_id, actor, type, summary FROM events").all();
    expect(JSON.stringify(audit)).not.toContain("4471");
  });
});

describe("what counts as acting", () => {
  it("looking is not acting", () => {
    expect(acts("web_search", {})).toBe(false);
    expect(acts("manage_automation", { action: "list" })).toBe(false);
    expect(acts("manage_automation", { action: "create" })).toBe(true);
    expect(withoutAsk("#ask email Ada #Ask #askance")).toBe("email Ada  #askance");
  });
});

describe("#ask, found in review", () => {
  it("can still be approved when the message is also a #draft", async () => {
    const { say, count } = setup();
    const first = await say("remind me to pay rent tomorrow at 9am #ask #draft");
    expect(first.followUps[0]).toMatch(/^YES apr-/);
    await say(first.followUps[0]);
    expect(count("reminders")).toBe(1);
  });

  it("forgets the held words after a no", async () => {
    const { say, count } = setup();
    const first = await say("remind me to pay rent tomorrow at 9am #ask #private");
    expect(count("pending_asks")).toBe(1);
    await say(first.followUps[1]);
    expect(count("pending_asks")).toBe(0);
  });

  it("says what is waiting on the Autopilot page", async () => {
    const { say, db } = setup();
    await say("remind me to pay rent tomorrow at 9am #ask");
    const res = await worker.fetch(
      new Request("https://annie.test/api/autopilot", { headers: { cookie: `annie_session=${signSessionToken("usr-a")}` } }),
      { DB: db } as never
    );
    const data = (await res.json()) as { pendingApprovals: Array<{ summary: string }> };
    expect(data.pendingApprovals[0].summary).toContain("pay rent");
  });
});
