export interface SemanticMemoryCandidate {
  id: number;
  content: string;
  category?: string;
  topicKey?: string | null;
  embeddingJson?: string | null;
  createdAt?: string;
  ftsMatched?: boolean;
}

const TOPIC_STOP = new Set(["the", "a", "an", "my", "our", "new", "old", "current", "updated", "that", "this"]);

/**
 * Extracts a canonical subject/topic key for personal facts so updating a fact
 * (e.g. "my door code is 9912") supersedes the older note ("my door code is 4481").
 */
export function extractMemoryTopicKey(raw: string): string | null {
  const clean = raw
    .trim()
    .replace(/^(?:remember(?:\s+that)?|note(?:\s+that)?|update(?:\s+that)?)\s+/i, "")
    .replace(/[.!?]+$/, "");

  // Pattern 1: "My <subject> is/are/was/expires/moved ..."
  const m1 = clean.match(
    /^(?:my|our)\s+([a-z0-9][a-z0-9\s-]{1,36}?)\s+(?:is|are|was|were|expires?|renews?|starts?|moved?\s+to|changed?\s+to|costs?)\b/i
  );
  if (m1) {
    const key = m1[1]
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w && !TOPIC_STOP.has(w))
      .join(" ")
      .trim();
    return key.length >= 2 ? key : null;
  }

  // Pattern 2: "I moved/changed my <subject> to ..."
  const m2 = clean.match(/^(?:i|we)\s+(?:moved|changed|updated|switched)\s+(?:my|our|the)\s+([a-z0-9][a-z0-9\s-]{1,32}?)\s+(?:to|at|from)\b/i);
  if (m2) {
    const key = m2[1]
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w && !TOPIC_STOP.has(w))
      .join(" ")
      .trim();
    return key.length >= 2 ? key : null;
  }

  return null;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

export function parseEmbedding(raw?: string | null): number[] | null {
  if (!raw) return null;
  try {
    const arr = JSON.parse(raw);
    if (Array.isArray(arr) && arr.length > 0 && typeof arr[0] === "number") return arr as number[];
  } catch {
    // ignore malformed embedding
  }
  return null;
}

/**
 * Generates a 384-dim embedding using Cloudflare Workers AI (@cf/baai/bge-small-en-v1.5, Free Tier).
 * Returns null gracefully when AI binding is unavailable (local Node / offline tests).
 */
export async function embedTextWorkersAi(aiBinding: unknown, text: string): Promise<number[] | null> {
  const ai = aiBinding as { run?: (model: string, input: { text: string[] }) => Promise<{ data?: number[][] }> } | undefined;
  if (!ai || typeof ai.run !== "function") return null;
  try {
    const out = await ai.run("@cf/baai/bge-small-en-v1.5", { text: [text.slice(0, 1000)] });
    const vec = out?.data?.[0];
    return Array.isArray(vec) && vec.length > 0 ? vec : null;
  } catch {
    return null;
  }
}

/**
 * Hybrid lexical + vector ranking for personal memories.
 * Combines FTS5 match signal, cosine similarity (when embeddings exist), and token overlap.
 */
export function hybridRankMemories<T extends SemanticMemoryCandidate>(
  candidates: T[],
  queryText: string,
  queryEmbedding: number[] | null,
  limit = 5
): T[] {
  const qTokens = new Set(
    queryText
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 2)
  );

  const scored = candidates.map((c) => {
    let score = c.ftsMatched ? 0.55 : 0;
    const emb = parseEmbedding(c.embeddingJson);
    if (queryEmbedding && emb) {
      const sim = cosineSimilarity(queryEmbedding, emb);
      if (sim > 0.35) score += sim;
    }
    if (qTokens.size > 0) {
      const cLower = c.content.toLowerCase();
      let hits = 0;
      for (const tok of qTokens) {
        if (cLower.includes(tok)) hits++;
      }
      score += (hits / qTokens.size) * 0.45;
    }
    return { item: c, score };
  });

  return scored
    .filter((s) => s.score >= 0.25)
    .sort((a, b) => b.score - a.score || b.item.id - a.item.id)
    .slice(0, limit)
    .map((s) => s.item);
}
