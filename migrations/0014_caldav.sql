-- Round 44: Apple iCloud / CalDAV Calendar & Reminders Sync
CREATE TABLE IF NOT EXISTS caldav_accounts (
  user_id TEXT PRIMARY KEY,
  server_url TEXT NOT NULL,
  username TEXT NOT NULL,
  encrypted_password TEXT NOT NULL,
  calendar_url TEXT,
  display_name TEXT,
  updated_at TEXT NOT NULL
);
