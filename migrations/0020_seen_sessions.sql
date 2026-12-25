-- Sessions the Devices screen lists and signs out. Also created at runtime (src/core/seen.ts).
CREATE TABLE IF NOT EXISTS seen_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  channel TEXT NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,
  place TEXT,
  push_ref TEXT,
  created_at INTEGER NOT NULL,
  last_active INTEGER NOT NULL,
  revoked_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_seen_sessions_user ON seen_sessions (user_id, last_active);
