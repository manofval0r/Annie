import { describe, expect, it } from "vitest";
import {
  computeMonthlyBurn,
  extractSubscriptionFromText,
  findCalendarConflict,
} from "../../src/tools/subscriptions.js";

describe("Round 21: Subscription Radar & Calendar Conflict Check", () => {
  it("extracts vendor, amount, currency, cadence, and renewal date from billing notices", () => {
    const now = new Date("2026-12-01T12:00:00Z");
    const sub = extractSubscriptionFromText("Spotify renewal $11.99/mo on December 15, 2026", undefined, now);
    expect(sub).not.toBeNull();
    expect(sub?.vendor).toBe("Spotify");
    expect(sub?.amount).toBe(11.99);
    expect(sub?.currency).toBe("USD");
    expect(sub?.cadence).toBe("monthly");
    expect(sub?.nextRenewalAt).toContain("2026-12-15");

    const annual = extractSubscriptionFromText("Annual Gym Renewal: 120 EUR/year", undefined, now);
    expect(annual?.amount).toBe(120);
    expect(annual?.currency).toBe("EUR");
    expect(annual?.cadence).toBe("yearly");
  });

  it("normalizes monthly and yearly subscriptions into monthly burn per currency", () => {
    const burn = computeMonthlyBurn([
      { amount: 12, currency: "USD", cadence: "monthly" },
      { amount: 120, currency: "USD", cadence: "yearly" },
      { amount: 96, currency: "EUR", cadence: "yearly" },
    ]);
    expect(burn.USD).toBe(22);
    expect(burn.EUR).toBe(8);
  });

  it("detects overlapping calendar events and finds the next free slot after back-to-back blocks", () => {
    const events = [
      { title: "Leadership Meeting", start: "2026-12-02T14:00:00.000Z", durationMin: 60 },
      { title: "Design Review", start: "2026-12-02T15:00:00.000Z", durationMin: 60 },
    ];
    const conflict = findCalendarConflict(events, "2026-12-02T14:30:00.000Z", 60);
    expect(conflict).not.toBeNull();
    expect(conflict?.conflictTitle).toBe("Leadership Meeting");
    expect(conflict?.suggestedNextFreeIso).toBe("2026-12-02T16:00:00.000Z");

    const clear = findCalendarConflict(events, "2026-12-02T16:30:00.000Z", 60);
    expect(clear).toBeNull();
  });
});
