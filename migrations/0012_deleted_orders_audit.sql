-- Registro de pedidos eliminados por Admin (pruebas, duplicados). El pedido, su ticket y su venta
-- se borran de las tablas operativas; aquí queda una copia para auditoría.
CREATE TABLE IF NOT EXISTS pos_deleted_orders (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  business_date TEXT,
  customer TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL,
  payment_status TEXT NOT NULL DEFAULT '',
  payment_method TEXT NOT NULL DEFAULT '',
  boleta_num TEXT,
  total REAL NOT NULL DEFAULT 0,
  reason TEXT NOT NULL,
  order_json TEXT NOT NULL,
  deleted_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_pos_deleted_orders_deleted_at
  ON pos_deleted_orders (deleted_at DESC);
