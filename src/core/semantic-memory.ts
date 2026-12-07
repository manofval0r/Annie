export interface SemanticMemoryCandidate {
  id: number;
  content: string;
  category?: string;
  topicKey?: string | null;
  embeddingJson?: string | null;
  createdAt?: string;
  ftsMatched?: boolean;
  vectorizeScore?: number;
}

export interface VectorizeIndexLike {
  upsert(vectors: Array<{ id: string; values: number[]; metadata?: Record<string, string> }>): Promise<unknown>;
  query(vector: number[], options?: { topK?: number; filter?: Record<string, string> }): Promise<{ matches?: Array<{ id: string; score: number }> }>;
  deleteByIds?(ids: string[]): Promise<unknown>;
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
 * Exponential half-life decay over days so recent notes rank higher than stale ones
 * while preserving a 0.25 floor for evergreen preferences.
 */
export function recencyDecay(createdAt?: string, nowMs = Date.now()): number {
  if (!createdAt) return 1;
  const ts = Date.parse(createdAt);
  if (!Number.isFinite(ts)) return 1;
  const ageDays = Math.max(0, (nowMs - ts) / 86_400_000);
  return Math.max(0.25, Math.exp(-0.05 * ageDays));
}

export async function upsertMemoryVector(
  vectorize: VectorizeIndexLike | undefined,
  memoryId: number,
  userId: string,
  values: number[] | null
): Promise<boolean> {
  if (!vectorize || !values?.length || !Number.isFinite(memoryId)) return false;
  try {
    await vectorize.upsert([{ id: `mem-${memoryId}`, values, metadata: { userId } }]);
    return true;
  } catch {
    return false;
  }
}

export async function deleteMemoryVectors(
  vectorize: VectorizeIndexLike | undefined,
  memoryIds: number[]
): Promise<void> {
  if (!vectorize?.deleteByIds || memoryIds.length === 0) return;
  try {
    await vectorize.deleteByIds(memoryIds.map((id) => `mem-${id}`));
  } catch {
    // non-fatal
  }
}

export async function queryMemoryVectors(
  vectorize: VectorizeIndexLike | undefined,
  userId: string,
  queryEmbedding: number[] | null,
  topK = 10
): Promise<Map<number, number>> {
  const scores = new Map<number, number>();
  if (!vectorize || !queryEmbedding?.length) return scores;
  try {
    const res = await vectorize.query(queryEmbedding, { topK, filter: { userId } });
    for (const m of res.matches ?? []) {
      const idNum = Number(String(m.id).replace(/^mem-/, ""));
      if (Number.isFinite(idNum) && m.score > 0.35) {
        scores.set(idNum, m.score);
      }
    }
  } catch {
    // non-fatal fallback to D1/FTS5
  }
  return scores;
}

/**
 * Hybrid lexical + vector + recency fusion ranking for personal memories.
 * Combines FTS5 match signal, Vectorize/local cosine similarity, token overlap, and recency decay.
 */
export function hybridRankMemories<T extends SemanticMemoryCandidate>(
  candidates: T[],
  queryText: string,
  queryEmbedding: number[] | null,
  limit = 5,
  nowMs = Date.now()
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
    let sim = typeof c.vectorizeScore === "number" ? c.vectorizeScore : 0;
    if (sim === 0 && queryEmbedding) {
      const emb = parseEmbedding(c.embeddingJson);
      if (emb) sim = cosineSimilarity(queryEmbedding, emb);
    }
    if (sim > 0.35) score += sim;
    if (qTokens.size > 0) {
      const cLower = c.content.toLowerCase();
      let hits = 0;
      for (const tok of qTokens) {
        if (cLower.includes(tok)) hits++;
      }
      score += (hits / qTokens.size) * 0.45;
    }
    score *= recencyDecay(c.createdAt, nowMs);
    return { item: c, score };
  });

  return scored
    .filter((s) => s.score >= 0.2)
    .sort((a, b) => b.score - a.score || b.item.id - a.item.id)
    .slice(0, limit)
    .map((s) => s.item);
}
