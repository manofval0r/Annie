-- Migration 0002: Background Watchers + A2A Venue/Partner Bookings
CREATE TABLE IF NOT EXISTS background_tasks (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  url TEXT NOT NULL,
  label TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'web',
  sender_id TEXT NOT NULL DEFAULT 'web-user',
  status TEXT NOT NULL DEFAULT 'active',
  last_hash TEXT,
  last_snippet TEXT,
  last_checked_at TEXT,
  change_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_bg_tasks_user ON background_tasks(user_id);

CREATE TABLE IF NOT EXISTS a2a_bookings (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  run_id TEXT NOT NULL,
  approval_id TEXT,
  agent_url TEXT NOT NULL,
  venue_type TEXT NOT NULL,
  venue_name TEXT NOT NULL,
  slot_label TEXT NOT NULL,
  seats_or_party TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'held',
  confirmation_code TEXT,
  transcript_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_a2a_bookings_user ON a2a_bookings(user_id);
