import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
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
  return { sql, prepare: (query: string) => stmt(query) };
}

const TOKEN = "fcm-token-".padEnd(60, "x");

describe("phone push tokens", () => {
  const db = makeD1();
  const call = (method: string, uid: string, body: unknown) =>
    worker.fetch(
      new Request("https://annie.test/api/app/push-token", {
        method,
        headers: { "Content-Type": "application/json", cookie: `annie_session=${signSessionToken(uid)}` },
        body: JSON.stringify(body),
      }),
      { DB: db } as never
    );
  const owner = () => (db.sql.prepare("SELECT user_id FROM device_tokens WHERE token = ?").get(TOKEN) as { user_id: string } | undefined)?.user_id;

  it("saves a token once, hands it to a new owner, and only its owner can remove it", async () => {
    expect((await call("POST", "usr-a", { token: TOKEN })).status).toBe(200);
    expect((await call("POST", "usr-a", { token: TOKEN })).status).toBe(200);
    expect(db.sql.prepare("SELECT COUNT(*) AS n FROM device_tokens").get()).toEqual({ n: 1 });
    expect(owner()).toBe("usr-a");

    await call("POST", "usr-b", { token: TOKEN });
    expect(owner()).toBe("usr-b");

    await call("DELETE", "usr-a", { token: TOKEN });
    expect(owner()).toBe("usr-b");
    await call("DELETE", "usr-b", { token: TOKEN });
    expect(owner()).toBeUndefined();
  });

  it("refuses a missing or absurd token", async () => {
    expect((await call("POST", "usr-a", {})).status).toBe(400);
    expect((await call("POST", "usr-a", { token: "short" })).status).toBe(400);
    expect((await call("POST", "usr-a", { token: "x".repeat(500) })).status).toBe(400);
  });
});
