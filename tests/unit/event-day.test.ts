import { afterEach, expect, it } from "vitest";
import { eventDay } from "../../web/src/lib/eventDay.js";

const zone = process.env.TZ;
afterEach(() => { if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone; });

it("keeps an all-day event on its own day, east and west", () => {
  for (const tz of ["America/New_York", "Africa/Lagos", "Asia/Tokyo"]) {
    process.env.TZ = tz;
    expect(eventDay("2026-12-25").getDate()).toBe(25);
  }
  expect(eventDay("2026-12-25T09:00:00Z").getTime()).toBe(Date.UTC(2026, 11, 25, 9));
});
