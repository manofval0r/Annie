-- Round 30: Per-user Quiet Hours & Timezone Preferences

CREATE TABLE IF NOT EXISTS user_preferences (
  user_id TEXT PRIMARY KEY,
  timezone TEXT NOT NULL DEFAULT 'Africa/Lagos',
  quiet_enabled INTEGER NOT NULL DEFAULT 0,
  quiet_start INTEGER NOT NULL DEFAULT 22, -- 0..23 local hour
  quiet_end INTEGER NOT NULL DEFAULT 7,    -- 0..23 local hour
  updated_at TEXT NOT NULL
);
