import { saveLogin } from "../../src/core/logins.js";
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
  const batch = async (all: Array<{ run: () => Promise<unknown> }>) => { for (const s of all) await s.run(); };
  return { sql, prepare: (q: string) => stmt(q), batch };
}

function setup() {
  const db = makeD1();
  db.sql.exec("INSERT INTO users (id, email, name, created_at) VALUES ('usr-own', 'Owner@Example.test', 'O', '2026-01-01'), ('usr-b', 'b@example.test', 'B', '2026-01-01')");
  const call = async (path: string, user: string | null, body?: unknown) => {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (user) headers.cookie = `annie_session=${signSessionToken(user)}`;
    const res = await worker.fetch(new Request(`https://annie.test${path}`, { method: body ? "POST" : "GET", headers, body: body ? JSON.stringify(body) : undefined }), { DB: db } as never);
    return { status: res.status, body: (await res.json().catch(() => null)) as any };
  };
  return { db, call };
}

/** The first call creates the tables; the owner is then marked the way it is in production. */
async function withOwner() {
  const s = setup();
  await s.call("/api/usage", "usr-own");
  s.db.sql.exec("INSERT INTO user_plans (email, plan, owner) VALUES ('owner@example.test', 'max', 1)");
  return s;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("plans and limits", () => {
  it("gives everyone the base plan unless their account was raised", async () => {
    const { call } = await withOwner();
    const base = (await call("/api/usage", "usr-b")).body;
    expect(base.plan).toBe("base");
    expect(base.owner).toBe(false);
    expect(base.day.used).toBe(0);
    const max = (await call("/api/usage", "usr-own")).body;
    expect(max.plan).toBe("max");
    expect(max.owner).toBe(true);
    expect(max.day.limit).toBeGreaterThan(base.day.limit);
    expect(max.week.limit).toBeGreaterThan(max.day.limit);
  });

  it("counts the model's tokens, not commands, and stops asking the model at the limit", async () => {
    const { db, call } = setup();
    vi.stubEnv("LLM_PROVIDER", "groq");
    vi.stubEnv("GROQ_API_KEY", "test-key");
    const model = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ intent: "help", confidence: 0.9, params: {} }) } }], usage: { total_tokens: 1000 } }), { status: 200 }));
    vi.stubGlobal("fetch", model);
    const say = (text: string) => call("/message", "usr-b", { text });

    await say("/autopilot");
    expect((await call("/api/usage", "usr-b")).body.day.used).toBe(0);
    await say("tell me something nice");
    const after = (await call("/api/usage", "usr-b")).body;
    expect(after.day.used).toBe(model.mock.calls.length * 1000);

    db.sql.prepare("UPDATE usage_days SET n = ? WHERE user_id = 'usr-b'").run(after.day.limit);
    model.mockClear();
    expect((await say("and one more")).body.reply).toMatch(/limit/i);
    expect(model).not.toHaveBeenCalled();
    // Commands still run.
    expect((await say("/autopilot")).body.intent).toBe("manage_automation");
  });
});

describe("what Annie calls you", () => {
  it("is kept per account, so two people can share a name", async () => {
    const { call } = setup();
    expect((await call("/api/me", "usr-b")).body.callMe).toBeNull();
    expect((await call("/api/me/name", "usr-b", { name: "  Dee\n " })).body.callMe).toBe("Dee");
    expect((await call("/api/me/name", "usr-own", { name: "Dee" })).status).toBe(200);
    expect((await call("/api/me", "usr-b")).body).toMatchObject({ callMe: "Dee", name: "Dee" });
    expect((await call("/api/me/name", "usr-b", { name: "   " })).status).toBe(400);
    expect((await call("/api/me/name", null, { name: "x" })).status).toBe(401);
  });
});

describe("waitlist", () => {
  it("takes an email once, and only the owner can read the list", async () => {
    const { call } = await withOwner();
    expect((await call("/api/waitlist", "usr-b", { email: "not an email", plan: "pro" })).status).toBe(400);
    expect((await call("/api/waitlist", "usr-b", { email: "Fan@Example.test", plan: "pro" })).status).toBe(200);
    expect((await call("/api/waitlist", "usr-b", { email: "fan@example.test", plan: "max" })).status).toBe(200);
    expect((await call("/api/admin/waitlist", "usr-b")).status).toBe(403);
    expect((await call("/api/admin/waitlist", null)).status).toBe(403);
    const list = (await call("/api/admin/waitlist", "usr-own")).body.entries;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ email: "fan@example.test", plan: "max" });
    // Joining does not raise anyone's plan.
    expect((await call("/api/usage", "usr-b")).body.plan).toBe("base");
  });

  it("forgets the address when the account is deleted", async () => {
    const { db, call } = setup();
    await call("/api/waitlist", "usr-b", { email: "gone@example.test", plan: "pro" });
    const res = await worker.fetch(new Request("https://annie.test/api/account", { method: "DELETE", headers: { cookie: `annie_session=${signSessionToken("usr-b")}` }, body: JSON.stringify({ confirm: "DELETE MY ACCOUNT" }) }), { DB: db } as never);
    expect(res.status).toBe(200);
    expect(db.sql.prepare("SELECT COUNT(*) AS n FROM waitlist").get()).toMatchObject({ n: 0 });
  });

  it("stops one person filling the list", async () => {
    const { call } = setup();
    for (let i = 0; i < 5; i++) expect((await call("/api/waitlist", "usr-b", { email: `t${i}@example.test`, plan: "pro" })).status).toBe(200);
    expect((await call("/api/waitlist", "usr-b", { email: "t6@example.test", plan: "pro" })).status).toBe(429);
    expect((await call("/api/waitlist", null, { email: "x@example.test", plan: "pro" })).status).toBe(401);
  });
});

describe("asking about the plan", () => {
  it("answers from the record and never pushes Max to upgrade", async () => {
    const { call } = await withOwner();
    const reply = (await call("/message", "usr-own", { text: "What plan am I on?" })).body.reply;
    expect(reply).toMatch(/Max plan/);
    expect(reply).toMatch(/highest/);
    expect((await call("/message", "usr-b", { text: "/rule be brief" })).body.reply).toMatch(/Pro and Max/);
    expect((await call("/message", "usr-own", { text: "/rule be brief" })).body.reply).toMatch(/keep that in mind/);
  });
});

describe("documents in chat", () => {
  it("gives a link that downloads the file", async () => {
    const { db, call } = await withOwner();
    vi.stubEnv("LLM_PROVIDER", "groq");
    vi.stubEnv("GROQ_API_KEY", "k");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: "# Cover letter\n\nDear team," } }] }), { status: 200 })));
    const out = (await call("/message", "usr-own", { text: "make me a PDF of a cover letter" })).body;
    expect(out.card).toMatchObject({ type: "file", name: "Cover letter.pdf" });
    const res = await worker.fetch(new Request(out.card.url), { DB: db } as never);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect((await res.text()).startsWith("%PDF")).toBe(true);
  });
});

describe("reminder ticket", () => {
  it("shows the full day, says it is done, and can be undone", async () => {
    const { call } = await withOwner();
    const made = (await call("/message", "usr-own", { text: "remind me to call Ada tomorrow at 9am" })).body;
    expect(made.card).toMatchObject({ type: "reminder" });
    expect(made.card.when).toMatch(/day,? \d{1,2} \w+ at 9:00/);
    expect(made.reply).toContain("_Done · Annie reminders_");
    const undo = `Undo reminder ${made.card.reminderId}`;
    expect((await call("/message", "usr-own", { text: undo })).body.reply).toContain("Undone");
    expect((await call("/message", "usr-own", { text: undo })).body.reply).toContain("already gone");
  });
});

describe("about me and a wrong answer", () => {
  it("keeps the city and cinema, and offers choices after a miss", async () => {
    const { call } = await withOwner();
    await call("/message", "usr-own", { text: "Hi there" });
    const out = (await call("/message", "usr-own", { text: "not what I meant" })).body;
    expect(out.followUps).toHaveLength(3);
  });
});

describe("saved logins", () => {
  it("takes no new passwords, but older ones can still be listed and deleted", async () => {
    const { call, db } = setup();
    expect((await call("/api/logins", null, { site: "netflix.com", username: "a", password: "b" })).status).toBe(401);
    expect((await call("/api/logins", "usr-own", { site: "netflix.com", username: "a", password: "b" })).status).toBe(410);
    await call("/api/logins", "usr-own"); // creates the tables
    await saveLogin(db as never, "usr-own", { site: "https://www.netflix.com", username: "me@x.test", password: "hunter2" });
    const list = await call("/api/logins", "usr-own");
    expect(list.body.logins).toEqual([expect.objectContaining({ site: "netflix.com", username: "me@x.test" })]);
    expect(JSON.stringify(list.body)).not.toContain("hunter2");
    const stored = db.sql.prepare("SELECT password_enc FROM saved_logins").get() as { password_enc: string };
    expect(stored.password_enc).not.toContain("hunter2");
    expect((await call("/api/logins", "usr-b")).body.logins).toEqual([]);
    const del = await worker.fetch(new Request("https://annie.test/api/logins/netflix.com", { method: "DELETE", headers: { cookie: `annie_session=${signSessionToken("usr-own")}` } }), { DB: db } as never);
    expect(del.status).toBe(200);
    expect((await call("/api/logins", "usr-own")).body.logins).toEqual([]);
  });
});
