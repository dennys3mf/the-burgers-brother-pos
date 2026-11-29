ALTER TABLE ingredients ADD COLUMN archived_at TEXT;
ALTER TABLE pos_suppliers ADD COLUMN archived_at TEXT;
ALTER TABLE kardex_movements ADD COLUMN correction_of TEXT;
ALTER TABLE kardex_movements ADD COLUMN station TEXT;
ALTER TABLE pos_purchases ADD COLUMN kardex_movement_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_kardex_correction_of
  ON kardex_movements (correction_of)
  WHERE correction_of IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ingredients_archived_code
  ON ingredients (archived_at, code);

CREATE INDEX IF NOT EXISTS idx_suppliers_archived_name
  ON pos_suppliers (archived_at, name);
