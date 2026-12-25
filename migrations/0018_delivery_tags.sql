-- How a reminder, routine or watcher should reach its owner, from the # tags on the request
CREATE TABLE IF NOT EXISTS delivery_tags (
  ref_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  when_tag TEXT,
  send_json TEXT NOT NULL DEFAULT '[]',
  repeat_tag TEXT,
  place TEXT
);

-- Messages tagged #ask, held until the person says yes
CREATE TABLE IF NOT EXISTS pending_asks (
  approval_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- /focus: hold everything until this moment
CREATE TABLE IF NOT EXISTS focus (
  user_id TEXT PRIMARY KEY,
  until TEXT NOT NULL
);

-- /undo: the last thing Annie set up for each person
CREATE TABLE IF NOT EXISTS last_actions (
  user_id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  ref_id TEXT NOT NULL,
  label TEXT NOT NULL,
  created_at TEXT NOT NULL
);
