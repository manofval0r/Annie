import { describe, expect, it } from "vitest";
import { computeQuietEndIso, formatMorningDigest } from "../../src/tools/automations.js";

describe("Round 33: Morning Digest Queue & Quiet End Scheduling", () => {
  it("computes the next local quiet_end timestamp accurately in IANA timezones", () => {
    // 23:30 UTC -> 00:30 Africa/Lagos (UTC+1) -> next 07:00 Lagos is 06:00 UTC same day (Dec 3)
    const endIso = computeQuietEndIso(new Date("2026-12-02T23:30:00.000Z"), "Africa/Lagos", 7);
    expect(endIso).toBe("2026-12-03T06:00:00.000Z");

    // 21:30 UTC -> 22:30 Lagos -> next 07:00 Lagos is 06:00 UTC Dec 3
    const endIso2 = computeQuietEndIso(new Date("2026-12-02T21:30:00.000Z"), "Africa/Lagos", 7);
    expect(endIso2).toBe("2026-12-03T06:00:00.000Z");
  });

  it("batches multiple held overnight alerts into one concise Morning Digest", () => {
    const single = formatMorningDigest([{ title: "FX Alert", body: "EUR/USD crossed 1.05" }]);
    expect(single.title).toBe("Morning Digest: FX Alert");
    expect(single.body).toContain("EUR/USD");

    const multi = formatMorningDigest([
      { title: "FX Alert", body: "EUR/USD crossed 1.05" },
      { title: "HN Digest", body: "3 new AI posts" },
      { title: "Renewal", body: "Spotify renews in 3 days" },
    ]);
    expect(multi.title).toBe("Morning Digest (3 overnight updates)");
    expect(multi.body).toContain("FX Alert");
    expect(multi.body).toContain("HN Digest");
    expect(multi.body).toContain("Renewal");
  });
});
