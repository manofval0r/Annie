import { describe, expect, it } from "vitest";
import { flagGuesses, inventedPhones, rightDates, runAgent, unseenNames } from "../../src/core/agent.js";
import { callJsonModel } from "../../src/llm/provider.js";
import { useAiBinding } from "../../src/llm/switch.js";
import { homeOf } from "../../src/core/plans.js";
import { filmTimes } from "../../src/tools/showtimes.js";
import { asksForMore } from "../../src/worker.js";

const now = new Date("2026-12-24T09:00:00Z");
describe("nothing made up", () => {
  it("takes out a phone number nobody gave", () => {
    expect(flagGuesses("Call the cinema (+234 708 555 1234) or check the site.", "Silverbird, 12:30pm")).toBe("Call the cinema or check the site.");
    expect(flagGuesses("Call 0803 053 7463.", "Ikeja: +234 803 053 7463")).toBe("Call 0803 053 7463.");
    expect(inventedPhones("On 2026-12-24 at 10:40 am, 1398.9171 NGN, order 1234567890", "")).toEqual([]);
  });
  it.each([
    ["Saturday 25 December 2026", "Saturday 26 December 2026"],
    ["Saturday 25 Dec 2026", "Saturday 26 Dec 2026"],
    ["Thursday 25 December at 1:20 pm", "Thursday 24 December at 1:20 pm"],
    ["Friday, 25 December", "Friday, 25 December"],
    ["Sat 25th Dec", "Sat 26 Dec"],
    ["Friday 31 December", "31 December"],
    ["Monday 4 January", "Monday 4 January"],
  ])("%s", (said, right) => expect(rightDates(said, "", now)).toBe(right));
  it("leaves a date someone else wrote", () => expect(rightDates("The mail says Saturday 25 December", "party on Saturday 25 December", now)).toContain("25"));
  it("gets one chance to look a number up, and a guess never counts as found", async () => {
    const seen: string[] = [];
    const replies = ["Call +234 708 555 1234", "Call +234 708 555 1234 now"];
    const out = await runAgent({ today: "d", task: "how do I reach them", tools: {} as never, call: async (_s, u) => (seen.push(u), JSON.stringify({ tool: "final", args: { answer: replies.shift() } })) });
    expect(seen).toHaveLength(2);
    expect(seen[1]).toContain("Not in any result");
    expect(out?.answer).toBe("Call now");
  });
});

it("finds a film by its main name", () => {
  const page = "## Dune: Part Three\n02 hours 30 minutes\nShowtime:\nTHUR:\n1:20pm\nRelease: Dec 17\n## Prune\n9:00pm";
  for (const f of ["Dune", "Dune: Part Two", "Dune Part 3", "Dune (2026)"]) expect(filmTimes(page, f), f).toContain("1:20pm");
  expect(filmTimes(page, "Dune")).toContain("Dune: Part Three");
  expect(filmTimes(page, "Une")).toBeNull();
});

it("knows home from the state when there is no city", () => {
  expect(homeOf({ city: "Ikeja", state: "Lagos" })).toBe("Ikeja");
  expect(homeOf({ city: "", state: "Rivers" })).toBe("Rivers, Nigeria");
  expect(homeOf({ city: "", state: "FCT" })).toBe("Abuja, Nigeria");
  expect(homeOf({ city: "", state: "Texas" })).toBe("Texas");
  expect(homeOf({ city: "", state: "" })).toBe("");
});

it("asks the agent what 'it' is even when the router guessed", () => expect(asksForMore("schedule_reminder", { title: "Avengers: Doomsday" }, "remind me about it tomorrow at 10am")).toBe(true));

describe("facts from memory", () => {
  it("sees names nobody said", () => {
    expect(unseenNames("PSG won, and the goals came from Mbappé and Rashford.", "PSG beat Arsenal")).toEqual(["Mbappé", "Rashford"]);
    expect(unseenNames("You have a call with Tomi on Friday in Lagos.", "tomi: call, lagos")).toEqual([]);
  });
  it("makes the agent search before it states them", async () => {
    const searched: string[] = [];
    const replies = ['{"tool":"final","args":{"answer":"It was Mbappé, then Rashford and Neymar."}}', '{"tool":"search","args":{"query":"2026 final scorers"}}', '{"tool":"final","args":{"answer":"Kai Havertz scored first."}}'];
    const out = await runAgent({ today: "d", task: "who scored?", tools: { search: async (q: string) => (searched.push(q), "Havertz put Arsenal ahead") } as never, call: async () => replies.shift() ?? null });
    expect(searched).toEqual(["2026 final scorers"]);
    expect(out?.answer).toContain("Havertz");
  });
  it.each([["no, I meant the women's one", { reply: "Barcelona won." }, true], ["tell her hi", { reply: "It was Marta, and Aitana, and Alexia Putellas." }, true], ["no thanks", { reply: "Okay!" }, false], ["good morning", { reply: "Good morning!" }, false]])("%s", (text, params, want) => expect(asksForMore("help", params, text)).toBe(want));
});

it("asks another host when Groq refuses its own model's reply", async () => {
  const real = globalThis.fetch;
  const env = { ...process.env };
  process.env.GROQ_API_KEY = "k"; process.env.LLM_PROVIDER = "hybrid";
  let groq = 0;
  globalThis.fetch = (async () => (groq++, new Response('{"error":{"code":"json_validate_failed","failed_generation":""}}', { status: 400 }))) as never;
  useAiBinding({ run: async () => ({ choices: [{ message: { content: '{"tool":"calendar"}' } }] }) } as never);
  try {
    expect(await callJsonModel("s", "u", undefined, undefined, true)).toBe('{"tool":"calendar"}');
    expect(groq).toBe(1);
  } finally { globalThis.fetch = real; process.env = env; useAiBinding(undefined as never); }
});

it("does not doubt a time they gave without am or pm", () => {
  expect(flagGuesses("You are busy until 4:30 PM.", "a call between 3 and 4:30. Can I?")).toBe("You are busy until 4:30 PM.");
  expect(flagGuesses("It starts at 4:30 PM.", "starts 4:30am, 14:30")).toContain("Check these");
});
