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
