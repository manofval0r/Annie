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
    expect(out).toBeNull();
    expect(await runAgent({ task: "t", today: "d", tools: tools(log), call: async () => null })).toBeNull();
  });
});
