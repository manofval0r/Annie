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
