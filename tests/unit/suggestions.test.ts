import { describe, expect, it } from "vitest";
import { suggestPrompts } from "../../src/core/suggestions.js";

describe("suggestPrompts", () => {
  it("offers the defaults when nothing is connected", () => {
    const s = suggestPrompts([]);
    expect(s).toHaveLength(4);
    expect(s[0]).toBe("Brief me for today");
  });

  it("puts connected things first, then fills with defaults, at most four", () => {
    const s = suggestPrompts(["google_gmail", "google_calendar"]);
    expect(s[0]).toMatch(/Gmail/);
    expect(s[1]).toMatch(/Calendar/);
    expect(s).toHaveLength(4);
    expect(new Set(s).size).toBe(4);
  });

  it("never offers more than four, and ignores unknown providers", () => {
    const s = suggestPrompts(["google_gmail", "google_calendar", "google_search_console", "github", "treg", "zzz"]);
    expect(s).toHaveLength(4);
    expect(s.join(" ")).not.toMatch(/zzz/);
  });

  it("does not offer Gmail help to someone without Gmail", () => {
    expect(suggestPrompts(["github"]).join(" ")).not.toMatch(/Gmail/);
  });
});
