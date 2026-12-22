import { describe, expect, it } from "vitest";
import { enrichIntentParams } from "../../src/llm/provider.js";
import { compileAutomationFromText, followedRelease } from "../../src/tools/automations.js";

describe("following a release", () => {
  it("becomes a daily search", () => {
    const text = "tell me when Avengers: Doomsday comes out";
    expect(followedRelease(text)).toBe("Avengers: Doomsday");
    expect(compileAutomationFromText(text, new Date("2026-12-20T10:00:00Z"), "Africa/Lagos")).toMatchObject({ kind: "agent_task", title: "Waiting for Avengers: Doomsday" });
    expect(enrichIntentParams({ intent: "help", confidence: 0.5, params: {} }, text, new Date()).intent).toBe("manage_automation");
    expect(followedRelease("tell me when you're free")).toBeNull();
  });
});

import { askedDocument } from "../../src/tools/documents.js";
import { upcomingDays } from "../../src/llm/provider.js";

describe("log batch 1", () => {
  it("a long document request is not the last answer", () => {
    expect(askedDocument("Write a letter to Carl in docx, briefing him on how good the movie was. Make up my experience so he thinks I watched it")?.fromLast).toBe(false);
    expect(askedDocument("put that in a PDF")?.fromLast).toBe(true);
    expect(askedDocument("turn that into a Word document")?.fromLast).toBe(true);
  });
  it("lists the next seven days so Saturday is never in the past", () => {
    expect(upcomingDays("2026-12-20")).toContain("Sat 26 Dec");
    expect(upcomingDays("2026-12-20")).not.toContain("Sat 19 Dec");
  });
});

import { parseIntentDeterministic } from "../../src/llm/provider.js";

describe("reminders from plain words", () => {
  const now = new Date("2026-12-22T08:51:00Z");
  const read = (t: string) => parseIntentDeterministic(t, now, "Africa/Lagos")!.params as { title: string; eventAt: string };
  it("keeps the time phrase out of the title", () => {
    expect(read("remind me to renew passport in 10 days").title).toBe("Renew passport");
    expect(read("remind me next week to pay rent").title).toBe("Pay rent");
  });
  it("puts a day with no clock time at 9 in the morning", () => {
    expect(read("remind me to renew passport in 10 days").eventAt).toBe("2027-01-01T08:00:00.000Z");
  });
});

import { plainText } from "../../src/core/plain-text.js";

describe("notification text", () => {
  it("has no markdown marks", () => {
    expect(plainText("**Call Mom** is at *6:00 PM*.\n\n- see [the card](https://x.test/a)\n- _Done · Google Calendar_")).toBe("Call Mom is at 6:00 PM. · see the card · Done · Google Calendar");
    expect(plainText("## Brief\n| a | b |\n|---|---|\n| 1 | 2 |")).toBe("Brief · a b · 1 2");
    expect(plainText("x".repeat(300)).length).toBe(200);
  });
});
