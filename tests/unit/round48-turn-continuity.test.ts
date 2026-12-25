import { describe, expect, it } from "vitest";
import { parseTelegramCallbackData } from "../../src/channels/telegram.js";
import { enrichIntentParams, parseNonNegatedDate } from "../../src/llm/provider.js";
import {
  buildTurnFollowUpActions,
  extractTurnContext,
  formatTurnContextForPrompt,
  resolveFollowUpReference,
} from "../../src/core/turn-context.js";

describe("Round 48: Stateful Turn Continuity & One-Tap Follow-Up Actions", () => {
  const sampleReply = [
    "Movies hitting Lagos cinemas later this month:",
    "• **Bestie** (Dec 16) — Fresh Nollywood drama getting buzz.",
    "• **Dune: Part Three** (Dec 17) — Climactic sci-fi epic.",
    "• **Avengers: Doomsday** (Dec 17) — Blockbuster superhero showdown.",
    "",
    "Would you like me to check showtimes or help you book a ticket?",
  ].join("\n");

  it("extracts structured entities, topic, offeredAction, and 30m expiry from recommendation replies", () => {
    const now = new Date("2026-12-14T10:00:00Z");
    const ctx = extractTurnContext("Any good movies coming out soon?", sampleReply, "Lagos", now);
    expect(ctx).not.toBeNull();
    expect(ctx!.topic).toBe("movies");
    expect(ctx!.location).toBe("Lagos");
    expect(ctx!.offeredAction).toBe("check_showtimes_or_book");
    expect(ctx!.entities).toEqual([
      { index: 1, title: "Bestie", meta: "Dec 16" },
      { index: 2, title: "Dune: Part Three", meta: "Dec 17" },
      { index: 3, title: "Avengers: Doomsday", meta: "Dec 17" },
    ]);
    expect(ctx!.expiresAt).toBe("2026-12-14T10:30:00.000Z");
    expect(formatTurnContextForPrompt(ctx!)).toContain("#2 Dune: Part Three (Dec 17)");
  });

  it("resolves ordinals, titles, reminders, and bare affirmations without re-asking", () => {
    const ctx = extractTurnContext("movies soon?", sampleReply, "Lagos", new Date("2026-12-14T10:00:00Z"))!;

    const second = resolveFollowUpReference("yes, the second one for Friday night", ctx);
    expect(second?.matchedEntity.title).toBe("Dune: Part Three");
    expect(second?.intentHint).toBe("web_search");
    expect(second?.rewrittenText).toContain("Dune: Part Three");
    expect(second?.rewrittenText).toContain("Lagos");
    expect(second?.rewrittenText).toContain("Friday night");

    const rem = resolveFollowUpReference("remind me about #1", ctx);
    expect(rem?.matchedEntity.title).toBe("Bestie");
    expect(rem?.intentHint).toBe("schedule_reminder");
    expect(rem?.rewrittenText).toBe("Remind me about Bestie on Dec 16");

    const byTitle = resolveFollowUpReference("check showtimes for Avengers", ctx);
    expect(byTitle?.matchedEntity.title).toBe("Avengers: Doomsday");
    expect(byTitle?.intentHint).toBe("web_search");

    const bareYes = resolveFollowUpReference("yes please", ctx);
    expect(bareYes?.matchedEntity.title).toBe("Bestie");

    // Unrelated or slash commands must not be hijacked
    expect(resolveFollowUpReference("/brief", ctx)).toBeNull();
    expect(resolveFollowUpReference("What is the capital of France?", ctx)).toBeNull();
  });

  it("generates Web follow-ups and valid Telegram turn_act callback buttons", () => {
    const ctx = extractTurnContext("movies soon?", sampleReply, "Lagos", new Date("2026-12-14T10:00:00Z"))!;
    const actions = buildTurnFollowUpActions(ctx);
    expect(actions.followUps[0]).toContain("Bestie");
    expect(actions.telegramButtons.length).toBe(2);
    expect(parseTelegramCallbackData(actions.telegramButtons[0].action)).toEqual({
      kind: "turn_act",
      id: "show_1",
    });
    expect(parseTelegramCallbackData(actions.telegramButtons[1].action)).toEqual({
      kind: "turn_act",
      id: "rem_1",
    });
  });

  it("parses bare ordinal days ('on the 18th', 'Not tomorrrow 18th', next-month wrap) without defaulting to tomorrow", () => {
    const now = new Date("2026-12-14T11:39:00Z");

    const d1 = parseNonNegatedDate("Remind me of this on the 18th", now);
    expect(d1?.toISOString().slice(0, 10)).toBe("2026-12-18");

    const d2 = parseNonNegatedDate("Not tomorrrow\n18th", now);
    expect(d2?.toISOString().slice(0, 10)).toBe("2026-12-18");

    const d3 = parseNonNegatedDate("Move it to the 3rd at 6pm", now);
    expect(d3?.toISOString()).toBe("2027-01-03T18:00:00.000Z");

    // Non-date ordinals ("2nd interview") must NOT hijack the day of month
    const nonDateOrd = parseNonNegatedDate("Remind me about my 2nd interview at 4pm", now);
    expect(nonDateOrd?.toISOString().slice(0, 10)).toBe("2026-12-14");

    const enriched = enrichIntentParams(
      { intent: "schedule_reminder", confidence: 0.9, params: {} },
      "Not tomorrrow\n18th",
      now
    );
    expect(enriched.params.isUpdate).toBe(true);
    expect(enriched.params.hasExplicitDate).toBe(true);
    expect(String(enriched.params.eventAt).slice(0, 10)).toBe("2026-12-18");
  });
});

describe("readings are not recommendations", () => {
  it("offers no follow-ups for a weather report", () => {
    const report = "Today in Lagos:\n• **Current**: 92 °F, clear.\n• **High/Low:** 93 °F / 79 °F.\n• **Humidity**: 41 %.\n• **Rain**: 0 % chance.";
    expect(extractTurnContext("weather", report)).toBeNull();
  });
});
