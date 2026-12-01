import { describe, expect, it } from "vitest";
import { createDb } from "../../src/db/client.js";
import { recallMemories, rememberNote } from "../../src/core/memory.js";
import {
  cosineSimilarity,
  extractMemoryTopicKey,
  hybridRankMemories,
} from "../../src/core/semantic-memory.js";

describe("Round 19: Semantic & Bi-Temporal Personal Memory", () => {
  it("extracts canonical topic keys for personal facts and updates", () => {
    expect(extractMemoryTopicKey("My apartment gate pin is 4481")).toBe("apartment gate pin");
    expect(extractMemoryTopicKey("I moved my gym to 7pm")).toBe("gym");
    expect(extractMemoryTopicKey("My passport expires in 2029")).toBe("passport");
    expect(extractMemoryTopicKey("Just a random thought")).toBeNull();
  });

  it("supersedes older conflicting notes on the same topic in SQLite memory", () => {
    const db = createDb(":memory:");
    rememberNote(db, "usr-1", "My door code is 4481");
    rememberNote(db, "usr-1", "My door code is 9912");

    const hits = recallMemories(db, "usr-1", "what is my door code?");
    expect(hits).toHaveLength(1);
    expect(hits[0].content).toContain("9912");
    expect(hits[0].content).not.toContain("4481");
  });

  it("ranks semantic paraphrases #1 via vector cosine similarity even with zero shared keywords", () => {
    const queryEmb = [0.9, 0.1, 0.0];
    const candidates = [
      { id: 1, content: "Buy groceries tomorrow", embeddingJson: JSON.stringify([0.0, 0.1, 0.99]), ftsMatched: false },
      { id: 2, content: "Apartment gate pin is 4481", embeddingJson: JSON.stringify([0.92, 0.08, 0.0]), ftsMatched: false },
    ];
    expect(cosineSimilarity(queryEmb, [0.92, 0.08, 0.0])).toBeGreaterThan(0.99);
    const ranked = hybridRankMemories(candidates, "what is my entrance password?", queryEmb, 5);
    expect(ranked).toHaveLength(1);
    expect(ranked[0].id).toBe(2);
  });
});
