-- Round 25: Personal-to-Personal A2A v1.0 ("My Annie <-> Friend's Annie") Dual-Consent Coordination

CREATE TABLE IF NOT EXISTS peer_profiles (
  user_id TEXT PRIMARY KEY,
  handle TEXT NOT NULL UNIQUE,
  peer_secret TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS peer_contacts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  friend_name TEXT NOT NULL,
  peer_handle TEXT NOT NULL,
  peer_endpoint TEXT NOT NULL,
  shared_secret TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_peer_contacts_user ON peer_contacts(user_id);

CREATE TABLE IF NOT EXISTS peer_proposals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  peer_contact_id TEXT,
  role TEXT NOT NULL, -- host | guest
  counterparty_name TEXT NOT NULL,
  title TEXT NOT NULL,
  slot_start TEXT NOT NULL,
  slot_end TEXT NOT NULL,
  venue TEXT,
  tickets_count INTEGER NOT NULL DEFAULT 2,
  external_hold_id TEXT,
  host_status TEXT NOT NULL DEFAULT 'pending', -- pending | approved | declined
  guest_status TEXT NOT NULL DEFAULT 'pending', -- pending | approved | declined
  state TEXT NOT NULL DEFAULT 'waiting_for_authorization', -- negotiating | waiting_for_authorization | confirmed | declined
  calendar_committed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_peer_proposals_user_state ON peer_proposals(user_id, state);
