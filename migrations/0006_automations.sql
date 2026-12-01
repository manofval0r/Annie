-- Round 23: Elastic Automations Engine (Commutes, Crons, Holidays, Condition Watches, Agent Tasks & Inbound Webhooks)

CREATE TABLE IF NOT EXISTS automations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL, -- commute | cron_routine | holiday_greeting | scheduled_message | condition_watch | agent_task | webhook_routine
  title TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  trigger_json TEXT NOT NULL,
  pre_alerts_json TEXT NOT NULL DEFAULT '[]',
  condition_json TEXT,
  action_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active', -- active | paused | completed
  approval_required INTEGER NOT NULL DEFAULT 0,
  webhook_token TEXT UNIQUE,
  next_run_at TEXT,
  pre_alert_sent_for TEXT,
  last_run_at TEXT,
  last_value TEXT,
  last_result TEXT,
  runs_today INTEGER NOT NULL DEFAULT 0,
  runs_day TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_automations_user_status ON automations(user_id, status);
CREATE INDEX IF NOT EXISTS idx_automations_due ON automations(status, next_run_at);
CREATE INDEX IF NOT EXISTS idx_automations_webhook ON automations(webhook_token);

CREATE TABLE IF NOT EXISTS holiday_cache (
  country_code TEXT NOT NULL,
  year INTEGER NOT NULL,
  holidays_json TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  PRIMARY KEY (country_code, year)
);

CREATE TABLE IF NOT EXISTS notification_channels (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  channel TEXT NOT NULL, -- discord_webhook | telegram_chat | email_target
  label TEXT NOT NULL,
  target TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notification_channels_user ON notification_channels(user_id, channel);
