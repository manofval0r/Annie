-- Round 19: Bi-temporal & semantic personal memory (topic superseding + Workers AI embeddings)
ALTER TABLE memories ADD COLUMN topic_key TEXT;
ALTER TABLE memories ADD COLUMN superseded_at TEXT;
ALTER TABLE memories ADD COLUMN embedding_json TEXT;

CREATE INDEX IF NOT EXISTS idx_memories_user_active ON memories (user_id, superseded_at, topic_key);
