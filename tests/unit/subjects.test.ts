import { describe, expect, it } from "vitest";
import { assignSubject, type RecentTurn } from "../../src/core/subjects.js";

const NOW = Date.parse("2026-12-17T12:00:00Z");
const ago = (mins: number) => new Date(NOW - mins * 60_000).toISOString();

describe("assignSubject", () => {
  it("marks greetings and thanks as small talk", () => {
    for (const t of ["hi", "Hello Annie!", "thanks", "thank you so much", "ok cool", "good morning"]) {
      expect(assignSubject({ text: t, intent: "help", recent: [], now: NOW }), t).toMatchObject({ smallTalk: true, groupName: "Small talk" });
    }
  });

  it("does not call a real question small talk", () => {
    expect(assignSubject({ text: "thanks, now remind me about rent", intent: "schedule_reminder", recent: [], now: NOW }).smallTalk).toBe(false);
  });

  it("groups reminders, bookings and mail by what was asked for, with stable ids", () => {
    const a = assignSubject({ text: "remind me to call mum", intent: "schedule_reminder", recent: [], now: NOW });
    const b = assignSubject({ text: "what is on my calendar", intent: "calendar_list", recent: [], now: NOW });
    expect(a.groupId).toBe(b.groupId);
    expect(a.groupName).toBe("Reminders and calendar");
    expect(assignSubject({ text: "book two seats", intent: "book_venue", recent: [], now: NOW }).groupName).toBe("Bookings");
    expect(assignSubject({ text: "any new mail", intent: "gmail_check", recent: [], now: NOW }).groupName).toBe("Mail");
  });

  it("starts a named group for a new subject", () => {
    const g = assignSubject({ text: "Explain godfatherism in Nigerian politics", intent: "lookup_info", recent: [], now: NOW });
    expect(g.groupId).toMatch(/^topic:/);
    expect(g.groupName).toBe("Godfatherism");
    expect(g.smallTalk).toBe(false);
  });

  it("joins an earlier group about the same thing, even days later", () => {
    const first = assignSubject({ text: "Explain godfatherism in Nigerian politics", intent: "lookup_info", recent: [], now: NOW });
    const recent: RecentTurn[] = [{ groupId: first.groupId, groupName: first.groupName, text: "Explain godfatherism in Nigerian politics", ts: ago(3 * 24 * 60) }];
    const next = assignSubject({ text: "Who are famous godfathers in Anambra?", intent: "web_search", recent, now: NOW });
    expect(next.groupId).toBe(first.groupId);
  });

  it("keeps a short follow-up in the group of the last turn", () => {
    const recent: RecentTurn[] = [{ groupId: "topic:godfatherism", groupName: "Godfatherism", text: "Explain godfatherism", ts: ago(2) }];
    expect(assignSubject({ text: "why?", intent: "lookup_info", recent, now: NOW }).groupId).toBe("topic:godfatherism");
  });

  it("does not attach an old short follow-up to a stale group", () => {
    const recent: RecentTurn[] = [{ groupId: "topic:godfatherism", groupName: "Godfatherism", text: "Explain godfatherism", ts: ago(60 * 24) }];
    expect(assignSubject({ text: "why?", intent: "lookup_info", recent, now: NOW }).groupId).not.toBe("topic:godfatherism");
  });

  it("keeps different subjects apart", () => {
    const recent: RecentTurn[] = [{ groupId: "topic:godfatherism", groupName: "Godfatherism", text: "Explain godfatherism", ts: ago(5) }];
    const g = assignSubject({ text: "How does compound interest work?", intent: "lookup_info", recent, now: NOW });
    expect(g.groupId).not.toBe("topic:godfatherism");
    expect(g.groupName).toBe("Compound interest");
  });

  it("falls back to a general group when there is nothing to name", () => {
    const g = assignSubject({ text: "???", intent: "help", recent: [], now: NOW });
    expect(g.groupName).toBe("General");
  });

  it("does not join two subjects that share only one word when the group name has two", () => {
    const recent: RecentTurn[] = [{ groupId: "topic:nigerian-politics", groupName: "Nigerian politics", text: "Nigerian politics explained", ts: ago(5) }];
    const g = assignSubject({ text: "Best Nigerian jollof recipes", intent: "lookup_info", recent, now: NOW });
    expect(g.groupId).not.toBe("topic:nigerian-politics");
  });
});

describe("weather and its short follow-up", () => {
  it("files both under Weather, not under 'Whats' and 'Lagos'", () => {
    const now = Date.parse("2026-12-19T13:00:00Z");
    const first = assignSubject({ text: "Whats the weather like?", intent: "web_search", recent: [], now });
    expect(first.groupName).toBe("Weather");
    const next = assignSubject({ text: "In lagos", intent: "web_search", recent: [{ ...first, text: "Whats the weather like?", ts: new Date(now - 60_000).toISOString() }], now });
    expect(next.groupName).toBe("Weather");
    expect(assignSubject({ text: "whats a tardigrade", intent: "web_search", recent: [], now }).groupName).toBe("Tardigrade");
  });
});
