import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { deleteUserAccount, exportUserData } from "../../src/core/account.js";
import { signSessionToken } from "../../src/core/session.js";
import worker from "../../src/worker.js";

function makeD1() {
  const sql = new DatabaseSync(":memory:");
  for (const f of readdirSync("migrations").sort()) sql.exec(readFileSync(`migrations/${f}`, "utf8"));
  sql.exec(
    `CREATE TABLE IF NOT EXISTS chat_messages (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, role TEXT NOT NULL, text TEXT NOT NULL, channel TEXT, run_id TEXT, reminder_id TEXT, ui_card_json TEXT, used_tools_json TEXT, created_at TEXT NOT NULL)`
  );
  const stmt = (query: string, args: unknown[] = []) => ({
    bind: (...v: unknown[]) => stmt(query, v),
    first: async () => (sql.prepare(query).get(...(args as never[])) as never) ?? null,
    all: async () => ({ results: sql.prepare(query).all(...(args as never[])) as never[] }),
    run: async () => ({ meta: { changes: Number(sql.prepare(query).run(...(args as never[])).changes) } }),
    _run: () => sql.prepare(query).run(...(args as never[])),
  });
  return {
    sql,
    prepare: (query: string) => stmt(query),
    batch: async (stmts: Array<{ _run: () => unknown }>) => {
      sql.exec("BEGIN");
      try {
        for (const s of stmts) s._run();
        sql.exec("COMMIT");
      } catch (e) {
        sql.exec("ROLLBACK");
        throw e;
      }
      return [];
    },
  };
}

const NOW = "2026-12-17T10:00:00Z";

function seed(db: ReturnType<typeof makeD1>, uid: string, email: string) {
  const s = db.sql;
  s.prepare("INSERT INTO users (id, email, name, is_sandbox, created_at) VALUES (?, ?, ?, 0, ?)").run(uid, email, "Name " + uid, NOW);
  s.prepare("INSERT INTO chat_messages (id, user_id, role, text, created_at) VALUES (?, ?, 'user', ?, ?)").run("m-" + uid, uid, "hello from " + uid, NOW);
  s.prepare("INSERT INTO reminders (id, user_id, run_id, title, event_at, notify_at, channel, sender_id) VALUES (?, ?, 'r', ?, ?, ?, 'web', 's')").run("rem-" + uid, uid, "Call " + uid, NOW, NOW);
  s.prepare("INSERT INTO memories (user_id, category, content, created_at) VALUES (?, 'note', ?, ?)").run(uid, "likes tea " + uid, NOW);
  s.prepare("INSERT INTO expense_ledger (id, user_id, source_id, vendor, amount, amount_base, occurred_at, created_at) VALUES (?, ?, ?, 'Shop', 5, 5, ?, ?)").run("e-" + uid, uid, "src-" + uid, NOW, NOW);
  s.prepare("INSERT INTO oauth_connections (id, user_id, provider, encrypted_access_token, scopes, created_at) VALUES (?, ?, 'google', 'SECRET-TOKEN', 'x', ?)").run("o-" + uid, uid, NOW);
  s.prepare("INSERT INTO runs (id, user_id, channel, sender_id, intent, status, created_at) VALUES (?, ?, 'web', 's', 'help', 'completed', ?)").run("run-" + uid, uid, NOW);
  s.prepare("INSERT INTO events (run_id, seq, ts, actor, type, summary, payload_hash, prev_hash, hash) VALUES (?, 1, ?, 'a', 't', 's', 'h', 'p', ?)").run("run-" + uid, NOW, "hash-" + uid);
  s.prepare("INSERT INTO device_tokens (id, user_id, token, platform, created_at) VALUES (?, ?, ?, 'android', ?)").run("d-" + uid, uid, "tok-" + uid, NOW);
  s.prepare("INSERT INTO app_sessions (id, user_id, generation, created_at, rotated_at, expires_at) VALUES (?, ?, 1, ?, ?, ?)").run("sess-" + uid, uid, NOW, NOW, "2027-01-01T00:00:00Z");
}

const count = (db: ReturnType<typeof makeD1>, table: string, uid: string) =>
  (db.sql.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE user_id = ?`).get(uid) as { n: number }).n;

describe("account export and deletion", () => {
  let db: ReturnType<typeof makeD1>;
  beforeEach(() => {
    db = makeD1();
    seed(db, "usr-a", "a@example.com");
    seed(db, "usr-b", "b@example.com");
  });

  it("exports only the caller's data and never secrets", async () => {
    const data = await exportUserData(db as never, "usr-a");
    const text = JSON.stringify(data);
    expect(data.profile?.email).toBe("a@example.com");
    expect(data.chat).toHaveLength(1);
    expect(text).toContain("hello from usr-a");
    expect(text).toContain("Call usr-a");
    expect(text).not.toContain("usr-b");
    expect(text).not.toContain("SECRET-TOKEN");
    expect(text).not.toContain("tok-usr-a");
  });

  it("deletes every row of the user and leaves other users alone", async () => {
    const vec = { deleteByIds: vi.fn(async () => ({})) };
    await deleteUserAccount(db as never, "usr-a", vec);
    for (const t of ["chat_messages", "reminders", "memories", "expense_ledger", "oauth_connections", "runs", "device_tokens", "app_sessions"]) {
      expect(count(db, t, "usr-a"), t).toBe(0);
      expect(count(db, t, "usr-b"), t).toBe(1);
    }
    expect(db.sql.prepare("SELECT COUNT(*) AS n FROM users WHERE id = 'usr-a'").get()).toEqual({ n: 0 });
    expect(db.sql.prepare("SELECT COUNT(*) AS n FROM users WHERE id = 'usr-b'").get()).toEqual({ n: 1 });
    expect(db.sql.prepare("SELECT COUNT(*) AS n FROM events WHERE run_id = 'run-usr-a'").get()).toEqual({ n: 0 });
    expect(db.sql.prepare("SELECT COUNT(*) AS n FROM events WHERE run_id = 'run-usr-b'").get()).toEqual({ n: 1 });
    expect(vec.deleteByIds).toHaveBeenCalledTimes(1);
    expect((vec.deleteByIds.mock.calls[0] as unknown as [string[]])[0][0]).toMatch(/^mem-\d+$/);
  });

  it("still deletes when the vector index fails", async () => {
    const vec = { deleteByIds: vi.fn(async () => Promise.reject(new Error("down"))) };
    await deleteUserAccount(db as never, "usr-a", vec);
    expect(count(db, "memories", "usr-a")).toBe(0);
  });
});

describe("account routes", () => {
  let db: ReturnType<typeof makeD1>;
  beforeEach(() => {
    db = makeD1();
    seed(db, "usr-a", "a@example.com");
  });
  const call = (method: string, path: string, uid: string | null, body?: unknown) =>
    worker.fetch(
      new Request(`https://annie.test${path}`, {
        method,
        headers: { "Content-Type": "application/json", ...(uid ? { cookie: `annie_session=${signSessionToken(uid)}` } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      { DB: db } as never
    );

  it("needs a signed-in session", async () => {
    expect((await call("GET", "/api/export", null)).status).toBe(401);
    expect((await call("DELETE", "/api/account", null, { confirm: "DELETE MY ACCOUNT" })).status).toBe(401);
  });

  it("exports as a JSON download", async () => {
    const res = await call("GET", "/api/export", "usr-a");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toMatch(/attachment/);
    const body = (await res.json()) as { chat: unknown[] };
    expect(body.chat).toHaveLength(1);
  });

  it("refuses deletion without the exact confirmation words", async () => {
    expect((await call("DELETE", "/api/account", "usr-a", {})).status).toBe(400);
    expect((await call("DELETE", "/api/account", "usr-a", { confirm: "yes" })).status).toBe(400);
    expect(count(db, "reminders", "usr-a")).toBe(1);
  });

  it("deletes the account when confirmed", async () => {
    const res = await call("DELETE", "/api/account", "usr-a", { confirm: "DELETE MY ACCOUNT" });
    expect(res.status).toBe(200);
    expect(count(db, "reminders", "usr-a")).toBe(0);
    expect(db.sql.prepare("SELECT COUNT(*) AS n FROM users WHERE id = 'usr-a'").get()).toEqual({ n: 0 });
  });

  it("never deletes the shared judge sandbox", async () => {
    const res = await call("DELETE", "/api/account", "usr-sandbox", { confirm: "DELETE MY ACCOUNT" });
    expect(res.status).toBe(403);
  });
});
