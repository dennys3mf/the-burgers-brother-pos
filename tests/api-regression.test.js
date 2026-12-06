import assert from 'node:assert/strict';
import { timingSafeEqual } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { onRequest } from '../functions/api/[[route]].js';
import { onRequest as onMiddleware } from '../functions/_middleware.js';

const migrations = new URL('../migrations/', import.meta.url);
const origin = 'https://pos.example';
const adminPassword = 'local-admin-fixture-only';
const chefPassword = 'local-chef-fixture-only';

// Workers provides this Web Crypto extension; Node exposes it through node:crypto.
crypto.subtle.timingSafeEqual ??= timingSafeEqual;

function createFixture(t) {
  // These regression cases exercise API behavior, not the store's Sunday closure rule.
  // Freeze a normal open-business day so the suite is deterministic on every weekday.
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-26T21:00:00.000Z') });
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  for (const name of readdirSync(migrations).filter(name => name.endsWith('.sql')).sort()) {
    sqlite.exec(readFileSync(new URL(name, migrations), 'utf8'));
  }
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

  async function signIn(password, role) {
    const response = await call('/api/session', { method: 'POST', body: { password, role } });
    assert.equal(response.status, 200);
    return response.headers.get('Set-Cookie').split(';')[0];
  }

  return { sqlite, call, signIn };
}

function mesaDraft() {
  return {
    id: crypto.randomUUID(),
    channel: 'MESA',
    table: 'Mesa 1',
    customer: 'Cliente prueba',
    items: [{ menuId: 'm1', qty: 1 }],
  };
}

test('an edit to an order outside the latest 50 updates its SQL projection atomically', async t => {
  const { sqlite, call, signIn } = createFixture(t);
  const cookie = await signIn(adminPassword, 'admin');
  const original = mesaDraft();
  let response = await call('/api/orders', { method: 'POST', body: original });
  assert.equal(response.status, 201);
  response = await call('/api/orders', { method: 'POST', body: original });
  assert.equal(response.status, 201);
  for (let index = 0; index < 69; index++) {
    response = await call('/api/orders', { method: 'POST', body: mesaDraft() });
    assert.equal(response.status, 201);
  }

  response = await call('/api/state', { cookie });
  const { revision, state } = await response.json();
  assert.equal(state.orders.length, 70);
  assert.equal(sqlite.prepare('SELECT count(*) AS count FROM pos_orders').get().count, 70);
  const oldOrder = state.orders.at(-1);
  assert.equal(oldOrder.id, original.id);
  oldOrder.status = 'ENTREGADO';
  oldOrder.completedAt = '2026-11-26T15:01:00.000Z';
  oldOrder.stationCompletedAt = { COCINA: oldOrder.completedAt };
  oldOrder.note = 'Nota de prueba';
  const put = () => call('/api/state', {
    method: 'PUT',
    cookie,
    headers: { 'If-Match': revision },
    body: { state },
  });

  assert.equal((await put()).status, 200);
  const readSql = sqlite.prepare('SELECT status, completed_at, note FROM pos_orders WHERE id = ?');
  const expected = { status: 'ENTREGADO', completed_at: oldOrder.completedAt, note: oldOrder.note };
  assert.deepEqual({ ...readSql.get(original.id) }, expected);

  oldOrder.status = 'EN_COCINA';
  assert.equal((await put()).status, 409);
  assert.deepEqual({ ...readSql.get(original.id) }, expected);

  response = await call('/api/kitchen', { cookie });
  const { orders } = await response.json();
  const delivered = orders.find(order => order.id === original.id);
  assert.equal(delivered.status, 'ENTREGADO');
  assert.equal(delivered.completedAt, expected.completed_at);
  assert.deepEqual(delivered.stationCompletedAt, oldOrder.stationCompletedAt);
  assert.equal(delivered.note, expected.note);
  for (const field of ['customer', 'phone', 'address']) assert.ok(!(field in delivered));
});

test('a large inventory projects only changed stocks and costs for an accepted revision', async t => {
  const { sqlite, call, signIn } = createFixture(t);
  const admin = await signIn(adminPassword, 'admin');
  const { state } = await (await call('/api/state', { cookie: admin })).json();
  state.ingredients.push(...Array.from({ length: 65 }, (_, index) => ({
    id: 'fixture-' + index,
    code: 'F-' + index,
    name: 'Prueba ' + index,
    station: 'COCINA',
    unit: 'und',
    stock: 50,
    minStock: 10,
    cost: 1.5,
  })));
  const put = revision => call('/api/state', {
    method: 'PUT',
    cookie: admin,
    headers: { 'If-Match': revision },
    body: { state },
  });
  const firstWrite = await put('none');
  assert.equal(firstWrite.status, 200);
  assert.equal(sqlite.prepare('SELECT count(*) AS count FROM ingredients').get().count, state.ingredients.length);

  sqlite.exec(`CREATE TABLE stock_update_probe (id TEXT NOT NULL);
    CREATE TRIGGER record_stock_update AFTER UPDATE ON ingredients
    BEGIN INSERT INTO stock_update_probe VALUES (NEW.id); END`);
  const ingredient = state.ingredients.at(-1);
  ingredient.stock = 43;
  ingredient.cost = 1.75;
  const { revision } = await firstWrite.json();
  assert.equal((await put(revision)).status, 200);
  const findIngredient = sqlite.prepare('SELECT stock, cost, min_stock FROM ingredients WHERE id = ?');
  assert.deepEqual({ ...findIngredient.get(ingredient.id) }, { stock: 43, cost: 1.75, min_stock: 10 });
  ingredient.stock = 39;
  assert.equal((await put(revision)).status, 409);
  assert.equal(findIngredient.get(ingredient.id).stock, 43);
  assert.deepEqual(sqlite.prepare('SELECT id FROM stock_update_probe').all().map(row => row.id), [ingredient.id]);
});

test('staff validators are scoped to their endpoint and role after authorization', async t => {
  const { call, signIn } = createFixture(t);
  const admin = await signIn(adminPassword, 'admin');
  const chefSetup = await call('/api/access/chef', {
    method: 'PUT',
    cookie: admin,
    body: { password: chefPassword },
  });
  assert.equal(chefSetup.status, 200);
  const chef = await signIn(chefPassword, 'chef');
  const withTag = tag => ({ 'If-None-Match': tag });

  let response = await call('/api/state', { cookie: admin });
  assert.equal(response.status, 200);
  const emptyTag = response.headers.get('ETag');
  response = await call('/api/state', { cookie: admin, headers: withTag(emptyTag) });
  assert.equal(response.status, 304);
  assert.equal(await response.text(), '');
  assert.equal((await call('/api/state', { headers: withTag('*') })).status, 401);
  assert.equal((await call('/api/state', { cookie: chef, headers: withTag('*') })).status, 403);

  assert.equal((await call('/api/orders', { method: 'POST', body: mesaDraft() })).status, 201);
  response = await call('/api/state', { cookie: admin, headers: withTag(emptyTag) });
  assert.equal(response.status, 200);
  const stateTag = response.headers.get('ETag');
  assert.notEqual(stateTag, emptyTag);
  const matchingList = '"unrelated", W/' + stateTag;
  response = await call('/api/state', { cookie: admin, headers: withTag(matchingList) });
  assert.equal(response.status, 304);
  assert.equal(response.headers.get('ETag'), stateTag);

  response = await call('/api/kitchen', { cookie: admin, headers: withTag(stateTag) });
  assert.equal(response.status, 200);
  const adminKitchenTag = response.headers.get('ETag');
  response = await call('/api/kitchen', { cookie: chef, headers: withTag(adminKitchenTag) });
  assert.equal(response.status, 200);
  const chefKitchenTag = response.headers.get('ETag');
  assert.notEqual(chefKitchenTag, adminKitchenTag);
  assert.equal((await call('/api/kitchen', { cookie: chef, headers: withTag(chefKitchenTag) })).status, 304);
  assert.equal((await call('/api/kitchen', { headers: withTag(chefKitchenTag) })).status, 401);
});

test('edge middleware blocks malware scanner probes and enforces security headers', async () => {
  const nextOk = async () => new Response('{"ok":true}', { status: 200 });

  for (const probePath of ['/.env', '/.git/config', '/wp-login.php', '/admin/shell.php', '/phpmyadmin/', '/webshell', '/cmd.sh']) {
    const res = await onMiddleware({
      request: new Request(origin + probePath, { method: 'GET' }),
      next: nextOk,
    });
    assert.equal(res.status, 403, `expected 403 for ${probePath}`);
    assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff');
  }

  for (const validAsset of ['/pos/shell.js', '/pos/views.js', '/pos/admin-views.js', '/pos-app/pos-app.js', '/vendor/qrcode.js', '/personal/login.js', '/brand.css']) {
    const res = await onMiddleware({
      request: new Request(origin + validAsset, { method: 'GET' }),
      next: nextOk,
    });
    assert.equal(res.status, 200, `expected legitimate asset ${validAsset} not to be blocked`);
  }

  const traversalRes = await onMiddleware({
    request: { method: 'GET', url: origin + '/%2e%2e/secret' },
    next: nextOk,
  });
  assert.equal(traversalRes.status, 403);

  const traceRes = await onMiddleware({
    request: { method: 'TRACE', url: origin + '/' },
    next: nextOk,
  });
  assert.equal(traceRes.status, 405);

  const apiRes = await onMiddleware({
    request: new Request(origin + '/api/health', { method: 'GET' }),
    next: nextOk,
  });
  assert.equal(apiRes.status, 200);
  assert.equal(apiRes.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(apiRes.headers.get('X-Frame-Options'), 'SAMEORIGIN');
  assert.equal(apiRes.headers.get('X-Robots-Tag'), 'noindex, nofollow, noarchive');
});

test('public carta delivery order note and item notes persist verbatim into POS state and kitchen after approval', async t => {
  const { call, signIn } = createFixture(t);
  const admin = await signIn(adminPassword, 'admin');

  const draft = {
    id: crypto.randomUUID(),
    channel: 'DELIVERY',
    customer: 'Gabriel (Prueba)',
    phone: '922466078',
    location: { mode: 'gps', lat: -16.451426, lng: -71.528183, reference: 'Puerta con rejas' },
    paymentMethod: '',
    note: 'Cremas aparte',
    items: [
      {
        menuId: 'm13',
        qty: 1,
        flavors: [...Array(3).fill('Crispy (Brothers)'), ...Array(3).fill('Buffalo (Vuela y Pica)')],
        note: 'Cremas: Mayonesa, Aceituna',
      },
    ],
  };

  const postRes = await call('/api/orders', { method: 'POST', body: draft });
  assert.equal(postRes.status, 201);
  const created = await postRes.json();
  assert.equal(created.order.note, 'Cremas aparte');
  assert.equal(created.order.items[0].note, 'Cremas: Mayonesa, Aceituna');

  const stateRes = await call('/api/state', { cookie: admin });
  assert.equal(stateRes.status, 200);
  const { state } = await stateRes.json();
  const saved = state.orders.find(o => o.id === draft.id);
  assert.ok(saved, 'saved delivery order should be returned in POS /api/state');
  assert.equal(saved.note, 'Cremas aparte');
  assert.equal(saved.items[0].note, 'Cremas: Mayonesa, Aceituna');

  const approveRes = await call(`/api/orders/${encodeURIComponent(draft.id)}/approve`, {
    method: 'POST',
    cookie: admin,
    body: { verifiedPayment: true, paymentMethod: 'Yape' },
  });
  assert.equal(approveRes.status, 200);

  const kitchenRes = await call('/api/kitchen', { cookie: admin });
  assert.equal(kitchenRes.status, 200);
  const kitchenData = await kitchenRes.json();
  const prepOrder = kitchenData.orders.find(o => o.id === draft.id);
  assert.ok(prepOrder);
  assert.equal(prepOrder.note, 'Cremas aparte');
  assert.equal(prepOrder.items[0].note, 'Cremas: Mayonesa, Aceituna');
});


test('a wing combo is split per wing: 12 alitas need 12 flavor picks', async t => {
  const { sqlite, call } = createFixture(t);
  const order = flavors => ({
    id: crypto.randomUUID(),
    channel: 'MESA',
    table: 'Mesa 1',
    customer: 'Sabores',
    items: [{ menuId: 'm14', qty: 1, flavors }]
  });
  const bbq = Array(6).fill('BBQ y Más');
  const crispy = Array(6).fill('Crispy (Brothers)');

  const split = await call('/api/orders', { method: 'POST', body: order([...bbq, ...crispy]) });
  assert.equal(split.status, 201);
  assert.deepEqual((await split.json()).order.items[0].flavors, [...crispy, ...bbq]);

  // The old rule (4 flavors for 12 wings) is no longer accepted.
  const oldRule = await call('/api/orders', { method: 'POST', body: order(['BBQ y Más', 'BBQ y Más', 'Crispy (Brothers)', 'Honey Mustard']) });
  assert.equal(oldRule.status, 400);
  const unknown = await call('/api/orders', { method: 'POST', body: order([...bbq, ...crispy.slice(1), 'Chocolate']) });
  assert.equal(unknown.status, 400);

  // A catalog row saved with the old rule is read per wing too.
  const row = sqlite.prepare('SELECT product_json FROM pos_catalog_products WHERE id = ?').get('m14');
  const legacy = { ...JSON.parse(row.product_json), flavorsRequired: 4, desc: '12 alitas en 4 sabores + papas nativas con salchicha ahumada.' };
  sqlite.prepare('UPDATE pos_catalog_products SET product_json = ? WHERE id = ?').run(JSON.stringify(legacy), 'm14');
  const catalog = await (await call('/api/catalog')).json();
  const m14 = catalog.products.find(product => product.id === 'm14');
  assert.equal(m14.flavorsRequired, 12);
  assert.match(m14.desc, /^12 alitas en los sabores que elijas/);
  const again = await call('/api/orders', { method: 'POST', body: order([...bbq, ...crispy]) });
  assert.equal(again.status, 201);
});
