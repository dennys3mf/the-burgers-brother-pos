-- Pedidos preparados que quedaron sin cobrar al cierre de medianoche.
-- NULL: sin revisión. PENDIENTE: Admin debe decidir. COBRADO: se cobró tarde. ANULADO: se confirmó la anulación.
ALTER TABLE pos_orders ADD COLUMN review_status TEXT;

CREATE INDEX IF NOT EXISTS idx_pos_orders_review_status
  ON pos_orders (review_status)
  WHERE review_status = 'PENDIENTE';
