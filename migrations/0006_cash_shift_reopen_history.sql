CREATE TABLE IF NOT EXISTS cash_shift_reopen_history (
  id TEXT PRIMARY KEY,
  shift_id TEXT NOT NULL,
  business_date TEXT NOT NULL,
  prior_status TEXT NOT NULL,
  opening_amount REAL NOT NULL,
  opened_at TEXT NOT NULL,
  closed_at TEXT NOT NULL,
  close_reason TEXT NOT NULL DEFAULT '',
  cash_sales REAL NOT NULL DEFAULT 0,
  digital_sales REAL NOT NULL DEFAULT 0,
  expenses_total REAL NOT NULL DEFAULT 0,
  expected_cash REAL NOT NULL DEFAULT 0,
  counted_cash REAL,
  orders_count INTEGER NOT NULL DEFAULT 0,
  boletas_count INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  reopened_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_cash_shift_reopen_history_date
  ON cash_shift_reopen_history(business_date DESC, reopened_at DESC);
