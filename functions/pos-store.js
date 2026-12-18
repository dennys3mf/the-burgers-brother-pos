import { EXTRAS } from '../public/catalog.js';
import { priceOrder } from '../public/order-pricing.js';
import { initialState, withInventoryCatalog } from './initial-state.js';
import { loadCatalogProducts } from './catalog-store.js';
import {
  BUSINESS_HOURS,
  OUTSIDE_HOURS_MESSAGE,
  isSundayDate,
  isWithinBusinessHours,
  limaClock,
  limaMidnightAfterIso,
  limaTimeOnDateIso,
  parseLegacyDateToLima,
  reportDateRange
} from './business-calendar.js';

const extrasById = new Map(EXTRAS.map(extra => [extra.id, extra]));
const DEFAULT_AUTO_CLOSE_NOTE = 'Cierre automático a medianoche (00:00 Lima)';
const CLOSED_SUNDAY_MESSAGE = 'Hoy domingo el local permanece cerrado. Puedes ver nuestra carta, pero el envío de pedidos está deshabilitado.';
const CARTA_CLOSED_MESSAGE = 'Por ahora no estamos recibiendo pedidos por la carta. Puedes revisarla y volver a intentarlo más tarde.';
const CLOSED_MANUAL_MESSAGE = 'Hoy el local se encuentra cerrado. Puedes revisar la carta, pero no recibimos pedidos por hoy.';

export const roundMoney = value => Math.round((Number(value) || 0) * 100) / 100;
export const stockQty = value => Math.round((Number(value) || 0) * 1000) / 1000;
export const padNum = (value, len) => String(value).padStart(len, '0');

export const ORDER_COLUMNS = [
  'id', 'code', 'channel', 'table_name', 'customer', 'phone', 'address',
  'payment_status', 'payment_method', 'payment_ref', 'status', 'boleta_num',
  'total', 'items_json', 'note', 'created_at', 'approved_at', 'completed_at',
  'business_date', 'shift_id', 'takeaway', 'preparation_started_at',
  'station_completed_json', 'fee', 'num', 'created_iso', 'sort_order'
].join(', ');

export function orderToDbValues(order, { businessDate, shiftId = null, createdIso, sortOrder }) {
  return [
    order.id,
    order.code,
    order.channel,
    order.table || '-',
    order.customer || '',
    order.phone || '',
    order.address || '',
    order.paymentStatus || 'PENDIENTE',
    order.paymentMethod || '',
    order.paymentRef || '',
    order.status,
    order.boletaNum || null,
    Number(order.total) || 0,
    JSON.stringify(order.items || []),
    order.note || '',
    order.createdAt || '',
    order.approvedAt || null,
    order.completedAt || null,
    businessDate,
    shiftId,
    order.takeaway ? 1 : 0,
    order.preparationStartedAt || null,
    order.stationCompletedAt ? JSON.stringify(order.stationCompletedAt) : null,
    Number(order.fee) || 0,
    order.num || order.code.replace(/^(?:TBB|BB)-/, ''),
    createdIso,
    sortOrder
  ];
}

/**
 * Daily order number (#1, #2…): position of the order among the orders of its business day, by
 * creation time. Computed when reading, so no migration is needed. Select it with SELECT *, … AS day_number.
 */
export const ORDER_DAY_NUMBER_SQL = `(SELECT COUNT(*) FROM pos_orders day_o
    WHERE day_o.business_date = pos_orders.business_date
      AND (day_o.created_iso < pos_orders.created_iso
        OR (day_o.created_iso = pos_orders.created_iso AND day_o.id <= pos_orders.id))) AS day_number`;

export function dbRowToOrder(row) {
  let items = [];
  let stationCompletedAt;
  try { items = JSON.parse(row.items_json || '[]'); } catch {}
  try {
    if (row.station_completed_json) stationCompletedAt = JSON.parse(row.station_completed_json);
  } catch {}
  const order = {
    id: row.id,
    num: row.num || String(row.code || '').replace(/^BB-/, ''),
    code: row.code,
    channel: row.channel,
    table: row.table_name || '-',
    customer: row.customer || '',
    phone: row.phone || '',
    address: row.address || '',
    paymentStatus: row.payment_status || 'PENDIENTE',
    paymentMethod: row.payment_method || '',
    paymentRef: row.payment_ref || '',
    status: row.status,
    boletaNum: row.boleta_num || null,
    total: Number(row.total) || 0,
    fee: Number(row.fee) || 0,
    takeaway: Boolean(row.takeaway),
    items,
    note: row.note || '',
    createdAt: row.created_at || '',
    approvedAt: row.approved_at || null,
    preparationStartedAt: row.preparation_started_at || null,
    completedAt: row.completed_at || null,
    businessDate: row.business_date || null,
    shiftId: row.shift_id || null,
    reviewStatus: row.review_status || null,
    dayNumber: Number(row.day_number) || null
  };
  if (stationCompletedAt) order.stationCompletedAt = stationCompletedAt;
  return order;
}

export function dbRowToShift(row) {
  if (!row) return null;
  return {
    id: row.id,
    businessDate: row.business_date,
    status: row.status,
    opening: roundMoney(row.opening_amount),
    openedAt: row.opened_at,
    closedAt: row.closed_at || null,
    closeReason: row.close_reason || '',
    cashSales: roundMoney(row.cash_sales),
    digitalSales: roundMoney(row.digital_sales),
    expensesTotal: roundMoney(row.expenses_total),
    expectedCash: roundMoney(row.expected_cash),
    countedCash: row.counted_cash == null ? null : roundMoney(row.counted_cash),
    ordersCount: Number(row.orders_count) || 0,
    boletasCount: Number(row.boletas_count) || 0,
    notes: row.notes || ''
  };
}

/**
 * Ensures one-time normalization from legacy single-row pos_state JSON into SQL tables.
 * Preserves existing orders, ingredients, kardex, boletas, purchases, and caja data.
 */
export async function ensureInitialized(db, now = new Date()) {
  const flag = await db.prepare("SELECT val FROM pos_counters WHERE name = 'migrated_v2'").first();
  if (flag?.val === 1) return;

  const clock = limaClock(now);
  const legacyRow = await db.prepare('SELECT payload, revision FROM pos_state WHERE id = 1').first();
  const baseDefaults = initialState();
  let legacy = null;
  if (legacyRow?.payload && legacyRow.payload !== '{}') {
    try {
      const parsed = JSON.parse(legacyRow.payload);
      if (parsed && typeof parsed === 'object') legacy = parsed;
    } catch {
      legacy = null;
    }
  }

  const statements = [];
  const ingredients = withInventoryCatalog({
    ingredients: Array.isArray(legacy?.ingredients) && legacy.ingredients.length
      ? legacy.ingredients.map(item => ({ ...item }))
      : baseDefaults.ingredients
  }).ingredients;

  for (const ing of ingredients) {
    statements.push(db.prepare(
      `INSERT INTO ingredients (id, code, name, station, unit, stock, min_stock, cost)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         code = excluded.code, name = excluded.name, station = excluded.station, unit = excluded.unit,
         stock = excluded.stock, min_stock = excluded.min_stock, cost = excluded.cost
       WHERE ingredients.stock IS NOT excluded.stock OR ingredients.cost IS NOT excluded.cost`
    ).bind(
      ing.id,
      ing.code || 'IN-00',
      ing.name || '',
      ing.station || 'COCINA',
      ing.unit || 'und',
      stockQty(ing.stock),
      stockQty(ing.minStock),
      roundMoney(ing.cost)
    ));
  }

  for (const [productId, map] of Object.entries(legacy?.recipeQuantities || {})) {
    for (const [ingredientId, qty] of Object.entries(map || {})) {
      statements.push(db.prepare(
        'INSERT OR REPLACE INTO pos_recipes (product_id, ingredient_id, qty) VALUES (?, ?, ?)'
      ).bind(productId, ingredientId, stockQty(qty)));
    }
  }

  for (const sup of legacy?.suppliers || []) {
    statements.push(db.prepare(
      'INSERT OR IGNORE INTO pos_suppliers (id, ruc, name, category, contact) VALUES (?, ?, ?, ?, ?)'
    ).bind(sup.id || crypto.randomUUID(), sup.ruc || '', sup.name || '', sup.category || '', sup.contact || ''));
  }

  const orders = Array.isArray(legacy?.orders) ? legacy.orders : [];
  let maxSort = 0;
  const orderDateById = new Map();
  // Legacy state stores newest orders at index 0; insert oldest-first so sort_order increments monotonically.
  for (let i = orders.length - 1; i >= 0; i--) {
    const ord = orders[i];
    if (!ord?.id) continue;
    maxSort += 1;
    const bDate = parseLegacyDateToLima(ord.createdAt, clock.businessDate);
    orderDateById.set(ord.id, bDate);
    statements.push(db.prepare(
      `INSERT INTO pos_orders (${ORDER_COLUMNS}) VALUES (${'?,'.repeat(26)}?)
       ON CONFLICT(id) DO UPDATE SET
         business_date = COALESCE(pos_orders.business_date, excluded.business_date),
         takeaway = COALESCE(pos_orders.takeaway, excluded.takeaway),
         preparation_started_at = COALESCE(pos_orders.preparation_started_at, excluded.preparation_started_at),
         station_completed_json = COALESCE(pos_orders.station_completed_json, excluded.station_completed_json),
         fee = COALESCE(pos_orders.fee, excluded.fee),
         num = COALESCE(pos_orders.num, excluded.num),
         created_iso = COALESCE(pos_orders.created_iso, excluded.created_iso),
         sort_order = CASE WHEN pos_orders.sort_order = 0 THEN excluded.sort_order ELSE pos_orders.sort_order END`
    ).bind(...orderToDbValues(ord, {
      businessDate: bDate,
      shiftId: `shift_${bDate}`,
      createdIso: ord.preparationStartedAt || clock.iso,
      sortOrder: maxSort
    })));
  }

  const kardex = Array.isArray(legacy?.kardex) ? legacy.kardex : [];
  for (let i = kardex.length - 1; i >= 0; i--) {
    const k = kardex[i];
    if (!k) continue;
    const bDate = parseLegacyDateToLima(k.date, clock.businessDate);
    statements.push(db.prepare(
      `INSERT OR IGNORE INTO kardex_movements
        (id, date, ing_name, type, doc, prev_stock, qty, next_stock, unit, station, ingredient_id, order_id, business_date, created_iso)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      k.id || crypto.randomUUID(),
      k.date || clock.dateTimeLabel,
      k.ingName || '',
      k.type || 'SALIDA',
      k.doc || '',
      stockQty(k.prev),
      stockQty(k.qty),
      stockQty(k.next),
      k.unit || '',
      k.station || null,
      k.ingredientId || null,
      k.orderId || null,
      bDate,
      clock.iso
    ));
  }

  const purchases = Array.isArray(legacy?.purchases) ? legacy.purchases : [];
  for (let i = purchases.length - 1; i >= 0; i--) {
    const p = purchases[i];
    if (!p) continue;
    const bDate = parseLegacyDateToLima(p.date, clock.businessDate);
    statements.push(db.prepare(
      `INSERT OR IGNORE INTO pos_purchases
        (id, business_date, date_label, doc, supplier, item, ingredient_id, qty, total, created_iso)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      p.id || crypto.randomUUID(),
      bDate,
      p.date || clock.dateTimeLabel,
      p.doc || '',
      p.supplier || '',
      p.item || '',
      p.ingredientId || null,
      Number(p.qty) || 0,
      roundMoney(p.total),
      clock.iso
    ));
  }

  const boletas = Array.isArray(legacy?.boletas) ? legacy.boletas : [];
  const boletaDateByNum = new Map();
  for (let i = boletas.length - 1; i >= 0; i--) {
    const b = boletas[i];
    if (!b?.boletaNum) continue;
    const bDate = orderDateById.get(b.orderId) || parseLegacyDateToLima(b.date, clock.businessDate);
    boletaDateByNum.set(b.boletaNum, bDate);
    statements.push(db.prepare(
      `INSERT OR IGNORE INTO pos_boletas
        (boleta_num, code, order_id, shift_id, business_date, customer, payment_method, total, date_label, created_iso)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      b.boletaNum,
      b.code || '',
      b.orderId || '',
      `shift_${bDate}`,
      bDate,
      b.customer || '',
      b.paymentMethod || '',
      roundMoney(b.total),
      b.date || clock.dateTimeLabel,
      clock.iso
    ));
  }

  const movements = Array.isArray(legacy?.caja?.movements) ? legacy.caja.movements : [];
  const legacyOpening = roundMoney(legacy?.caja?.opening);
  const shiftDates = new Set();
  for (let i = movements.length - 1; i >= 0; i--) {
    const m = movements[i];
    if (!m) continue;
    const bolMatch = String(m.desc || '').match(/\b(BI-\d{3}-\d+)\b/);
    const boletaNum = bolMatch ? bolMatch[1] : null;
    const cmTimeMatch = String(m.id || '').match(/^cm_(\d{12,15})$/);
    const cmTimeDate = cmTimeMatch ? limaClock(new Date(Number(cmTimeMatch[1]))).businessDate : null;
    const bDate = (boletaNum && boletaDateByNum.get(boletaNum)) || cmTimeDate || clock.businessDate;
    shiftDates.add(bDate);
    statements.push(db.prepare(
      `INSERT OR IGNORE INTO cash_movements
        (id, time, desc, method, amount, type, shift_id, business_date, order_id, boleta_num, created_iso)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      m.id || crypto.randomUUID(),
      m.time || clock.timeLabel,
      m.desc || '',
      m.method || 'Efectivo',
      roundMoney(m.amount),
      m.type || 'VENTA',
      `shift_${bDate}`,
      bDate,
      m.orderId || null,
      boletaNum,
      clock.iso
    ));
  }
  if (legacyOpening > 0 || (movements.length > 0 && !shiftDates.has(clock.businessDate))) {
    if (legacyOpening > 0) shiftDates.add(clock.businessDate);
  }
  for (const bDate of shiftDates) {
    const isToday = bDate === clock.businessDate;
    statements.push(db.prepare(
      `INSERT OR IGNORE INTO cash_shifts (id, business_date, status, opening_amount, opened_at)
       VALUES (?, ?, ?, ?, ?)`
    ).bind(
      `shift_${bDate}`,
      bDate,
      isToday ? 'OPEN' : 'OPEN',
      isToday ? legacyOpening : 0,
      isToday ? clock.iso : limaMidnightAfterIso(bDate)
    ));
  }

  const counters = legacy?.counters || { order: 0, boleta: 0, kardex: 0 };
  for (const [name, val] of [
    ['order', Number(counters.order) || 0],
    ['boleta', Number(counters.boleta) || boletas.length],
    ['kardex', Number(counters.kardex) || kardex.length],
    ['sort_seq', maxSort],
    ['migrated_v2', 1]
  ]) {
    statements.push(db.prepare('INSERT OR REPLACE INTO pos_counters (name, val) VALUES (?, ?)').bind(name, val));
  }

  if (legacyRow) {
    statements.push(db.prepare("UPDATE pos_state SET payload = '{}' WHERE id = 1"));
  }

  for (let offset = 0; offset < statements.length; offset += 80) {
    await db.batch(statements.slice(offset, offset + 80));
  }
}

/**
 * Day status plus whether public channels (QR, delivery, pickup) take orders right now.
 * `open` is the business day (staff can still work after hours); `acceptingOrders` adds the hours.
 */
export async function getBusinessStatus(db, now = new Date()) {
  // Both reads only need today's date: fetch them together (one round trip instead of two).
  const [day, cartaMode] = await Promise.all([
    getBusinessDayStatus(db, now),
    readCartaMode(db, limaClock(now).businessDate)
  ]);
  const withinHours = isWithinBusinessHours(now);
  // Opening the carta by hand also opens a closed day (e.g. a Sunday) so the staff can work.
  const status = cartaMode === 'open' && !day.open
    ? { ...day, open: true, closedManual: false, reason: 'MANUAL_OPEN', message: '' }
    : day;
  const acceptingOrders = cartaMode === 'open' ? true : cartaMode === 'closed' ? false : status.open && withinHours;
  return {
    ...status,
    withinHours,
    cartaMode,
    acceptingOrders,
    orderingMessage: acceptingOrders
      ? ''
      : cartaMode === 'closed'
      ? CARTA_CLOSED_MESSAGE
      : (status.open ? OUTSIDE_HOURS_MESSAGE : status.message)
  };
}

const CARTA_MODES = { 1: 'open', 2: 'closed' };

/**
 * Manual carta switch for one business day, kept in pos_counters.carta_manual as YYYYMMDD * 10 + mode
 * (1 open, 2 closed). Any other day reads as 'auto' (schedule rules).
 */
export async function readCartaMode(db, businessDate) {
  const row = await db.prepare("SELECT val FROM pos_counters WHERE name = 'carta_manual'").first();
  const val = Number(row?.val) || 0;
  const day = Number(String(businessDate || '').replace(/-/g, '')) || -1;
  if (Math.floor(val / 10) !== day) return 'auto';
  return CARTA_MODES[val % 10] || 'auto';
}

export function cartaModeStatement(db, businessDate, mode) {
  const code = mode === 'open' ? 1 : mode === 'closed' ? 2 : 0;
  const val = code ? Number(String(businessDate).replace(/-/g, '')) * 10 + code : 0;
  return db.prepare('INSERT OR REPLACE INTO pos_counters (name, val) VALUES (?, ?)').bind('carta_manual', val);
}

async function getBusinessDayStatus(db, now) {
  const clock = limaClock(now);
  const override = await db.prepare('SELECT business_date, closed, reason, updated_at FROM pos_closed_days WHERE business_date = ?')
    .bind(clock.businessDate).first();
  if (override) {
    const closed = Number(override.closed) === 1;
    const reason = override.reason || (clock.isSunday ? CLOSED_SUNDAY_MESSAGE : CLOSED_MANUAL_MESSAGE);
    return {
      businessDate: clock.businessDate,
      weekdayName: clock.weekdayName,
      hours: BUSINESS_HOURS,
      isSunday: clock.isSunday,
      open: !closed,
      closedManual: closed,
      reason: closed ? (clock.isSunday ? 'SUNDAY_CLOSED' : 'MANUAL_CLOSED') : 'MANUAL_OPEN',
      message: closed ? reason : ''
    };
  }
  if (clock.isSunday) {
    return {
      businessDate: clock.businessDate,
      weekdayName: clock.weekdayName,
      hours: BUSINESS_HOURS,
      isSunday: true,
      open: false,
      closedManual: false,
      reason: 'SUNDAY_CLOSED',
      message: CLOSED_SUNDAY_MESSAGE
    };
  }
  return {
    businessDate: clock.businessDate,
    weekdayName: clock.weekdayName,
    hours: BUSINESS_HOURS,
    isSunday: false,
    open: true,
    closedManual: false,
    reason: 'OPEN',
    message: ''
  };
}

export async function computeShiftStats(db, shift) {
  // Three independent reads: run them together so they cost one round trip to D1, not three.
  const [cashRow, orderRow, boletaRow] = await Promise.all([
    db.prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN type = 'VENTA' AND method = 'Efectivo' THEN amount ELSE 0 END), 0) AS cash_sales,
         COALESCE(SUM(CASE WHEN type = 'VENTA' AND method != 'Efectivo' THEN amount ELSE 0 END), 0) AS digital_sales,
         COALESCE(SUM(CASE WHEN type = 'EGRESO' THEN ABS(amount) ELSE 0 END), 0) AS expenses_total
       FROM cash_movements
       WHERE shift_id = ? OR (shift_id IS NULL AND business_date = ?)`
    ).bind(shift.id, shift.business_date).first(),
    db.prepare(
      `SELECT COUNT(*) AS cnt FROM pos_orders
       WHERE (shift_id = ? OR (shift_id IS NULL AND business_date = ?))
         AND status NOT IN ('CANCELADO', 'RECHAZADO')`
    ).bind(shift.id, shift.business_date).first(),
    db.prepare(
      `SELECT COUNT(*) AS cnt FROM pos_boletas
       WHERE shift_id = ? OR (shift_id IS NULL AND business_date = ?)`
    ).bind(shift.id, shift.business_date).first()
  ]);

  const opening = roundMoney(shift.opening_amount);
  const cashSales = roundMoney(cashRow?.cash_sales);
  const digitalSales = roundMoney(cashRow?.digital_sales);
  const expensesTotal = roundMoney(cashRow?.expenses_total);
  return {
    opening,
    cashSales,
    digitalSales,
    expensesTotal,
    expectedCash: roundMoney(opening + cashSales - expensesTotal),
    ordersCount: Number(orderRow?.cnt) || 0,
    boletasCount: Number(boletaRow?.cnt) || 0
  };
}

export function revisionBumpStatement(db, nextRevision) {
  return db.prepare(
    `INSERT INTO pos_state (id, payload, revision, updated_at)
     VALUES (1, '{}', ?, datetime('now'))
     ON CONFLICT(id) DO UPDATE SET
       revision = excluded.revision,
       updated_at = datetime('now')`
  ).bind(nextRevision);
}


/**
 * Decides what happens at 00:00 Lima to an order of a previous business day that is still active.
 * - DELIVER: paid (LISTO_CHEF paid included). It becomes ENTREGADO; a paid order is never cancelled.
 * - REVIEW: unpaid, approved or not. It becomes CANCELADO and waits for Admin in Caja: staff sometimes
 *   serve table orders without approving or charging them in the POS, so the customer may have eaten
 *   and paid without the sale being registered.
 */
// eslint-disable-next-line no-unused-vars
export function midnightOrderOutcome(ord, now = new Date()) {
  // Decision 2026-12-06: every day starts clean. Nothing carries over to the next day any more;
  // unpaid orders stay on their own date as «No cobrado» (CANCELADO + review PENDIENTE).
  if (ord.payment_status === 'PAGADO') return 'DELIVER';
  return 'REVIEW';
}

const CARRY_REPAIR_COUNTER = 'carry_repair_v1';

/**
 * One-time repair (2026-12-07). Before «día limpio» the 00:00 close moved late orders to the next
 * day (CARRY). Those orders, with their tickets and cash sales, go back to the day they were created
 * so each day's Pedidos and Caja only hold that day's sales. Closed registers get their stored totals
 * recomputed. Runs once (pos_counters flag); nothing carries over any more, so it never has more to do.
 */
/**
 * One read that tells each request which upkeep it needs before doing its work. Before, every
 * request ran these checks one after another (4 round trips to D1); now it is one, and the
 * upkeep itself (ensureInitialized, reconcileOpenShifts, repairCarriedOrders) only runs when
 * this read says it has something to do. Those functions keep their own checks.
 * The same read brings the state revision and the chef credential so callers can reuse them.
 */
export async function loadRequestPreflight(db, businessDate) {
  const row = await db.prepare(
    `SELECT
       (SELECT val FROM pos_counters WHERE name = 'migrated_v2') AS migrated,
       (SELECT val FROM pos_counters WHERE name = ?) AS carry_repaired,
       EXISTS (
         SELECT 1 FROM pos_orders
         WHERE status IN ('POR_APROBAR', 'EN_COCINA', 'LISTO_CHEF')
           AND (business_date < ? OR business_date IS NULL)
       ) AS expired_orders,
       EXISTS (SELECT 1 FROM cash_shifts WHERE status = 'OPEN' AND business_date < ?) AS expired_shifts,
       (SELECT revision FROM pos_state WHERE id = 1) AS revision,
       (SELECT updated_at FROM pos_state WHERE id = 1) AS updated_at,
       (SELECT salt FROM pos_chef_access WHERE id = 1) AS chef_salt,
       (SELECT digest FROM pos_chef_access WHERE id = 1) AS chef_digest`
  ).bind(CARRY_REPAIR_COUNTER, businessDate, businessDate).first();
  return {
    migrated: Number(row?.migrated) === 1,
    carryRepaired: Number(row?.carry_repaired) >= 1,
    needsReconcile: Boolean(row?.expired_orders) || Boolean(row?.expired_shifts),
    revision: row?.revision || null,
    updatedAt: row?.updated_at || null,
    chefCredential: row?.chef_salt && row?.chef_digest ? { salt: row.chef_salt, digest: row.chef_digest } : null
  };
}

export async function repairCarriedOrders(db) {
  const flag = await db.prepare('SELECT val FROM pos_counters WHERE name = ?').bind(CARRY_REPAIR_COUNTER).first();
  if (Number(flag?.val) >= 1) return [];
  const { results: candidates } = await db.prepare(
    `SELECT id, business_date, created_iso FROM pos_orders
     WHERE created_iso IS NOT NULL AND business_date IS NOT NULL AND business_date > date(created_iso, '-5 hours')`
  ).all();
  const moved = [];
  const touchedDates = new Set();
  const statements = [];
  for (const row of candidates || []) {
    const created = new Date(row.created_iso);
    if (Number.isNaN(created.getTime())) continue;
    const origDate = limaClock(created).businessDate;
    if (!(origDate < row.business_date)) continue;
    const shift = await db.prepare('SELECT id FROM cash_shifts WHERE business_date = ?').bind(origDate).first();
    const shiftId = shift?.id || null;
    statements.push(
      db.prepare('UPDATE pos_orders SET business_date = ?, shift_id = ? WHERE id = ?').bind(origDate, shiftId, row.id),
      db.prepare('UPDATE pos_boletas SET business_date = ?, shift_id = ? WHERE order_id = ?').bind(origDate, shiftId, row.id),
      db.prepare('UPDATE cash_movements SET business_date = ?, shift_id = ? WHERE order_id = ?').bind(origDate, shiftId, row.id)
    );
    touchedDates.add(origDate);
    touchedDates.add(row.business_date);
    moved.push({ id: row.id, from: row.business_date, to: origDate });
  }
  statements.push(
    db.prepare(
      `INSERT INTO pos_counters (name, val) VALUES (?, 1)
       ON CONFLICT(name) DO UPDATE SET val = 1`
    ).bind(CARRY_REPAIR_COUNTER)
  );
  if (moved.length) statements.push(revisionBumpStatement(db, crypto.randomUUID()));
  await db.batch(statements);

  // Closed registers keep stored totals: recompute them with the sales in their right day.
  for (const date of touchedDates) {
    const shift = await db.prepare("SELECT * FROM cash_shifts WHERE business_date = ? AND status IN ('CLOSED', 'AUTO_CLOSED')").bind(date).first();
    if (!shift) continue;
    const stats = await computeShiftStats(db, shift);
    await db.prepare(
      `UPDATE cash_shifts
       SET cash_sales = ?, digital_sales = ?, expenses_total = ?, expected_cash = ?, orders_count = ?, boletas_count = ?
       WHERE id = ?`
    ).bind(stats.cashSales, stats.digitalSales, stats.expensesTotal, stats.expectedCash, stats.ordersCount, stats.boletasCount, shift.id).run();
  }
  return moved;
}

/**
 * Closes open shifts whose Lima business_date is before today (past 00:00) and settles previous-day
 * active orders according to midnightOrderOutcome.
 */
export async function reconcileOpenShifts(db, now = new Date()) {
  const clock = limaClock(now);
  const { results: expiredOrders } = await db.prepare(
    `SELECT id, status, payment_status, payment_ref, approved_at, business_date, created_iso
     FROM pos_orders
     WHERE status IN ('POR_APROBAR', 'EN_COCINA', 'LISTO_CHEF')
       AND (business_date < ? OR business_date IS NULL)`
  ).bind(clock.businessDate).all();

  if (expiredOrders.length) {
    const orderStatements = expiredOrders.map(ord => {
      const outcome = midnightOrderOutcome(ord, now);
      const closedAt = ord.business_date ? limaMidnightAfterIso(ord.business_date) : clock.iso;
      const nextStatus = outcome === 'DELIVER' ? 'ENTREGADO' : 'CANCELADO';
      const reviewStatus = outcome === 'REVIEW' ? 'PENDIENTE' : null;
      return db.prepare(
        `UPDATE pos_orders
         SET status = ?,
             completed_at = COALESCE(completed_at, ?),
             review_status = COALESCE(?, review_status)
         WHERE id = ? AND status IN ('POR_APROBAR', 'EN_COCINA', 'LISTO_CHEF')`
      ).bind(nextStatus, closedAt, reviewStatus, ord.id);
    });
    for (let offset = 0; offset < orderStatements.length; offset += 80) {
      await db.batch(orderStatements.slice(offset, offset + 80));
    }
  }

  const { results: expired } = await db.prepare(
    "SELECT * FROM cash_shifts WHERE status = 'OPEN' AND business_date < ? ORDER BY business_date ASC"
  ).bind(clock.businessDate).all();

  if (!expired.length) {
    if (expiredOrders.length) {
      await revisionBumpStatement(db, crypto.randomUUID()).run();
    }
    return [];
  }
  const closedShifts = [];
  for (const shift of expired) {
    const stats = await computeShiftStats(db, shift);
    const closedAt = limaMidnightAfterIso(shift.business_date);
    const nextRev = crypto.randomUUID();
    const [res] = await db.batch([
      db.prepare(
        `UPDATE cash_shifts
         SET status = 'AUTO_CLOSED',
             closed_at = ?,
             close_reason = ?,
             cash_sales = ?,
             digital_sales = ?,
             expenses_total = ?,
             expected_cash = ?,
             orders_count = ?,
             boletas_count = ?
         WHERE id = ? AND status = 'OPEN'`
      ).bind(
        closedAt,
        DEFAULT_AUTO_CLOSE_NOTE,
        stats.cashSales,
        stats.digitalSales,
        stats.expensesTotal,
        stats.expectedCash,
        stats.ordersCount,
        stats.boletasCount,
        shift.id
      ),
      revisionBumpStatement(db, nextRev)
    ]);
    if (res.meta.changes) {
      closedShifts.push(shift.business_date);
    }
  }
  return closedShifts;
}

/**
 * Ensures an OPEN shift row exists for an open operating day on its first live activity.
 */
export async function ensureTodayOpenShift(db, businessDate, nowIso) {
  const existing = await db.prepare('SELECT * FROM cash_shifts WHERE business_date = ?').bind(businessDate).first();
  if (existing) return existing;
  const id = `shift_${businessDate}`;
  await db.prepare(
    `INSERT INTO cash_shifts (id, business_date, status, opening_amount, opened_at, notes)
     VALUES (?, ?, 'OPEN', 0, ?, '')
     ON CONFLICT(business_date) DO NOTHING`
  ).bind(id, businessDate, nowIso).run();
  return db.prepare('SELECT * FROM cash_shifts WHERE business_date = ?').bind(businessDate).first();
}

/**
 * Generates an atomic sequential unique order code (TBB-0001, TBB-0002, ...) for delivery orders.
 */
export async function nextTbbOrderNumber(db) {
  const row = await db.prepare(
    `INSERT INTO pos_counters (name, val)
     VALUES ('tbb_order', 1)
     ON CONFLICT(name) DO UPDATE SET val = pos_counters.val + 1
     RETURNING val`
  ).first();
  const seq = Number(row?.val) || 1;
  const num = String(seq).padStart(4, '0');
  return { num, code: `TBB-${num}` };
}

export async function getActiveRecipeOverrides(db) {
  const { results } = await db.prepare('SELECT product_id, ingredient_id, qty FROM pos_recipes').all();
  const map = {};
  for (const row of results) {
    map[row.product_id] ||= {};
    map[row.product_id][row.ingredient_id] = stockQty(row.qty);
  }
  return map;
}

export function recipeForProduct(product, recipeOverrides) {
  if (!product) return new Map();
  const recipe = new Map((product.recipe || []).map(({ id, qty }) => [id, qty]));
  for (const [id, qty] of Object.entries(recipeOverrides?.[product.id] || {})) {
    recipe.set(id, qty);
  }
  return recipe;
}

export async function buildOrderDeductions(db, items, { orderId, code, action = 'Aprobación', dateLabel, businessDate, createdIso, guardRevision = null }) {
  // With guardRevision, every statement only applies if the same batch moved pos_state to that
  // revision, so a lost compare-and-swap cannot leave stock or Kardex changes behind.
  const guard = guardRevision ? ` AND EXISTS (SELECT 1 FROM pos_state WHERE id = 1 AND revision = ?)` : '';
  const guardArgs = guardRevision ? [guardRevision] : [];
  // All four reads at once (one round trip to D1). The stock and Kardex reads are only used
  // when the order consumes something, but reading them up front is cheaper than waiting twice.
  const [recipeOverrides, catalog, { results: ingRows }, counterRow] = await Promise.all([
    getActiveRecipeOverrides(db),
    loadCatalogProducts(db),
    db.prepare('SELECT * FROM ingredients').all(),
    db.prepare("SELECT val FROM pos_counters WHERE name = 'kardex'").first()
  ]);
  const menuById = new Map(catalog.map(product => [product.id, product]));
  const usage = new Map();
  const addUsage = (id, qty) => usage.set(id, (usage.get(id) || 0) + qty);

  for (const item of items || []) {
    for (const [id, qty] of recipeForProduct(menuById.get(item.menuId), recipeOverrides)) {
      if (qty > 0) addUsage(id, qty * item.qty);
    }
    for (const selected of item.extras || []) {
      const extra = extrasById.get(selected.id);
      if (extra) addUsage(extra.ingId, extra.qty * item.qty);
    }
  }

  if (!usage.size) return [];
  const ingMap = new Map(ingRows.map(row => [row.id, row]));
  let nextKardex = Number(counterRow?.val) || 0;
  const statements = [];

  for (const [ingId, consumed] of usage) {
    const ing = ingMap.get(ingId);
    if (!ing) continue;
    const prev = stockQty(ing.stock);
    const next = stockQty(prev - consumed);
    const delta = stockQty(next - prev);
    nextKardex += 1;
    statements.push(
      db.prepare(`UPDATE ingredients SET stock = ? WHERE id = ?${guard}`).bind(next, ingId, ...guardArgs),
      db.prepare(
        `INSERT INTO kardex_movements
          (id, date, ing_name, type, doc, prev_stock, qty, next_stock, unit, station, ingredient_id, order_id, business_date, created_iso)
         SELECT ?, ?, ?, 'SALIDA', ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE 1${guard}`
      ).bind(
        `k${nextKardex}`,
        dateLabel,
        ing.name,
        `${action} ${code}`,
        prev,
        delta,
        next,
        ing.unit,
        ing.station,
        ing.id,
        orderId,
        businessDate,
        createdIso,
        ...guardArgs
      )
    );
  }
  if (statements.length) {
    statements.push(db.prepare(`INSERT OR REPLACE INTO pos_counters (name, val) SELECT 'kardex', ? WHERE 1${guard}`).bind(nextKardex, ...guardArgs));
  }
  return statements;
}

/**
 * Builds the Kardex statements that give back the stock an order still holds.
 * The net held is every Kardex movement linked to the order (approval and additions, earlier
 * returns or waste) plus their corrections. It comes back as ENTRADA "<docLabel>". With wasPrepared
 * the same quantity then leaves again as MERMA, so the stock ends where it was but the waste is
 * visible in the Kardex.
 */
export async function buildOrderCancelStockStatements(db, order, { wasPrepared, dateLabel, businessDate, createdIso, guardRevision, docLabel = 'Anulación' }) {
  const guard = ' AND EXISTS (SELECT 1 FROM pos_state WHERE id = 1 AND revision = ?)';
  const { results: rows } = await db.prepare(
    `SELECT k.ingredient_id, k.qty,
            COALESCE((SELECT SUM(c.qty) FROM kardex_movements c WHERE c.correction_of = k.id), 0) AS corrected_qty
     FROM kardex_movements k
     WHERE k.order_id = ? AND k.ingredient_id IS NOT NULL AND k.correction_of IS NULL`
  ).bind(order.id).all();
  const consumed = new Map();
  for (const row of rows) {
    const net = stockQty(-(stockQty(row.qty) + stockQty(row.corrected_qty)));
    consumed.set(row.ingredient_id, stockQty((consumed.get(row.ingredient_id) || 0) + net));
  }
  const used = [...consumed].filter(([, qty]) => qty > 0);
  if (!used.length) return [];

  const { results: ingRows } = await db.prepare('SELECT * FROM ingredients').all();
  const ingMap = new Map(ingRows.map(row => [row.id, row]));
  const counterRow = await db.prepare("SELECT val FROM pos_counters WHERE name = 'kardex'").first();
  let nextKardex = Number(counterRow?.val) || 0;
  const statements = [];
  const insertMovement = (ing, type, doc, prev, qty, next) => {
    nextKardex += 1;
    statements.push(db.prepare(
      `INSERT INTO kardex_movements
        (id, date, ing_name, type, doc, prev_stock, qty, next_stock, unit, station, ingredient_id, order_id, business_date, created_iso)
       SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE 1${guard}`
    ).bind(
      `k${nextKardex}`, dateLabel, ing.name, type, `${doc} ${order.code}`, prev, qty, next,
      ing.unit, ing.station, ing.id, order.id, businessDate, createdIso, guardRevision
    ));
  };

  for (const [ingId, qty] of used) {
    const ing = ingMap.get(ingId);
    if (!ing) continue;
    const prev = stockQty(ing.stock);
    const restored = stockQty(prev + qty);
    insertMovement(ing, 'ENTRADA', docLabel, prev, qty, restored);
    if (wasPrepared) {
      insertMovement(ing, 'MERMA', 'Merma por anulación', restored, stockQty(-qty), prev);
    } else {
      statements.push(db.prepare(`UPDATE ingredients SET stock = ? WHERE id = ?${guard}`).bind(restored, ingId, guardRevision));
    }
  }
  if (statements.length) {
    statements.push(db.prepare(`INSERT OR REPLACE INTO pos_counters (name, val) SELECT 'kardex', ? WHERE 1${guard}`).bind(nextKardex, guardRevision));
  }
  return statements;
}

export async function loadKitchenOrders(db, now = new Date()) {
  const clock = limaClock(now);
  const { results } = await db.prepare(
    `SELECT *, ${ORDER_DAY_NUMBER_SQL} FROM pos_orders
     WHERE business_date = ?
       AND status IN ('POR_APROBAR', 'EN_COCINA', 'LISTO_CHEF', 'ENTREGADO')
     ORDER BY sort_order DESC, rowid DESC
     LIMIT 500`
  ).bind(clock.businessDate).all();

  return results.map(row => {
    const o = dbRowToOrder(row);
    const sanitized = {
      id: o.id,
      code: o.code,
      num: o.num,
      table: o.table,
      channel: o.channel,
      status: o.status,
      takeaway: o.takeaway,
      businessDate: o.businessDate,
      approvedAt: o.approvedAt,
      preparationStartedAt: o.preparationStartedAt,
      stationCompletedAt: o.stationCompletedAt,
      completedAt: o.completedAt,
      note: o.status === 'POR_APROBAR' ? '' : o.note,
      items: o.status === 'POR_APROBAR'
        ? []
        : o.items
          .filter(item => item.menuId !== 'delivery-card-fee')
          .map(({ name, qty, station, menuId, flavors, extras, note, takeaway }) => ({
            name,
            qty,
            station,
            menuId,
            flavors: flavors || [],
            extras: (extras || []).map(({ name: extraName }) => ({ name: extraName })),
            note,
            ...(takeaway === true ? { takeaway: true } : {})
          }))
    };
    return sanitized;
  });
}

export async function loadStateSnapshot(db, now = new Date()) {
  const clock = limaClock(now);
  // Every read runs in one parallel round: D1 lives far from the shop, so each sequential
  // query adds a full network round trip. Today's register is found by date inside SQL
  // (business_date is unique in cash_shifts) instead of waiting for its row first.
  const todayShiftId = '(SELECT id FROM cash_shifts WHERE business_date = ?)';
  const todayShiftFilter = `shift_id = ${todayShiftId} OR (shift_id IS NULL AND business_date = ?)`;

  const [
    businessStatus,
    { results: orderRows },
    { results: ingRows },
    { results: supRows },
    { results: purRows },
    { results: karRows },
    { results: counterRows },
    todayShiftRow,
    lastClosedRow,
    recipeQuantities,
    { results: reviewRows },
    { results: movRows },
    { results: bolRows },
    cashRow,
    orderCountRow
  ] = await Promise.all([
    getBusinessStatus(db, now),
    db.prepare(
      `SELECT *, ${ORDER_DAY_NUMBER_SQL} FROM pos_orders
       WHERE business_date = ?
       ORDER BY sort_order DESC, rowid DESC
       LIMIT 500`
    ).bind(clock.businessDate).all(),
    db.prepare('SELECT * FROM ingredients ORDER BY code ASC').all(),
    db.prepare('SELECT * FROM pos_suppliers ORDER BY name ASC').all(),
    db.prepare(
      `SELECT p.*,
              k.id AS ledger_id, k.date AS ledger_date, k.ing_name AS ledger_ing_name,
              k.station AS ledger_station, k.type AS ledger_type, k.doc AS ledger_doc,
              k.prev_stock AS ledger_prev_stock, k.qty AS ledger_qty,
              k.next_stock AS ledger_next_stock, k.unit AS ledger_unit,
              CASE WHEN p.kardex_movement_id IS NOT NULL AND EXISTS (
                SELECT 1 FROM kardex_movements correction WHERE correction.correction_of = p.kardex_movement_id
              ) THEN 1 ELSE 0 END AS corrected
       FROM pos_purchases p
       LEFT JOIN kardex_movements k ON k.id = p.kardex_movement_id
       ORDER BY p.rowid DESC LIMIT 60`
    ).all(),
    db.prepare(
      `SELECT k.*,
              CASE WHEN EXISTS (SELECT 1 FROM kardex_movements correction WHERE correction.correction_of = k.id)
                   THEN 1 ELSE 0 END AS corrected
       FROM kardex_movements k ORDER BY k.rowid DESC LIMIT 100`
    ).all(),
    db.prepare('SELECT name, val FROM pos_counters').all(),
    db.prepare('SELECT * FROM cash_shifts WHERE business_date = ?').bind(clock.businessDate).first(),
    db.prepare("SELECT * FROM cash_shifts WHERE status IN ('CLOSED', 'AUTO_CLOSED') ORDER BY business_date DESC LIMIT 1").first(),
    getActiveRecipeOverrides(db),
    db.prepare(
      `SELECT *, ${ORDER_DAY_NUMBER_SQL} FROM pos_orders
       WHERE review_status = 'PENDIENTE'
       ORDER BY business_date DESC, sort_order DESC
       LIMIT 50`
    ).all(),
    db.prepare(`SELECT * FROM cash_movements WHERE ${todayShiftFilter} ORDER BY rowid DESC`)
      .bind(clock.businessDate, clock.businessDate).all(),
    db.prepare(`SELECT * FROM pos_boletas WHERE ${todayShiftFilter} ORDER BY rowid DESC`)
      .bind(clock.businessDate, clock.businessDate).all(),
    // Same totals as computeShiftStats, read in this round.
    db.prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN type = 'VENTA' AND method = 'Efectivo' THEN amount ELSE 0 END), 0) AS cash_sales,
         COALESCE(SUM(CASE WHEN type = 'VENTA' AND method != 'Efectivo' THEN amount ELSE 0 END), 0) AS digital_sales,
         COALESCE(SUM(CASE WHEN type = 'EGRESO' THEN ABS(amount) ELSE 0 END), 0) AS expenses_total
       FROM cash_movements
       WHERE ${todayShiftFilter}`
    ).bind(clock.businessDate, clock.businessDate).first(),
    db.prepare(
      `SELECT COUNT(*) AS cnt FROM pos_orders
       WHERE (${todayShiftFilter})
         AND status NOT IN ('CANCELADO', 'RECHAZADO')`
    ).bind(clock.businessDate, clock.businessDate).first()
  ]);

  let shiftMovements = [];
  let shiftBoletas = [];
  let shiftData = null;

  if (todayShiftRow) {
    shiftMovements = movRows.map(m => ({
      id: m.id, time: m.time, desc: m.desc, method: m.method, amount: roundMoney(m.amount), type: m.type
    }));
    shiftBoletas = bolRows.map(b => ({
      boletaNum: b.boleta_num,
      code: b.code,
      orderId: b.order_id,
      customer: b.customer,
      paymentMethod: b.payment_method,
      total: roundMoney(b.total),
      date: b.date_label
    }));
    const opening = roundMoney(todayShiftRow.opening_amount);
    const cashSales = roundMoney(cashRow?.cash_sales);
    const digitalSales = roundMoney(cashRow?.digital_sales);
    const expensesTotal = roundMoney(cashRow?.expenses_total);
    const liveStats = {
      opening,
      cashSales,
      digitalSales,
      expensesTotal,
      expectedCash: roundMoney(opening + cashSales - expensesTotal),
      ordersCount: Number(orderCountRow?.cnt) || 0,
      boletasCount: bolRows.length
    };
    shiftData = {
      ...dbRowToShift(todayShiftRow),
      ...(todayShiftRow.status === 'OPEN' ? liveStats : {})
    };
  }

  const counterMap = Object.fromEntries(counterRows.map(row => [row.name, Number(row.val) || 0]));
  return {
    businessStatus,
    activeShift: shiftData?.status === 'OPEN' ? shiftData : null,
    lastClosedShift: dbRowToShift(lastClosedRow),
    state: {
      // Shared settings live in pos_counters (no migration needed). Modo simple (sin cocina) is the
      // default; only sin_cocina = 0 (the admin turned the kitchen screen on) brings the kitchen step back.
      settings: { kitchenScreen: counterMap.sin_cocina === 0 },
      counters: {
        order: counterMap.order || 0,
        boleta: counterMap.boleta || 0,
        kardex: counterMap.kardex || 0
      },
      recipeQuantities,
      ingredients: ingRows.map(i => ({
        id: i.id,
        code: i.code,
        name: i.name,
        station: i.station,
        unit: i.unit,
        stock: stockQty(i.stock),
        minStock: stockQty(i.min_stock),
        cost: roundMoney(i.cost),
        archivedAt: i.archived_at || null
      })),
      suppliers: supRows.map(s => ({
        id: s.id, ruc: s.ruc, name: s.name, category: s.category, contact: s.contact,
        archivedAt: s.archived_at || null
      })),
      purchases: purRows.map(p => ({
        id: p.id, date: p.date_label, doc: p.doc, supplier: p.supplier, item: p.item,
        total: roundMoney(p.total), corrected: Boolean(p.corrected), kardexMovementId: p.kardex_movement_id || null,
        kardexMovement: p.ledger_id ? {
          id: p.ledger_id, date: p.ledger_date, ingName: p.ledger_ing_name,
          station: p.ledger_station || null, type: p.ledger_type, doc: p.ledger_doc,
          prev: stockQty(p.ledger_prev_stock), qty: stockQty(p.ledger_qty),
          next: stockQty(p.ledger_next_stock), unit: p.ledger_unit,
          ingredientId: p.ingredient_id, ingId: p.ingredient_id, corrected: Boolean(p.corrected)
        } : null
      })),
      orders: orderRows.map(dbRowToOrder),
      pendingReview: reviewRows.map(dbRowToOrder),
      kardex: karRows.map(k => ({
        id: k.id,
        date: k.date,
        ingName: k.ing_name,
        ingId: k.ingredient_id,
        ingredientId: k.ingredient_id,
        orderId: k.order_id,
        type: k.type,
        doc: k.doc,
        prev: stockQty(k.prev_stock),
        qty: stockQty(k.qty),
        next: stockQty(k.next_stock),
        unit: k.unit,
        station: k.station || null,
        correctionOf: k.correction_of || null,
        corrected: Boolean(k.corrected)
      })),
      caja: {
        shiftId: shiftData?.id || null,
        businessDate: clock.businessDate,
        status: shiftData?.status || 'NOT_OPENED',
        opening: shiftData?.opening || 0,
        openedAt: shiftData?.openedAt || null,
        closedAt: shiftData?.closedAt || null,
        closeReason: shiftData?.closeReason || '',
        movements: shiftMovements
      },
      boletas: shiftBoletas
    }
  };
}

export async function buildPeriodReport(db, { period = 'day', anchorDate, now = new Date() }) {
  const clock = limaClock(now);
  const range = reportDateRange(period, anchorDate || clock.businessDate);

  const [
    { results: shiftRows },
    methodRow,
    orderAgg,
    { results: orderRows },
    { results: boletaRows },
    { results: monthlyRows }
  ] = await Promise.all([
    db.prepare(
      `SELECT * FROM cash_shifts
       WHERE business_date BETWEEN ? AND ?
       ORDER BY business_date DESC`
    ).bind(range.startDate, range.endDate).all(),
    db.prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN type = 'VENTA' AND method = 'Efectivo' THEN amount ELSE 0 END), 0) AS efectivo,
         COALESCE(SUM(CASE WHEN type = 'VENTA' AND method = 'Yape' THEN amount ELSE 0 END), 0) AS yape,
         COALESCE(SUM(CASE WHEN type = 'VENTA' AND method = 'Plin' THEN amount ELSE 0 END), 0) AS plin,
         COALESCE(SUM(CASE WHEN type = 'VENTA' AND method = 'Tarjeta' THEN amount ELSE 0 END), 0) AS tarjeta,
         COALESCE(SUM(CASE WHEN type = 'VENTA' AND method = 'Rappi' THEN amount ELSE 0 END), 0) AS rappi,
         COALESCE(SUM(CASE WHEN type = 'VENTA' THEN amount ELSE 0 END), 0) AS total_sales,
         COALESCE(SUM(CASE WHEN type = 'EGRESO' THEN ABS(amount) ELSE 0 END), 0) AS expenses_total
       FROM cash_movements
       WHERE business_date BETWEEN ? AND ?`
    ).bind(range.startDate, range.endDate).first(),
    db.prepare(
      `SELECT
         COUNT(CASE WHEN status NOT IN ('CANCELADO', 'RECHAZADO') THEN 1 END) AS active_count,
         COUNT(CASE WHEN status IN ('CANCELADO', 'RECHAZADO') THEN 1 END) AS cancelled_count,
         COALESCE(SUM(CASE WHEN status NOT IN ('CANCELADO', 'RECHAZADO') THEN total ELSE 0 END), 0) AS orders_total
       FROM pos_orders
       WHERE business_date BETWEEN ? AND ?`
    ).bind(range.startDate, range.endDate).first(),
    db.prepare(
      `SELECT *, ${ORDER_DAY_NUMBER_SQL} FROM pos_orders
       WHERE business_date BETWEEN ? AND ?
       ORDER BY sort_order DESC, rowid DESC
       LIMIT 100`
    ).bind(range.startDate, range.endDate).all(),
    db.prepare(
      `SELECT * FROM pos_boletas
       WHERE business_date BETWEEN ? AND ?
       ORDER BY rowid DESC
       LIMIT 100`
    ).bind(range.startDate, range.endDate).all(),
    period === 'year'
      ? db.prepare(
        `SELECT
           substr(business_date, 1, 7) AS month_key,
           COUNT(*) AS open_days,
           COALESCE(SUM(cash_sales), 0) AS cash_sales,
           COALESCE(SUM(digital_sales), 0) AS digital_sales,
           COALESCE(SUM(expenses_total), 0) AS expenses_total,
           COALESCE(SUM(orders_count), 0) AS orders_count,
           COALESCE(SUM(boletas_count), 0) AS boletas_count
         FROM cash_shifts
         WHERE business_date BETWEEN ? AND ?
         GROUP BY month_key
         ORDER BY month_key DESC`
      ).bind(range.startDate, range.endDate).all()
      : Promise.resolve({ results: [] })
  ]);

  // Refresh live metrics on any OPEN shift inside the range so current day report matches real time.
  const shifts = [];
  for (const row of shiftRows) {
    if (row.status === 'OPEN') {
      const live = await computeShiftStats(db, row);
      shifts.push({ ...dbRowToShift(row), ...live });
    } else {
      shifts.push(dbRowToShift(row));
    }
  }

  const cashSales = roundMoney(methodRow?.efectivo);
  const yape = roundMoney(methodRow?.yape);
  const plin = roundMoney(methodRow?.plin);
  const tarjeta = roundMoney(methodRow?.tarjeta);
  const rappi = roundMoney(methodRow?.rappi);
  const totalSales = roundMoney(methodRow?.total_sales);
  const expensesTotal = roundMoney(methodRow?.expenses_total);
  const boletasCount = boletaRows.length >= 100
    ? Number((await db.prepare('SELECT COUNT(*) AS cnt FROM pos_boletas WHERE business_date BETWEEN ? AND ?').bind(range.startDate, range.endDate).first())?.cnt) || boletaRows.length
    : boletaRows.length;
  const ordersCount = Number(orderAgg?.active_count) || 0;

  // For year views, also compute open shift live numbers into monthly bucket if active shift exists in that year.
  const months = monthlyRows.map(m => {
    const openInMonth = shifts.find(s => s.status === 'OPEN' && s.businessDate.startsWith(m.month_key));
    const cash = roundMoney(m.cash_sales) + (openInMonth ? openInMonth.cashSales : 0);
    const digital = roundMoney(m.digital_sales) + (openInMonth ? openInMonth.digitalSales : 0);
    const expenses = roundMoney(m.expenses_total) + (openInMonth ? openInMonth.expensesTotal : 0);
    return {
      month: m.month_key,
      openDays: Number(m.open_days) || 0,
      cashSales: roundMoney(cash),
      digitalSales: roundMoney(digital),
      totalSales: roundMoney(cash + digital),
      expensesTotal: roundMoney(expenses),
      ordersCount: (Number(m.orders_count) || 0) + (openInMonth ? openInMonth.ordersCount : 0),
      boletasCount: (Number(m.boletas_count) || 0) + (openInMonth ? openInMonth.boletasCount : 0)
    };
  });

  return {
    range,
    summary: {
      openDays: shifts.length,
      cashSales,
      digitalSales: roundMoney(yape + plin + tarjeta + rappi),
      totalSales,
      expensesTotal,
      netCashFlow: roundMoney(cashSales - expensesTotal),
      ordersCount,
      cancelledCount: Number(orderAgg?.cancelled_count) || 0,
      boletasCount,
      ticketAvg: boletasCount ? roundMoney(totalSales / boletasCount) : 0
    },
    byMethod: { Efectivo: cashSales, Yape: yape, Plin: plin, Tarjeta: tarjeta, Rappi: rappi },
    shifts,
    months,
    boletas: boletaRows.map(b => ({
      boletaNum: b.boleta_num,
      code: b.code,
      orderId: b.order_id,
      businessDate: b.business_date,
      customer: b.customer,
      paymentMethod: b.payment_method,
      total: roundMoney(b.total),
      date: b.date_label
    })),
    orders: orderRows.map(dbRowToOrder)
  };
}

export async function repriceEditedOrder({ order, items, takeaway, tapers, note }) {
  const cleanNote = typeof note === 'string' ? note.trim().slice(0, 350) : order.note;
  return {
    ...priceOrder(items, {
      tapers,
      channel: order.channel,
      paymentMethod: order.paymentMethod
    }),
    takeaway: order.channel === 'RECOJO' ? true : (order.channel === 'MESA' ? Boolean(takeaway) : false),
    note: cleanNote
  };
}
