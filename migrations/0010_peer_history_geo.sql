-- Round 32: Connected Agents History & D1-Cached Nominatim Geocoding

CREATE TABLE IF NOT EXISTS peer_agent_history (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  friend_name TEXT NOT NULL,
  peer_handle TEXT NOT NULL,
  peer_endpoint TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'connected', -- connected | revoked
  interactions_count INTEGER NOT NULL DEFAULT 1,
  first_connected_at TEXT NOT NULL,
  last_interacted_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_peer_agent_history_user ON peer_agent_history(user_id, last_interacted_at DESC);

CREATE TABLE IF NOT EXISTS geocode_cache (
  query_key TEXT PRIMARY KEY,
  lat REAL NOT NULL,
  lon REAL NOT NULL,
  display_name TEXT NOT NULL,
  fetched_at TEXT NOT NULL
);
