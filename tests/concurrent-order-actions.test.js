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

// Same in-memory D1 stand-in as the other suites, plus a hook that runs right before the
// next batch. It stands in for another device writing between a request's reads and its batch.
function createFixture(t) {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-26T16:00:00.000Z') });
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  for (const name of readdirSync(migrations).filter(name => name.endsWith('.sql')).sort()) {
    sqlite.exec(readFileSync(new URL(name, migrations), 'utf8'));
  }
  const beforeBatch = [];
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
      await beforeBatch.shift()?.();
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
  const otherDeviceWrites = () => beforeBatch.push(() => {
    sqlite.prepare("UPDATE pos_state SET revision = ? WHERE id = 1").run(crypto.randomUUID());
  });
  async function setup() {
    const response = await call('/api/session', { method: 'POST', body: { password: adminPassword, role: 'admin' } });
    const cookie = response.headers.get('Set-Cookie').split(';')[0];
    assert.equal((await call('/api/shifts/open', { method: 'POST', cookie, body: { openingAmount: 0 } })).status, 200);
    return cookie;
  }
  async function newOrder(items = [{ menuId: 'm1', qty: 1 }]) {
    const id = crypto.randomUUID();
    const response = await call('/api/orders', {
      method: 'POST',
      body: { id, channel: 'MESA', table: 'Mesa 1', customer: 'Cliente prueba', items },
    });
    assert.equal(response.status, 201);
    return id;
  }
  const count = (sql, ...args) => sqlite.prepare(sql).get(...args).count;
  return { sqlite, call, setup, newOrder, otherDeviceWrites, count, beforeBatch };
}

test('a pay that races another device retries once and records one boleta and one sale', async t => {
  const { sqlite, call, setup, newOrder, otherDeviceWrites, count } = createFixture(t);
  const cookie = await setup();
  const id = await newOrder();

  otherDeviceWrites();
  const response = await call(`/api/orders/${id}/pay`, { method: 'POST', cookie, body: { paymentMethod: 'Efectivo' } });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).boletaNum, 'BI-001-00001');

  // A second tap on "Registrar cobro" must not charge again.
  assert.equal((await call(`/api/orders/${id}/pay`, { method: 'POST', cookie, body: { paymentMethod: 'Efectivo' } })).status, 409);
  assert.equal(count('SELECT count(*) AS count FROM pos_boletas'), 1);
  assert.equal(count("SELECT count(*) AS count FROM cash_movements WHERE type = 'VENTA'"), 1);
  assert.equal(sqlite.prepare("SELECT val FROM pos_counters WHERE name = 'boleta'").get().val, 1);
  assert.equal(sqlite.prepare('SELECT payment_status FROM pos_orders WHERE id = ?').get(id).payment_status, 'PAGADO');
});

test('a pay pinned to a stale revision leaves no boleta, sale or counter behind', async t => {
  const { sqlite, call, setup, newOrder, otherDeviceWrites, count } = createFixture(t);
  const cookie = await setup();
  const id = await newOrder();
  const { revision } = await (await call('/api/state', { cookie })).json();

  otherDeviceWrites();
  const response = await call(`/api/orders/${id}/pay`, {
    method: 'POST',
    cookie,
    headers: { 'If-Match': revision },
    body: { paymentMethod: 'Efectivo' },
  });
  assert.equal(response.status, 409);
  assert.equal(count('SELECT count(*) AS count FROM pos_boletas'), 0);
  assert.equal(count('SELECT count(*) AS count FROM cash_movements'), 0);
  assert.equal(sqlite.prepare("SELECT val FROM pos_counters WHERE name = 'boleta'").get()?.val ?? 0, 0);
  assert.equal(sqlite.prepare('SELECT payment_status FROM pos_orders WHERE id = ?').get(id).payment_status, 'PENDIENTE');
});

test('an approval that races another device deducts inventory once', async t => {
  const { sqlite, call, setup, newOrder, otherDeviceWrites, count } = createFixture(t);
  const cookie = await setup();
  const id = await newOrder();
  const stock = () => sqlite.prepare("SELECT stock FROM ingredients WHERE id = 'ing_carne'").get().stock;
  const before = stock();

  otherDeviceWrites();
  assert.equal((await call(`/api/orders/${id}/approve`, { method: 'POST', cookie, body: {} })).status, 200);
  assert.equal(stock(), before - 150);
  assert.equal(count("SELECT count(*) AS count FROM kardex_movements WHERE order_id = ? AND ing_name LIKE 'Carne%'", id), 1);
});

test('a delivery approval that races another device records one boleta and one sale', async t => {
  const { call, setup, otherDeviceWrites, count } = createFixture(t);
  const cookie = await setup();
  const id = crypto.randomUUID();
  assert.equal((await call('/api/orders', {
    method: 'POST',
    body: {
      id, channel: 'DELIVERY', customer: 'Cliente', phone: '999999999', address: 'Av. Prueba 123',
      payRef: 'OP-1', paymentMethod: 'Yape', items: [{ menuId: 'm2', qty: 1 }],
    },
  })).status, 201);

  otherDeviceWrites();
  assert.equal((await call(`/api/orders/${id}/approve`, { method: 'POST', cookie, body: { verifiedPayment: true } })).status, 200);
  assert.equal(count('SELECT count(*) AS count FROM pos_boletas WHERE order_id = ?', id), 1);
  assert.equal(count("SELECT count(*) AS count FROM cash_movements WHERE order_id = ?", id), 1);
});

test('two cashiers paying different orders at the same time both succeed with distinct boletas', async t => {
  const { call, setup, newOrder, count, beforeBatch } = createFixture(t);
  const cookie = await setup();
  const [first, second] = [await newOrder(), await newOrder()];
  const pay = id => call(`/api/orders/${id}/pay`, { method: 'POST', cookie, body: { paymentMethod: 'Efectivo' } });

  // The first cashier has already read boleta counter 0 when the second one commits a payment.
  let secondResponse;
  beforeBatch.push(async () => { secondResponse = await pay(second); });
  const firstResponse = await pay(first);
  const responses = [firstResponse, secondResponse];
  assert.deepEqual(responses.map(response => response.status), [200, 200]);
  const boletas = (await Promise.all(responses.map(response => response.json()))).map(body => body.boletaNum).sort();
  assert.deepEqual(boletas, ['BI-001-00001', 'BI-001-00002']);
  assert.equal(count("SELECT count(*) AS count FROM cash_movements WHERE type = 'VENTA'"), 2);
});

test('cash payment validates the amount received and only the order total enters the drawer', async t => {
  const { sqlite, call, setup, newOrder, count } = createFixture(t);
  const cookie = await setup();
  const id = await newOrder();
  const total = sqlite.prepare('SELECT total FROM pos_orders WHERE id = ?').get(id).total;
  const pay = cashReceived => call(`/api/orders/${id}/pay`, { method: 'POST', cookie, body: { paymentMethod: 'Efectivo', cashReceived } });

  for (const bad of ['abc', '-5', '10.555', '']) {
    assert.equal((await pay(bad)).status, 400, `rejects ${bad}`);
  }
  const short = await pay((total - 1).toFixed(2));
  assert.equal(short.status, 400);
  assert.match((await short.json()).error, /Faltan S\/ 1\.00/);
  assert.equal(count('SELECT count(*) AS count FROM pos_boletas'), 0);

  const ok = await pay('100');
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.equal(body.cashReceived, 100);
  assert.equal(body.cashChange, Math.round((100 - total) * 100) / 100);
  const sale = sqlite.prepare("SELECT amount, method FROM cash_movements WHERE type = 'VENTA'").get();
  assert.equal(sale.amount, total);
  assert.equal(sale.method, 'Efectivo');

  // A retry of the same charge is refused and does not add a second sale.
  assert.equal((await pay('100')).status, 409);
  assert.equal(count("SELECT count(*) AS count FROM cash_movements WHERE type = 'VENTA'"), 1);
});

test('digital payments ignore cash received and record the method', async t => {
  const { sqlite, call, setup, newOrder } = createFixture(t);
  const cookie = await setup();
  const id = await newOrder();
  const res = await call(`/api/orders/${id}/pay`, { method: 'POST', cookie, body: { paymentMethod: 'Yape', cashReceived: '1' } });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).cashChange, undefined);
  assert.equal(sqlite.prepare("SELECT method FROM cash_movements WHERE type = 'VENTA'").get().method, 'Yape');
});
