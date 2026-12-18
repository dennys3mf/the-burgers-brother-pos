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

/**
 * A Mesa order can mix dishes served at the table with dishes packed to go: each line may carry
 * takeaway: true. Packing the whole order («Empacar para llevar») wins over the per-line marks.
 * Returns the order-level takeaway and the items with clean marks: when every product line goes
 * out, the whole order is to go and the marks are dropped; outside Mesa there are no marks.
 */
export function normalizeTakeawayLines(items = [], { channel, takeaway = false } = {}) {
  const strip = item => {
    if (!item || !('takeaway' in item)) return item;
    const { takeaway: _drop, ...rest } = item;
    return rest;
  };
  if (channel !== 'MESA') return { takeaway: channel === 'RECOJO', items: items.map(strip) };
  const products = items.filter(item => !isOrderCharge(item));
  const allOut = Boolean(takeaway) || (products.length > 0 && products.every(item => item.takeaway === true));
  if (allOut) return { takeaway: true, items: items.map(strip) };
  return {
    takeaway: false,
    items: items.map(item => (item.takeaway === true && !isOrderCharge(item) ? { ...strip(item), takeaway: true } : strip(item)))
  };
}

/** True when a Mesa order has some lines to go and some at the table. */
export function hasMixedTakeaway(order) {
  return order?.channel === 'MESA' && !order.takeaway && (order.items || []).some(item => item.takeaway === true);
}

/** Automatic tápers: every kitchen unit when the whole order is packed, else only the lines marked to go. */
export function packedTaperCount(items = [], { packAll = false } = {}) {
  return automaticTaperCount(packAll ? items : items.filter(item => item.takeaway === true));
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
