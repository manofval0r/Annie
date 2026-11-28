import { describe, it, expect, vi, afterEach } from "vitest";
import { createApp } from "../../src/app.js";
import { createDb } from "../../src/db/client.js";
import { fetchOpenMeteoAirQuality } from "../../src/tools/free-apis.js";
import { fetchUpcomingHolidays } from "../../src/tools/holidays.js";
import { findNearbyPlaces } from "../../src/tools/overpass.js";
import { extractSafePdfText, MAX_PDF_BYTES } from "../../src/tools/pdf-triage.js";
import { parseIntentDeterministic } from "../../src/llm/provider.js";

describe("Round 12: PDF Triage, Overpass Nearby Places, AQI/UV & Holidays", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("rejects non-PDF headers, empty buffers, and >2MB uploads before parsing", async () => {
    const bad = await extractSafePdfText(new TextEncoder().encode("not a pdf"));
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error).toContain("%PDF-");

    const empty = await extractSafePdfText(new Uint8Array(0));
    expect(empty.ok).toBe(false);

    const huge = new Uint8Array(MAX_PDF_BYTES + 1);
    huge.set([0x25, 0x50, 0x44, 0x46, 0x2d]);
    const over = await extractSafePdfText(huge);
    expect(over.ok).toBe(false);

    const db = createDb(":memory:");
    const app = createApp(db);
    const tooBigRes = await app.request("/api/upload-pdf", {
      method: "POST",
      headers: { "Content-Length": String(MAX_PDF_BYTES + 1024 * 1024) },
      body: "",
    });
    expect(tooBigRes.status).toBe(413);
    db.close();
  });

  it("parses nearby_places intent, maps OSM shop/leisure tags, and blocks injection", async () => {
    const parsed = parseIntentDeterministic("Find a pharmacy near school");
    expect(parsed.intent).toBe("nearby_places");
    expect(parsed.params).toEqual({ amenity: "pharmacy", placeLabel: "school" });

    const db = createDb(":memory:");
    db.prepare(
      "INSERT INTO saved_places (id, user_id, label, address, lat, lon) VALUES ('p1', 'u1', 'school', 'Campus', 38.73, -9.14)"
    ).run();

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        elements: [{ center: { lat: 38.731, lon: -9.141 }, tags: { name: "Continente Bom Dia" } }],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await findNearbyPlaces(db, "u1", "supermarket", "school");
    expect(res.places.length).toBe(1);
    expect(res.places[0].name).toBe("Continente Bom Dia");
    expect(String(fetchMock.mock.calls[0][1]?.body)).toContain(encodeURIComponent('["shop"="supermarket"]'));

    // Non-allow-listed amenity is rejected without network call
    const blocked = await findNearbyPlaces(db, "u1", 'pharmacy"];out;');
    expect(blocked.places.length).toBe(0);
    expect(blocked.summary).toContain("Supported nearby searches");
    db.close();
  });

  it("fetches Open-Meteo Air Quality advisory and Nager.Date holidays across Dec->Jan rollover", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string) => {
        if (url.includes("air-quality")) {
          return {
            ok: true,
            json: async () => ({ current: { uv_index: 7.4, european_aqi: 68 } }),
          };
        }
        if (url.includes("/2027/")) {
          return {
            ok: true,
            json: async () => [{ date: "2027-01-01", name: "New Year's Day" }],
          };
        }
        return {
          ok: true,
          json: async () => [{ date: "2026-12-25", name: "Christmas Day" }],
        };
      })
    );

    const aq = await fetchOpenMeteoAirQuality(38.72, -9.13);
    expect(aq?.uvIndex).toBe(7.4);
    expect(aq?.advisory).toContain("High UV");
    expect(aq?.advisory).toContain("Elevated AQI");

    const rollover = await fetchUpcomingHolidays("GB", new Date("2026-12-28T10:00:00Z"));
    expect(rollover.length).toBe(1);
    expect(rollover[0].name).toBe("New Year's Day");
  });
});
