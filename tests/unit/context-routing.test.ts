import { describe, expect, it } from "vitest";
import {
  enrichIntentParams,
  extractRecentUrlFromContext,
  matchActiveWatcher,
  parseIntentDeterministic,
  type ConversationContext,
} from "../../src/llm/provider.js";

const WATCHER_CTX: ConversationContext = {
  channel: "web",
  activeWatchers: [
    {
      id: "wt-7710c724",
      url: "https://news.ycombinator.com/",
      label: "Watch https://news.ycombinator.com/ for changes",
      lastSnippet: "Nvdriver, Roc v0.1.0",
      changeCount: 0,
    },
  ],
};

describe("Workspace Context & Smart Routing", () => {
  it("matches generic watched-site check without needing the URL", () => {
    const m = matchActiveWatcher("hows the site you are watching?", WATCHER_CTX);
    expect(m?.mode).toBe("check");
    expect(m?.watcher?.id).toBe("wt-7710c724");
    expect(m?.watcher?.url).toBe("https://news.ycombinator.com/");
  });

  it("matches partial brand/domain update asks against active watchers", () => {
    const m = matchActiveWatcher("any update on ycombinator?", WATCHER_CTX);
    expect(m?.mode).toBe("check");
    expect(m?.watcher?.id).toBe("wt-7710c724");

    const enriched = enrichIntentParams(
      { intent: "web_search", confidence: 0.9, params: { query: "ycombinator update" } },
      "any update on ycombinator?",
      new Date("2026-11-30T18:00:00Z"),
      WATCHER_CTX
    );
    expect(enriched.intent).toBe("watch_url");
    expect(enriched.params.action).toBe("check");
    expect(enriched.params.watcherId).toBe("wt-7710c724");
  });

  it("lists active watchers when asked what Annie is watching", () => {
    const m = matchActiveWatcher("what sites are you watching?", WATCHER_CTX);
    expect(m?.mode).toBe("list");
  });

  it("routes label rename deterministically even when phrased with a question mark", () => {
    const parsed = parseIntentDeterministic("can we change the label? to Coit Payment meeting");
    expect(parsed.intent).toBe("schedule_reminder");
    expect(parsed.params.isUpdate).toBe(true);
    expect(parsed.params.title).toBe("Coit Payment meeting");

    const rescued = enrichIntentParams(
      { intent: "help", confidence: 0.8, params: {} },
      "can we change the label? to Coit Payment meeting",
      new Date("2026-11-30T18:00:00Z")
    );
    expect(rescued.intent).toBe("schedule_reminder");
    expect(rescued.params.title).toBe("Coit Payment meeting");
  });

  it("routes email summary to gmail_check instead of single-email web_search", () => {
    const parsed = parseIntentDeterministic("email summary");
    expect(parsed.intent).toBe("gmail_check");

    const rescued = enrichIntentParams(
      { intent: "web_search", confidence: 0.85, params: { query: "email summary" } },
      "email summary",
      new Date("2026-11-30T18:00:00Z")
    );
    expect(rescued.intent).toBe("gmail_check");
  });

  it("routes specific-date calendar questions to calendar_list with month range", () => {
    const parsed = parseIntentDeterministic("What event do i have on december 6th?");
    expect(parsed.intent).toBe("calendar_list");
    expect(parsed.params.range).toBe("month");

    const closest = parseIntentDeterministic("closest event?");
    expect(closest.intent).toBe("calendar_list");
  });

  it("recovers recent URL from active watchers or history for browse_web", () => {
    expect(extractRecentUrlFromContext(WATCHER_CTX)).toBe("https://news.ycombinator.com/");
    expect(
      extractRecentUrlFromContext({
        history: [{ role: "user", text: "check https://example.org/pricing please" }],
      })
    ).toBe("https://example.org/pricing");
  });
});
