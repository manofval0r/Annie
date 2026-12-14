-- Round 48: Stateful Turn Continuity (short-lived recommended entities + offered next step)
CREATE TABLE IF NOT EXISTS turn_context (
  user_id TEXT PRIMARY KEY,
  topic TEXT NOT NULL,
  location TEXT,
  entities_json TEXT NOT NULL,
  offered_action TEXT,
  updated_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
