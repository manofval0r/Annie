import { describe, expect, it } from "vitest";
import { enrichIntentParams, parseIntentDeterministic } from "../../src/llm/provider.js";
import { asksAboutHolidays } from "../../src/tools/holidays.js";

// Messages from a real chat that Annie got wrong.
const now = new Date("2026-12-14T10:00:00Z");
const read = (t: string) => enrichIntentParams(parseIntentDeterministic(t, now, "Africa/Lagos"), t, now);

describe("the chat log", () => {
  it("answers holiday questions from the holiday list", () => {
    expect(asksAboutHolidays("Any public holidays coming up?")).toBe(true);
    expect(asksAboutHolidays("What about Christmas?", [{ role: "annie", text: "There are no public holidays in the next week." }])).toBe(true);
    expect(asksAboutHolidays("What about Christmas?")).toBe(false);
    expect(asksAboutHolidays("every public holiday send Mum a greeting")).toBe(false);
  });

  it("keeps a reminder's title clean", () => {
    expect(read("Remind me of this on the 18th").params.title).not.toMatch(/^Of /);
  });

  it("does not turn a look at a website into a booking", () => {
    const searched = { intent: "web_search" as const, confidence: 0.9, params: {} };
    const t = "open the silverbird website and look for cinema tickets";
    expect(enrichIntentParams(searched, t, now).intent).toBe("web_search");
  });
});
