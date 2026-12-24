import { describe, expect, it } from "vitest";
import { flagGuesses, inventedPhones, rightDates, runAgent } from "../../src/core/agent.js";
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
