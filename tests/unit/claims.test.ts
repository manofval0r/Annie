import { expect, it } from "vitest";
import { runAgent } from "../../src/core/agent.js";
import { failureLine, falseClaims, withoutClaims } from "../../src/core/claims.js";
import { keepFacts } from "../../src/core/settled.js";
import { parseIcsEvents } from "../../src/tools/caldav.js";

it("spots things she says she did and did not", () => {
  expect(falseClaims("I've sent the email to Ade. It is sunny.")).toEqual(["I've sent the email to Ade."]);
  expect(falseClaims("I have booked two seats!")).toHaveLength(1);
  for (const fine of ["I have not booked anything.", "Once you say yes, I have booked it.", "Ade sent it on Friday.", "I found 3 emails.", "Have I sent it?", "Your seat was booked by Tola."]) expect(falseClaims(fine), fine).toEqual([]);
});

it("believes what a tool did earlier in the talk, and a file made now", () => {
  expect(falseClaims("Yes, I set a reminder for 3 pm.", "Them: remind me\nYou: Scheduled Pick up Tomi for 3 pm. Done")).toEqual([]);
  expect(falseClaims("Yes, I set a reminder for 3 pm.", "Them: I set a reminder")).toHaveLength(1);
  expect(falseClaims("I made the PDF.", "", true)).toEqual([]);
});

it("takes the claim out and says it is not done", () => {
  const a = "You are free at 4 pm. I've added it to your calendar.";
  expect(withoutClaims(a, falseClaims(a))).toBe("You are free at 4 pm.\n\nI have not done that yet. Tell me to go ahead and I will.");
});

const tools = { calendar: async () => { throw new Error("down"); }, email: async () => "E1 | Rive | Invoice 40", search: async () => "", document: async () => ({ text: "" }) };
const script = (replies: string[]) => async () => replies.shift() ?? null;

it("names the part that failed when the other part worked", async () => {
  const out = await runAgent({ today: "d", task: "Any mail from Rive, and what is on today?", tools: tools as never, call: script(['{"tools":[{"tool":"calendar","args":{"range":"today"}},{"tool":"email","args":{"query":"rive"}}]}', '{"tool":"final","args":{"answer":"Rive sent an invoice.","topic":"Rive invoice","settled":["Invoice 40","They live in Abuja 9"]}}']) });
  expect(out?.answer).toBe(`Rive sent an invoice.${failureLine(["calendar"])}`);
  expect(out?.settled).toEqual({ topic: "Rive invoice", facts: ["Invoice 40"] });
});

it("gets one chance to act before a false claim is removed", async () => {
  const said = '{"tool":"final","args":{"answer":"I have sent it to Ade."}}';
  const out = await runAgent({ today: "d", task: "tell Ade", tools: tools as never, call: script([said, said]) });
  expect(out?.answer).toBe("I have not done that yet. Tell me to go ahead and I will.");
});

it("keeps only facts somebody said", () => {
  expect(keepFacts(["The film is Dune at Ikeja", "Budget is 5000", 4], "Dune at Ikeja please, the film")).toEqual(["The film is Dune at Ikeja"]);
});

it("reads a calendar time in its own time zone", () => {
  const ev = (d: string) => parseIcsEvents(`BEGIN:VEVENT\nUID:1\nSUMMARY:x\n${d}\nEND:VEVENT`)[0].start;
  expect(ev("DTSTART;TZID=Africa/Lagos:20261224T150000")).toBe("2026-12-24T14:00:00Z");
  expect(ev("DTSTART:20261224T150000Z")).toBe("2026-12-24T15:00:00Z");
  expect(ev("DTSTART;TZID=W. Central Africa Standard Time:20261224T150000")).toBe("2026-12-24T15:00:00Z");
});
