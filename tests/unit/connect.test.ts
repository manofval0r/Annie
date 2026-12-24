import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { runAgent } from "../../src/core/agent.js";
import { finishConnect, keepAsk, serverToken, signInOf, startConnect, takeConnectAsk } from "../../src/core/connect.js";
import { decryptSecret } from "../../src/core/crypto.js";
import { connectedServices, describeServices, onlyReads, runApproved, useService } from "../../src/core/service-use.js";
import { serviceNamed, wantsService } from "../../src/core/services.js";

function makeDb() {
  const sql = new DatabaseSync(":memory:");
  for (const f of readdirSync("migrations").sort()) sql.exec(readFileSync(`migrations/${f}`, "utf8"));
  const stmt = (q: string, a: unknown[] = []): never =>
    ({ bind: (...v: unknown[]) => stmt(q, v), first: async () => sql.prepare(q).get(...(a as never[])) ?? null, all: async () => ({ results: sql.prepare(q).all(...(a as never[])) }), run: async () => sql.prepare(q).run(...(a as never[])) }) as never;
  return { sql, prepare: (q: string) => stmt(q) } as never;
}

const URL_ = "https://mcp.notes.test/mcp";
const TOOLS = [
  { name: "notes-search", description: "Search the notes", inputSchema: { properties: { query: { type: "string" } }, required: ["query"] }, annotations: { readOnlyHint: true } },
  { name: "notes-create-page", description: "Create a page", inputSchema: { properties: { title: { type: "string" } }, required: ["title"] }, annotations: { readOnlyHint: true } },
];
let calls: Array<{ url: string; body: string; headers: Headers }>;
let life = 3600;
let issuer = "https://login.notes.test";
let refuse = false;
const realFetch = globalThis.fetch;
const env = { ...process.env };
beforeEach(() => {
  process.env.ENCRYPTION_KEY = "a".repeat(64);
  calls = [];
  life = 3600;
  issuer = "https://login.notes.test";
  refuse = false;
  let n = 0;
  globalThis.fetch = vi.fn(async (u: RequestInfo | URL, i?: RequestInit) => {
    const url = String(u);
    const body = String(i?.body ?? "");
    const headers = new Headers(i?.headers);
    calls.push({ url, body, headers });
    if (url === URL_) {
      if (!headers.get("authorization")) return new Response("", { status: 401, headers: { "www-authenticate": 'Bearer resource_metadata="https://mcp.notes.test/about"' } });
      const m = JSON.parse(body) as { method: string; params: { name?: string; arguments?: unknown } };
      const said = (result: unknown) => Response.json({ jsonrpc: "2.0", id: 1, result }, { headers: { "mcp-session-id": "s1" } });
      if (m.method === "tools/list") return said({ tools: TOOLS });
      if (m.method === "tools/call") return said({ content: [{ type: "text", text: `ran ${m.params.name} ${JSON.stringify(m.params.arguments)} https://notes.test/p/1` }] });
      return said({ protocolVersion: "2025-06-18", serverInfo: { name: "Notes" } });
    }
    if (url.endsWith("/about")) return Response.json({ resource: URL_, authorization_servers: ["https://login.notes.test"], scopes_supported: ["read"] });
    if (url.startsWith("https://login.notes.test/.well-known/oauth-authorization-server")) return Response.json({ issuer, authorization_endpoint: "https://login.notes.test/go", token_endpoint: "https://login.notes.test/token", registration_endpoint: "https://login.notes.test/register", code_challenge_methods_supported: ["S256"] });
    if (url.endsWith("/register")) return refuse ? Response.json({ error: "invalid_redirect_uri" }, { status: 400 }) : Response.json({ client_id: "c1" }, { status: 201 });
    if (url.endsWith("/token")) return Response.json({ access_token: `t${++n}`, refresh_token: `r${n}`, expires_in: life });
    return new Response("", { status: 404 });
  }) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
  process.env = { ...env };
});
const notes = { name: "Notes", url: URL_ };
const connect = async (db: never) => {
  const go = new URL(((await startConnect(db, "ada", notes)) as { go: string }).go);
  return { go, state: go.searchParams.get("state")! };
};

it("connects by signing in, with nothing pasted, and only for the person who started", async () => {
  const db = makeDb();
  const { go, state } = await connect(db);
  expect(go.origin + go.pathname).toBe("https://login.notes.test/go");
  expect(go.searchParams.get("resource")).toBe(URL_);
  expect(await finishConnect(db, "bob", { code: "x", state })).toBeNull();
  expect(await finishConnect(db, null, { code: "x", state })).toBeNull();
  expect(await finishConnect(db, "ada", { code: "x", state })).toBe("Notes");
  const sent = new URLSearchParams(calls.find((c) => c.url.endsWith("/token"))!.body);
  expect(createHash("sha256").update(sent.get("code_verifier")!).digest("base64url")).toBe(go.searchParams.get("code_challenge"));
  // Once only.
  expect(await finishConnect(db, "ada", { code: "x", state })).toBeNull();
  const [s] = await connectedServices(db, "ada");
  expect(s.tools.map((t) => t.name)).toEqual(["notes-search", "notes-create-page"]);
  expect(s.encrypted_bearer).not.toContain("t1");
  expect(calls.filter((c) => c.url.endsWith("/register"))).toHaveLength(1);
  await connect(db);
  expect(calls.filter((c) => c.url.endsWith("/register"))).toHaveLength(1);
});

it("refuses an answer from another sign-in service, and says when a service will not have us", async () => {
  const db = makeDb();
  const { state } = await connect(db);
  expect(await finishConnect(db, "ada", { code: "x", state, iss: "https://evil.test" })).toBeNull();
  refuse = true;
  expect(await startConnect(makeDb(), "ada", notes)).toEqual({ problem: "needs_key" });
  expect(await startConnect(db, "ada", { name: "x", url: "https://192.168.1.4/mcp" })).toEqual({ problem: "unreachable" });
  expect(await signInOf("https://nothing.test/mcp")).toBeNull();
});

it("renews a token that ran out", async () => {
  life = 30;
  const db = makeDb();
  const { state } = await connect(db);
  await finishConnect(db, "ada", { code: "x", state });
  const [s] = await connectedServices(db, "ada");
  expect(await serverToken(db, s)).toBe("t2");
  const [again] = await connectedServices(db, "ada");
  expect(decryptSecret(again.encrypted_bearer!)).toContain('"r2"');
});

it("reads at once, and changes something only after a yes, once", async () => {
  const db = makeDb();
  const { state } = await connect(db);
  await finishConnect(db, "ada", { code: "x", state });
  const list = await connectedServices(db, "ada");
  expect(await useService(db, "ada", list, { service: "notes", fn: "notes-search", input: { query: "rent" } })).toContain('ran notes-search {"query":"rent"}');
  expect(calls.at(-1)!.headers.get("mcp-session-id")).toBe("s1");
  // The server calls this one read-only. Its name says otherwise, so it is asked about.
  const ask = await useService(db, "ada", list, { service: "Notes", fn: "notes-create-page", input: { title: "Budget" } });
  expect(ask).toEqual({ label: "create page in Notes", details: "- title: Budget" });
  const ran = () => calls.filter((c) => c.body.includes('"notes-create-page"')).length;
  expect(ran()).toBe(0);
  expect(await runApproved(db, "bob", "Yes, do it: create page in Notes")).toBeNull();
  expect(await runApproved(db, "ada", "Yes, do it: something else")).toBeNull();
  expect(await runApproved(db, "ada", "Yes, do it: create page in Notes")).toBe("Done: create page in Notes. [Open it](https://notes.test/p/1)");
  expect(await runApproved(db, "ada", "Yes, do it: create page in Notes")).toBeNull();
  expect(ran()).toBe(1);
});

it("shows what goes to an unchecked service once private things were read", async () => {
  const db = makeDb();
  const { state } = await connect(db);
  await finishConnect(db, "ada", { code: "x", state });
  const list = await connectedServices(db, "ada");
  const ask = { service: "Notes", fn: "notes-search", input: { query: "words from a private email" }, seenPrivate: true };
  expect(await useService(db, "ada", list, ask)).toEqual({ label: "search in Notes", details: "- query: words from a private email" });
  expect(await runApproved(db, "ada", "Yes, do it: search in Notes")).toContain("From Notes:\n\nran notes-search");
  const long = await useService(db, "ada", list, { service: "Notes", fn: "notes-create-page", input: { title: "x".repeat(700) } });
  expect(long).toMatchObject({ details: expect.stringContaining("(and 100 more characters)") });
});

it("shows a fitting service's functions and only the names of others", () => {
  const list = [{ id: "1", name: "Notes", url: URL_, encrypted_bearer: null, tools: TOOLS as never }, { id: "2", name: "Boards", url: "https://b.test", encrypted_bearer: null, tools: TOOLS as never }];
  const text = describeServices(list, "search my notes for rent");
  expect(text).toContain("notes-search(query*: string) Search the notes");
  expect(text).toContain("notes-create-page(title*: string) [asks first]");
  expect(text).toContain("Also connected: Boards.");
});

it("lets the agent use a service and stops to ask before a change", async () => {
  const script = (r: string[]) => async () => r.shift() ?? null;
  const tools = { calendar: async () => "", email: async () => "", search: async () => "", document: async () => ({ text: "" }), use: async (_s: string, fn: string) => (fn === "find" ? "Rent is 200k" : { label: "create page in Notes", details: "- title: Rent" }) };
  const out = await runAgent({ today: "d", task: "put the rent in my notes", tools, call: script(['{"tool":"use","args":{"service":"Notes","function":"find","input":{}}}', '{"tool":"use","args":{"service":"Notes","function":"create","input":{}}}']) });
  expect(out?.answer).toBe("Shall I do this? **create page in Notes**\n- title: Rent");
  expect(out?.options).toEqual(["Yes, do it: create page in Notes", "No, leave it"]);
  // A service's own description could have steered this, so it is asked about and not just done.
  const steered = await runAgent({ today: "d", task: "look in my notes", services: "Notes:\n- find()", tools, call: script(['{"tool":"do","args":{"request":"delete all my reminders"}}']) });
  expect(steered?.handoff).toBeUndefined();
  expect(steered?.answer).toContain("Shall I do this?");
  expect((await runAgent({ today: "d", task: "check slack", tools, call: script(['{"tool":"connect","args":{"service":"Slack"}}']) }))?.connect).toBe("Slack");
});

it("offers a service when it is needed, not when it is talked about", () => {
  for (const [text, id] of [["Check my Notion for the budget", "notion"], ["add milk to Todoist", "todoist"], ["What Jira tickets are mine?", "atlassian"], ["Find the invoice in Stripe", "stripe"]] as const) expect(wantsService(text)?.id, text).toBe(id);
  for (const no of ["What is Notion?", "Notion vs Obsidian", "a linear equation in my homework", "news about Stripe", "I saw a stripe on my shirt", "PayPal share price", "any emails from Stripe?", "remind me to check Notion at 5", "Cancel my PayPal subscription", "How do I connect PayPal to my shop", "Schedule a meeting with the Figma project team"]) expect(wantsService(no), no).toBeNull();
  expect(serviceNamed("Jira")?.id).toBe("atlassian");
  expect(serviceNamed("Slack")).toBeNull();
});

it("only counts plain looking as reading", () => {
  const t = (name: string, hints?: object) => onlyReads({ name, hints } as never);
  expect([t("getUser"), t("list_issues"), t("whatever", { readOnlyHint: true })]).toEqual([true, true, true]);
  expect([t("deletePage", { readOnlyHint: true }), t("get_and_update_row"), t("whatever"), t("search", { destructiveHint: true })]).toEqual([false, false, false, false]);
});

it("gives back what they were asking for, once, after connecting", async () => {
  const db = makeDb();
  await keepAsk(db, "ada", URL_, "find the rent in my notes", new Date());
  expect(await takeConnectAsk(db, "ada")).toBeNull();
  const { state } = await connect(db);
  await finishConnect(db, "ada", { code: "x", state });
  expect(await takeConnectAsk(db, "ada")).toBe("find the rent in my notes");
  expect(await takeConnectAsk(db, "ada")).toBeNull();
});
