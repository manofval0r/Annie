import { describe, expect, it } from "vitest";
import { computeFreeWindows, findMutualSlot, generatePeerSecret } from "../../src/tools/peer-a2a.js";

describe("Round 28: Google Calendar FreeBusy Merge & Peer Secret Rotation", () => {
  it("merges overlapping local reminder + Google Calendar busy blocks and returns free windows only", () => {
    const busy = [
      { start: "2026-12-06T09:00:00.000Z", end: "2026-12-06T10:30:00.000Z" },
      { start: "2026-12-06T10:00:00.000Z", end: "2026-12-06T12:00:00.000Z" }, // overlaps first
      { start: "2026-12-06T14:30:00.000Z", end: "2026-12-06T15:30:00.000Z" },
    ];
    const free = computeFreeWindows(busy, "2026-12-06T08:00:00.000Z", "2026-12-06T19:00:00.000Z", 120);
    expect(free).toEqual([
      { start: "2026-12-06T12:00:00.000Z", end: "2026-12-06T14:30:00.000Z" },
      { start: "2026-12-06T15:30:00.000Z", end: "2026-12-06T19:00:00.000Z" },
    ]);

    const friendFree = [{ start: "2026-12-06T16:00:00.000Z", end: "2026-12-06T18:30:00.000Z" }];
    expect(findMutualSlot(free, friendFree, 120)).toEqual({
      start: "2026-12-06T16:00:00.000Z",
      end: "2026-12-06T18:00:00.000Z",
    });
  });

  it("generates distinct 40-char cryptographic hex secrets on rotation", () => {
    const s1 = generatePeerSecret();
    const s2 = generatePeerSecret();
    expect(s1).toMatch(/^[a-f0-9]{40}$/);
    expect(s2).toMatch(/^[a-f0-9]{40}$/);
    expect(s1).not.toBe(s2);
  });
});
