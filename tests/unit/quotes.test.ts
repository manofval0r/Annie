import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, expect, it, vi } from "vitest";
import { encryptSecret } from "../../src/core/crypto.js";
import { signSessionToken } from "../../src/core/session.js";
import { resetProviderCooldowns } from "../../src/llm/provider.js";
import worker from "../../src/worker.js";

function makeD1() {
  const sql = new DatabaseSync(":memory:");
  for (const f of readdirSync("migrations").sort()) sql.exec(readFileSync(`migrations/${f}`, "utf8"));
  const stmt = (q: string, a: unknown[] = []) => ({
    bind: (...v: unknown[]) => stmt(q, v),
    first: async () => (sql.prepare(q).get(...(a as never[])) as never) ?? null,
    all: async () => ({ results: sql.prepare(q).all(...(a as never[])) as never[] }),
    run: async () => ({ meta: { changes: Number(sql.prepare(q).run(...(a as never[])).changes) } }),
  });
  return { sql, prepare: (q: string) => stmt(q), batch: async (all: Array<{ run: () => Promise<unknown> }>) => { for (const s of all) await s.run(); } };
}
const realFetch = globalThis.fetch;
const env = { ...process.env };
afterEach(() => {
  globalThis.fetch = realFetch;
  process.env = { ...env };
  resetProviderCooldowns();
});

it("sends quote requests only after a yes, once each, and names the one that failed", async () => {
  Object.assign(process.env, { LLM_PROVIDER: "groq", GROQ_API_KEY: "k", ENCRYPTION_KEY: "a".repeat(64) });
  const db = makeD1();
  db.sql.exec("INSERT INTO users (id, email, name, created_at) VALUES ('usr-own','o@e.test','O','2026-01-01')");
  db.sql.prepare("INSERT INTO oauth_connections (id, user_id, provider, encrypted_access_token, scopes, created_at) VALUES ('o1','usr-own','google_gmail',?,'','2026-01-01')").run(encryptSecret("live-token"));
  const sent: string[] = [];
  globalThis.fetch = vi.fn(async (u: RequestInfo | URL, i?: RequestInit) => {
    const url = String(u);
    if (url.includes("/messages/send")) {
      const mail = Buffer.from((JSON.parse(String(i?.body)) as { raw: string }).raw, "base64url").toString();
      sent.push(mail);
      return mail.includes("b@y.test") ? new Response("", { status: 500 }) : Response.json({ id: "1" });
    }
    if (url.includes("groq")) return Response.json({ choices: [{ message: { content: JSON.stringify({ subject: "Quote for 50 chairs", body: "Hello, please send a quote for 50 chairs." }) } }] });
    return new Response("{}", { status: 404 });
  }) as typeof fetch;
  const say = async (text: string) => (await (await worker.fetch(new Request("https://annie.test/message", { method: "POST", headers: { "content-type": "application/json", cookie: `annie_session=${signSessionToken("usr-own")}` }, body: JSON.stringify({ text }) }), { DB: db } as never)).json()) as { reply: string; status: string; followUps: string[] };

  const ask = await say("Ask a@x.test and b@y.test for a quote for 50 chairs");
  expect(ask.status).toBe("awaiting_approval");
  for (const seen of ["a@x.test", "b@y.test", "Quote for 50 chairs", "please send a quote"]) expect(ask.reply).toContain(seen);
  expect(sent).toHaveLength(0);

  const done = await say(ask.followUps[0]);
  expect(sent).toHaveLength(2);
  // Neither business learns about the other.
  expect(sent.find((m) => m.startsWith("To: a@x.test"))).not.toContain("b@y.test");
  expect(done.reply).toContain("Sent to a@x.test.");
  expect(done.reply).toContain("**Not confirmed** for b@y.test");

  await say(ask.followUps[0]);
  expect(sent).toHaveLength(2);
});
