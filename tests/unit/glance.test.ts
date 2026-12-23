import { describe, expect, it } from "vitest";
import { leaveBy, nextEvent, savedPlaceFor, skyOf } from "../../src/core/glance.js";

const now = new Date("2026-12-23T09:00:00Z");
const ev = (start: string, title = "Dentist") => ({ title, start, location: null });

describe("what the phone's widget shows", () => {
  it("picks the next timed event, not one under way or an all-day one", () => {
    expect(nextEvent([ev("2026-12-23T08:30:00Z", "Stand-up"), ev("2026-12-24", "Holiday"), ev("2026-12-23T13:00:00+01:00", "Lunch"), ev("2026-12-23T11:00:00Z")], now)?.title).toBe("Dentist");
    expect(nextEvent([ev("2026-12-24", "Holiday")], now)).toBeNull();
  });

  it("knows a saved place by its name or address, and not from a few shared letters", () => {
    const places = [{ label: "home", address: "4 Allen Avenue, Ikeja", lat: 1, lon: 1 }, { label: "gym", address: "", lat: 2, lon: 2 }];
    expect(savedPlaceFor("Gym", places)?.lat).toBe(2);
    expect(savedPlaceFor("4 Allen Avenue, Ikeja, Lagos", places)?.lat).toBe(1);
    expect(savedPlaceFor("Gymnastics hall", places)).toBeNull();
    expect(savedPlaceFor("https://meet.google.com/abc", places)).toBeNull();
    expect(savedPlaceFor(null, places)).toBeNull();
  });

  it("says when to leave only for a walk someone would take", () => {
    expect(leaveBy("2026-12-23T11:00:00Z", 25)).toBe("2026-12-23T10:35:00.000Z");
    expect(leaveBy("2026-12-23T11:00:00Z", 140)).toBeNull();
    expect(leaveBy("2026-12-23T11:00:00Z", undefined)).toBeNull();
  });

  it("draws the sky from the weather code", () => {
    expect([0, 1, 2, 3, 45, 61, 80, 95].map((c) => skyOf(c, 0))).toEqual(["clear", "clear", "cloud", "cloud", "cloud", "rain", "rain", "rain"]);
    expect(skyOf(undefined, 70)).toBe("rain");
    expect(skyOf(undefined, 10)).toBe("clear");
  });
});
