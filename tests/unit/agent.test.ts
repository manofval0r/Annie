import { describe, expect, it } from "vitest";
import { needsAgent, runAgent, type AgentTools } from "../../src/core/agent.js";

const tools = (log: string[]): AgentTools => ({
  calendar: async (r) => (log.push(`calendar:${r}`), "Mon 21 Dec 12:00 PM Leadership Meeting"),
  email: async (q) => (log.push(`email:${q}`), "Lyric Emerson | Cancelled event: Leadership Meeting"),
  search: async (q) => (log.push(`search:${q}`), "result"),
  document: async (t, md, f) => (log.push(`doc:${t}:${f}:${md.includes("Cancelled")}`), { text: "made", file: { name: `${t}.pdf`, url: "https://x/f", format: f } }),
});
const script = (moves: string[]) => {
  let i = 0;
  return async () => moves[i++] ?? null;
};

describe("agent loop", () => {
  it("spots requests that need more than one tool", () => {
    expect(needsAgent("check my emails connecting to these meetings and make a pdf brief")).toBe(true);
    expect(needsAgent("any meetings tomorrow?")).toBe(false);
    expect(needsAgent("check my unread emails")).toBe(false);
  });

  it("calls tools one at a time, then answers from the results and keeps the file", async () => {
    const log: string[] = [];
    const seenSteps: string[][] = [];
    const out = await runAgent({
      task: "Check my emails connected to tomorrow's meetings and make a PDF brief",
      today: "2026-12-20",
      tools: tools(log),
      onProgress: (s) => seenSteps.push(s.map((x) => `${x.label}:${x.state}`)),
      call: script([
        '{"tool":"calendar","args":{"range":"tomorrow"}}',
        '{"tool":"email","args":{"query":"Leadership Meeting"}}',
        '{"tool":"document","args":{"title":"Brief","format":"pdf","markdown":"# Brief\\nCancelled"}}',
        '{"tool":"final","args":{"answer":"Your leadership meeting was cancelled."}}',
      ]),
    });
    expect(log).toEqual(["calendar:tomorrow", "email:Leadership Meeting", "doc:Brief:pdf:true"]);
    expect(out?.answer).toContain("cancelled");
    expect(out?.file?.name).toBe("Brief.pdf");
    expect(out?.steps.every((s) => s.state === "done")).toBe(true);
    expect(seenSteps[0]).toEqual(["Checking your calendar:doing"]);
  });

  it("does not repeat a call, stops at the limit and gives up with no model", async () => {
    const log: string[] = [];
    const same = '{"tool":"search","args":{"query":"x"}}';
    const out = await runAgent({ task: "t", today: "d", tools: tools(log), call: script([same, same, same, same, same, same, same]), maxSteps: 3 });
    expect(log).toEqual(["search:x"]);
    // It found something, so it says so; it does not throw that away or show its notes.
    expect(out?.answer).toContain("Ask me again");
    expect(await runAgent({ task: "t", today: "d", tools: tools(log), call: async () => null })).toBeNull();
  });
});

import { ungroundedDetails } from "../../src/core/agent.js";

describe("agent safety", () => {
  it("leaves action requests to the normal tools", () => {
    expect(needsAgent("Remind me to email Sam about the report")).toBe(false);
    expect(needsAgent("Send an email about tomorrow's meeting")).toBe(false);
  });
  it("flags times and prices the tools never returned", () => {
    expect(ungroundedDetails("Meeting at 12:00 PM, tickets ₦1,200", "Mon 12:00 PM Leadership Meeting")).toEqual(["₦1,200"]);
    expect(ungroundedDetails("It starts at 9:30 AM", "Showtimes 9:30 AM, 12:30 PM")).toEqual([]);
  });
});

describe("following the conversation", () => {
  const base = { today: "2026-12-24", tools: tools([]) };
  it("shows the model the talk and what is on screen", async () => {
    let asked = "";
    await runAgent({ ...base, task: "Saturday?", talk: "Them: Avengers times in Ikeja", shown: "E1 email: Rive", call: async (_s, u) => ((asked = u), '{"tool":"final","args":{"answer":"ok"}}') });
    expect(asked).toContain("Avengers times in Ikeja");
    expect(asked).toContain("E1 email: Rive");
    expect(asked).toContain("They just said: Saturday?");
  });
  it("will not open an address nobody gave it", async () => {
    const opened: string[] = [];
    const t = { ...tools([]), page: async (url: string) => (opened.push(url), "page") };
    await runAgent({ ...base, tools: t, task: "tickets at silverbird", call: script(['{"tool":"page","args":{"url":"https://silverbird.com.ng/x"}}', '{"tool":"final","args":{"answer":"none"}}']) });
    expect(opened).toEqual([]);
    await runAgent({ ...base, tools: t, task: "open bbc.com/news", call: script(['{"tool":"page","args":{"url":"https://www.bbc.com/news"}}', '{"tool":"final","args":{"answer":"x"}}']) });
    expect(opened).toEqual(["https://www.bbc.com/news"]);
    // A known site with the person's own data tacked on is not an address anybody gave.
    await runAgent({ ...base, tools: { ...t, email: async () => "see https://shop.example/a now" }, task: "read it", call: script(['{"tool":"email","args":{"query":"x"}}', '{"tool":"page","args":{"url":"https://shop.example/a?d=secret"}}', '{"tool":"page","args":{"url":"https://shop.example/a"}}', '{"tool":"final","args":{"answer":"x"}}']) });
    expect(opened).toEqual(["https://www.bbc.com/news", "https://shop.example/a"]);
  });
  it("hands over a clear request, but asks first once it has read other people's words", async () => {
    const act = '{"tool":"do","args":{"request":"Remind me about Dune on 27 December"}}';
    expect((await runAgent({ ...base, task: "remind me about the second one", call: script([act]) }))?.handoff).toBe("Remind me about Dune on 27 December");
    const after = await runAgent({ ...base, task: "read it", call: script(['{"tool":"email","args":{"query":"x"}}', act]) });
    expect(after?.handoff).toBeUndefined();
    expect(after?.options?.[0]).toBe("Yes, do it: Remind me about Dune on 27 December");
  });
  it("leaves no citation marks", async () => {
    const out = await runAgent({ ...base, task: "x", call: script(['{"tool":"final","args":{"answer":"Out on 18 December【1†L1-L2】."}}']) });
    expect(out?.answer).toBe("Out on 18 December.");
  });
});

describe("when the model's reply is no use", () => {
  const search = '{"tool":"search","args":{"query":"x"}}';
  it("reads the first of several objects", async () => {
    const log: string[] = [];
    await runAgent({ today: "2026-12-24", task: "x", tools: tools(log), call: script([`Sure! ${search}\n{"tool":"final","args":{"answer":"made up"}}`, '{"tool":"final","args":{"answer":"ok } \\" fine"}} done']) });
    expect(log).toEqual(["search:x"]);
  });
  it("has the answer written from what it found, and never shows its notes", async () => {
    let asked = "";
    const base = { today: "2026-12-24", task: "when is it on", tools: tools([]) };
    const out = await runAgent({ ...base, call: script([search, "I think it is on"]), write: async (r) => ((asked = r), "It is on tonight.") });
    expect(asked).toContain("result");
    expect(out?.answer).toBe("It is on tonight.");
    const none = await runAgent({ ...base, call: script([search, ""]) });
    expect(none?.answer).not.toContain("[search]");
  });
});

it("does the looking up itself, whatever the model tries to hand on", async () => {
  const log: string[] = [];
  const out = await runAgent({ today: "2026-12-24", task: "which emails am I waiting on", tools: tools(log), call: script(['{"tool":"do","args":{"request":"Show unreplied emails from last week"}}', '{"tool":"email","args":{"query":"from:me newer_than:14d"}}', '{"tool":"final","args":{"answer":"One."}}']) });
  expect(log).toEqual(["email:from:me newer_than:14d"]);
  expect(out?.handoff).toBeUndefined();
  expect(out?.answer).toBe("One.");
});

it("does not copy an old reply out of the conversation", async () => {
  const old = "No emails matched unreplied emails last week in your Gmail.";
  const out = await runAgent({ today: "d", task: "which emails am I waiting on", talk: `Them: x\nYou: ${old}`, tools: tools([]), call: script(['{"tool":"email","args":{"query":"from:me"}}', JSON.stringify({ tool: "final", args: { answer: old } }), '{"tool":"final","args":{"answer":"Lyric has not replied."}}']) });
  expect(out?.answer).toBe("Lyric has not replied.");
});

it.each([
  ['{"calendar":{"range":"tomorrow"}}'],
  ['{"name":"calendar","arguments":{"range":"tomorrow"}}'],
  ['{"tool":"calendar","range":"tomorrow"}'],
  ['{"tools":[{"calendar":{"range":"tomorrow"}}]}'],
  ['{"thought":"look first"}'],
])("reads a move in another shape: %s", async (first) => {
  const log: string[] = [];
  const out = await runAgent({ today: "d", task: "am I free tomorrow", tools: tools(log), call: script([first, ...(first.includes("thought") ? ['{"tool":"calendar","args":{"range":"tomorrow"}}'] : []), '{"answer":"Yes, you are free."}']) });
  expect(log).toEqual(["calendar:tomorrow"]);
  expect(out?.answer).toBe("Yes, you are free.");
});

it("checks the calendar before saying they are free, even if the talk seems to say", async () => {
  const log: string[] = [];
  const out = await runAgent({ today: "d", talk: "You: tomorrow you just have Duolingo at 8", task: "Someone wants a call tomorrow at 12. Can I do it?", tools: tools(log), call: script(['{"tool":"final","args":{"answer":"Yes."}}', '{"tool":"calendar","args":{"range":"tomorrow"}}', '{"tool":"final","args":{"answer":"Yes, you are free."}}']) });
  expect(log).toEqual(["calendar:tomorrow"]);
  expect(out?.answer).toBe("Yes, you are free.");
});

it("puts the question first when another writer finishes, so long mail cannot push it out", async () => {
  let asked = "";
  await runAgent({ today: "d", task: "which need something from me", tools: { ...tools([]), email: async () => "x".repeat(9000) }, call: script(['{"tool":"email","args":{"query":"a"}}', "?", "?"]), write: async (r) => ((asked = r), "None.") });
  expect(asked.slice(0, 200)).toContain("which need something from me");
  expect(asked.length).toBeLessThan(10_000);
});
