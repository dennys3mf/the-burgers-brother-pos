export const TAPER_PRICE = 1;
export const CARD_FEE_PERCENT = 5;

function charge(menuId, name, qty, unitPrice) {
  return { menuId, name, station: 'SERVICIO', qty, unitPrice, basePrice: unitPrice, extras: [], flavors: [], note: '' };
}

// Rappi orders are counter pickups typed by Admin: channel RECOJO with this table label.
// They are packed by Rappi's courier, so no automatic tápers, and they can be paid with method "Rappi".
export const RAPPI_TABLE = 'Rappi';
export const PAYMENT_METHODS = ['Efectivo', 'Yape', 'Plin', 'Tarjeta'];

export function isRappiOrder(order) {
  return order?.channel === 'RECOJO' && order?.table === RAPPI_TABLE;
}

/** Methods the cashier may use for this order: the usual four, plus Rappi for Rappi orders. */
export function paymentMethodsFor(order) {
  return isRappiOrder(order) ? [...PAYMENT_METHODS, 'Rappi'] : PAYMENT_METHODS;
}

export function isOrderCharge(item) {
  return item.menuId === 'taper' || item.menuId === 'delivery-card-fee';
}

export function automaticTaperCount(items = []) {
  return items.reduce((count, item) => count + (item.station === 'COCINA' && !isOrderCharge(item) ? Number(item.qty) || 0 : 0), 0);
}

export function priceOrder(items, { tapers = 0, channel, paymentMethod }) {
  const cents = items.reduce((sum, item) => sum + Math.round(item.unitPrice * 100) * item.qty, 0);
  const packaging = tapers * TAPER_PRICE * 100;
  const fee = cents > 0 && channel === 'DELIVERY' && paymentMethod === 'Tarjeta'
    ? Math.round((cents + packaging) * CARD_FEE_PERCENT / 100) : 0;
  const charges = [];
  if (tapers > 0) charges.push(charge('taper', 'Táper', tapers, TAPER_PRICE));
  if (fee > 0) charges.push(charge('delivery-card-fee', 'Recargo tarjeta (5 %)', 1, fee / 100));
  return { items: [...items, ...charges], total: (cents + (cents ? packaging : 0) + fee) / 100, fee: fee / 100 };
}
