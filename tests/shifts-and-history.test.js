import assert from 'node:assert/strict';
import { timingSafeEqual } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { onRequest } from '../functions/api/[[route]].js';

const migrations = new URL('../migrations/', import.meta.url);
const origin = 'https://pos.example';
const adminPassword = 'local-admin-fixture-only';

crypto.subtle.timingSafeEqual ??= timingSafeEqual;

function createSqliteFixture(t, { stopBefore = null } = {}) {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  const files = readdirSync(migrations).filter(name => name.endsWith('.sql')).sort();
  for (const name of files) {
    if (stopBefore && name >= stopBefore) break;
    sqlite.exec(readFileSync(new URL(name, migrations), 'utf8'));
  }
  const applyRemainingMigrations = () => {
    for (const name of files) {
      if (!stopBefore || name < stopBefore) continue;
      sqlite.exec(readFileSync(new URL(name, migrations), 'utf8'));
    }
  };
  const DB = {
    prepare(sql) {
      const statement = sqlite.prepare(sql);
      const bind = (...parameters) => ({
        bind,
        first: () => statement.get(...parameters),
        all: () => ({ results: statement.all(...parameters) }),
        run: () => ({ meta: statement.run(...parameters) }),
      });
      return bind();
    },
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const results = statements.map(statement => statement.run());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
  const env = { DB, STAFF_PASSWORD: adminPassword };
  const call = (path, { method = 'GET', body, cookie, headers = {} } = {}) => onRequest({
    env,
    request: new Request(origin + path, {
      method,
      headers: {
        Origin: origin,
        ...(cookie ? { Cookie: cookie } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  });
  async function signInAdmin() {
    const response = await call('/api/session', { method: 'POST', body: { password: adminPassword, role: 'admin' } });
    assert.equal(response.status, 200);
    return response.headers.get('Set-Cookie').split(';')[0];
  }
  return { sqlite, applyRemainingMigrations, call, signInAdmin };
}

test('Sundays and closed days block QR order submission without creating ghost shifts', async t => {
  const { sqlite, call, signInAdmin } = createSqliteFixture(t);
  // Sunday 2026-11-29 14:00 Lima (UTC-5) = 19:00Z
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-29T19:00:00.000Z') });

  const statusRes = await call('/api/status');
  assert.equal(statusRes.status, 200);
  const { businessStatus } = await statusRes.json();
  assert.equal(businessStatus.open, false);
  assert.equal(businessStatus.isSunday, true);
  assert.equal(businessStatus.businessDate, '2026-11-29');

  const blockedOrder = await call('/api/orders', {
    method: 'POST',
    body: { id: crypto.randomUUID(), channel: 'MESA', table: 'Mesa 2', customer: 'Lucia', items: [{ menuId: 'm1', qty: 1 }] },
  });
  assert.equal(blockedOrder.status, 403);
  const blockedPayload = await blockedOrder.json();
  assert.equal(blockedPayload.closed, true);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS cnt FROM pos_orders').get().cnt, 0);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS cnt FROM cash_shifts').get().cnt, 0);

  // Move clock to Monday 2026-11-30 16:00 Lima (business hours) -> open by default, then manually close for a holiday.
  t.mock.timers.setTime(Date.parse('2026-11-30T21:00:00.000Z'));
  const admin = await signInAdmin();
  assert.equal((await (await call('/api/status')).json()).businessStatus.open, true);

  // Customer name is mandatory on open days for both Mesa and Delivery
  assert.equal((await call('/api/orders', {
    method: 'POST',
    body: { id: crypto.randomUUID(), channel: 'MESA', table: 'Mesa 1', customer: '   ', items: [{ menuId: 'm1', qty: 1 }] },
  })).status, 400);
  assert.equal((await call('/api/orders', {
    method: 'POST',
    body: {
      id: crypto.randomUUID(), channel: 'DELIVERY', customer: '', phone: '999888777',
      address: 'Av. Lima 10', payRef: 'OP-01', paymentMethod: 'Yape', items: [{ menuId: 'm1', qty: 1 }],
    },
  })).status, 400);

  const closeMon = await call('/api/business/day-status', {
    method: 'POST',
    cookie: admin,
    body: { closed: true, reason: 'Feriado local' },
  });
  assert.equal(closeMon.status, 200);
  const monOrder = await call('/api/orders', {
    method: 'POST',
    body: { id: crypto.randomUUID(), channel: 'MESA', table: 'Mesa 1', customer: 'Lucia', items: [{ menuId: 'm1', qty: 1 }] },
  });
  assert.equal(monOrder.status, 403);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS cnt FROM cash_shifts').get().cnt, 0);
});

test('caja and carta open and close by hand, also on a Sunday and after hours', async t => {
  const { sqlite, call, signInAdmin } = createSqliteFixture(t);
  // Sunday 2026-12-06 23:00 Lima (after hours) = 2026-12-07T04:00Z
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-07T04:00:00.000Z') });
  const admin = await signInAdmin();
  const status = async () => (await (await call('/api/status')).json()).businessStatus;
  const qrOrder = () => call('/api/orders', {
    method: 'POST',
    body: { id: crypto.randomUUID(), channel: 'MESA', table: 'Mesa 2', customer: 'Lucia', items: [{ menuId: 'm1', qty: 1 }] },
  });

  let bs = await status();
  assert.equal(bs.open, false);
  assert.equal(bs.cartaMode, 'auto');

  // Caja opens by hand on a Sunday; the day opens for staff but the carta stays closed (after hours).
  const openRes = await call('/api/shifts/open', { method: 'POST', cookie: admin, body: { openingAmount: 50 } });
  assert.equal(openRes.status, 200);
  bs = await status();
  assert.equal(bs.open, true);
  assert.equal(bs.acceptingOrders, false);
  assert.equal((await qrOrder()).status, 403);

  // Carta opens by hand: QR orders go in on Sunday after hours.
  const cartaOpen = await call('/api/business/carta', { method: 'POST', cookie: admin, body: { mode: 'open' } });
  assert.equal(cartaOpen.status, 200);
  assert.equal((await cartaOpen.json()).businessStatus.acceptingOrders, true);
  assert.equal((await qrOrder()).status, 201);

  // Carta closes by hand without touching the caja.
  assert.equal((await call('/api/business/carta', { method: 'POST', cookie: admin, body: { mode: 'closed' } })).status, 200);
  bs = await status();
  assert.equal(bs.acceptingOrders, false);
  assert.equal(bs.cartaMode, 'closed');
  assert.equal((await qrOrder()).status, 403);
  assert.equal(sqlite.prepare("SELECT status FROM cash_shifts WHERE business_date = '2026-12-06'").get().status, 'OPEN');

  // Caja closes and reopens by hand.
  assert.equal((await call('/api/shifts/close', { method: 'POST', cookie: admin, body: { countedCash: 50 } })).status, 200);
  assert.equal((await call('/api/shifts/reopen', { method: 'POST', cookie: admin, body: {} })).status, 200);

  // Bad mode and chef/public calls are refused.
  assert.equal((await call('/api/business/carta', { method: 'POST', cookie: admin, body: { mode: 'x' } })).status, 400);
  assert.equal((await call('/api/business/carta', { method: 'POST', body: { mode: 'open' } })).status, 401);

  // The manual switch lasts only that day: Monday 10:00 Lima (before hours) is back to the schedule.
  t.mock.timers.setTime(Date.parse('2026-12-07T15:00:00.000Z'));
  bs = await status();
  assert.equal(bs.cartaMode, 'auto');
  assert.equal(bs.acceptingOrders, false);
  await call('/api/business/carta', { method: 'POST', cookie: await signInAdmin(), body: { mode: 'open' } });
  assert.equal((await status()).acceptingOrders, true);
});

test('midnight 00:00 Lima auto-closes active shift and preserves historical day/week/month/year reports', async t => {
  const { sqlite, call, signInAdmin } = createSqliteFixture(t);
  // Thursday 2026-11-26 17:00 Lima (UTC-5) = 22:00Z
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-26T22:00:00.000Z') });
  let admin = await signInAdmin();

  const openRes = await call('/api/shifts/open', {
    method: 'POST',
    cookie: admin,
    body: { openingAmount: 100 },
  });
  assert.equal(openRes.status, 200);
  assert.equal((await openRes.json()).shift.opening, 100);

  // Create one Mesa order (cash later) and one Delivery order (Yape on approve)
  const mesaId = crypto.randomUUID();
  const delId = crypto.randomUUID();
  assert.equal((await call('/api/orders', {
    method: 'POST',
    body: { id: mesaId, channel: 'MESA', table: 'Mesa 3', customer: 'Pedro', items: [{ menuId: 'm1', qty: 2 }] },
  })).status, 201);
  assert.equal((await call('/api/orders', {
    method: 'POST',
    body: {
      id: delId, channel: 'DELIVERY', customer: 'Ana', phone: '999888777',
      address: 'Av. Lima 10', payRef: 'OP-11', paymentMethod: 'Yape',
      items: [{ menuId: 'm18', qty: 1 }],
    },
  })).status, 201);

  // Approve both -> deducts recipes into D1 + delivery emits boleta/cash movement
  assert.equal((await call(`/api/orders/${mesaId}/approve`, { method: 'POST', cookie: admin, body: {} })).status, 200);
  const approveDel = await call(`/api/orders/${delId}/approve`, {
    method: 'POST',
    cookie: admin,
    body: { verifiedPayment: true },
  });
  assert.equal(approveDel.status, 200);
  const approvedDelJson = await approveDel.json();
  assert.equal(approvedDelJson.order.boletaNum, 'BI-001-00001');

  // Record purchase to verify incremental inventory/purchase updates
  assert.equal((await call('/api/purchases', {
    method: 'POST',
    cookie: admin,
    body: { supplier: 'Distribuidora', ingredientId: 'ing_pan', quantity: 20, total: 30, doc: 'F001-10' },
  })).status, 201);

  // Complete Mesa order in Kitchen and pay in Cash
  assert.equal((await call('/api/kitchen/complete', {
    method: 'POST',
    cookie: admin,
    body: { id: mesaId, station: 'COCINA' },
  })).status, 200);
  const payMesa = await call(`/api/orders/${mesaId}/pay`, {
    method: 'POST',
    cookie: admin,
    body: { paymentMethod: 'Efectivo' },
  });
  assert.equal(payMesa.status, 200);
  assert.equal((await payMesa.json()).boletaNum, 'BI-001-00002');

  // Record cash expense S/ 12.00
  assert.equal((await call('/api/caja/expense', {
    method: 'POST',
    cookie: admin,
    body: { desc: 'Hielo', amount: 12 },
  })).status, 200);

  // Verify pan stock deducted by 2 (2x m1) and incremented by 20 (purchase) = 18
  const panStock = sqlite.prepare("SELECT stock FROM ingredients WHERE id = 'ing_pan'").get().stock;
  assert.equal(panStock, 18);

  // Cross midnight to Friday 2026-11-27 00:05 Lima (05:05Z) -> auto-close Thu shift!
  t.mock.timers.setTime(Date.parse('2026-11-27T05:05:00.000Z'));
  const nextDayState = await (await call('/api/state', { cookie: admin })).json();
  assert.equal(nextDayState.businessStatus.businessDate, '2026-11-27');
  assert.equal(nextDayState.activeShift, null);
  assert.equal(nextDayState.lastClosedShift.businessDate, '2026-11-26');
  assert.equal(nextDayState.lastClosedShift.status, 'AUTO_CLOSED');
  assert.equal(nextDayState.lastClosedShift.closedAt, '2026-11-27T05:00:00.000Z');
  // Cash: 2 * m1 (28.00) + opening (100) - expense (12) = 116.00; Yape: 12 + 1 taper = 13.00
  assert.equal(nextDayState.lastClosedShift.cashSales, 28);
  assert.equal(nextDayState.lastClosedShift.digitalSales, 13);
  assert.equal(nextDayState.lastClosedShift.expensesTotal, 12);
  assert.equal(nextDayState.lastClosedShift.expectedCash, 116);
  assert.equal(nextDayState.lastClosedShift.boletasCount, 2);

  // Add a sale on Friday 2026-11-27 16:00 Lima and verify week / month / year reports aggregate both days cleanly.
  t.mock.timers.setTime(Date.parse('2026-11-27T21:00:00.000Z'));
  admin = await signInAdmin();
  const friId = crypto.randomUUID();
  assert.equal((await call('/api/orders', {
    method: 'POST',
    // m24 was retired; use the active 600 ml catalog entry at the same price.
    body: { id: friId, channel: 'MESA', table: 'Mesa 4', customer: 'Elena', items: [{ menuId: 'm45', qty: 2 }] },
  })).status, 201);
  assert.equal((await call(`/api/orders/${friId}/approve`, { method: 'POST', cookie: admin, body: {} })).status, 200);
  assert.equal((await call('/api/kitchen/complete', {
    method: 'POST',
    cookie: admin,
    body: { id: friId, station: 'BARRA' },
  })).status, 200);
  assert.equal((await call(`/api/orders/${friId}/pay`, {
    method: 'POST',
    cookie: admin,
    body: { paymentMethod: 'Plin' },
  })).status, 200);
  assert.equal((await call('/api/shifts/close', {
    method: 'POST',
    cookie: admin,
    body: { countedCash: 0, notes: 'Cierre viernes' },
  })).status, 200);

  const yearReport = await (await call('/api/reports?period=year&date=2026-11-27', { cookie: admin })).json();
  assert.equal(yearReport.summary.openDays, 2);
  assert.equal(yearReport.summary.totalSales, 51); // 28 + 13 + 10
  assert.equal(yearReport.summary.expensesTotal, 12);
  assert.equal(yearReport.summary.boletasCount, 3);
  assert.equal(yearReport.byMethod.Efectivo, 28);
  assert.equal(yearReport.byMethod.Yape, 13);
  assert.equal(yearReport.byMethod.Plin, 10);
  assert.equal(yearReport.months[0].month, '2026-11');

  // Verify pos_state no longer accumulates historical JSON payload
  const payloadLen = sqlite.prepare('SELECT LENGTH(payload) AS len FROM pos_state WHERE id = 1').get().len;
  assert.ok(payloadLen <= 10, `expected compact pos_state payload, got ${payloadLen} bytes`);
});

test('legacy single-row pos_state data migrates cleanly once 0005 schema runs', async t => {
  const { sqlite, applyRemainingMigrations, call, signInAdmin } = createSqliteFixture(t, {
    stopBefore: '0005_'
  });
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-26T20:00:00.000Z') });

  const legacyOrderId = crypto.randomUUID();
  const legacyPayload = {
    counters: { order: 1, boleta: 1, kardex: 1 },
    ingredients: [
      { id: 'ing_carne', code: 'IN-01', name: 'Carne Asado de Tira', station: 'COCINA', unit: 'g', stock: 5000, minStock: 1000, cost: 0.03 }
    ],
    suppliers: [{ id: 's1', ruc: '20111111111', name: 'Carnes SAC', category: 'Carnes', contact: '999000111' }],
    purchases: [{ id: 'p1', date: '26/11/26, 10:00', doc: 'F-01', supplier: 'Carnes SAC', item: 'Carne (1000 g)', total: 30 }],
    orders: [{
      id: legacyOrderId, num: 'LEG1', code: 'BB-LEG1', channel: 'MESA', table: 'Mesa 2',
      customer: 'Luis', paymentStatus: 'PAGADO', paymentMethod: 'Efectivo',
      status: 'ENTREGADO', boletaNum: 'BI-001-00001', total: 14,
      items: [{ menuId: 'm1', name: 'Burger Classic', station: 'COCINA', qty: 1, basePrice: 14, unitPrice: 14, extras: [], flavors: [], note: '' }],
      createdAt: '26/11/26, 14:00', approvedAt: '26/11/26, 14:02', completedAt: '2026-11-26T19:10:00.000Z'
    }],
    kardex: [{ id: 'k1', date: '26/11/26, 14:02', ingName: 'Carne Asado de Tira', ingredientId: 'ing_carne', orderId: legacyOrderId, type: 'SALIDA', doc: 'Aprobación BB-LEG1', prev: 5150, qty: -150, next: 5000, unit: 'g' }],
    caja: { opening: 50, movements: [{ id: 'cm1', time: '14:15', desc: 'Mesa 2 BB-LEG1 (BI-001-00001)', method: 'Efectivo', amount: 14, type: 'VENTA' }] },
    boletas: [{ boletaNum: 'BI-001-00001', code: 'BB-LEG1', orderId: legacyOrderId, customer: 'Luis', paymentMethod: 'Efectivo', total: 14, date: '26/11/26, 14:15' }]
  };
  sqlite.prepare("INSERT INTO pos_state (id, payload, revision) VALUES (1, ?, 'legacy-rev-1')").run(JSON.stringify(legacyPayload));

  applyRemainingMigrations();
  const admin = await signInAdmin();
  const stateRes = await call('/api/state', { cookie: admin });
  assert.equal(stateRes.status, 200);
  const { state, activeShift } = await stateRes.json();
  assert.equal(state.orders.length, 1);
  assert.equal(state.orders[0].code, 'BB-LEG1');
  assert.equal(state.kardex.length, 1);
  assert.equal(state.boletas.length, 1);
  assert.equal(state.suppliers.length, 1);
  assert.equal(state.purchases.length, 1);
  assert.equal(activeShift.opening, 50);
  assert.equal(activeShift.cashSales, 14);
  assert.equal(activeShift.expectedCash, 64);
  assert.equal(sqlite.prepare("SELECT payload FROM pos_state WHERE id = 1").get().payload, '{}');
});

test('incremental edits, cancel, ml/MERMA/CONTEO/recipes/suppliers, and post-close 409 guards', async t => {
  const { sqlite, call, signInAdmin } = createSqliteFixture(t);
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-26T21:00:00.000Z') }); // Thu 16:00 Lima
  const admin = await signInAdmin();

  assert.equal((await call('/api/shifts/open', {
    method: 'POST',
    cookie: admin,
    body: { openingAmount: 100 },
  })).status, 200);

  // Create liquid ml ingredient, adjust CONTEO + MERMA, create supplier, set recipe
  const ingRes = await call('/api/inventory/ingredients', {
    method: 'POST',
    cookie: admin,
    body: { name: 'Aceite Vegetal', station: 'COCINA', unit: 'ml', minStock: 500 },
  });
  assert.equal(ingRes.status, 201);
  let stateBody = await (await call('/api/state', { cookie: admin })).json();
  const aceite = stateBody.state.ingredients.find(i => i.name === 'Aceite Vegetal');
  assert.ok(aceite);
  assert.equal(aceite.unit, 'ml');

  const countRes = await call('/api/inventory/adjust', {
    method: 'POST',
    cookie: admin,
    body: { ingredientId: aceite.id, type: 'CONTEO', quantity: 2000, reason: 'Conteo inicial' },
  });
  assert.equal(countRes.status, 200);
  assert.equal((await countRes.json()).nextStock, 2000);

  const mermaRes = await call('/api/inventory/adjust', {
    method: 'POST',
    cookie: admin,
    body: { ingredientId: aceite.id, type: 'MERMA', quantity: 150, reason: 'Merma fritura' },
  });
  assert.equal(mermaRes.status, 200);
  assert.equal((await mermaRes.json()).nextStock, 1850);

  assert.equal((await call('/api/suppliers', {
    method: 'POST',
    cookie: admin,
    body: { name: 'Distribuidora Lima', ruc: '20555666777', category: 'Abarrotes', contact: '999888777' },
  })).status, 201);

  assert.equal((await call('/api/inventory/recipes', {
    method: 'PUT',
    cookie: admin,
    body: { productId: 'm17', ingredientId: 'ing_nuggets', quantity: 6 },
  })).status, 200);

  // Create order -> approve -> complete kitchen -> edit adding m17 & taper -> verify reopened & deducted -> stale 409 check
  const ord1Id = crypto.randomUUID();
  assert.equal((await call('/api/orders', {
    method: 'POST',
    body: { id: ord1Id, channel: 'MESA', table: 'Mesa 2', customer: 'Mario', items: [{ menuId: 'm1', qty: 1 }] },
  })).status, 201);
  assert.equal((await call(`/api/orders/${ord1Id}/approve`, {
    method: 'POST',
    cookie: admin,
    body: { verifiedPayment: false },
  })).status, 200);
  assert.equal((await call('/api/kitchen/complete', {
    method: 'POST',
    cookie: admin,
    body: { id: ord1Id, station: 'COCINA' },
  })).status, 200);

  stateBody = await (await call('/api/state', { cookie: admin })).json();
  const nuggetsBefore = stateBody.state.ingredients.find(i => i.id === 'ing_nuggets').stock;
  const staleEdit = await call(`/api/orders/${ord1Id}/edit`, {
    method: 'POST',
    cookie: admin,
    headers: { 'If-Match': 'stale-revision-value' },
    body: {
      items: [{ menuId: 'm1', qty: 1 }, { menuId: 'm17', qty: 1 }],
      addedItems: [{ menuId: 'm17', qty: 1 }],
      takeaway: true,
      tapers: 1,
      note: 'Bien cocido',
    },
  });
  assert.equal(staleEdit.status, 409);

  const editRes = await call(`/api/orders/${ord1Id}/edit`, {
    method: 'POST',
    cookie: admin,
    headers: { 'If-Match': stateBody.revision },
    body: {
      items: [{ menuId: 'm1', qty: 1 }, { menuId: 'm17', qty: 1 }],
      addedItems: [{ menuId: 'm17', qty: 1 }],
      takeaway: true,
      tapers: 1,
      note: 'Bien cocido',
    },
  });
  assert.equal(editRes.status, 200);
  const edited = (await editRes.json()).order;
  assert.equal(edited.status, 'EN_COCINA');
  assert.equal(edited.takeaway, true);
  assert.ok(edited.items.some(i => i.menuId === 'taper' && i.qty === 1));

  const trackedOrderRes = await call(`/api/orders/${ord1Id}`);
  assert.equal(trackedOrderRes.status, 200);
  const trackedPayload = await trackedOrderRes.json();
  assert.equal(trackedPayload.status, 'EN_COCINA');
  assert.equal(trackedPayload.total, edited.total);

  stateBody = await (await call('/api/state', { cookie: admin })).json();
  assert.equal(stateBody.state.ingredients.find(i => i.id === 'ing_nuggets').stock, nuggetsBefore - 6);
  assert.equal(stateBody.state.suppliers.some(s => s.name === 'Distribuidora Lima'), true);

  // Create second order and cancel it cleanly
  const ord2Id = crypto.randomUUID();
  assert.equal((await call('/api/orders', {
    method: 'POST',
    body: { id: ord2Id, channel: 'MESA', table: 'Mesa 5', customer: 'Sofia', items: [{ menuId: 'm1', qty: 1 }] },
  })).status, 201);
  assert.equal((await call(`/api/orders/${ord2Id}/cancel`, {
    method: 'POST',
    cookie: admin,
    body: {},
  })).status, 200);

  // Close shift and verify post-close 409 guards and null activeShift
  assert.equal((await call('/api/shifts/close', {
    method: 'POST',
    cookie: admin,
    body: { countedCash: 100, notes: 'Fin' },
  })).status, 200);
  const postCloseState = await (await call('/api/state', { cookie: admin })).json();
  assert.equal(postCloseState.activeShift, null);
  assert.equal(postCloseState.lastClosedShift.status, 'CLOSED');
  assert.equal((await call('/api/shifts/open', {
    method: 'POST',
    cookie: admin,
    body: { openingAmount: 100 },
  })).status, 409);
  assert.equal((await call('/api/caja/expense', {
    method: 'POST',
    cookie: admin,
    body: { desc: 'Tardío', amount: 5 },
  })).status, 409);
  assert.equal((await call('/api/kitchen/complete', {
    method: 'POST',
    cookie: admin,
    body: { id: ord1Id, station: 'COCINA' },
  })).status, 200);
  assert.equal((await call(`/api/orders/${ord1Id}/pay`, {
    method: 'POST',
    cookie: admin,
    body: { paymentMethod: 'Efectivo' },
  })).status, 409);

  const reopenRes = await call('/api/shifts/reopen', { method: 'POST', cookie: admin, body: {} });
  assert.equal(reopenRes.status, 200);
  const reopenedShift = (await reopenRes.json()).shift;
  assert.equal(reopenedShift.status, 'OPEN');
  assert.equal(reopenedShift.opening, 100);
  const savedClose = sqlite.prepare('SELECT * FROM cash_shift_reopen_history WHERE shift_id = ?').get(reopenedShift.id);
  assert.equal(savedClose.prior_status, 'CLOSED');
  assert.equal(savedClose.expected_cash, 100);
  assert.equal(savedClose.counted_cash, 100);
  assert.equal(savedClose.notes, 'Fin');

  assert.equal((await call(`/api/orders/${ord1Id}/pay`, {
    method: 'POST',
    cookie: admin,
    body: { paymentMethod: 'Efectivo' },
  })).status, 200);
  assert.equal((await call('/api/caja/expense', {
    method: 'POST',
    cookie: admin,
    body: { desc: 'Gastos luego de reabrir', amount: 5 },
  })).status, 200);
  const afterReopenState = await (await call('/api/state', { cookie: admin })).json();
  assert.equal(afterReopenState.activeShift.status, 'OPEN');
  assert.equal(afterReopenState.activeShift.cashSales, 22);
  assert.equal(afterReopenState.activeShift.expensesTotal, 5);
  assert.equal(afterReopenState.activeShift.expectedCash, 117);
});

test('delivery requires name and location (GPS or manual), while pickup (RECOJO) requires name only', async t => {
  const { call, signInAdmin } = createSqliteFixture(t);
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-26T20:00:00.000Z') });
  const admin = await signInAdmin();

  // Delivery without location or invalid GPS fails with 400
  assert.equal((await call('/api/orders', {
    method: 'POST',
    body: {
      id: crypto.randomUUID(), channel: 'DELIVERY', customer: 'Carlos', phone: '958111222',
      address: '', payRef: 'OP-1', paymentMethod: 'Yape', items: [{ menuId: 'm1', qty: 1 }],
    },
  })).status, 400);
  assert.equal((await call('/api/orders', {
    method: 'POST',
    body: {
      id: crypto.randomUUID(), channel: 'DELIVERY', customer: 'Carlos', phone: '958111222',
      location: { mode: 'gps', lat: 999, lng: -71.53 }, payRef: 'OP-1', paymentMethod: 'Yape',
      items: [{ menuId: 'm1', qty: 1 }],
    },
  })).status, 400);

  // Delivery with valid GPS coordinates + optional reference succeeds and preserves Maps pin
  const gpsId = crypto.randomUUID();
  const gpsRes = await call('/api/orders', {
    method: 'POST',
    body: {
      id: gpsId, channel: 'DELIVERY', customer: 'Carlos GPS', phone: '958111222',
      location: { mode: 'gps', lat: -16.409047, lng: -71.537451, reference: 'Portón negro' },
      payRef: 'OP-777', paymentMethod: 'Yape', items: [{ menuId: 'm1', qty: 1 }],
    },
  });
  assert.equal(gpsRes.status, 201);

  // Takeout/Pickup (RECOJO) without customer name fails with 400
  assert.equal((await call('/api/orders', {
    method: 'POST',
    body: {
      id: crypto.randomUUID(), channel: 'RECOJO', customer: '   ', items: [{ menuId: 'm1', qty: 1 }],
    },
  })).status, 400);

  // Takeout/Pickup (RECOJO) automatically charges one S/ 1 taper for each ordered product unit
  const recojoId = crypto.randomUUID();
  const recojoRes = await call('/api/orders', {
    method: 'POST',
    body: {
      id: recojoId, channel: 'RECOJO', customer: 'Valeria', phone: '', tapers: 0,
      items: [{ menuId: 'm1', qty: 1 }, { menuId: 'm7', qty: 1 }],
    },
  });
  assert.equal(recojoRes.status, 201);
  const recojoPublic = (await recojoRes.json()).order;
  assert.equal(recojoPublic.channel, 'RECOJO');
  assert.equal(recojoPublic.table, 'Para llevar');
  assert.equal(recojoPublic.total, 31);

  // Approve, complete kitchen, and pay at pickup cleanly
  assert.equal((await call(`/api/orders/${recojoId}/approve`, { method: 'POST', cookie: admin, body: {} })).status, 200);
  assert.equal((await call('/api/kitchen/complete', {
    method: 'POST', cookie: admin, body: { id: recojoId, station: 'COCINA' },
  })).status, 200);
  const payRecojo = await call(`/api/orders/${recojoId}/pay`, {
    method: 'POST', cookie: admin, body: { paymentMethod: 'Yape' },
  });
  assert.equal(payRecojo.status, 200);

  const statePayload = await (await call('/api/state', { cookie: admin })).json();
  const gpsSaved = statePayload.state.orders.find(o => o.id === gpsId);
  assert.ok(gpsSaved.address.includes('Portón negro'));
  assert.ok(gpsSaved.address.includes('https://maps.google.com/?q=-16.409047,-71.537451'));
  const recojoSaved = statePayload.state.orders.find(o => o.id === recojoId);
  assert.equal(recojoSaved.takeaway, true);
  assert.equal(recojoSaved.items.find(item => item.menuId === 'taper')?.qty, 2);
  assert.equal(recojoSaved.address, '');
  assert.equal(recojoSaved.status, 'ENTREGADO');
  assert.equal(recojoSaved.paymentStatus, 'PAGADO');
});

test('inventory CRUD archives safely and Kardex corrects with an immutable counter-movement', async t => {
  const { sqlite, call, signInAdmin } = createSqliteFixture(t);
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-26T16:00:00.000Z') }); // Thursday, Lima
  const admin = await signInAdmin();
  assert.equal((await call('/api/shifts/open', {
    method: 'POST', cookie: admin, body: { openingAmount: 80 }
  })).status, 200);

  const createdIngredient = await call('/api/inventory/ingredients', {
    method: 'POST', cookie: admin,
    body: { name: 'Empaque de prueba', station: 'COCINA', unit: 'und', minStock: 3, cost: 1.25 }
  });
  assert.equal(createdIngredient.status, 201);
  let snapshot = await (await call('/api/state', { cookie: admin })).json();
  let ingredient = snapshot.state.ingredients.find(item => item.name === 'Empaque de prueba');
  assert.equal(ingredient.cost, 1.25);

  assert.equal((await call('/api/inventory/adjust', {
    method: 'POST', cookie: admin,
    body: { ingredientId: ingredient.id, type: 'CONTEO', quantity: 12, reason: 'Conteo inicial' }
  })).status, 200);
  assert.equal((await call(`/api/inventory/ingredients/${encodeURIComponent(ingredient.id)}`, {
    method: 'PUT', cookie: admin,
    body: { name: 'Empaque kraft', station: 'BARRA', unit: 'und', minStock: 4, cost: 1.5 }
  })).status, 200);
  assert.equal((await call(`/api/inventory/ingredients/${encodeURIComponent(ingredient.id)}`, {
    method: 'PUT', cookie: admin,
    body: { name: 'Empaque kraft', station: 'BARRA', unit: 'g', minStock: 4, cost: 1.5 }
  })).status, 409, 'changing a unit with nonzero stock is rejected');

  const supplierCreated = await call('/api/suppliers', {
    method: 'POST', cookie: admin,
    body: { name: 'Distribuidora de prueba', category: 'Empaques', contact: '999111222' }
  });
  assert.equal(supplierCreated.status, 201);
  snapshot = await (await call('/api/state', { cookie: admin })).json();
  const supplier = snapshot.state.suppliers.find(item => item.name === 'Distribuidora de prueba');
  assert.equal((await call(`/api/suppliers/${encodeURIComponent(supplier.id)}`, {
    method: 'PUT', cookie: admin,
    body: { name: 'Distribuidora actualizada', category: 'Empaques', contact: '999333444', ruc: '20111111111' }
  })).status, 200);

  const purchase = await call('/api/purchases', {
    method: 'POST', cookie: admin,
    body: { supplier: 'Distribuidora actualizada', ingredientId: ingredient.id, quantity: 3, total: 9, doc: 'F001-CRUD' }
  });
  assert.equal(purchase.status, 201);
  snapshot = await (await call('/api/state', { cookie: admin })).json();
  const purchaseRow = snapshot.state.purchases.find(item => item.doc === 'F001-CRUD');
  assert.ok(purchaseRow.kardexMovementId);
  const originalMovement = snapshot.state.kardex.find(item => item.id === purchaseRow.kardexMovementId);
  assert.equal(originalMovement.station, 'BARRA');
  assert.equal(snapshot.state.kardex.find(item => item.doc === 'Conteo inicial').station, 'COCINA', 'station is preserved as a ledger snapshot after the ingredient is edited');

  const correction = await call(`/api/inventory/kardex/${encodeURIComponent(originalMovement.id)}/correction`, {
    method: 'POST', cookie: admin, body: { reason: 'Compra ingresada por error' }
  });
  assert.equal(correction.status, 201);
  assert.equal((await correction.json()).nextStock, 12);
  assert.equal((await call(`/api/inventory/kardex/${encodeURIComponent(originalMovement.id)}/correction`, {
    method: 'POST', cookie: admin, body: { reason: 'Segundo intento' }
  })).status, 409);
  snapshot = await (await call('/api/state', { cookie: admin })).json();
  assert.equal(snapshot.state.kardex.find(item => item.id === originalMovement.id).qty, 3, 'the original row stays unchanged');
  assert.equal(snapshot.state.purchases.find(item => item.id === purchaseRow.id).corrected, true);
  assert.equal(snapshot.state.ingredients.find(item => item.id === ingredient.id).stock, 12);

  assert.equal((await call('/api/suppliers/' + encodeURIComponent(supplier.id), { method: 'DELETE', cookie: admin })).status, 200);
  assert.equal((await call(`/api/suppliers/${encodeURIComponent(supplier.id)}/restore`, { method: 'POST', cookie: admin, body: {} })).status, 200);
  assert.equal((await call('/api/inventory/adjust', {
    method: 'POST', cookie: admin,
    body: { ingredientId: ingredient.id, type: 'CONTEO', quantity: 0, reason: 'Cierre de insumo' }
  })).status, 200);
  assert.equal((await call(`/api/inventory/ingredients/${encodeURIComponent(ingredient.id)}`, { method: 'DELETE', cookie: admin })).status, 200);
  snapshot = await (await call('/api/state', { cookie: admin })).json();
  ingredient = snapshot.state.ingredients.find(item => item.id === ingredient.id);
  assert.ok(ingredient.archivedAt);
  assert.ok(snapshot.state.kardex.some(item => item.id === originalMovement.id), 'archiving never removes stock history');
  assert.equal((await call(`/api/inventory/ingredients/${encodeURIComponent(ingredient.id)}/restore`, { method: 'POST', cookie: admin, body: {} })).status, 200);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM kardex_movements WHERE correction_of = ?').get(originalMovement.id).count, 1);
});

test('previous-day orders reset to 0 in POS and kitchen at 00:00 Lima while preserving historical reports', async t => {
  const { sqlite, call, signInAdmin } = createSqliteFixture(t);
  // Thursday 2026-11-26 17:00 Lima (UTC-5): before the 21:00 late-order cutoff, so leftovers count as forgotten
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-26T22:00:00.000Z') });
  let admin = await signInAdmin();
  assert.equal((await call('/api/shifts/open', {
    method: 'POST', cookie: admin, body: { openingAmount: 50 }
  })).status, 200);

  // Create 4 orders across different lifecycle states on 2026-11-26
  const unapprovedId = crypto.randomUUID();
  const cookingUnpaidId = crypto.randomUUID();
  const deliveryPaidUndispatchedId = crypto.randomUUID();
  const deliveredId = crypto.randomUUID();

  for (const body of [
    { id: unapprovedId, channel: 'MESA', table: 'Mesa 1', customer: 'Draft', items: [{ menuId: 'm1', qty: 1 }] },
    { id: cookingUnpaidId, channel: 'MESA', table: 'Mesa 2', customer: 'Mario', items: [{ menuId: 'm1', qty: 1 }] },
    { id: deliveryPaidUndispatchedId, channel: 'DELIVERY', customer: 'Ana', phone: '999888777', address: 'Av. Lima 10', payRef: 'OP-99', paymentMethod: 'Yape', items: [{ menuId: 'm1', qty: 1 }] },
    { id: deliveredId, channel: 'MESA', table: 'Mesa 3', customer: 'Luis', items: [{ menuId: 'm45', qty: 1 }] }
  ]) {
    assert.equal((await call('/api/orders', { method: 'POST', body })).status, 201);
  }

  assert.equal((await call(`/api/orders/${cookingUnpaidId}/approve`, { method: 'POST', cookie: admin, body: {} })).status, 200);
  assert.equal((await call(`/api/orders/${deliveryPaidUndispatchedId}/approve`, { method: 'POST', cookie: admin, body: { verifiedPayment: true } })).status, 200);
  assert.equal((await call('/api/kitchen/complete', { method: 'POST', cookie: admin, body: { id: deliveryPaidUndispatchedId, station: 'COCINA' } })).status, 200);
  assert.equal((await call(`/api/orders/${deliveredId}/approve`, { method: 'POST', cookie: admin, body: {} })).status, 200);
  assert.equal((await call('/api/kitchen/complete', { method: 'POST', cookie: admin, body: { id: deliveredId, station: 'BARRA' } })).status, 200);
  assert.equal((await call(`/api/orders/${deliveredId}/pay`, { method: 'POST', cookie: admin, body: { paymentMethod: 'Efectivo' } })).status, 200);

  // Setup Chef session and verify all Day 1 orders are visible before midnight
  const chefPw = 'cocina-midnight-test';
  assert.equal((await call('/api/access/chef', { method: 'PUT', cookie: admin, body: { password: chefPw } })).status, 200);
  const chefLogin = await call('/api/session', { method: 'POST', body: { password: chefPw, role: 'chef' } });
  let chef = chefLogin.headers.get('Set-Cookie').split(';')[0];

  const day1StateRes = await call('/api/state', { cookie: admin });
  assert.equal(day1StateRes.status, 200);
  const day1StateTag = day1StateRes.headers.get('ETag');
  const day1State = await day1StateRes.json();
  assert.equal(day1State.state.orders.length, 4);

  const day1KitchenRes = await call('/api/kitchen', { cookie: chef });
  assert.equal(day1KitchenRes.status, 200);
  const day1KitchenTag = day1KitchenRes.headers.get('ETag');
  const day1Kitchen = await day1KitchenRes.json();
  assert.equal(day1Kitchen.orders.length, 4);

  // Cross midnight -> Friday 2026-11-27 00:00:05 Lima (05:00:05Z)
  t.mock.timers.setTime(Date.parse('2026-11-27T05:00:05.000Z'));

  // Even with Day 1 ETags, /api/state and /api/kitchen must invalidate and return 0 orders
  const day2StateRes = await call('/api/state', { cookie: admin, headers: { 'If-None-Match': day1StateTag } });
  assert.equal(day2StateRes.status, 200);
  const day2State = await day2StateRes.json();
  assert.equal(day2State.businessStatus.businessDate, '2026-11-27');
  assert.equal(day2State.state.orders.length, 0);
  assert.equal(day2State.activeShift, null);
  assert.equal(day2State.lastClosedShift.businessDate, '2026-11-26');
  assert.equal(day2State.lastClosedShift.status, 'AUTO_CLOSED');
  assert.equal(day2State.lastClosedShift.ordersCount, 2);

  const day2KitchenRes = await call('/api/kitchen', { cookie: chef, headers: { 'If-None-Match': day1KitchenTag } });
  assert.equal(day2KitchenRes.status, 200);
  const day2KitchenTag = day2KitchenRes.headers.get('ETag');
  const day2Kitchen = await day2KitchenRes.json();
  assert.equal(day2Kitchen.businessDate, '2026-11-27');
  assert.equal(day2Kitchen.orders.length, 0);

  const day2OrdersRes = await (await call('/api/orders', { cookie: admin })).json();
  assert.equal(day2OrdersRes.orders.length, 0);

  // Expired unpaid orders from yesterday are marked CANCELADO; paid undispatched order becomes ENTREGADO
  assert.equal((await (await call(`/api/orders/${unapprovedId}`)).json()).status, 'CANCELADO');
  assert.equal((await (await call(`/api/orders/${cookingUnpaidId}`)).json()).status, 'CANCELADO');
  assert.equal((await (await call(`/api/orders/${deliveryPaidUndispatchedId}`)).json()).status, 'ENTREGADO');
  assert.equal((await call(`/api/orders/${unapprovedId}/approve`, { method: 'POST', cookie: admin, body: {} })).status, 409);

  // Historical D1 reports for yesterday remain completely intact
  const prevReport = await (await call('/api/reports?period=day&date=2026-11-26', { cookie: admin })).json();
  assert.equal(prevReport.summary.ordersCount, 2);
  assert.equal(prevReport.summary.cancelledCount, 2);
  assert.equal(prevReport.orders.length, 4);

  // Day 2 (16:00 Lima) receives 1 order and closes shift manually BEFORE midnight -> Kitchen ETag still resets at 00:00 Day 3
  t.mock.timers.setTime(Date.parse('2026-11-27T21:00:00.000Z'));
  admin = await signInAdmin();
  chef = (await call('/api/session', { method: 'POST', body: { password: chefPw, role: 'chef' } })).headers.get('Set-Cookie').split(';')[0];
  const friId = crypto.randomUUID();
  assert.equal((await call('/api/orders', {
    method: 'POST',
    body: { id: friId, channel: 'MESA', table: 'Mesa 4', customer: 'Sofia', items: [{ menuId: 'm45', qty: 1 }] }
  })).status, 201);
  assert.equal((await call(`/api/orders/${friId}/approve`, { method: 'POST', cookie: admin, body: {} })).status, 200);
  assert.equal((await call('/api/kitchen/complete', { method: 'POST', cookie: admin, body: { id: friId, station: 'BARRA' } })).status, 200);
  assert.equal((await call(`/api/orders/${friId}/pay`, { method: 'POST', cookie: admin, body: { paymentMethod: 'Efectivo' } })).status, 200);
  assert.equal((await call('/api/shifts/close', { method: 'POST', cookie: admin, body: { countedCash: 5 } })).status, 200);

  const day2KitchenAfterClose = await call('/api/kitchen', { cookie: chef, headers: { 'If-None-Match': day2KitchenTag } });
  assert.equal(day2KitchenAfterClose.status, 200);
  const day2KitchenClosedTag = day2KitchenAfterClose.headers.get('ETag');
  assert.equal((await day2KitchenAfterClose.json()).orders.length, 1);

  // Advance across midnight to Saturday 2026-11-28 00:00:02 Lima (no open shift existed) -> still resets to 0!
  t.mock.timers.setTime(Date.parse('2026-11-28T05:00:02.000Z'));
  const day3Admin = await signInAdmin();
  const day3Chef = (await call('/api/session', { method: 'POST', body: { password: chefPw, role: 'chef' } })).headers.get('Set-Cookie').split(';')[0];
  const day3KitchenRes = await call('/api/kitchen', { cookie: day3Chef, headers: { 'If-None-Match': day2KitchenClosedTag } });
  assert.equal(day3KitchenRes.status, 200);
  assert.equal((await day3KitchenRes.json()).orders.length, 0);
  const day3State = await (await call('/api/state', { cookie: day3Admin })).json();
  assert.equal(day3State.state.orders.length, 0);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS cnt FROM pos_orders').get().cnt, 5);
});

test('every day starts clean: at 00:00 Lima nothing carries over, unpaid orders stay on their date for review and paid ones are never cancelled', async t => {
  const { sqlite, call, signInAdmin } = createSqliteFixture(t);
  // Thursday 2026-11-26 21:40 Lima: last orders before the 22:00 closing
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-27T02:40:00.000Z') });
  const admin = await signInAdmin();
  assert.equal((await call('/api/shifts/open', { method: 'POST', cookie: admin, body: { openingAmount: 50 } })).status, 200);

  const cookingId = crypto.randomUUID();
  const paidPendingId = crypto.randomUUID();
  for (const body of [
    { id: cookingId, channel: 'MESA', table: 'Mesa 2', customer: 'Mario', items: [{ menuId: 'm1', qty: 1 }] },
    { id: paidPendingId, channel: 'MESA', table: 'Mesa 5', customer: 'Rosa', items: [{ menuId: 'm1', qty: 1 }] }
  ]) {
    assert.equal((await call('/api/orders', { method: 'POST', body })).status, 201);
  }
  assert.equal((await call(`/api/orders/${cookingId}/approve`, { method: 'POST', cookie: admin, body: {} })).status, 200);
  // A forgotten order from the afternoon that the customer already paid but nobody approved
  sqlite.prepare("UPDATE pos_orders SET payment_status = 'PAGADO', created_iso = '2026-11-26T20:00:00.000Z' WHERE id = ?").run(paidPendingId);

  // Friday 2026-11-27 00:05 Lima
  t.mock.timers.setTime(Date.parse('2026-11-27T05:05:00.000Z'));
  const state = await (await call('/api/state', { cookie: admin })).json();
  assert.equal(state.businessStatus.businessDate, '2026-11-27');
  assert.deepEqual(state.state.orders, [], 'the new day starts with an empty order list');
  assert.equal((await (await call(`/api/orders/${paidPendingId}`)).json()).status, 'ENTREGADO');
  const row = sqlite.prepare('SELECT status, review_status, business_date FROM pos_orders WHERE id = ?').get(cookingId);
  assert.deepEqual({ ...row }, { status: 'CANCELADO', review_status: 'PENDIENTE', business_date: '2026-11-26' });

  // Yesterday's orders are still there when looking that date up, with their daily numbers
  const history = await (await call('/api/orders?date=2026-11-26', { cookie: admin })).json();
  assert.deepEqual(history.orders.map(o => o.dayNumber).sort(), [1, 2]);
});

test('orders carried to the next day by the old 00:00 rule go back to their own day, with their sales in that day\'s Caja', async t => {
  const { sqlite, call, signInAdmin } = createSqliteFixture(t);
  // Thursday 2026-11-26 21:30 Lima
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-27T02:30:00.000Z') });
  let admin = await signInAdmin();
  assert.equal((await call('/api/shifts/open', { method: 'POST', cookie: admin, body: { openingAmount: 50 } })).status, 200);
  const lateId = crypto.randomUUID();
  assert.equal((await call('/api/orders', { method: 'POST', body: { id: lateId, channel: 'MESA', table: 'Mesa 1', customer: 'Carlos', items: [{ menuId: 'm1', qty: 1 }] } })).status, 201);
  assert.equal((await call(`/api/orders/${lateId}/approve`, { method: 'POST', cookie: admin, body: {} })).status, 200);

  // Friday 2026-11-27 16:00 Lima: the old rule had moved it to Friday, where it was charged.
  t.mock.timers.setTime(Date.parse('2026-11-27T21:00:00.000Z'));
  sqlite.prepare("UPDATE pos_orders SET business_date = '2026-11-27', shift_id = NULL, status = 'EN_COCINA' WHERE id = ?").run(lateId);
  admin = await signInAdmin();
  assert.equal((await call('/api/shifts/open', { method: 'POST', cookie: admin, body: { openingAmount: 50 } })).status, 200);
  const todayId = crypto.randomUUID();
  assert.equal((await call('/api/orders', { method: 'POST', body: { id: todayId, channel: 'MESA', table: 'Mesa 2', customer: 'Diego', items: [{ menuId: 'm1', qty: 1 }] } })).status, 201);
  assert.equal((await call(`/api/orders/${lateId}/pay`, { method: 'POST', cookie: admin, body: { paymentMethod: 'Efectivo', finish: true } })).status, 200);
  assert.equal(sqlite.prepare('SELECT business_date FROM pos_boletas WHERE order_id = ?').get(lateId).business_date, '2026-11-27');

  // The repair runs once (its flag is cleared here because the fixture already ran it).
  sqlite.prepare("DELETE FROM pos_counters WHERE name = 'carry_repair_v1'").run();
  const state = await (await call('/api/state', { cookie: admin })).json();
  assert.deepEqual(state.state.orders.map(o => [o.id, o.dayNumber]), [[todayId, 1]], 'only today\'s orders, numbered from 1');
  assert.equal(sqlite.prepare('SELECT business_date FROM pos_orders WHERE id = ?').get(lateId).business_date, '2026-11-26');
  assert.equal(sqlite.prepare('SELECT business_date FROM pos_boletas WHERE order_id = ?').get(lateId).business_date, '2026-11-26');
  const movement = sqlite.prepare("SELECT business_date, shift_id FROM cash_movements WHERE order_id = ? AND type = 'VENTA'").get(lateId);
  const thursday = sqlite.prepare("SELECT id, status, cash_sales FROM cash_shifts WHERE business_date = '2026-11-26'").get();
  assert.equal(movement.business_date, '2026-11-26');
  assert.equal(movement.shift_id, thursday.id);
  assert.equal(thursday.status, 'AUTO_CLOSED');
  assert.ok(thursday.cash_sales > 0, 'the closed Thursday register now counts that sale');
  const fridayCash = sqlite.prepare("SELECT COALESCE(SUM(amount),0) AS s FROM cash_movements WHERE business_date = '2026-11-27' AND type = 'VENTA'").get().s;
  assert.equal(fridayCash, 0, 'Friday no longer holds Thursday\'s sale');
});

test('delivery checkout saves before WhatsApp with sequential TBB- code, no payment ref required, and Confirmar pago transitions to EN_COCINA', async t => {
  const { sqlite, call, signInAdmin } = createSqliteFixture(t);
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-26T20:00:00.000Z') });
  const admin = await signInAdmin();

  // Public Delivery order without payRef or paymentMethod succeeds with sequential TBB-0001 code
  const del1Id = crypto.randomUUID();
  const payload1 = {
    id: del1Id,
    channel: 'DELIVERY',
    customer: 'Lucía Paredes',
    phone: '958111222',
    address: 'Calle Mercaderes 220',
    location: { mode: 'manual' },
    items: [{ menuId: 'm1', qty: 1 }]
  };
  const res1 = await call('/api/orders', { method: 'POST', body: payload1 });
  assert.equal(res1.status, 201);
  const body1 = await res1.json();
  assert.equal(body1.order.code, 'TBB-0001');
  assert.equal(body1.order.status, 'POR_APROBAR');
  assert.equal(body1.order.address, 'Calle Mercaderes 220');
  assert.equal(body1.order.phone, '958111222');

  // Idempotent retry with same order ID returns TBB-0001 without skipping sequence numbers
  const retry1 = await call('/api/orders', { method: 'POST', body: payload1 });
  assert.equal(retry1.status, 201);
  assert.equal((await retry1.json()).order.code, 'TBB-0001');

  // Second Delivery order with GPS coordinates allocates TBB-0002 (no gaps)
  const del2Id = crypto.randomUUID();
  const res2 = await call('/api/orders', {
    method: 'POST',
    body: {
      id: del2Id,
      channel: 'DELIVERY',
      customer: 'Mateo Díaz',
      phone: '958333444',
      location: { mode: 'gps', lat: -16.409047, lng: -71.537451, reference: 'Puerta verde' },
      items: [{ menuId: 'm1', qty: 1 }]
    }
  });
  assert.equal(res2.status, 201);
  const body2 = await res2.json();
  assert.equal(body2.order.code, 'TBB-0002');
  assert.equal(body2.order.status, 'POR_APROBAR');

  // MESA order continues using BB- code series
  const mesaId = crypto.randomUUID();
  const mesaRes = await call('/api/orders', {
    method: 'POST',
    body: { id: mesaId, channel: 'MESA', table: 'Mesa 1', customer: 'Ana', items: [{ menuId: 'm1', qty: 1 }] }
  });
  assert.equal(mesaRes.status, 201);
  assert.match((await mesaRes.json()).order.code, /^BB-/);

  // Admin state shows pending Delivery order as POR_APROBAR / PENDIENTE / Por confirmar
  const beforeState = await (await call('/api/state', { cookie: admin })).json();
  const pendingAdminOrder = beforeState.state.orders.find(o => o.id === del1Id);
  assert.equal(pendingAdminOrder.status, 'POR_APROBAR');
  assert.equal(pendingAdminOrder.paymentStatus, 'PENDIENTE');
  assert.equal(pendingAdminOrder.paymentMethod, 'Por confirmar');

  // Nicole confirms payment -> EN_COCINA (En preparación) + PAGADO + Plin boleta/cash movement
  const approveRes = await call(`/api/orders/${del1Id}/approve`, {
    method: 'POST',
    cookie: admin,
    body: { verifiedPayment: true, paymentMethod: 'Plin' }
  });
  assert.equal(approveRes.status, 200);
  const approveBody = await approveRes.json();
  assert.equal(approveBody.order.code, 'TBB-0001');
  assert.equal(approveBody.order.status, 'EN_COCINA');
  assert.equal(approveBody.order.paymentStatus, 'PAGADO');
  assert.equal(approveBody.order.paymentMethod, 'Plin');

  const boleta = sqlite.prepare('SELECT payment_method, total FROM pos_boletas WHERE order_id = ?').get(del1Id);
  assert.equal(boleta.payment_method, 'Plin');
  assert.equal(boleta.total, body1.order.total);
  const movement = sqlite.prepare('SELECT method, amount, type FROM cash_movements WHERE order_id = ?').get(del1Id);
  assert.equal(movement.method, 'Plin');
  assert.equal(movement.type, 'VENTA');
  assert.equal(movement.amount, body1.order.total);
});


test('at 00:00 nothing carries over; paid ready ones are delivered and unpaid ones (late ones too) wait for review', async t => {
  const { sqlite, call, signInAdmin } = createSqliteFixture(t);
  // Thursday 2026-11-26 19:00 Lima, during business hours (15:00-22:00)
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-27T00:00:00.000Z') });
  let admin = await signInAdmin();
  assert.equal((await call('/api/shifts/open', { method: 'POST', cookie: admin, body: { openingAmount: 50 } })).status, 200);

  const paidReadyId = crypto.randomUUID();
  const cookingUnpaidId = crypto.randomUUID();
  const unapprovedId = crypto.randomUUID();
  for (const body of [
    { id: paidReadyId, channel: 'MESA', table: 'Mesa 1', customer: 'Rosa', items: [{ menuId: 'm1', qty: 1 }] },
    { id: cookingUnpaidId, channel: 'MESA', table: 'Mesa 2', customer: 'Mario', items: [{ menuId: 'm1', qty: 1 }] },
    { id: unapprovedId, channel: 'MESA', table: 'Mesa 3', customer: 'Draft', items: [{ menuId: 'm1', qty: 1 }] }
  ]) {
    assert.equal((await call('/api/orders', { method: 'POST', body })).status, 201);
  }
  assert.equal((await call(`/api/orders/${paidReadyId}/approve`, { method: 'POST', cookie: admin, body: {} })).status, 200);
  assert.equal((await call(`/api/orders/${paidReadyId}/pay`, { method: 'POST', cookie: admin, body: { paymentMethod: 'Yape' } })).status, 200);
  assert.equal((await call('/api/kitchen/complete', { method: 'POST', cookie: admin, body: { id: paidReadyId, station: 'COCINA' } })).status, 200);
  assert.equal((await (await call(`/api/orders/${paidReadyId}`)).json()).status, 'LISTO_CHEF');
  assert.equal((await call(`/api/orders/${cookingUnpaidId}/approve`, { method: 'POST', cookie: admin, body: {} })).status, 200);

  // 20:45 Lima: still before the late-order cutoff (21:00)
  t.mock.timers.setTime(Date.parse('2026-11-27T01:45:00.000Z'));
  const earlyEveningId = crypto.randomUUID();
  assert.equal((await call('/api/orders', { method: 'POST', body: { id: earlyEveningId, channel: 'MESA', table: 'Mesa 4', customer: 'Ana', items: [{ menuId: 'm1', qty: 1 }] } })).status, 201);
  assert.equal((await call(`/api/orders/${earlyEveningId}/approve`, { method: 'POST', cookie: admin, body: {} })).status, 200);

  // 21:30 Lima: late order, may still be cooking at midnight
  t.mock.timers.setTime(Date.parse('2026-11-27T02:30:00.000Z'));
  const lateId = crypto.randomUUID();
  assert.equal((await call('/api/orders', { method: 'POST', body: { id: lateId, channel: 'MESA', table: 'Mesa 5', customer: 'Luis', items: [{ menuId: 'm1', qty: 1 }] } })).status, 201);
  assert.equal((await call(`/api/orders/${lateId}/approve`, { method: 'POST', cookie: admin, body: {} })).status, 200);

  // Friday 2026-11-27 00:05 Lima: the old 6h rule carried every order created after 18:05
  t.mock.timers.setTime(Date.parse('2026-11-27T05:05:00.000Z'));
  const state = await (await call('/api/state', { cookie: admin })).json();
  assert.equal(state.businessStatus.businessDate, '2026-11-27');
  assert.deepEqual(state.businessStatus.hours, { open: '15:00', close: '22:00', label: 'Lunes a sábado de 15:00 a 22:00' });
  assert.deepEqual(state.state.orders.map(order => order.id), []);
  assert.deepEqual({ ...sqlite.prepare('SELECT status, review_status FROM pos_orders WHERE id = ?').get(lateId) }, { status: 'CANCELADO', review_status: 'PENDIENTE' });

  const statusOf = id => sqlite.prepare('SELECT status, review_status FROM pos_orders WHERE id = ?').get(id);
  assert.deepEqual({ ...statusOf(paidReadyId) }, { status: 'ENTREGADO', review_status: null });
  assert.deepEqual({ ...statusOf(cookingUnpaidId) }, { status: 'CANCELADO', review_status: 'PENDIENTE' });
  assert.deepEqual({ ...statusOf(earlyEveningId) }, { status: 'CANCELADO', review_status: 'PENDIENTE' });
  // Never approved but possibly served at the table: also waits for review instead of vanishing
  assert.deepEqual({ ...statusOf(unapprovedId) }, { status: 'CANCELADO', review_status: 'PENDIENTE' });
  assert.deepEqual(state.state.pendingReview.map(order => order.id).sort(), [cookingUnpaidId, earlyEveningId, unapprovedId, lateId].sort());

  // Friday 15:00 Lima: Admin charges one late and confirms the other was not paid
  t.mock.timers.setTime(Date.parse('2026-11-27T20:00:00.000Z'));
  admin = await signInAdmin();
  assert.equal((await call(`/api/orders/${cookingUnpaidId}/review`, { method: 'POST', cookie: admin, body: { resolution: 'pay', paymentMethod: 'Efectivo' } })).status, 409);
  assert.equal((await call('/api/shifts/open', { method: 'POST', cookie: admin, body: { openingAmount: 20 } })).status, 200);
  const latePay = await call(`/api/orders/${cookingUnpaidId}/review`, { method: 'POST', cookie: admin, body: { resolution: 'pay', paymentMethod: 'Efectivo' } });
  assert.equal(latePay.status, 200);
  const paid = (await latePay.json()).order;
  assert.equal(paid.status, 'ENTREGADO');
  assert.equal(paid.paymentStatus, 'PAGADO');
  assert.equal(paid.reviewStatus, 'COBRADO');
  assert.equal((await call(`/api/orders/${cookingUnpaidId}/review`, { method: 'POST', cookie: admin, body: { resolution: 'void' } })).status, 409);
  assert.equal((await call(`/api/orders/${earlyEveningId}/review`, { method: 'POST', cookie: admin, body: { resolution: 'void' } })).status, 200);

  // The never-approved one was served after all: charging it late also deducts its recipe stock
  const stockBefore = sqlite.prepare('SELECT SUM(stock) AS s FROM ingredients').get().s;
  assert.equal((await call(`/api/orders/${unapprovedId}/review`, { method: 'POST', cookie: admin, body: { resolution: 'pay', paymentMethod: 'Yape' } })).status, 200);
  assert.ok(sqlite.prepare('SELECT SUM(stock) AS s FROM ingredients').get().s < stockBefore);
  assert.ok(sqlite.prepare("SELECT COUNT(*) AS n FROM kardex_movements WHERE order_id = ? AND doc LIKE 'Cobro tardío%'").get(unapprovedId).n > 0);

  const after = await (await call('/api/state', { cookie: admin })).json();
  assert.deepEqual(after.state.pendingReview.map(order => order.id), [lateId]);
  assert.equal(after.activeShift.cashSales, paid.total);
  assert.equal(after.activeShift.digitalSales, (await (await call(`/api/orders/${unapprovedId}`)).json()).total);
  const movement = sqlite.prepare("SELECT business_date, desc FROM cash_movements WHERE order_id = ?").get(cookingUnpaidId);
  assert.equal(movement.business_date, '2026-11-27');
  assert.match(movement.desc, /Cobro tardío .* del 2026-11-26/);
});

test('a late order is not carried over when the first request after midnight comes hours later', async t => {
  const { sqlite, call, signInAdmin } = createSqliteFixture(t);
  // Thursday 2026-11-26 21:40 Lima
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-27T02:40:00.000Z') });
  const admin = await signInAdmin();
  const lateId = crypto.randomUUID();
  assert.equal((await call('/api/orders', { method: 'POST', body: { id: lateId, channel: 'MESA', table: 'Mesa 1', customer: 'Luis', items: [{ menuId: 'm1', qty: 1 }] } })).status, 201);
  assert.equal((await call(`/api/orders/${lateId}/approve`, { method: 'POST', cookie: admin, body: {} })).status, 200);

  // Friday 09:00 Lima, past the 03:00 carry-over window
  t.mock.timers.setTime(Date.parse('2026-11-27T14:00:00.000Z'));
  const state = await (await call('/api/state', { cookie: await signInAdmin() })).json();
  assert.equal(state.state.orders.length, 0);
  const row = sqlite.prepare('SELECT status, review_status, business_date FROM pos_orders WHERE id = ?').get(lateId);
  assert.deepEqual({ ...row }, { status: 'CANCELADO', review_status: 'PENDIENTE', business_date: '2026-11-26' });
});

test('cancelling an approved order returns its recipe stock or records it as waste', async t => {
  const { sqlite, call, signInAdmin } = createSqliteFixture(t);
  // Thursday 2026-11-26 18:00 Lima
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-26T23:00:00.000Z') });
  const admin = await signInAdmin();
  const stockSnapshot = () => Object.fromEntries(sqlite.prepare('SELECT id, stock FROM ingredients').all().map(r => [r.id, r.stock]));

  const notMadeId = crypto.randomUUID();
  const wastedId = crypto.randomUUID();
  for (const id of [notMadeId, wastedId]) {
    assert.equal((await call('/api/orders', { method: 'POST', body: { id, channel: 'MESA', table: 'Mesa 1', customer: 'Eva', items: [{ menuId: 'm1', qty: 2 }] } })).status, 201);
  }

  const before = stockSnapshot();
  assert.equal((await call(`/api/orders/${notMadeId}/approve`, { method: 'POST', cookie: admin, body: {} })).status, 200);
  const afterApprove = stockSnapshot();
  const used = Object.keys(before).filter(id => afterApprove[id] < before[id]);
  assert.ok(used.length > 0, 'm1 must have a recipe');

  assert.equal((await call(`/api/orders/${notMadeId}/cancel`, { method: 'POST', cookie: admin, body: { wasPrepared: false } })).status, 200);
  assert.deepEqual(stockSnapshot(), before);
  const returned = sqlite.prepare("SELECT type, qty FROM kardex_movements WHERE order_id = ? AND type = 'ENTRADA'").all(notMadeId);
  assert.equal(returned.length, used.length);
  assert.ok(returned.every(r => r.qty > 0));

  assert.equal((await call(`/api/orders/${wastedId}/approve`, { method: 'POST', cookie: admin, body: {} })).status, 200);
  const afterSecondApprove = stockSnapshot();
  assert.equal((await call(`/api/orders/${wastedId}/cancel`, { method: 'POST', cookie: admin, body: { wasPrepared: true } })).status, 200);
  assert.deepEqual(stockSnapshot(), afterSecondApprove);
  const waste = sqlite.prepare("SELECT type, qty, doc FROM kardex_movements WHERE order_id = ? AND type = 'MERMA'").all(wastedId);
  assert.equal(waste.length, used.length);
  assert.ok(waste.every(r => r.qty < 0 && r.doc.startsWith('Merma por anulación')));
});

test('public channels only take orders from 15:00 to 22:00 Lima, while Admin can still enter counter orders', async t => {
  const { sqlite, call, signInAdmin } = createSqliteFixture(t);
  const order = () => ({ id: crypto.randomUUID(), channel: 'MESA', table: 'Mesa 1', customer: 'Lucia', items: [{ menuId: 'm1', qty: 1 }] });

  // Thursday 2026-11-26 14:59 Lima: one minute before opening
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-26T19:59:00.000Z') });
  const early = await (await call('/api/status')).json();
  assert.equal(early.businessStatus.open, true);
  assert.equal(early.businessStatus.withinHours, false);
  assert.equal(early.businessStatus.acceptingOrders, false);
  assert.match(early.businessStatus.orderingMessage, /15:00 a 22:00/);
  const blocked = await call('/api/orders', { method: 'POST', body: order() });
  assert.equal(blocked.status, 403);
  assert.equal((await blocked.json()).closed, true);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS cnt FROM pos_orders').get().cnt, 0);

  // 15:00 Lima opens, 21:59 still open
  t.mock.timers.setTime(Date.parse('2026-11-26T20:00:00.000Z'));
  assert.equal((await (await call('/api/status')).json()).businessStatus.acceptingOrders, true);
  assert.equal((await call('/api/orders', { method: 'POST', body: order() })).status, 201);
  t.mock.timers.setTime(Date.parse('2026-11-27T02:59:00.000Z'));
  assert.equal((await call('/api/orders', { method: 'POST', body: order() })).status, 201);

  // 22:00 Lima closes public ordering; Admin counter orders still go through
  t.mock.timers.setTime(Date.parse('2026-11-27T03:00:00.000Z'));
  assert.equal((await call('/api/orders', { method: 'POST', body: order() })).status, 403);
  const admin = await signInAdmin();
  assert.equal((await call('/api/admin/orders', { method: 'POST', cookie: admin, body: order() })).status, 201);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS cnt FROM pos_orders').get().cnt, 3);
});

test('Admin deletes test orders with their ticket, sale and stock, and closed cash registers are recomputed', async t => {
  const { sqlite, call, signInAdmin } = createSqliteFixture(t);
  // Thursday 2026-11-26 16:00 Lima
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-26T21:00:00.000Z') });
  const admin = await signInAdmin();
  assert.equal((await call('/api/shifts/open', { method: 'POST', cookie: admin, body: { openingAmount: 50 } })).status, 200);
  const stock = () => sqlite.prepare('SELECT SUM(stock) AS s FROM ingredients').get().s;
  const stockBefore = stock();

  const paidTestId = crypto.randomUUID();
  const realId = crypto.randomUUID();
  const draftTestId = crypto.randomUUID();
  for (const [id, customer] of [[paidTestId, 'prueba'], [realId, 'Rosa'], [draftTestId, 'Prueba 2']]) {
    assert.equal((await call('/api/orders', { method: 'POST', body: { id, channel: 'MESA', table: 'Mesa 1', customer, items: [{ menuId: 'm1', qty: 1 }] } })).status, 201);
  }
  for (const id of [paidTestId, realId]) {
    assert.equal((await call(`/api/orders/${id}/approve`, { method: 'POST', cookie: admin, body: {} })).status, 200);
    assert.equal((await call(`/api/orders/${id}/pay`, { method: 'POST', cookie: admin, body: { paymentMethod: 'Efectivo' } })).status, 200);
  }
  const realTotal = sqlite.prepare('SELECT total FROM pos_orders WHERE id = ?').get(realId).total;
  assert.equal((await call('/api/shifts/close', { method: 'POST', cookie: admin, body: { countedCash: 50 + realTotal } })).status, 200);
  assert.equal(sqlite.prepare('SELECT boletas_count FROM cash_shifts').get().boletas_count, 2);

  // Chef cannot delete; Admin must give a reason
  const chefPw = 'cocina-borrado';
  assert.equal((await call('/api/access/chef', { method: 'PUT', cookie: admin, body: { password: chefPw } })).status, 200);
  const chef = (await call('/api/session', { method: 'POST', body: { password: chefPw, role: 'chef' } })).headers.get('Set-Cookie').split(';')[0];
  assert.equal((await call('/api/orders/delete', { method: 'POST', cookie: chef, body: { ids: [paidTestId], reason: 'Prueba' } })).status, 403);
  assert.equal((await call('/api/orders/delete', { method: 'POST', cookie: admin, body: { ids: [paidTestId], reason: '' } })).status, 400);

  const res = await call('/api/orders/delete', { method: 'POST', cookie: admin, body: { ids: [paidTestId, draftTestId], reason: 'Pedido de prueba' } });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).deleted.length, 2);

  for (const table of ['pos_orders', 'pos_boletas', 'cash_movements']) {
    const column = table === 'pos_orders' ? 'id' : 'order_id';
    assert.equal(sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${column} IN (?, ?)`).get(paidTestId, draftTestId).n, 0, table);
  }
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM pos_deleted_orders WHERE reason = ?').get('Pedido de prueba').n, 2);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM pos_orders').get().n, 1);

  // Only the real order still holds stock
  const realHeld = -sqlite.prepare("SELECT SUM(qty) AS q FROM kardex_movements WHERE order_id = ?").get(realId).q;
  assert.ok(Math.abs(stock() - (stockBefore - realHeld)) < 1e-6);
  assert.ok(sqlite.prepare("SELECT COUNT(*) AS n FROM kardex_movements WHERE order_id = ? AND doc LIKE 'Eliminación%'").get(paidTestId).n > 0);

  const shift = sqlite.prepare('SELECT cash_sales, expected_cash, orders_count, boletas_count FROM cash_shifts').get();
  assert.deepEqual({ ...shift }, { cash_sales: realTotal, expected_cash: 50 + realTotal, orders_count: 1, boletas_count: 1 });

  const day = await (await call('/api/orders?date=2026-11-26', { cookie: admin })).json();
  assert.deepEqual(day.orders.map(o => [o.id, o.customer]), [[realId, 'Rosa']]);
  // Deleting again is a no-op
  assert.deepEqual((await (await call('/api/orders/delete', { method: 'POST', cookie: admin, body: { ids: [paidTestId], reason: 'Otra vez' } })).json()).deleted, []);
});

test('Trabajar sin cocina: the setting is shared, Terminar closes orders and Cobrar y terminar delivers in one step', async t => {
  const { sqlite, call, signInAdmin } = createSqliteFixture(t);
  // Thursday 2026-11-26 18:00 Lima
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-26T23:00:00.000Z') });
  const admin = await signInAdmin();
  const settings = async () => (await (await call('/api/state', { cookie: admin })).json()).state.settings;

  // Modo simple (sin cocina) is the default until the admin turns the kitchen screen on.
  assert.deepEqual(await settings(), { kitchenScreen: false });
  assert.equal((await call('/api/settings', { method: 'PUT', cookie: admin, body: { kitchenScreen: 'no' } })).status, 400);
  assert.equal((await call('/api/settings', { method: 'PUT', body: { kitchenScreen: true } })).status, 401);
  assert.equal((await call('/api/settings', { method: 'PUT', cookie: admin, body: { kitchenScreen: true } })).status, 200);
  assert.deepEqual(await settings(), { kitchenScreen: true });
  assert.equal((await call('/api/settings', { method: 'PUT', cookie: admin, body: { kitchenScreen: false } })).status, 200);
  assert.deepEqual(await settings(), { kitchenScreen: false });

  assert.equal((await call('/api/shifts/open', { method: 'POST', cookie: admin, body: { openingAmount: 50 } })).status, 200);
  const stock = () => sqlite.prepare('SELECT SUM(stock) AS s FROM ingredients').get().s;
  const row = id => sqlite.prepare('SELECT status, payment_status, completed_at, station_completed_json FROM pos_orders WHERE id = ?').get(id);
  const create = async () => {
    const id = crypto.randomUUID();
    assert.equal((await call('/api/admin/orders', { method: 'POST', cookie: admin, body: { id, channel: 'MESA', table: 'Mesa 2', customer: 'Ana', items: [{ menuId: 'm1', qty: 1 }] } })).status, 201);
    return id;
  };

  // Only approved orders can be finished.
  const pending = await create();
  assert.equal((await call(`/api/orders/${pending}/finish`, { method: 'POST', cookie: admin, body: {} })).status, 409);

  // Unpaid: Terminar leaves it ready to charge, and the usual charge delivers it.
  const before = stock();
  assert.equal((await call(`/api/orders/${pending}/approve`, { method: 'POST', cookie: admin, body: {} })).status, 200);
  const afterApprove = stock();
  assert.ok(afterApprove < before, 'approval still deducts the recipe');
  assert.equal((await call(`/api/orders/${pending}/finish`, { method: 'POST', cookie: admin, body: {} })).status, 200);
  assert.equal(row(pending).status, 'LISTO_CHEF');
  assert.ok(row(pending).completed_at);
  assert.equal(JSON.parse(row(pending).station_completed_json).COCINA !== undefined, true);
  assert.equal((await call(`/api/orders/${pending}/finish`, { method: 'POST', cookie: admin, body: {} })).status, 409);
  assert.equal((await call(`/api/orders/${pending}/pay`, { method: 'POST', cookie: admin, body: { paymentMethod: 'Yape' } })).status, 200);
  assert.equal(row(pending).status, 'ENTREGADO');
  assert.equal(stock(), afterApprove, 'finishing and charging never touch stock again');

  // Cobrar y terminar: one call charges and delivers an order still in preparation.
  const oneStep = await create();
  assert.equal((await call(`/api/orders/${oneStep}/approve`, { method: 'POST', cookie: admin, body: {} })).status, 200);
  const paid = await call(`/api/orders/${oneStep}/pay`, { method: 'POST', cookie: admin, body: { paymentMethod: 'Efectivo', cashReceived: '50', finish: true } });
  assert.equal(paid.status, 200);
  assert.equal(row(oneStep).status, 'ENTREGADO');
  assert.equal(row(oneStep).payment_status, 'PAGADO');
  assert.ok(row(oneStep).completed_at);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS c FROM cash_movements WHERE order_id = ? AND type = 'VENTA'").get(oneStep).c, 1);

  // Paid first, then Terminar: delivered.
  const paidFirst = await create();
  assert.equal((await call(`/api/orders/${paidFirst}/approve`, { method: 'POST', cookie: admin, body: {} })).status, 200);
  assert.equal((await call(`/api/orders/${paidFirst}/pay`, { method: 'POST', cookie: admin, body: { paymentMethod: 'Plin' } })).status, 200);
  assert.equal(row(paidFirst).status, 'EN_COCINA');
  assert.equal((await call(`/api/orders/${paidFirst}/finish`, { method: 'POST', cookie: admin, body: {} })).status, 200);
  assert.equal(row(paidFirst).status, 'ENTREGADO');

  // Without finish, charging keeps the order in preparation (kitchen screen flow unchanged).
  const kitchenFlow = await create();
  assert.equal((await call(`/api/orders/${kitchenFlow}/approve`, { method: 'POST', cookie: admin, body: {} })).status, 200);
  assert.equal((await call(`/api/orders/${kitchenFlow}/pay`, { method: 'POST', cookie: admin, body: { paymentMethod: 'Plin' } })).status, 200);
  assert.equal(row(kitchenFlow).status, 'EN_COCINA');

  assert.equal((await call('/api/settings', { method: 'PUT', cookie: admin, body: { kitchenScreen: true } })).status, 200);
  assert.deepEqual(await settings(), { kitchenScreen: true });
});

test('Rappi orders skip automatic tápers, print as RAPPI and are the only ones that accept the Rappi method', async t => {
  const { sqlite, call, signInAdmin } = createSqliteFixture(t);
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-26T23:00:00.000Z') });
  const admin = await signInAdmin();
  assert.equal((await call('/api/shifts/open', { method: 'POST', cookie: admin, body: { openingAmount: 0 } })).status, 200);

  const rappiId = crypto.randomUUID();
  const pickupId = crypto.randomUUID();
  const body = id => ({ id, channel: 'RECOJO', customer: 'Rappi 4821', items: [{ menuId: 'm1', qty: 2 }] });
  const rappiRes = await call('/api/admin/orders', { method: 'POST', cookie: admin, body: { ...body(rappiId), partner: 'RAPPI' } });
  assert.equal(rappiRes.status, 201);
  assert.equal((await call('/api/admin/orders', { method: 'POST', cookie: admin, body: body(pickupId) })).status, 201);

  const orderRow = id => sqlite.prepare('SELECT table_name, items_json, total FROM pos_orders WHERE id = ?').get(id);
  assert.equal(orderRow(rappiId).table_name, 'Rappi');
  assert.ok(!JSON.parse(orderRow(rappiId).items_json).some(item => item.menuId === 'taper'));
  assert.ok(JSON.parse(orderRow(pickupId).items_json).some(item => item.menuId === 'taper'));
  assert.ok(orderRow(rappiId).total < orderRow(pickupId).total);

  // The public menu cannot mark an order as Rappi.
  const publicId = crypto.randomUUID();
  assert.equal((await call('/api/orders', { method: 'POST', body: { ...body(publicId), partner: 'RAPPI' } })).status, 201);
  assert.equal(orderRow(publicId).table_name, 'Para llevar');

  for (const id of [rappiId, pickupId]) {
    assert.equal((await call(`/api/orders/${id}/approve`, { method: 'POST', cookie: admin, body: {} })).status, 200);
  }
  assert.equal((await call(`/api/orders/${pickupId}/pay`, { method: 'POST', cookie: admin, body: { paymentMethod: 'Rappi' } })).status, 400);
  assert.equal((await call(`/api/orders/${rappiId}/pay`, { method: 'POST', cookie: admin, body: { paymentMethod: 'Rappi', finish: true } })).status, 200);

  const { state, activeShift } = await (await call('/api/state', { cookie: admin })).json();
  assert.equal(state.orders.find(o => o.id === rappiId).status, 'ENTREGADO');
  // Rappi is not cash in the drawer.
  assert.equal(activeShift.cashSales, 0);
  assert.equal(activeShift.expectedCash, 0);
  assert.equal(activeShift.digitalSales, orderRow(rappiId).total);
});

test('«Anular cobro» returns a mistaken charge of today to Por cobrar and removes its ticket and cash sale', async t => {
  const { sqlite, call, signInAdmin } = createSqliteFixture(t);
  // Thursday 2026-11-26 18:00 Lima
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-26T23:00:00.000Z') });
  const admin = await signInAdmin();
  assert.equal((await call('/api/shifts/open', { method: 'POST', cookie: admin, body: { openingAmount: 50 } })).status, 200);
  const id = crypto.randomUUID();
  assert.equal((await call('/api/orders', { method: 'POST', body: { id, channel: 'MESA', table: 'Mesa 1', customer: 'Ana', items: [{ menuId: 'm1', qty: 1 }] } })).status, 201);
  assert.equal((await call(`/api/orders/${id}/approve`, { method: 'POST', cookie: admin, body: {} })).status, 200);
  assert.equal((await call(`/api/orders/${id}/pay`, { method: 'POST', cookie: admin, body: { paymentMethod: 'Efectivo', finish: true } })).status, 200);
  assert.equal(sqlite.prepare('SELECT status FROM pos_orders WHERE id = ?').get(id).status, 'ENTREGADO');

  const res = await call(`/api/orders/${id}/unpay`, { method: 'POST', cookie: admin, body: {} });
  assert.equal(res.status, 200);
  const { order } = await res.json();
  assert.equal(order.status, 'EN_COCINA');
  assert.equal(order.paymentStatus, 'PENDIENTE');
  assert.equal(order.boletaNum, null);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM pos_boletas WHERE order_id = ?').get(id).n, 0);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM cash_movements WHERE order_id = ? AND type = 'VENTA'").get(id).n, 0);
  assert.equal((await call(`/api/orders/${id}/unpay`, { method: 'POST', cookie: admin, body: {} })).status, 409, 'nothing left to undo');

  // It can be charged again, and a charge from a previous day cannot be undone.
  assert.equal((await call(`/api/orders/${id}/pay`, { method: 'POST', cookie: admin, body: { paymentMethod: 'Yape', finish: true } })).status, 200);
  t.mock.timers.setTime(Date.parse('2026-11-27T21:00:00.000Z'));
  const friday = await signInAdmin();
  assert.equal((await call('/api/shifts/open', { method: 'POST', cookie: friday, body: { openingAmount: 50 } })).status, 200);
  assert.equal((await call(`/api/orders/${id}/unpay`, { method: 'POST', cookie: friday, body: {} })).status, 409);
});

test('editing a Mesa order without «Para llevar» keeps the manual tápers', async t => {
  const { call, signInAdmin } = createSqliteFixture(t);
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-26T23:00:00.000Z') });
  const admin = await signInAdmin();
  assert.equal((await call('/api/shifts/open', { method: 'POST', cookie: admin, body: { openingAmount: 0 } })).status, 200);

  const id = crypto.randomUUID();
  assert.equal((await call('/api/orders', {
    method: 'POST',
    body: { id, channel: 'MESA', table: 'Mesa 3', customer: 'Lucía', items: [{ menuId: 'm1', qty: 1 }] },
  })).status, 201);
  const before = (await (await call(`/api/orders/${id}`)).json()).total;

  const { revision } = await (await call('/api/state', { cookie: admin })).json();
  const res = await call(`/api/orders/${id}/edit`, {
    method: 'POST',
    cookie: admin,
    headers: { 'If-Match': revision },
    body: { items: [{ menuId: 'm1', qty: 1 }], takeaway: false, tapers: 2, note: '' },
  });
  assert.equal(res.status, 200);
  const edited = (await res.json()).order;
  assert.equal(edited.takeaway, false);
  assert.equal(edited.items.find(item => item.menuId === 'taper')?.qty, 2);
  assert.equal(edited.total, before + 2);
});

test('a Mesa order can send some dishes «Para llevar» and charge tápers only for those', async t => {
  const { call, signInAdmin } = createSqliteFixture(t);
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-26T23:00:00.000Z') });
  const admin = await signInAdmin();
  assert.equal((await call('/api/shifts/open', { method: 'POST', cookie: admin, body: { openingAmount: 0 } })).status, 200);

  const id = crypto.randomUUID();
  const created = await call('/api/orders', {
    method: 'POST',
    body: {
      id, channel: 'MESA', table: 'Mesa 2', customer: 'Ana',
      items: [{ menuId: 'm1', qty: 2, takeaway: true }, { menuId: 'm1', qty: 1 }],
    },
  });
  assert.equal(created.status, 201);
  const staffOrder = async orderId => (await (await call('/api/state', { cookie: admin })).json()).state.orders.find(o => o.id === orderId);
  const order = await staffOrder(id);
  assert.equal(order.takeaway, false);
  assert.equal(order.items[0].takeaway, true);
  assert.equal(order.items[1].takeaway, undefined);
  assert.equal(order.items.find(item => item.menuId === 'taper')?.qty, 2);

  // Moving the table dish to go too, without changing amounts, keeps the prices and saves the mark.
  const { revision } = await (await call('/api/state', { cookie: admin })).json();
  const res = await call(`/api/orders/${id}/edit`, {
    method: 'POST',
    cookie: admin,
    headers: { 'If-Match': revision },
    body: { items: [{ menuId: 'm1', qty: 2, takeaway: true }, { menuId: 'm1', qty: 1 }], takeaway: false, tapers: 2, note: '' },
  });
  assert.equal(res.status, 200);
  const kept = (await res.json()).order;
  assert.equal(kept.total, order.total);
  assert.equal(kept.items[0].takeaway, true);

  // Every dish to go: the whole order becomes «Para llevar» and the per-line marks are dropped.
  const allId = crypto.randomUUID();
  assert.equal((await call('/api/orders', {
    method: 'POST',
    body: { id: allId, channel: 'MESA', table: 'Mesa 2', customer: 'Ana', items: [{ menuId: 'm1', qty: 1, takeaway: true }] },
  })).status, 201);
  const all = await staffOrder(allId);
  assert.equal(all.takeaway, true);
  assert.equal(all.items[0].takeaway, undefined);
  assert.equal(all.items.find(item => item.menuId === 'taper')?.qty, 1);
});
