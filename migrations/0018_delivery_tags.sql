-- How a reminder, routine or watcher should reach its owner, from the # tags on the request
CREATE TABLE IF NOT EXISTS delivery_tags (
  ref_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  when_tag TEXT,
  send_json TEXT NOT NULL DEFAULT '[]'
);
