import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { mergeGuestData } from "../../src/core/account.js";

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
    _run: () => sql.prepare(query).run(...(args as never[])),
  });
  return {
    sql,
    prepare: (q: string) => stmt(q),
    batch: async (s: Array<{ _run: () => unknown }>) => {
      sql.exec("BEGIN");
      try {
        for (const x of s) x._run();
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
const n = (db: ReturnType<typeof makeD1>, t: string, u: string) =>
  (db.sql.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE user_id = ?`).get(u) as { n: number }).n;

describe("mergeGuestData", () => {
  it("moves a guest's things to the signed-in account and keeps duplicates out", async () => {
    const db = makeD1();
    const s = db.sql;
    s.prepare("INSERT INTO chat_messages (id, user_id, role, text, created_at) VALUES ('m1', 'web:g1', 'user', 'hi', ?)").run(NOW);
    s.prepare("INSERT INTO memories (user_id, category, content, created_at) VALUES ('web:g1', 'note', 'tea', ?)").run(NOW);
    s.prepare("INSERT INTO expense_ledger (id, user_id, source_id, vendor, amount, amount_base, occurred_at, created_at) VALUES ('e1', 'web:g1', 'same', 'A', 1, 1, ?, ?)").run(NOW, NOW);
    s.prepare("INSERT INTO expense_ledger (id, user_id, source_id, vendor, amount, amount_base, occurred_at, created_at) VALUES ('e2', 'usr-a', 'same', 'A', 1, 1, ?, ?)").run(NOW, NOW);
    s.prepare("INSERT INTO oauth_connections (id, user_id, provider, encrypted_access_token, scopes, created_at) VALUES ('o1', 'web:g1', 'google', 'x', 's', ?)").run(NOW);

    await mergeGuestData(db as never, "web:g1", "usr-a");

    expect(n(db, "chat_messages", "usr-a")).toBe(1);
    expect(n(db, "memories", "usr-a")).toBe(1);
    expect(n(db, "expense_ledger", "usr-a")).toBe(1);
    for (const t of ["chat_messages", "memories", "expense_ledger"]) expect(n(db, t, "web:g1"), t).toBe(0);
    // Sign-in secrets of a guest are not carried over.
    expect(n(db, "oauth_connections", "usr-a")).toBe(0);
  });

  it("does nothing for a real account id or the same id", async () => {
    const db = makeD1();
    db.sql.prepare("INSERT INTO chat_messages (id, user_id, role, text, created_at) VALUES ('m1', 'usr-b', 'user', 'hi', ?)").run(NOW);
    await mergeGuestData(db as never, "usr-b", "usr-a");
    await mergeGuestData(db as never, "web:x", "web:x");
    expect(n(db, "chat_messages", "usr-b")).toBe(1);
  });
});
