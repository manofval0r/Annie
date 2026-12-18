import { describe, expect, it } from "vitest";
import { buildWatcherFields } from "../../src/tools/watcher-card.js";

const T = "2026-12-17T10:00:00.000Z";

describe("buildWatcherFields", () => {
  it("shows the first line that changed, was and now", () => {
    const f = buildWatcherFields({
      previous: "Title\nPrice: NGN 12,000\nIn stock",
      current: "Title\nPrice: NGN 10,500\nIn stock",
      changed: true,
      checkedAt: T,
    });
    expect(f).toEqual({ was: "Price: NGN 12,000", now: "Price: NGN 10,500", changed: true, lastCheckedAt: T });
  });

  it("shows a line that was added when nothing matched before", () => {
    const f = buildWatcherFields({ previous: "Title", current: "Title\nSold out", changed: true, checkedAt: T });
    expect(f).toEqual({ now: "Sold out", changed: true, lastCheckedAt: T });
  });

  it("shows a line that went away", () => {
    const f = buildWatcherFields({ previous: "Title\nSold out", current: "Title", changed: true, checkedAt: T });
    expect(f).toEqual({ was: "Sold out", changed: true, lastCheckedAt: T });
  });

  it("gives only the last-checked time when nothing changed", () => {
    const f = buildWatcherFields({ previous: "same", current: "same", changed: false, checkedAt: T });
    expect(f).toEqual({ changed: false, lastCheckedAt: T });
  });

  it("copes with a first check and with missing text", () => {
    expect(buildWatcherFields({ previous: null, current: "Hello", changed: false, checkedAt: T })).toEqual({ changed: false, lastCheckedAt: T });
    expect(buildWatcherFields({ previous: "a", current: "", changed: true, checkedAt: T })).toMatchObject({ changed: true, lastCheckedAt: T });
  });

  it("cuts long lines", () => {
    const f = buildWatcherFields({ previous: "x".repeat(500), current: "y".repeat(500), changed: true, checkedAt: T });
    expect(f.was!.length).toBeLessThanOrEqual(121);
    expect(f.now!.length).toBeLessThanOrEqual(121);
  });
});
