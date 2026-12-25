import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it, vi } from "vitest";
import { flagGuesses, ungroundedDetails } from "../../src/core/agent.js";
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
  vi.restoreAllMocks();
});

/** One signed-in message against a fake Groq and a fake search; returns the reply and what was called. */
async function say(text: string, router: object, reply: string) {
  Object.assign(process.env, { LLM_PROVIDER: "groq", GROQ_API_KEY: "k", TAVILY_API_KEY: "t", GEMINI_API_KEY: "g" });
  delete process.env.GEMINI_SEARCH_MODEL;
  resetProviderCooldowns();
  const calls: string[] = [];
  let turn = 0;
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("tavily")) {
      calls.push("tavily");
      return Response.json({ results: [{ title: "Dune times", url: "https://cinema.test/dune", content: "Dune: Part Three at 7pm, tickets ₦5,000." }] });
    }
    if (url.includes("groq") || url.includes("generativelanguage")) {
      const body = JSON.parse(String(init?.body ?? "{}"));
      const routing = body.response_format?.type === "json_object";
      calls.push(url.includes("generativelanguage") ? "gemini" : routing ? "route" : body.tools ? "groq-search" : "reply");
      return Response.json({ choices: [{ message: { content: routing ? JSON.stringify(Array.isArray(router) ? router[Math.min(turn++, router.length - 1)] : router) : reply } }], usage: { total_tokens: 1000, prompt_tokens_details: { cached_tokens: 400 } } });
    }
    return new Response("", { status: 404 });
  }) as typeof fetch;
  const db = makeD1();
  db.sql.exec("INSERT INTO users (id, email, name, created_at) VALUES ('usr-own','o@e.test','O','2026-01-01')");
  const res = await worker.fetch(new Request("https://annie.test/message", { method: "POST", headers: { "content-type": "application/json", cookie: `annie_session=${signSessionToken("usr-own")}` }, body: JSON.stringify({ text }) }), { DB: db } as never);
  const used = db.sql.prepare("SELECT COALESCE(SUM(n),0) AS n FROM usage_days").get() as { n: number };
  return { body: (await res.json()) as { reply: string }, calls, tokens: Number(used.n) };
}

describe("web search", () => {
  it("looks things up in steps and answers from what it read", async () => {
    const route = { intent: "web_search", confidence: 0.95, params: { query: "dune showtimes" } };
    const r = await say("is dune showing tonight", [route, { tool: "search", args: { query: "dune lagos" } }, { tool: "final", args: { answer: "Dune is on at 7:00 PM【1†L2】." } }], "unused");
    expect(r.calls).toEqual(["route", "route", "tavily", "route"]);
    expect(r.body.reply).toContain("Dune is on at 7:00 PM.");
    expect(r.body.reply).not.toContain("Check these");
  });
  it("still searches and answers when the agent gives nothing usable", async () => {
    const r = await say("is dune showing tonight", { intent: "web_search", confidence: 0.95, params: { query: "dune showtimes" } }, "Dune is on at 7:00 PM for ₦5,000.");
    expect(r.calls).toEqual(["route", "route", "route", "tavily", "reply"]);
    expect(r.body.reply).not.toContain("Check these");
    expect(r.tokens).toBe(2400); // four calls of 1,000, less 400 cached each
  });
  it("flags a time the results never gave", async () => {
    const r = await say("is dune showing tonight", { intent: "web_search", confidence: 0.95, params: { query: "dune showtimes" } }, "Dune is on at 9:45 PM.");
    expect(r.body.reply).toContain("Check these: 9:45 PM");
  });
});

describe("made-up details", () => {
  it("treats 7pm and 7:00 PM as the same time", () => {
    expect(ungroundedDetails("At 7:00 PM and 07:30", "starts 7pm, again 7:30")).toEqual([]);
    expect(flagGuesses("At 8:00 PM", "starts 7pm")).toContain("8:00 PM");
  });
});

import { runAgent } from "../../src/core/agent.js";
import { clearIntent, parseIntentDeterministic } from "../../src/llm/provider.js";
import { CASES } from "../intent-eval/cases.js";

describe("fewer calls", () => {
  it("never sends a clear-looking message to the wrong tool", () => {
    for (const [text, want] of CASES) expect([text, clearIntent(text) ?? want]).toEqual([text, want]);
  });
  it("knows plain requests without a model, and the rules agree", () => {
    for (const t of ["What's on my calendar today?", "check my emails", "Brief me for today", "how much is 50 dollars in naira"]) {
      expect([t, clearIntent(t)]).toEqual([t, parseIntentDeterministic(t).intent]);
    }
    expect(clearIntent("check my emails and tell me what my boss wants")).toBeNull();
  });
  it("answers small talk in one call", async () => {
    const r = await say("thanks, you're a star", { intent: "help", confidence: 0.98, params: { reply: "Any time." } }, "unused");
    expect(r.calls).toEqual(["route"]);
    expect(r.body.reply).toContain("Any time.");
  });
  it("asks before an unsure action", async () => {
    const r = await say("hmm that thing, get rid", { intent: "delete_reminder", confidence: 0.4, params: {} }, "unused");
    expect(r.body.reply).toContain("Do you want me to delete a reminder?");
  });
  it("runs independent reads together in one planning call", async () => {
    let asked = 0;
    const out = await runAgent({
      task: "calendar and search",
      today: "2026-12-23",
      call: async () => (++asked === 1 ? JSON.stringify({ tools: [{ tool: "calendar", args: { range: "week" } }, { tool: "search", args: { query: "x" } }] }) : JSON.stringify({ tool: "final", args: { answer: "Done." } })),
      tools: { calendar: async () => "Mon meeting", email: async () => "", search: async () => "news", document: async () => ({ text: "" }) },
    });
    expect(asked).toBe(2);
    expect(out?.used).toEqual(["calendar", "search"]);
  });
});

it("never says they are free from plain chat when the agent fails", async () => {
  const r = await say("Someone wants a call tomorrow at 8pm. Can I do it?", [{ intent: "help", confidence: 0.9, params: {} }, { thought: "?" }], "Yes, you're free!");
  expect(r.body.reply).not.toContain("you're free!");
  expect((r.body as { intent?: string }).intent).toBe("calendar_list");
});
