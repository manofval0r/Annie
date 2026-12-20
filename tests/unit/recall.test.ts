import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it, vi } from "vitest";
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

function setup() {
  const db = makeD1();
  db.sql.exec("INSERT INTO users (id, email, name, created_at) VALUES ('usr-a', 'a@example.test', 'A', '2026-01-01')");
  // New rules need a paid plan.
  db.sql.exec("CREATE TABLE IF NOT EXISTS user_plans (email TEXT PRIMARY KEY, plan TEXT NOT NULL, owner INTEGER NOT NULL DEFAULT 0); INSERT INTO user_plans (email, plan) VALUES ('a@example.test', 'pro')");
  const say = async (text: string) => {
    const res = await worker.fetch(
      new Request("https://annie.test/message", { method: "POST", headers: { "content-type": "application/json", cookie: `annie_session=${signSessionToken("usr-a")}` }, body: JSON.stringify({ text }) }),
      { DB: db } as never
    );
    return ((await res.json()) as { reply: string }).reply;
  };
  return { db, say };
}

/** Every body sent to the model, so a test can see what it was told. */
function model() {
  vi.stubEnv("LLM_PROVIDER", "groq");
  vi.stubEnv("GROQ_API_KEY", "test-key");
  const sent: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (_url: unknown, init?: { body?: unknown }) => {
    sent.push(String(init?.body ?? ""));
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ intent: "help", confidence: 0.9, params: {} }) } }] }), { status: 200 });
  }));
  return sent;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("standing rules", () => {
  it("saves, lists and removes a rule, and tells the model about it", async () => {
    const { say } = setup();
    const sent = model();
    expect(await say("/rule answer in French on Sundays")).toMatch(/French on Sundays/);
    expect(await say("/rule")).toMatch(/1\. answer in French on Sundays/);
    expect(sent).toHaveLength(0);

    await say("what should I cook tonight");
    expect(sent.join()).toContain("answer in French on Sundays");

    expect(await say("/rule remove 1")).toMatch(/removed/i);
    sent.length = 0;
    await say("what should I cook tonight");
    expect(sent.join()).not.toContain("standing rules");
  });

  it("says when the list is full instead of dropping one", async () => {
    const { say } = setup();
    for (let i = 1; i <= 20; i++) await say(`/rule rule number ${i}`);
    expect(await say("/rule one too many")).toMatch(/full|remove one/i);
    expect(await say("/rule")).not.toContain("one too many");
  });
});

describe("long chats", () => {
  it("finds something said hundreds of messages ago and puts it in front of the model", async () => {
    const { db, say } = setup();
    await say("/rule");
    await say("hello there");
    const add = db.sql.prepare("INSERT INTO chat_messages (id, user_id, role, text, channel, created_at, small_talk) VALUES (?, 'usr-a', ?, ?, 'web', ?, 0)");
    add.run("old", "user", "The gate code for the Lekki flat is 4417", "2026-01-02T10:00:00.000Z");
    add.run("other", "user", "My neighbour's gate code is 9999", "2026-01-02T10:00:00.000Z");
    db.sql.exec("UPDATE chat_messages SET user_id = 'usr-z' WHERE id = 'other'");
    for (let i = 0; i < 300; i++) add.run(`n${i}`, i % 2 ? "annie" : "user", `filler message ${i} about nothing`, `2026-02-01T10:${String(i % 60).padStart(2, "0")}:00.000Z`);

    const sent = model();
    await say("what was the gate code for Lekki");
    expect(sent.join()).toContain("4417");
    expect(sent.join()).not.toContain("9999");
  });

  it("searches old messages for /recall too", async () => {
    const { db, say } = setup();
    await say("hello there");
    db.sql.prepare("INSERT INTO chat_messages (id, user_id, role, text, channel, created_at, small_talk) VALUES ('old', 'usr-a', 'user', 'The gate code for the Lekki flat is 4417', 'web', '2026-01-02T10:00:00.000Z', 0)").run();
    expect(await say("/recall gate code")).toContain("4417");
  });
});
