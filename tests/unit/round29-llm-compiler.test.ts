import { describe, expect, it } from "vitest";
import { compileAutomationFromText, validateCompiledAutomation } from "../../src/tools/automations.js";
import { parseIntent } from "../../src/llm/provider.js";

describe("Round 29: Structured Automation Compiler & Unpredictable Prompt Routing", () => {
  it("deterministically compiles weather rain alerts and FX threshold watches", async () => {
    const now = new Date("2026-12-02T05:00:00.000Z");

    const rain = compileAutomationFromText("Text me on Telegram if it's going to rain in Lagos before 7am", now, "Africa/Lagos");
    expect(rain).not.toBeNull();
    expect(rain?.kind).toBe("condition_watch");
    expect(rain?.condition?.source).toBe("open_meteo");
    expect(rain?.condition?.op).toBe(">=");
    expect(rain?.trigger.type).toBe("cron");

    const fx = compileAutomationFromText("Ping me on Discord when EUR/USD drops below 1.05", now, "UTC");
    expect(fx).not.toBeNull();
    expect(fx?.kind).toBe("condition_watch");
    expect(fx?.condition).toMatchObject({ source: "frankfurter", base: "EUR", symbol: "USD", op: "<", value: 1.05 });
    expect(fx?.action.type).toBe("send_message");

    const intent1 = await parseIntent("Text me on Telegram if it's going to rain in Lagos before 7am");
    expect(intent1.intent).toBe("manage_automation");
    const intent2 = await parseIntent("Ping me on Discord when EUR/USD drops below 1.05");
    expect(intent2.intent).toBe("manage_automation");
  });

  it("validates LLM-compiled AutomationSpec payloads and rejects SSRF or invalid crons", () => {
    const now = new Date("2026-12-02T05:00:00.000Z");

    const valid = validateCompiledAutomation(
      {
        kind: "condition_watch",
        title: "HN RSS AI Digest",
        timezone: "Africa/Lagos",
        trigger: { type: "cron", expr: "0 8 * * 1-5" },
        condition: { source: "rss", url: "https://news.ycombinator.com/rss", op: "changed" },
        action: { type: "notify", channels: ["telegram", "push"], message: "New HN frontpage item" },
      },
      now
    );
    expect(valid).not.toBeNull();
    expect(valid?.nextRunAt).not.toBeNull();
    expect(valid?.condition?.source).toBe("rss");

    // Rejects SSRF condition URL
    const ssrf = validateCompiledAutomation(
      {
        kind: "condition_watch",
        title: "Hostile Watch",
        trigger: { type: "cron", expr: "0 8 * * *" },
        condition: { source: "http_json", url: "http://169.254.169.254/latest/meta-data", op: "changed" },
        action: { type: "notify", message: "leak" },
      },
      now
    );
    expect(ssrf).toBeNull();

    // Rejects invalid cron syntax
    const badCron = validateCompiledAutomation(
      {
        kind: "cron_routine",
        title: "Bad Cron",
        trigger: { type: "cron", expr: "not a cron" },
        action: { type: "notify", message: "hi" },
      },
      now
    );
    expect(badCron).toBeNull();
  });
});
