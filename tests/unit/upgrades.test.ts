import { describe, it, expect, vi, afterEach } from "vitest";
import { createDb } from "../../src/db/client.js";
import { fetchOpenMeteoAirQuality } from "../../src/tools/free-apis.js";
import { fetchUpcomingHolidays } from "../../src/tools/holidays.js";
import { findNearbyPlaces } from "../../src/tools/overpass.js";
import { extractSafePdfText } from "../../src/tools/pdf-triage.js";
import { parseIntentDeterministic } from "../../src/llm/provider.js";

describe("Round 12: PDF Triage, Overpass Nearby Places, AQI/UV & Holidays", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("rejects non-PDF headers and oversized buffers in extractSafePdfText", async () => {
    const bad = await extractSafePdfText(new TextEncoder().encode("not a pdf"));
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error).toContain("%PDF-");

    const empty = await extractSafePdfText(new Uint8Array(0));
    expect(empty.ok).toBe(false);
  });

  it("parses nearby_places intent and queries Overpass safely with allow-listed amenities", async () => {
    const parsed = parseIntentDeterministic("Find a pharmacy near school");
    expect(parsed.intent).toBe("nearby_places");
    expect(parsed.params).toEqual({ amenity: "pharmacy", placeLabel: "school" });

    const db = createDb(":memory:");
    db.prepare(
      "INSERT INTO saved_places (id, user_id, label, address, lat, lon) VALUES ('p1', 'u1', 'school', 'Campus', 38.73, -9.14)"
    ).run();

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          elements: [
            { lat: 38.731, lon: -9.141, tags: { name: "Farmacia Central" } },
          ],
        }),
      })
    );

    const res = await findNearbyPlaces(db, "u1", "pharmacy", "school");
    expect(res.places.length).toBe(1);
    expect(res.places[0].name).toBe("Farmacia Central");
    expect(res.summary).toContain("Farmacia Central");

    // Non-allow-listed amenity is rejected without network call
    const blocked = await findNearbyPlaces(db, "u1", 'pharmacy"];out;');
    expect(blocked.places.length).toBe(0);
    expect(blocked.summary).toContain("Supported nearby searches");
    db.close();
  });

  it("fetches Open-Meteo Air Quality advisory and Nager.Date upcoming holidays", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string) => {
        if (url.includes("air-quality")) {
          return {
            ok: true,
            json: async () => ({ current: { uv_index: 7.4, european_aqi: 68 } }),
          };
        }
        return {
          ok: true,
          json: async () => [
            { date: "2026-12-01", name: "Restoration of Independence" },
            { date: "2026-01-01", name: "New Year" },
          ],
        };
      })
    );

    const aq = await fetchOpenMeteoAirQuality(38.72, -9.13);
    expect(aq?.uvIndex).toBe(7.4);
    expect(aq?.advisory).toContain("High UV");
    expect(aq?.advisory).toContain("Elevated AQI");

    const holidays = await fetchUpcomingHolidays("PT", new Date("2026-11-28T10:00:00Z"));
    expect(holidays.length).toBe(1);
    expect(holidays[0].name).toBe("Restoration of Independence");
  });
});
