import { describe, expect, it } from "vitest";
import { refusedReply } from "../../src/llm/provider.js";
import { asksForMore } from "../../src/worker.js";

const refused = (failed_generation: unknown) => JSON.stringify({ error: { message: "Tool choice is none, but model called a tool", code: "tool_use_failed", failed_generation } });

describe("a reply Groq turned down", () => {
  it("is still read when it is a tool call", () => {
    expect(JSON.parse(refusedReply(refused('{"name":"showtimes","arguments":{"film":"Dune","place":"Lagos"}}'))!)).toEqual({ tool: "showtimes", args: { film: "Dune", place: "Lagos" } });
    expect(JSON.parse(refusedReply(refused('{"name":"functions.search","arguments":"{\\"query\\":\\"x\\"}"}'))!)).toEqual({ tool: "search", args: { query: "x" } });
    expect(JSON.parse(refusedReply(refused('{"name":"json","arguments":{"tool":"final","args":{"answer":"hi"}}}'))!)).toEqual({ tool: "final", args: { answer: "hi" } });
  });
  it("is nothing when there is nothing to read", () => {
    for (const body of ["", "not json", refused(undefined), refused("sorry"), refused('{"name": broken}')]) expect(refusedReply(body)).toBeNull();
  });
});

describe("what goes to the agent", () => {
  it.each([
    ["manage_automation", { action: "create" }, "Tell me when avengers doomsday comes out, if it already has, where can I watch it", true],
    ["manage_automation", { action: "create" }, "every morning send me the news", false],
    ["browse_web", {}, "What about silverbird ikeja city mall?", true],
    ["browse_web", {}, "cancel my plan on netflix.com", false],
    ["gmail_check", {}, "check my unread emails", false],
    ["calendar_list", {}, "what about Christmas?", true],
    ["help", { reply: "Any time." }, "thanks", false],
  ])("%s %j %s", (intent, params, text, want) => expect(asksForMore(intent as string, params as Record<string, unknown>, text as string)).toBe(want));
});
