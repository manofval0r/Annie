-- Round 45: Multi-Currency Expense Ledger & Monthly Category Budgets
CREATE TABLE IF NOT EXISTS expense_ledger (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  source_id TEXT NOT NULL,
  vendor TEXT NOT NULL,
  amount REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  base_currency TEXT NOT NULL DEFAULT 'USD',
  amount_base REAL NOT NULL,
  category TEXT NOT NULL DEFAULT 'Other',
  occurred_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(user_id, source_id)
);

CREATE INDEX IF NOT EXISTS idx_expense_ledger_user_date ON expense_ledger(user_id, occurred_at);

CREATE TABLE IF NOT EXISTS expense_budgets (
  user_id TEXT NOT NULL,
  category TEXT NOT NULL,
  monthly_limit REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  warned_month TEXT,
  capped_month TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, category)
);
