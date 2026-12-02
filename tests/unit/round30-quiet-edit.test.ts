import { describe, expect, it } from "vitest";
import {
  applyAutomationPatch,
  compileAutomationFromText,
  isWithinQuietHours,
  type AutomationSpec,
} from "../../src/tools/automations.js";
import { parseIntent } from "../../src/llm/provider.js";

describe("Round 30: Quiet Hours, Alarm Chaining & Edit-in-Place", () => {
  it("evaluates overnight and daytime quiet hours accurately in IANA timezones", () => {
    // 23:30 UTC -> 00:30 Africa/Lagos (UTC+1) -> inside 22..7
    expect(isWithinQuietHours(new Date("2026-12-02T23:30:00Z"), "Africa/Lagos", 22, 7)).toBe(true);
    // 08:00 UTC -> 09:00 Africa/Lagos -> outside 22..7
    expect(isWithinQuietHours(new Date("2026-12-02T08:00:00Z"), "Africa/Lagos", 22, 7)).toBe(false);
    // Daytime quiet window 13..15 UTC
    expect(isWithinQuietHours(new Date("2026-12-02T14:15:00Z"), "UTC", 13, 15)).toBe(true);
    expect(isWithinQuietHours(new Date("2026-12-02T15:00:00Z"), "UTC", 13, 15)).toBe(false);
  });

  it("edits existing automations in place (heads-up offset, interval cadence, and time-of-day)", () => {
    const now = new Date("2026-12-02T08:00:00Z");
    const base = compileAutomationFromText(
      "Remind me every 3 days to go to NUTM, Lagos and launch Maps with a 5 min heads up on Telegram",
      now,
      "Africa/Lagos"
    )!;
    const spec: AutomationSpec = { ...base, id: "auto-1", userId: "u1", createdAt: now.toISOString() };

    const p1 = applyAutomationPatch(spec, "Make the heads-up 15 minutes instead", now);
    expect(p1).not.toBeNull();
    expect(p1?.updated.preAlerts[0]?.offsetMinutes).toBe(15);

    const p2 = applyAutomationPatch(spec, "Change my commute to every 2 days", now);
    expect(p2).not.toBeNull();
    if (p2?.updated.trigger.type === "interval") {
      expect(p2.updated.trigger.everyMinutes).toBe(2880);
    }

    const p3 = applyAutomationPatch(spec, "Move my commute to 7:30am", now);
    expect(p3).not.toBeNull();
    expect(p3?.updated.trigger).toEqual({ type: "cron", expr: "30 7 * * *" });
  });

  it("routes natural-language automation edits to manage_automation update", async () => {
    const r1 = await parseIntent("Make the heads-up 15 minutes on my commute");
    expect(r1.intent).toBe("manage_automation");
    expect(r1.params.action).toBe("update");

    const r2 = await parseIntent("Change my routine to every 2 days");
    expect(r2.intent).toBe("manage_automation");
    expect(r2.params.action).toBe("update");
  });
});
