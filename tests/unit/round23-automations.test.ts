import { describe, expect, it } from "vitest";
import {
  buildHolidayGreeting,
  buildMapsDirectionsUrl,
  compileAutomationFromText,
  computeNextRun,
  evaluatePredicate,
  extractJsonPath,
  isValidDiscordWebhookUrl,
  type MajorHoliday,
} from "../../src/tools/automations.js";
import { parseIntent } from "../../src/llm/provider.js";

describe("Round 23: Elastic Automations Engine", () => {
  it("compiles recurring NUTM Lagos commute with Maps deep-link and 5-min heads-up", () => {
    const now = new Date("2026-12-02T08:00:00Z");
    const spec = compileAutomationFromText(
      "Remind me every 3 days I have to go to NUTM, Lagos and launch the maps app with directions to it, also give a 5 minutes heads up about the maps thing, using notifications or text me on telegram",
      now,
      "Africa/Lagos"
    );
    expect(spec).not.toBeNull();
    expect(spec?.kind).toBe("commute");
    expect(spec?.trigger.type).toBe("interval");
    if (spec?.trigger.type === "interval") {
      expect(spec.trigger.everyMinutes).toBe(4320);
    }
    expect(spec?.preAlerts).toHaveLength(1);
    expect(spec?.preAlerts[0]?.offsetMinutes).toBe(5);
    expect(spec?.preAlerts[0]?.channels).toContain("telegram");
    expect(spec?.preAlerts[0]?.channels).toContain("push");
    expect(spec?.action.type).toBe("launch_maps");
    if (spec?.action.type === "launch_maps") {
      expect(spec.action.destination).toBe("NUTM, Lagos");
      expect(spec.action.mapsUrl).toContain("https://www.google.com/maps/dir/?api=1");
      expect(spec.action.mapsUrl).toContain("NUTM");
      expect(spec.action.mapsUrl).toContain("dir_action=navigate");
    }
    expect(spec?.nextRunAt).not.toBeNull();
  });

  it("compiles public holiday team greeting routine with approval gate by default", () => {
    const spec = compileAutomationFromText(
      "Send a message to the team every public holiday with a simple, not too glamorous greeting for the holiday on Discord, the more important the better",
      new Date("2026-12-02T08:00:00Z"),
      "Africa/Lagos"
    );
    expect(spec).not.toBeNull();
    expect(spec?.kind).toBe("holiday_greeting");
    expect(spec?.trigger.type).toBe("holiday");
    expect(spec?.action.type).toBe("send_message");
    if (spec?.action.type === "send_message") {
      expect(spec.action.channel).toBe("discord_webhook");
      expect(spec.action.tone).toBe("simple");
    }
    expect(spec?.approvalRequired).toBe(true);
    expect(buildHolidayGreeting("Christmas Day", "simple")).toContain("Christmas Day");
  });

  it("compiles inbound webhook trigger with cryptographic token", () => {
    const spec = compileAutomationFromText("Create an inbound webhook trigger from Zapier to notify me");
    expect(spec).not.toBeNull();
    expect(spec?.kind).toBe("webhook_routine");
    expect(spec?.trigger.type).toBe("webhook");
    expect(spec?.webhookToken).toMatch(/^[a-f0-9]{36}$/);
  });

  it("evaluates croner schedules in IANA timezone and skips public holidays", () => {
    const afterMs = Date.parse("2026-12-24T20:00:00Z");
    const holidayDates = new Set(["2026-12-25"]);
    const nextIso = computeNextRun(
      { type: "cron", expr: "0 9 * * *", skipHolidaysCountry: "NG" },
      "Africa/Lagos",
      afterMs,
      { holidayDates }
    );
    expect(nextIso).not.toBeNull();
    expect(nextIso?.startsWith("2026-12-26")).toBe(true);
  });

  it("enforces minimum interval guards (5m normal, 60m agent_task) and selects next major holiday", () => {
    const nowMs = Date.parse("2026-12-02T08:00:00Z");
    const agentNext = computeNextRun(
      { type: "interval", everyMinutes: 1, anchorAt: "2026-12-02T08:00:00Z" },
      "UTC",
      nowMs,
      { isAgentTask: true }
    );
    expect(Date.parse(agentNext!) - nowMs).toBeGreaterThanOrEqual(60 * 60_000);

    const holidays: MajorHoliday[] = [
      { date: "2026-10-01", name: "Independence Day", localName: "Independence Day", global: true, types: ["Public"] },
      { date: "2026-12-25", name: "Christmas Day", localName: "Christmas Day", global: true, types: ["Public"] },
    ];
    const nextHoliday = computeNextRun(
      { type: "holiday", countryCode: "NG", majorOnly: true, sendHour: 8 },
      "Africa/Lagos",
      nowMs,
      { upcomingHolidays: holidays }
    );
    expect(nextHoliday).toBe("2026-12-25T08:00:00.000Z");
  });

  it("safely extracts JSON paths without eval and blocks prototype pollution", () => {
    const sample = { rates: { EUR: 0.92 }, hourly: { precipitation_probability: [85, 40] } };
    expect(extractJsonPath(sample, "rates.EUR")).toBe(0.92);
    expect(extractJsonPath(sample, "hourly.precipitation_probability.0")).toBe(85);
    expect(extractJsonPath(sample, "__proto__.polluted")).toBeUndefined();
    expect(extractJsonPath(sample, "constructor.prototype")).toBeUndefined();

    expect(evaluatePredicate(85, ">", 60)).toBe(true);
    expect(evaluatePredicate(0.92, "<", 0.9)).toBe(false);
    expect(evaluatePredicate("New AI Release", "contains", "ai")).toBe(true);
    expect(evaluatePredicate("v2", "changed", undefined, "v1")).toBe(true);
    expect(evaluatePredicate("v1", "changed", undefined, "v1")).toBe(false);
  });

  it("strictly allowlists Discord webhook URLs and builds universal Maps links", () => {
    expect(isValidDiscordWebhookUrl("https://discord.com/api/webhooks/123456789/abc_DEF-123")).toBe(true);
    expect(isValidDiscordWebhookUrl("http://discord.com/api/webhooks/123/abc")).toBe(false);
    expect(isValidDiscordWebhookUrl("https://169.254.169.254/latest/meta-data")).toBe(false);
    expect(isValidDiscordWebhookUrl("https://evil.example/api/webhooks/1/2")).toBe(false);

    const mapsUrl = buildMapsDirectionsUrl("NUTM, Lagos", "driving");
    expect(mapsUrl).toBe("https://www.google.com/maps/dir/?api=1&destination=NUTM%2C+Lagos&travelmode=driving&dir_action=navigate");
  });

  it("routes elastic automation prompts deterministically to manage_automation", async () => {
    const r1 = await parseIntent("Remind me every 3 days to go to NUTM, Lagos and launch Maps with 5 min heads up");
    expect(r1.intent).toBe("manage_automation");
    expect(r1.params.action).toBe("create");

    const r2 = await parseIntent("Send a message to the team every public holiday with a simple greeting");
    expect(r2.intent).toBe("manage_automation");

    const r3 = await parseIntent("Show my automations");
    expect(r3.intent).toBe("manage_automation");
    expect(r3.params.action).toBe("list");
  });
});
