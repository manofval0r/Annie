import { describe, expect, it } from "vitest";
import { ALLOWED_INTENTS } from "../../src/core/policy.js";
import { enrichIntentParams, parseIntentDeterministic } from "../../src/llm/provider.js";

describe("Multi-turn context, parameter resolution, and policy scope", () => {
  it("allows calendar_list in policy allow-list and parses calendar queries cleanly", () => {
    expect(ALLOWED_INTENTS.has("calendar_list")).toBe(true);
    const res = parseIntentDeterministic("can you check my calendar for what is due");
    expect(res.intent).toBe("calendar_list");
    expect(res.params.range).toBe("week");
  });

  it("resolves anaphoric Gmail follow-ups ('search for it in my gmail') from recent history", () => {
    const base = { intent: "gmail_check" as const, confidence: 0.9, params: {} };
    const enriched = enrichIntentParams(base, "search for it in my gmail", new Date(), {
      channel: "web",
      history: [
        { role: "user", text: "any jobs to apply for?" },
        { role: "assistant", text: "What kind of help do you need?" },
        { role: "user", text: "job applications" },
      ],
    });
    expect(enriched.intent).toBe("gmail_check");
    expect(enriched.params.query).toBe("(job OR jobs OR hiring OR interview OR application OR recruiter)");
    expect(enriched.params.filterLabel).toBe("Jobs");
  });

  it("never leaves lookup_info with an empty topic ('how is italy?')", () => {
    const base = { intent: "lookup_info" as const, confidence: 0.8, params: {} };
    const enriched = enrichIntentParams(base, "how is italy?", new Date());
    expect(enriched.intent).toBe("lookup_info");
    expect(enriched.params.topic).toBe("italy");
  });

  it("extracts specific Gmail category & topic queries deterministically", () => {
    const jobs = parseIntentDeterministic("any jobs to apply for in the emails?");
    expect(jobs.intent).toBe("gmail_check");
    expect(jobs.params.filterLabel).toBe("Jobs");

    const promos = parseIntentDeterministic("check my gmail for promotions");
    expect(promos.intent).toBe("gmail_check");
    expect(promos.params.query).toBe("category:promotions");
  });

  it("ignores negated dates ('not tomorrow, december 6th') and supports reminder renames", () => {
    const now = new Date("2026-11-29T20:00:00.000Z");
    const corrected = enrichIntentParams(
      { intent: "schedule_reminder", confidence: 0.9, params: {} },
      "not tomorrow, december 6th",
      now
    );
    expect(corrected.params.isUpdate).toBe(true);
    expect(String(corrected.params.eventAt)).toContain("2026-12-06");

    const renamed = enrichIntentParams(
      { intent: "schedule_reminder", confidence: 0.9, params: {} },
      "change the name to Dad's Birthday",
      now
    );
    expect(renamed.params.isUpdate).toBe(true);
    expect(renamed.params.title).toBe("Dad's Birthday");
    expect(renamed.params.hasExplicitDate).toBe(false);
  });

  it("routes personalized news queries to rss_check with topic extraction", () => {
    const ask = parseIntentDeterministic("any interesting news?");
    expect(ask.intent).toBe("rss_check");
    expect(ask.params.topic).toBe("");

    const ng = parseIntentDeterministic("Get me Nigerian politics news");
    expect(ng.intent).toBe("rss_check");
    expect(ng.params.topic).toBe("nigerian_politics");
  });
});
