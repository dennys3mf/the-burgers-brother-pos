CREATE TABLE IF NOT EXISTS pos_catalog_products (
  id TEXT PRIMARY KEY,
  product_json TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_pos_catalog_products_updated
  ON pos_catalog_products (updated_at DESC);
