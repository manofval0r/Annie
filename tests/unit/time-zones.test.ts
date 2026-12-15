import { describe, expect, it } from "vitest";
import { dayStart, fromWall, toWall } from "../../src/core/zone.js";
import { parseIntentDeterministic, parseNonNegatedDate } from "../../src/llm/provider.js";

const now = new Date("2026-12-15T09:00:00Z");
const parse = (text: string, tz: string, at = now) => parseNonNegatedDate(text, at, tz)?.toISOString();

describe("times mean what the person's own clock says", () => {
  it("puts 6pm at 6pm, wherever they are", () => {
    expect(parse("Remind me to call mum tomorrow at 6pm", "Africa/Lagos")).toBe("2026-12-16T17:00:00.000Z");
    expect(parse("Remind me to call mum tomorrow at 6pm", "America/New_York")).toBe("2026-12-16T23:00:00.000Z");
    expect(parse("Remind me to call mum tomorrow at 6pm", "Asia/Kolkata")).toBe("2026-12-16T12:30:00.000Z");
    expect(parse("Remind me to call mum tomorrow at 6pm", "UTC")).toBe("2026-12-16T18:00:00.000Z");
  });

  it("knows which day it is there", () => {
    // 23:30 in New York on the 14th, already the 15th in UTC.
    const late = new Date("2026-12-15T04:30:00Z");
    expect(parse("tomorrow at 9am", "America/New_York", late)).toBe("2026-12-15T14:00:00.000Z");
    expect(dayStart(late, "America/New_York").toISOString()).toBe("2026-12-14T05:00:00.000Z");
    expect(dayStart(late, "Asia/Tokyo").toISOString()).toBe("2026-12-14T15:00:00.000Z");
  });

  it("uses the clock change that applies on the day itself", () => {
    const march = new Date("2027-03-12T12:00:00Z"); // Clocks go forward in New York on the 14th.
    expect(parse("on March 20 at 9am", "America/New_York", march)).toBe("2027-03-20T13:00:00.000Z");
    expect(parse("tomorrow at 9am", "America/New_York", march)).toBe("2027-03-13T14:00:00.000Z");
  });

  it("leaves 'in 2 hours' alone", () => {
    for (const tz of ["Africa/Lagos", "America/New_York"]) {
      expect(parse("remind me in 2 hours", tz)).toBe("2026-12-15T11:00:00.000Z");
    }
  });

  it("handles a bare day of the month", () => {
    expect(parse("not tomorrow, on the 18th at 6pm", "Africa/Lagos")).toBe("2026-12-18T17:00:00.000Z");
  });

  it("defaults to 6pm their time when no time is given", () => {
    expect(parseIntentDeterministic("Remind me to stretch", now, "Africa/Lagos").params.eventAt).toBe("2026-12-16T17:00:00.000Z");
  });

  it("goes to the wall clock and back", () => {
    for (const tz of ["Africa/Lagos", "America/New_York", "Asia/Kolkata", "Pacific/Auckland"]) {
      expect(fromWall(toWall(now, tz), tz)).toEqual(now);
    }
  });
});
