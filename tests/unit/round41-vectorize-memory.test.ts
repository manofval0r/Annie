import { describe, expect, it } from "vitest";
import {
  hybridRankMemories,
  queryMemoryVectors,
  recencyDecay,
  upsertMemoryVector,
  type VectorizeIndexLike,
} from "../../src/core/semantic-memory.js";

describe("Round 41: Vectorize + D1 Hybrid Fusion Memory", () => {
  it("applies exponential recency decay with a 0.25 evergreen floor", () => {
    const now = Date.parse("2026-12-07T12:00:00Z");
    expect(recencyDecay("2026-12-07T12:00:00Z", now)).toBeCloseTo(1, 4);
    const weekAgo = recencyDecay("2026-11-30T12:00:00Z", now);
    expect(weekAgo).toBeGreaterThan(0.65);
    expect(weekAgo).toBeLessThan(0.75);
    expect(recencyDecay("2025-01-01T00:00:00Z", now)).toBe(0.25);
  });

  it("fuses Vectorize scores with recency decay so newer relevant notes win", () => {
    const now = Date.parse("2026-12-07T12:00:00Z");
    const ranked = hybridRankMemories(
      [
        {
          id: 1,
          content: "Favorite lunch spot near Ikeja",
          createdAt: "2026-10-01T12:00:00Z",
          vectorizeScore: 0.85,
        },
        {
          id: 2,
          content: "Favorite lunch spot near Ikeja GRA",
          createdAt: "2026-12-06T12:00:00Z",
          vectorizeScore: 0.85,
        },
      ],
      "lunch spot",
      null,
      5,
      now
    );

    expect(ranked.map((r) => r.id)).toEqual([2, 1]);
  });

  it("upserts and queries Vectorize cleanly via VectorizeIndexLike", async () => {
    const stored: Array<{ id: string; values: number[]; metadata?: Record<string, string> }> = [];
    const mockVec: VectorizeIndexLike = {
      async upsert(vecs) {
        stored.push(...vecs);
      },
      async query() {
        return { matches: [{ id: "mem-42", score: 0.91 }] };
      },
    };

    expect(await upsertMemoryVector(mockVec, 42, "usr-1", [0.1, 0.2])).toBe(true);
    expect(stored[0]?.id).toBe("mem-42");
    expect(stored[0]?.metadata?.userId).toBe("usr-1");

    const scores = await queryMemoryVectors(mockVec, "usr-1", [0.1, 0.2]);
    expect(scores.get(42)).toBe(0.91);
  });
});
