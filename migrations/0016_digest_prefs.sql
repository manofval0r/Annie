-- Round 46: QuietPulse Digest Suppression & Snooze Preferences
CREATE TABLE IF NOT EXISTS digest_preferences (
  user_id TEXT NOT NULL,
  section TEXT NOT NULL,
  muted INTEGER NOT NULL DEFAULT 0,
  snoozed_until TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, section)
);
