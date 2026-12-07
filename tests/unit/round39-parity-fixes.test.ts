import { describe, expect, it } from "vitest";
import { parseIntentDeterministic } from "../../src/llm/provider.js";

describe("Round 39: Parity & Approval Decline Fixes", () => {
  it("parses 'NO <approvalId>' into decline_action", () => {
    const parsed = parseIntentDeterministic("NO apr-7f3a12", new Date("2026-12-07T12:00:00Z"));
    expect(parsed.intent).toBe("decline_action");
    expect(parsed.params.approvalId).toBe("apr-7f3a12");
  });

  it("still parses 'YES <approvalId>' into approve_action", () => {
    const parsed = parseIntentDeterministic("yes apr-7f3a12", new Date("2026-12-07T12:00:00Z"));
    expect(parsed.intent).toBe("approve_action");
    expect(parsed.params.approvalId).toBe("apr-7f3a12");
  });
});
