-- Round 33: Morning Digest Queue for alerts held during Quiet Hours

CREATE TABLE IF NOT EXISTS quiet_digest_queue (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  url TEXT,
  channels_json TEXT NOT NULL DEFAULT '["push","telegram"]',
  deliver_after TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_quiet_digest_due ON quiet_digest_queue(deliver_after, user_id);
