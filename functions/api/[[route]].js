import { STATIONS, orderStations, stationReady } from '../../public/preparation.js';
import { MENU, EXTRAS, normalizeWingFlavors } from '../../public/catalog.js';
import { normalizeTakeawayLines, packedTaperCount, paymentMethodsFor, priceOrder, RAPPI_TABLE } from '../../public/order-pricing.js';
import { limaClock } from '../business-calendar.js';
import { cashChange, fromCents, parseCents, toCents } from '../../public/money.js';
import { ensureCatalogInitialized, findCatalogProduct, loadCatalogProducts } from '../catalog-store.js';
import {
  ORDER_COLUMNS,
  ORDER_DAY_NUMBER_SQL,
  buildOrderCancelStockStatements,
  buildOrderDeductions,
  cartaModeStatement,
  computeShiftStats,
  dbRowToOrder,
  dbRowToShift,
  ensureInitialized,
  ensureTodayOpenShift,
  getBusinessStatus,
  loadKitchenOrders,
  loadStateSnapshot,
  loadRequestPreflight,
  nextTbbOrderNumber,
  orderToDbValues,
  padNum,
  reconcileOpenShifts,
  repairCarriedOrders,
  revisionBumpStatement,
  roundMoney,
  stockQty,
  buildPeriodReport
} from '../pos-store.js';

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const sessionName = '__Host-pos_session';
const sessionSeconds = 8 * 60 * 60;
const encoder = new TextEncoder();
const defaultMenuById = new Map(MENU.map(product => [product.id, product]));

function json(data, status = 200, headers = {}) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

function reject(error, status, extra = {}) {
  return json({ ok: false, error, ...extra }, status);
}

async function signature(secret, value) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const digest = await crypto.subtle.sign('HMAC', key, encoder.encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

function equal(a, b) {
  const left = encoder.encode(a);
  const right = encoder.encode(b);
  return left.byteLength === right.byteLength && crypto.subtle.timingSafeEqual(left, right);
}

async function chefCredential(db) {
  return db.prepare('SELECT salt, digest FROM pos_chef_access WHERE id = 1').first();
}

async function passwordDigest(password, salt) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const digest = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations: 100000 }, key, 256);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

async function signedRole(request, secret, db, knownChefCredential) {
  if (!secret) return null;
  const cookie = (request.headers.get('Cookie') || '').split(/;\s*/).find(value => value.startsWith(sessionName + '='));
  const [role, expires, token] = (cookie?.split('=')[1] || '').split('.');
  if (!['admin', 'chef'].includes(role) || !/^\d{10}$/.test(expires) || Number(expires) <= Date.now() / 1000 || !token) return null;
  const credential = role === 'chef'
    ? (knownChefCredential !== undefined ? knownChefCredential : await chefCredential(db))
    : null;
  if (role === 'chef' && !credential) return null;
  const signed = await signature(secret, [role, expires, credential?.digest || ''].join('.'));
  return equal(token, signed) ? role : null;
}

function sessionCookie(value, maxAge) {
  return { 'Set-Cookie': `${sessionName}=${value}; Path=/; Max-Age=${maxAge}; Secure; HttpOnly; SameSite=Strict` };
}

async function input(request, limit) {
  if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') {
    throw new RangeError('Envía los datos en JSON.');
  }
  const reader = request.body?.getReader();
  if (!reader) throw new RangeError('Faltan los datos.');
  const decoder = new TextDecoder();
  let bytes = 0;
  let raw = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > limit) {
      await reader.cancel();
      throw new RangeError('La solicitud supera el tamaño permitido.');
    }
    raw += decoder.decode(value, { stream: true });
  }
  try {
    return JSON.parse(raw + decoder.decode());
  } catch {
    throw new RangeError('Los datos enviados no son válidos.');
  }
}

function clean(value, limit) {
  // Existing staff screens interpolate these strings into HTML and print tickets.
  return typeof value === 'string' ? value.trim().slice(0, limit)
    .replace(/[<>&"'\x60]/g, char => ({ '<': '‹', '>': '›', '&': '＆', '"': '”', "'": '’', '\x60': '’' })[char]) : '';
}

function validAttendanceDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function validAttendanceTime(value) {
  if (typeof value !== 'string' || !/^\d{2}:\d{2}$/.test(value)) return false;
  const [hour, minute] = value.split(':').map(Number);
  return hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59;
}

function normalizeCatalogProduct(body, existing) {
  const name = clean(body.name, 80);
  const cat = clean(body.cat, 60);
  const desc = clean(body.desc ?? existing?.desc ?? '', 320);
  const station = ['COCINA', 'BARRA'].includes(body.station) ? body.station : existing?.station;
  const price = Number(body.price);
  const flavorsRequired = Number(body.flavorsRequired ?? existing?.flavorsRequired ?? 0);
  if (!name || !cat || !station || !Number.isFinite(price) || price < 0 || price > 10000 ||
      !Number.isInteger(flavorsRequired) || flavorsRequired < 0 || flavorsRequired > 99) return null;
  return {
    ...(existing || {}),
    name,
    cat,
    station,
    price: roundMoney(price),
    desc,
    retired: typeof body.available === 'boolean' ? !body.available : Boolean(existing?.retired),
    recipe: Array.isArray(existing?.recipe) ? existing.recipe : [],
    ...(flavorsRequired > 0 ? { flavorsRequired } : {})
  };
}

function validateOrderItems(rawItems, { allowEmpty = false, menuById = defaultMenuById } = {}) {
  if (!Array.isArray(rawItems) || (!allowEmpty && !rawItems.length) || rawItems.length > 40) {
    throw new RangeError('Revisa los productos del pedido.');
  }
  return rawItems.map(item => {
    const product = menuById.get(item?.menuId);
    if (!product || !Number.isInteger(item.qty) || item.qty < 1 || item.qty > 99) {
      throw new RangeError('Uno de los productos o sus cantidades no son válidos.');
    }
    const extraIds = Array.isArray(item.extras) ? item.extras.map(ex => typeof ex === 'string' ? ex : ex?.id) : [];
    const extras = EXTRAS.filter(extra => extraIds.includes(extra.id));
    // A flavor may repeat (e.g. 2 Buffalo + 2 Crispy) as long as the total matches the combo.
    const flavors = normalizeWingFlavors(item.flavors);
    if (!flavors || flavors.length !== (product.flavorsRequired || 0) ||
        extras.length !== extraIds.length || (extras.length && product.station !== 'COCINA')) {
      throw new RangeError('Revisa los extras y sabores del pedido.');
    }
    return {
      menuId: product.id,
      name: product.name,
      station: product.station,
      qty: item.qty,
      basePrice: product.price,
      unitPrice: product.price + extras.reduce((sum, extra) => sum + extra.price, 0),
      extras,
      flavors,
      note: clean(item.note, 240),
      // Mesa orders may send some dishes to go; normalizeTakeawayLines drops the mark elsewhere.
      ...(item.takeaway === true ? { takeaway: true } : {})
    };
  });
}

function formatDeliveryAddress(draft) {
  if (draft.location && draft.location.mode === 'gps') {
    const lat = Number(draft.location.lat);
    const lng = Number(draft.location.lng);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      throw new RangeError('Comparte una ubicación GPS válida o ingresa tu dirección manualmente.');
    }
    const coords = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
    const mapUrl = `https://maps.google.com/?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
    const ref = clean(draft.location.reference ?? draft.reference ?? '', 120);
    const suffix = ` (${coords}) · ${mapUrl}`;
    const maxRef = Math.max(0, 240 - suffix.length - 6);
    return ref && maxRef > 0 ? `GPS: ${ref.slice(0, maxRef)}${suffix}` : `GPS${suffix}`;
  }
  return clean(draft.address, 240);
}

/** Marks every station of the order as done (kept times stay) for a finish without the kitchen screen. */
function finishedStations(order, iso) {
  const stations = { ...(order.stationCompletedAt || {}) };
  for (const area of orderStations(order)) stations[area] ||= iso;
  return { completedAt: order.completedAt || iso, stationsJson: JSON.stringify(stations) };
}

function orderDraft(draft, clock, menuById = defaultMenuById, { manualTapers = 0, staff = false } = {}) {
  if (!draft || typeof draft.id !== 'string' || !uuid.test(draft.id) ||
      !['MESA', 'DELIVERY', 'RECOJO'].includes(draft.channel)) {
    throw new RangeError('Revisa los datos y los productos del pedido.');
  }
  const delivery = draft.channel === 'DELIVERY';
  const recojo = draft.channel === 'RECOJO';
  // Only Admin can register a Rappi order (from the counter); the public menu never sets it.
  const rappi = staff && recojo && draft.partner === 'RAPPI';
  if (draft.channel === 'MESA' && !/^Mesa [1-6]$/.test(draft.table)) {
    throw new RangeError('Selecciona una mesa válida.');
  }
  const table = draft.channel === 'MESA' ? draft.table : (rappi ? RAPPI_TABLE : (recojo ? 'Para llevar' : '-'));
  const customer = clean(draft.customer, 100);
  if (!customer) {
    throw new RangeError('Ingresa tu nombre para realizar el pedido.');
  }
  const phone = (delivery || recojo) ? clean(draft.phone, 40) : '';
  const address = delivery ? formatDeliveryAddress(draft) : '';
  const paymentRef = delivery ? clean(draft.payRef, 80) : '';
  if (delivery && !phone) {
    throw new RangeError('Ingresa tu teléfono o WhatsApp para el delivery.');
  }
  if (delivery && !address) {
    throw new RangeError('Ingresa tu ubicación o dirección de entrega.');
  }
  const hasExplicitMethod = ['Efectivo', 'Yape', 'Plin', 'Tarjeta'].includes(draft.paymentMethod);
  const paymentMethod = delivery
    ? (hasExplicitMethod ? draft.paymentMethod : 'Por confirmar')
    : 'Por cobrar';

  const { takeaway, items } = normalizeTakeawayLines(validateOrderItems(draft.items, { menuById }), {
    channel: draft.channel,
    takeaway: draft.channel === 'MESA' && draft.takeaway === true
  });
  // Whole order packed (Delivery, Recoger, Mesa «Empacar para llevar») or only the Mesa lines marked to go.
  const automaticTapers = rappi ? 0 : packedTaperCount(items, { packAll: delivery || takeaway });
  const tapers = automaticTapers + manualTapers;
  const num = draft.id.replace(/-/g, '').slice(0, 12).toUpperCase();
  return {
    id: draft.id,
    num,
    code: delivery ? '' : `BB-${num}`,
    channel: draft.channel,
    table,
    customer,
    phone,
    address,
    paymentStatus: 'PENDIENTE',
    paymentMethod,
    paymentRef,
    status: 'POR_APROBAR',
    boletaNum: null,
    createdAt: clock.dateTimeLabel,
    approvedAt: null,
    completedAt: null,
    note: clean(draft.note, 350),
    takeaway,
    ...priceOrder(items, { tapers, channel: draft.channel, paymentMethod })
  };
}

function publicOrder(row) {
  let items = [];
  try {
    items = JSON.parse(row.items_json || '[]');
  } catch {
    items = [];
  }
  return {
    id: row.id,
    code: row.code,
    channel: row.channel,
    table: row.table_name,
    customer: row.customer,
    phone: row.phone || '',
    address: row.address || '',
    note: row.note || '',
    total: roundMoney(row.total),
    status: row.status,
    items,
    businessDate: row.business_date || null
  };
}

function revisionCasStatement(db, expected, next) {
  if (!expected) return revisionBumpStatement(db, next);
  return expected === 'none'
    ? db.prepare("INSERT INTO pos_state (id, payload, revision, updated_at) VALUES (1, '{}', ?, datetime('now')) ON CONFLICT(id) DO NOTHING").bind(next)
    : db.prepare("UPDATE pos_state SET revision = ?, updated_at = datetime('now') WHERE id = 1 AND revision = ?").bind(next, expected);
}

async function currentRevision(db) {
  const row = await db.prepare('SELECT revision, updated_at FROM pos_state WHERE id = 1').first();
  return { revision: row?.revision || null, updatedAt: row?.updated_at || null };
}

async function createOrder(db, draft, now = new Date(), menuById = defaultMenuById, options = {}) {
  const clock = limaClock(now);
  // menuById may be a promise (the caller starts loading the catalog without waiting): the
  // three reads run together, one round trip to D1 instead of three.
  const [businessStatus, resolvedMenu, todayShift] = await Promise.all([
    getBusinessStatus(db, now),
    menuById,
    db.prepare('SELECT * FROM cash_shifts WHERE business_date = ?').bind(clock.businessDate).first()
  ]);
  if (!businessStatus.open) {
    return reject(businessStatus.message, 403, { closed: true, businessStatus });
  }
  // Counter orders typed by Admin are allowed after hours; public channels follow the schedule.
  if (!options.staff && !businessStatus.acceptingOrders) {
    return reject(businessStatus.orderingMessage, 403, { closed: true, businessStatus });
  }
  const order = orderDraft(draft, clock, resolvedMenu, options);
  const publicCols = 'id, code, channel, table_name, customer, phone, address, note, total, status, items_json, business_date';
  const existing = await db.prepare(`SELECT ${publicCols} FROM pos_orders WHERE id = ?`).bind(order.id).first();
  if (existing) {
    return json({ ok: true, order: publicOrder(existing) }, 201);
  }
  const shift = todayShift || await ensureTodayOpenShift(db, clock.businessDate, clock.iso);

  for (let attempt = 0; attempt < 5; attempt++) {
    if (order.channel === 'DELIVERY') {
      const tbb = await nextTbbOrderNumber(db);
      order.num = tbb.num;
      order.code = tbb.code;
    }
    const nextRevision = crypto.randomUUID();
    try {
      await db.batch([
        db.prepare(
          `INSERT INTO pos_orders (${ORDER_COLUMNS})
           VALUES (${'?,'.repeat(26)}(SELECT COALESCE(MAX(sort_order), 0) + 1 FROM pos_orders))
           ON CONFLICT(id) DO NOTHING`
        ).bind(...orderToDbValues(order, {
          businessDate: clock.businessDate,
          shiftId: shift.id,
          createdIso: clock.iso,
          sortOrder: 0
        }).slice(0, 26)),
        revisionBumpStatement(db, nextRevision)
      ]);
      break;
    } catch (error) {
      if (order.channel === 'DELIVERY' && /UNIQUE constraint failed: pos_orders\.code/i.test(error?.message || '') && attempt < 4) {
        continue;
      }
      throw error;
    }
  }

  const row = await db.prepare(`SELECT ${publicCols} FROM pos_orders WHERE id = ?`).bind(order.id).first();
  return json({ ok: true, order: publicOrder(row) }, 201);
}

async function saveState(db, body, expected, now = new Date()) {
  const state = body?.state;
  if (!state || !Array.isArray(state.orders) || !Array.isArray(state.ingredients) ||
      !state.counters || !state.caja || !Array.isArray(state.boletas) || !Array.isArray(state.kardex)) {
    return reject('Estado inválido.', 400);
  }
  if (!expected) return reject('Falta la versión del estado.', 428);

  const clock = limaClock(now);
  const next = crypto.randomUUID();
  const payload = JSON.stringify(state);
  const casStmt = expected === 'none'
    ? db.prepare("INSERT INTO pos_state (id, payload, revision, updated_at) VALUES (1, '{}', ?, datetime('now')) ON CONFLICT(id) DO NOTHING").bind(next)
    : db.prepare("UPDATE pos_state SET revision = ?, updated_at = datetime('now') WHERE id = 1 AND revision = ?").bind(next, expected);

  const guardSql = '(SELECT 1 FROM pos_state WHERE id = 1 AND revision = ?)';
  const statements = [
    casStmt,
    db.prepare(`INSERT INTO pos_orders (${ORDER_COLUMNS})
      SELECT json_extract(value, '$.id'), json_extract(value, '$.code'), json_extract(value, '$.channel'),
        COALESCE(NULLIF(json_extract(value, '$.table'), ''), '-'),
        COALESCE(json_extract(value, '$.customer'), ''),
        COALESCE(json_extract(value, '$.phone'), ''), COALESCE(json_extract(value, '$.address'), ''),
        COALESCE(NULLIF(json_extract(value, '$.paymentStatus'), ''), 'PENDIENTE'),
        COALESCE(json_extract(value, '$.paymentMethod'), ''), COALESCE(json_extract(value, '$.paymentRef'), ''),
        json_extract(value, '$.status'), NULLIF(json_extract(value, '$.boletaNum'), ''),
        COALESCE(CAST(json_extract(value, '$.total') AS REAL), 0),
        COALESCE(json_extract(value, '$.items'), '[]'), COALESCE(json_extract(value, '$.note'), ''),
        COALESCE(json_extract(value, '$.createdAt'), ''), NULLIF(json_extract(value, '$.approvedAt'), ''),
        NULLIF(json_extract(value, '$.completedAt'), ''),
        COALESCE(NULLIF(json_extract(value, '$.businessDate'), ''), ?),
        json_extract(value, '$.shiftId'),
        CASE WHEN json_extract(value, '$.takeaway') THEN 1 ELSE 0 END,
        NULLIF(json_extract(value, '$.preparationStartedAt'), ''),
        json_extract(value, '$.stationCompletedAt'),
        COALESCE(CAST(json_extract(value, '$.fee') AS REAL), 0),
        COALESCE(NULLIF(json_extract(value, '$.num'), ''), substr(json_extract(value, '$.code'), 4)),
        ?,
        0
      FROM json_each(?, '$.orders')
      WHERE EXISTS ${guardSql}
      ON CONFLICT(id) DO UPDATE SET status = excluded.status, payment_status = excluded.payment_status,
        payment_method = excluded.payment_method, boleta_num = excluded.boleta_num, total = excluded.total,
        items_json = excluded.items_json, note = excluded.note, approved_at = excluded.approved_at,
        completed_at = excluded.completed_at, takeaway = excluded.takeaway,
        preparation_started_at = excluded.preparation_started_at,
        station_completed_json = excluded.station_completed_json, fee = excluded.fee
      WHERE pos_orders.status IS NOT excluded.status OR pos_orders.payment_status IS NOT excluded.payment_status
        OR pos_orders.payment_method IS NOT excluded.payment_method OR pos_orders.boleta_num IS NOT excluded.boleta_num
        OR pos_orders.total IS NOT excluded.total OR pos_orders.items_json IS NOT excluded.items_json
        OR pos_orders.note IS NOT excluded.note OR pos_orders.approved_at IS NOT excluded.approved_at
        OR pos_orders.completed_at IS NOT excluded.completed_at
        OR pos_orders.station_completed_json IS NOT excluded.station_completed_json`).bind(clock.businessDate, clock.iso, payload, next),
    db.prepare(`INSERT INTO ingredients (id, code, name, station, unit, stock, min_stock, cost)
      SELECT json_extract(value, '$.id'), json_extract(value, '$.code'), json_extract(value, '$.name'),
        json_extract(value, '$.station'), json_extract(value, '$.unit'),
        COALESCE(CAST(json_extract(value, '$.stock') AS REAL), 0),
        COALESCE(CAST(json_extract(value, '$.minStock') AS REAL), 0),
        COALESCE(CAST(json_extract(value, '$.cost') AS REAL), 0)
      FROM json_each(?, '$.ingredients')
      WHERE EXISTS ${guardSql}
      ON CONFLICT(id) DO UPDATE SET stock = excluded.stock, cost = excluded.cost
      WHERE ingredients.stock IS NOT excluded.stock OR ingredients.cost IS NOT excluded.cost`).bind(payload, next)
  ];

  const [result] = await db.batch(statements);
  if (!result.meta.changes) return reject('El estado cambió. Actualiza el panel antes de reintentar.', 409);
  return json({ ok: true, revision: next });
}

async function readStaffETag(db, request, scope, extraKey = '', knownRevision = null) {
  const validator = request.headers.get('If-None-Match')?.trim() || '';
  const prefix = '"' + scope + '-';
  const known = (validator.match(/"[^"]*"/g) || []).filter(tag => tag.startsWith(prefix))
    .map(tag => tag.slice(prefix.length, -1));
  const { revision: rawRev, updatedAt } = knownRevision || await currentRevision(db);
  const revision = rawRev || 'empty';
  const tagValue = extraKey && rawRev ? `${revision}-${extraKey}` : revision;
  const headers = { ETag: `${prefix}${tagValue}"`, 'Cache-Control': 'private, no-store' };
  const notModified = validator === '*' || known.includes(tagValue);
  return { rawRev, updatedAt, headers, notModified };
}

async function getNextBoletaNum(db) {
  const row = await db.prepare("SELECT val FROM pos_counters WHERE name = 'boleta'").first();
  const nextVal = (Number(row?.val) || 0) + 1;
  return { nextVal, boletaNum: `BI-001-${padNum(nextVal, 5)}` };
}

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const { pathname: path } = url;
  const { method } = request;
  if (!['GET', 'HEAD'].includes(method) && request.headers.get('Origin') !== url.origin) {
    return reject('Origen no autorizado.', 403);
  }

  try {
    const db = env.DB;
    if (!db) return reject('La base de datos no está disponible.', 503);

    if (path === '/api/health' && method === 'GET') {
      await db.prepare('SELECT revision FROM pos_state LIMIT 1').first();
      return json({ ok: true, service: 'the-burgers-brother-d1' });
    }

    if (path === '/api/session' && method === 'POST') {
      if (!env.STAFF_PASSWORD) return reject('El acceso del personal aún no está configurado.', 503);
      const { password, role = 'admin' } = await input(request, 1024) || {};
      if (typeof password !== 'string' || !['admin', 'chef'].includes(role)) return reject('Acceso inválido.', 400);
      const credential = role === 'chef' ? await chefCredential(db) : null;
      if (role === 'chef' && !credential) return reject('Nicol aún debe configurar la clave de cocina.', 403);
      const valid = credential ? equal(await passwordDigest(password, credential.salt), credential.digest) : equal(password, env.STAFF_PASSWORD);
      if (!valid) return reject('Clave incorrecta.', 401);
      const expires = String(Math.floor(Date.now() / 1000) + sessionSeconds);
      const token = await signature(env.STAFF_PASSWORD, [role, expires, credential?.digest || ''].join('.'));
      return json({ ok: true, role }, 200, sessionCookie(`${role}.${expires}.${token}`, sessionSeconds));
    }

    if (path === '/api/session' && method === 'DELETE') return json({ ok: true }, 200, sessionCookie('', 0));

    const now = new Date();
    const clock = limaClock(now);
    // One read decides which upkeep this request needs (see loadRequestPreflight).
    const preflight = await loadRequestPreflight(db, clock.businessDate);
    let upkeepRan = false;
    if (!preflight.migrated) {
      await ensureInitialized(db, now);
      upkeepRan = true;
    }
    await ensureCatalogInitialized(db);
    if (preflight.needsReconcile) {
      await reconcileOpenShifts(db, now);
      upkeepRan = true;
    }
    if (!preflight.carryRepaired) {
      await repairCarriedOrders(db);
      upkeepRan = true;
    }
    // The revision read above is still current only if no upkeep wrote in between.
    const knownRevision = upkeepRan ? null : { revision: preflight.revision, updatedAt: preflight.updatedAt };

    if (path === '/api/catalog' && method === 'GET' && !url.searchParams.has('all')) {
      const products = await loadCatalogProducts(db, { includeRetired: false });
      return json({ ok: true, products });
    }

    if (path === '/api/status' && method === 'GET') {
      const businessStatus = await getBusinessStatus(db, now);
      return json({ ok: true, businessStatus, serverTimeIso: clock.iso });
    }

    if (path === '/api/orders' && method === 'POST') {
      const draft = await input(request, 24000);
      const menuById = loadCatalogProducts(db, { includeRetired: false })
        .then(products => new Map(products.map(product => [product.id, product])));
      return await createOrder(db, draft, now, menuById);
    }

    const trackedId = path.startsWith('/api/orders/') && !path.slice('/api/orders/'.length).includes('/')
      ? path.slice('/api/orders/'.length)
      : '';
    if (method === 'GET' && uuid.test(trackedId)) {
      const row = await db.prepare('SELECT status, total, business_date FROM pos_orders WHERE id = ?').bind(trackedId).first();
      return row ? json({ ok: true, status: row.status, total: roundMoney(row.total), businessDate: row.business_date || null }) : reject('Pedido no encontrado.', 404);
    }

    const role = await signedRole(request, env.STAFF_PASSWORD, db, upkeepRan ? undefined : preflight.chefCredential);
    if (!role) return reject('Inicia sesión para continuar.', 401);

    if (path === '/api/kitchen' && method === 'GET') {
      const { rawRev, headers, notModified } = await readStaffETag(db, request, 'kitchen-v1-' + role, clock.businessDate, knownRevision);
      if (notModified) return new Response(null, { status: 304, headers });
      const orders = await loadKitchenOrders(db, now);
      return json({ ok: true, role, revision: rawRev, serverTimeIso: clock.iso, businessDate: clock.businessDate, orders }, 200, headers);
    }

    if (path === '/api/kitchen/complete' && method === 'POST') {
      const { id, station } = await input(request, 1024) || {};
      if (typeof id !== 'string' || !STATIONS.includes(station)) return reject('Selecciona una estación válida.', 400);
      for (let attempt = 0; attempt < 3; attempt++) {
        const [{ revision }, row] = await Promise.all([
          currentRevision(db),
          db.prepare(`SELECT *, ${ORDER_DAY_NUMBER_SQL} FROM pos_orders WHERE id = ?`).bind(id).first()
        ]);
        if (!row) return reject('Pedido no encontrado.', 404);
        const order = dbRowToOrder(row);
        if (!orderStations(order).includes(station)) return reject('El pedido no corresponde a esta estación.', 404);
        if (['EN_COCINA', 'LISTO_CHEF'].includes(order.status) && stationReady(order, station)) {
          return json({ ok: true, ready: order.status === 'LISTO_CHEF' });
        }
        if (order.status !== 'EN_COCINA') return reject('El pedido ya no está en preparación.', 409);

        const completedAt = now.toISOString();
        const nextStations = { ...(order.stationCompletedAt || {}), [station]: completedAt };
        const ready = orderStations(order).every(area => Boolean(nextStations[area]));
        const nextRev = crypto.randomUUID();
        const [casResult, orderResult] = await db.batch([
          revisionCasStatement(db, revision, nextRev),
          db.prepare(
            `UPDATE pos_orders
             SET station_completed_json = ?,
                 status = ?,
                 completed_at = ?
             WHERE id = ? AND status = 'EN_COCINA'
               AND EXISTS (SELECT 1 FROM pos_state WHERE id = 1 AND revision = ?)`
          ).bind(
            JSON.stringify(nextStations),
            ready ? 'LISTO_CHEF' : 'EN_COCINA',
            ready ? completedAt : order.completedAt,
            order.id,
            nextRev
          )
        ]);
        if (casResult.meta.changes && orderResult.meta.changes) {
          return json({ ok: true, ready, revision: nextRev });
        }
      }
      return reject('El pedido cambió. Vuelve a intentarlo.', 409);
    }

    if (role !== 'admin') return reject('Solo Admin puede acceder a esta sección.', 403);

    if (path === '/api/admin/orders' && method === 'POST') {
      const draft = await input(request, 24000) || {};
      const manualTapers = draft.manualTapers ?? 0;
      if (typeof manualTapers !== 'number' || !Number.isInteger(manualTapers) || manualTapers < 0 || manualTapers > 99) {
        return reject('La cantidad de táperes adicionales debe ser un número entero entre 0 y 99.', 400);
      }
      const menuById = loadCatalogProducts(db, { includeRetired: false })
        .then(products => new Map(products.map(product => [product.id, product])));
      return await createOrder(db, draft, now, menuById, { manualTapers, staff: true });
    }

    if (path === '/api/settings' && method === 'PUT') {
      // Shared by every device: with kitchenScreen off, Pedidos closes orders itself (no Cocina step).
      const body = await input(request, 512) || {};
      if (typeof body.kitchenScreen !== 'boolean') return reject('Ajuste inválido.', 400);
      const nextRev = crypto.randomUUID();
      await db.batch([
        db.prepare('INSERT OR REPLACE INTO pos_counters (name, val) VALUES (?, ?)').bind('sin_cocina', body.kitchenScreen ? 0 : 1),
        revisionBumpStatement(db, nextRev)
      ]);
      return json({ ok: true, revision: nextRev, settings: { kitchenScreen: body.kitchenScreen } });
    }

    if (path === '/api/employees' && method === 'GET') {
      const { results } = await db.prepare(
        'SELECT id, name, created_iso, updated_iso FROM staff_employees ORDER BY name COLLATE NOCASE ASC'
      ).all();
      return json({ ok: true, employees: results.map(row => ({
        id: row.id,
        name: row.name,
        createdAt: row.created_iso,
        updatedAt: row.updated_iso
      })) });
    }

    if (path === '/api/employees' && method === 'POST') {
      const body = await input(request, 1024) || {};
      const name = clean(body.name, 80);
      if (name.length < 2) return reject('Ingresa un nombre de empleado de al menos 2 caracteres.', 400);
      const existing = await db.prepare('SELECT id FROM staff_employees WHERE name = ? COLLATE NOCASE').bind(name).first();
      if (existing) return reject('Ya existe un empleado con ese nombre.', 409);
      const id = crypto.randomUUID();
      await db.prepare('INSERT INTO staff_employees (id, name, created_iso, updated_iso) VALUES (?, ?, ?, ?)')
        .bind(id, name, clock.iso, clock.iso).run();
      return json({ ok: true, employee: { id, name, createdAt: clock.iso, updatedAt: clock.iso } }, 201);
    }

    const employeeId = path.startsWith('/api/employees/') ? decodeURIComponent(path.slice('/api/employees/'.length)) : '';
    if (employeeId && method === 'PUT') {
      if (!uuid.test(employeeId)) return reject('Empleado no encontrado.', 404);
      const existing = await db.prepare('SELECT id FROM staff_employees WHERE id = ?').bind(employeeId).first();
      if (!existing) return reject('Empleado no encontrado.', 404);
      const body = await input(request, 1024) || {};
      const name = clean(body.name, 80);
      if (name.length < 2) return reject('Ingresa un nombre de empleado de al menos 2 caracteres.', 400);
      const duplicate = await db.prepare('SELECT id FROM staff_employees WHERE name = ? COLLATE NOCASE AND id <> ?')
        .bind(name, employeeId).first();
      if (duplicate) return reject('Ya existe otro empleado con ese nombre.', 409);
      await db.batch([
        db.prepare("UPDATE staff_employees SET name = ?, updated_iso = ? WHERE id = ?")
          .bind(name, clock.iso, employeeId),
        db.prepare('UPDATE staff_attendance SET employee_name = ? WHERE employee_id = ?')
          .bind(name, employeeId)
      ]);
      return json({ ok: true, employee: { id: employeeId, name, updatedAt: clock.iso } });
    }

    if (path === '/api/attendance' && method === 'GET') {
      const date = url.searchParams.get('date');
      if (!validAttendanceDate(date)) return reject('Selecciona una fecha válida para consultar los ingresos.', 400);
      const { results } = await db.prepare(
        'SELECT id, employee_id, employee_name, business_date, clock_in, clock_out, note, created_iso FROM staff_attendance WHERE business_date = ? ORDER BY clock_in ASC, created_iso ASC'
      ).bind(date).all();
      return json({ ok: true, date, records: results.map(row => ({
        id: row.id,
        employeeId: row.employee_id,
        employeeName: row.employee_name,
        date: row.business_date,
        clockIn: row.clock_in,
        clockOut: row.clock_out,
        note: row.note,
        createdAt: row.created_iso
      })) });
    }

    if (path === '/api/attendance' && method === 'POST') {
      const body = await input(request, 2048) || {};
      const note = clean(body.note, 160);
      const clockOut = body.clockOut === '' || body.clockOut == null ? null : body.clockOut;
      if (!validAttendanceDate(body.date) || !validAttendanceTime(body.clockIn) ||
          (clockOut !== null && !validAttendanceTime(clockOut))) {
        return reject('Ingresa una fecha y horas de ingreso/salida válidas.', 400);
      }
      let employeeId = typeof body.employeeId === 'string' && uuid.test(body.employeeId) ? body.employeeId : '';
      let employee = employeeId
        ? await db.prepare('SELECT id, name FROM staff_employees WHERE id = ?').bind(employeeId).first()
        : null;
      // Accept requests from an older cached POS while its static files refresh.
      if (!employeeId && typeof body.employeeName === 'string') {
        const legacyName = clean(body.employeeName, 80);
        if (legacyName.length >= 2) {
          employee = await db.prepare('SELECT id, name FROM staff_employees WHERE name = ? COLLATE NOCASE').bind(legacyName).first();
          if (!employee) {
            employeeId = crypto.randomUUID();
            await db.prepare('INSERT INTO staff_employees (id, name, created_iso, updated_iso) VALUES (?, ?, ?, ?)')
              .bind(employeeId, legacyName, clock.iso, clock.iso).run();
            employee = { id: employeeId, name: legacyName };
          }
        }
      }
      if (!employee) return reject('Selecciona un empleado registrado.', 400);
      const id = crypto.randomUUID();
      const createdAt = clock.iso;
      await db.prepare(
        'INSERT INTO staff_attendance (id, employee_id, business_date, employee_name, clock_in, clock_out, note, created_iso) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      ).bind(id, employee.id, body.date, employee.name, body.clockIn, clockOut, note, createdAt).run();
      return json({ ok: true, record: { id, employeeId: employee.id, date: body.date, employeeName: employee.name, clockIn: body.clockIn, clockOut, note, createdAt } }, 201);
    }

    const attendanceId = path.startsWith('/api/attendance/') ? decodeURIComponent(path.slice('/api/attendance/'.length)) : '';
    if (attendanceId && method === 'PUT') {
      if (!uuid.test(attendanceId)) return reject('Registro de asistencia no encontrado.', 404);
      const exists = await db.prepare('SELECT id FROM staff_attendance WHERE id = ?').bind(attendanceId).first();
      if (!exists) return reject('Registro de asistencia no encontrado.', 404);
      const body = await input(request, 2048) || {};
      const employeeId = typeof body.employeeId === 'string' && uuid.test(body.employeeId) ? body.employeeId : '';
      const employee = employeeId
        ? await db.prepare('SELECT id, name FROM staff_employees WHERE id = ?').bind(employeeId).first()
        : null;
      const note = clean(body.note, 160);
      const clockOut = body.clockOut === '' || body.clockOut == null ? null : body.clockOut;
      if (!employee || !validAttendanceDate(body.date) || !validAttendanceTime(body.clockIn) ||
          (clockOut !== null && !validAttendanceTime(clockOut))) {
        return reject('Revisa empleado, fecha y horas de ingreso/salida.', 400);
      }
      await db.prepare(
        'UPDATE staff_attendance SET employee_id = ?, business_date = ?, employee_name = ?, clock_in = ?, clock_out = ?, note = ? WHERE id = ?'
      ).bind(employee.id, body.date, employee.name, body.clockIn, clockOut, note, attendanceId).run();
      return json({ ok: true, record: { id: attendanceId, employeeId: employee.id, employeeName: employee.name, date: body.date, clockIn: body.clockIn, clockOut, note } });
    }

    if (path === '/api/catalog' && method === 'GET') {
      return json({ ok: true, products: await loadCatalogProducts(db) });
    }

    if (path === '/api/catalog' && method === 'POST') {
      const body = await input(request, 4096) || {};
      const product = normalizeCatalogProduct(body, null);
      if (!product) return reject('Revisa el nombre, categoría, estación y precio del producto.', 400);
      const count = await db.prepare('SELECT COUNT(*) AS count FROM pos_catalog_products').first();
      if (Number(count?.count) >= 200) return reject('La carta alcanzó el máximo de 200 productos.', 409);
      const id = 'p_' + crypto.randomUUID().replaceAll('-', '').slice(0, 12);
      product.id = id;
      const nextRev = crypto.randomUUID();
      await db.batch([
        db.prepare('INSERT INTO pos_catalog_products (id, product_json) VALUES (?, ?)').bind(id, JSON.stringify(product)),
        revisionBumpStatement(db, nextRev)
      ]);
      return json({ ok: true, product, revision: nextRev }, 201);
    }

    const catalogId = path.startsWith('/api/catalog/') ? decodeURIComponent(path.slice('/api/catalog/'.length)) : '';
    if (catalogId && method === 'PUT') {
      const existing = await findCatalogProduct(db, catalogId);
      if (!existing) return reject('Producto no encontrado.', 404);
      const body = await input(request, 4096) || {};
      const product = normalizeCatalogProduct(body, existing);
      if (!product) return reject('Revisa el nombre, categoría, estación y precio del producto.', 400);
      const nextRev = crypto.randomUUID();
      await db.batch([
        db.prepare("UPDATE pos_catalog_products SET product_json = ?, updated_at = datetime('now') WHERE id = ?")
          .bind(JSON.stringify(product), catalogId),
        revisionBumpStatement(db, nextRev)
      ]);
      return json({ ok: true, product, revision: nextRev });
    }

    if (path === '/api/access/chef' && method === 'PUT') {
      const { password } = await input(request, 1024) || {};
      if (typeof password !== 'string' || password.length < 8 || password.length > 100 ||
          equal(password, env.STAFF_PASSWORD)) return reject('Usa una clave distinta a la de Admin, de 8 a 100 caracteres.', 400);
      const salt = crypto.randomUUID();
      const digest = await passwordDigest(password, salt);
      await db.prepare('INSERT INTO pos_chef_access (id, salt, digest) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET salt = excluded.salt, digest = excluded.digest')
        .bind(salt, digest).run();
      return json({ ok: true });
    }

    if (path === '/api/state' && method === 'GET') {
      const { rawRev, updatedAt, headers, notModified } = await readStaffETag(db, request, 'state-v1-' + role, clock.businessDate, knownRevision);
      if (notModified) return new Response(null, { status: 304, headers });
      const snapshot = await loadStateSnapshot(db, now);
      return json({
        ok: true,
        role,
        revision: rawRev,
        updatedAt,
        serverTimeIso: clock.iso,
        businessStatus: snapshot.businessStatus,
        activeShift: snapshot.activeShift,
        lastClosedShift: snapshot.lastClosedShift,
        state: snapshot.state
      }, 200, headers);
    }

    if (path === '/api/state' && method === 'PUT') {
      return await saveState(db, await input(request, 1_500_000), request.headers.get('If-Match'), now);
    }

    if (path === '/api/orders' && method === 'GET') {
      const requestedDate = url.searchParams.get('date');
      const targetDate = /^\d{4}-\d{2}-\d{2}$/.test(requestedDate || '') ? requestedDate : clock.businessDate;
      const { results } = await db.prepare(`SELECT *, ${ORDER_DAY_NUMBER_SQL} FROM pos_orders WHERE business_date = ? ORDER BY sort_order DESC, rowid DESC LIMIT 500`)
        .bind(targetDate).all();
      return json({ ok: true, businessDate: targetDate, orders: results.map(dbRowToOrder) });
    }

    // ---- SHIFT LIFECYCLE & BUSINESS DAY STATUS ----
    if (path === '/api/shifts/open' && method === 'POST') {
      const body = await input(request, 1024) || {};
      const openingAmount = roundMoney(body.openingAmount);
      if (!Number.isFinite(openingAmount) || openingAmount < 0 || openingAmount > 100000) {
        return reject('Ingresa un fondo inicial válido.', 400);
      }
      const businessStatus = await getBusinessStatus(db, now);
      // Opening the caja by hand also opens a closed day (Sunday or paused) so orders can be taken.
      const reopenDay = businessStatus.open ? [] : [db.prepare(
        `INSERT INTO pos_closed_days (business_date, closed, reason, updated_at)
         VALUES (?, 0, '', ?)
         ON CONFLICT(business_date) DO UPDATE SET closed = 0, reason = '', updated_at = excluded.updated_at`
      ).bind(clock.businessDate, clock.iso)];
      const existing = await db.prepare('SELECT * FROM cash_shifts WHERE business_date = ?').bind(clock.businessDate).first();
      if (existing && existing.status !== 'OPEN') {
        return reject('La jornada de hoy ya fue cerrada.', 409);
      }
      const shiftId = existing?.id || `shift_${clock.businessDate}`;
      const nextRev = crypto.randomUUID();
      await db.batch([
        db.prepare(
          `INSERT INTO cash_shifts (id, business_date, status, opening_amount, opened_at, notes)
           VALUES (?, ?, 'OPEN', ?, ?, '')
           ON CONFLICT(business_date) DO UPDATE SET
             opening_amount = excluded.opening_amount
           WHERE cash_shifts.status = 'OPEN'`
        ).bind(shiftId, clock.businessDate, openingAmount, clock.iso),
        ...reopenDay,
        revisionBumpStatement(db, nextRev)
      ]);
      const updated = await db.prepare('SELECT * FROM cash_shifts WHERE id = ?').bind(shiftId).first();
      const liveStats = await computeShiftStats(db, updated);
      return json({ ok: true, revision: nextRev, shift: { ...dbRowToShift(updated), ...liveStats } });
    }

    if (path === '/api/shifts/close' && method === 'POST') {
      const body = await input(request, 2048) || {};
      const shift = await db.prepare('SELECT * FROM cash_shifts WHERE business_date = ?').bind(clock.businessDate).first();
      if (!shift) return reject('Aún no se abrió ninguna jornada hoy.', 409);
      if (shift.status !== 'OPEN') return reject('La jornada de hoy ya está cerrada.', 409);

      const countedCash = body.countedCash === '' || body.countedCash == null ? null : roundMoney(body.countedCash);
      if (countedCash !== null && (!Number.isFinite(countedCash) || countedCash < 0 || countedCash > 1000000)) {
        return reject('Ingresa un arqueo en efectivo válido.', 400);
      }
      const notes = clean(body.notes || '', 250);
      const stats = await computeShiftStats(db, shift);
      const nextRev = crypto.randomUUID();
      await db.batch([
        db.prepare(
          `UPDATE cash_shifts
           SET status = 'CLOSED',
               closed_at = ?,
               close_reason = 'Cierre manual de jornada',
               cash_sales = ?,
               digital_sales = ?,
               expenses_total = ?,
               expected_cash = ?,
               counted_cash = ?,
               orders_count = ?,
               boletas_count = ?,
               notes = ?
           WHERE id = ? AND status = 'OPEN'`
        ).bind(
          clock.iso,
          stats.cashSales,
          stats.digitalSales,
          stats.expensesTotal,
          stats.expectedCash,
          countedCash,
          stats.ordersCount,
          stats.boletasCount,
          notes,
          shift.id
        ),
        revisionBumpStatement(db, nextRev)
      ]);
      const closed = await db.prepare('SELECT * FROM cash_shifts WHERE id = ?').bind(shift.id).first();
      return json({ ok: true, revision: nextRev, shift: dbRowToShift(closed) });
    }

    if (path === '/api/shifts/reopen' && method === 'POST') {
      const businessStatus = await getBusinessStatus(db, now);
      // Opening the caja by hand also opens a closed day (Sunday or paused) so orders can be taken.
      const reopenDay = businessStatus.open ? [] : [db.prepare(
        `INSERT INTO pos_closed_days (business_date, closed, reason, updated_at)
         VALUES (?, 0, '', ?)
         ON CONFLICT(business_date) DO UPDATE SET closed = 0, reason = '', updated_at = excluded.updated_at`
      ).bind(clock.businessDate, clock.iso)];
      const shift = await db.prepare('SELECT * FROM cash_shifts WHERE business_date = ?')
        .bind(clock.businessDate).first();
      if (!shift || !['CLOSED', 'AUTO_CLOSED'].includes(shift.status)) {
        return reject('No hay una caja cerrada hoy para reabrir.', 409);
      }

      const nextRev = crypto.randomUUID();
      const [archiveResult, reopenResult] = await db.batch([
        db.prepare(
          `INSERT INTO cash_shift_reopen_history
            (id, shift_id, business_date, prior_status, opening_amount, opened_at, closed_at, close_reason,
             cash_sales, digital_sales, expenses_total, expected_cash, counted_cash, orders_count, boletas_count, notes, reopened_at)
           SELECT ?, id, business_date, status, opening_amount, opened_at, closed_at, close_reason,
                  cash_sales, digital_sales, expenses_total, expected_cash, counted_cash, orders_count, boletas_count, notes, ?
           FROM cash_shifts
           WHERE id = ? AND status IN ('CLOSED', 'AUTO_CLOSED') AND closed_at IS NOT NULL`
        ).bind(crypto.randomUUID(), clock.iso, shift.id),
        db.prepare(
          `UPDATE cash_shifts
           SET status = 'OPEN',
               opened_at = ?,
               closed_at = NULL,
               close_reason = '',
               cash_sales = 0,
               digital_sales = 0,
               expenses_total = 0,
               expected_cash = opening_amount,
               counted_cash = NULL,
               orders_count = 0,
               boletas_count = 0,
               notes = ''
           WHERE id = ? AND status IN ('CLOSED', 'AUTO_CLOSED') AND closed_at IS NOT NULL`
        ).bind(clock.iso, shift.id),
        ...reopenDay,
        revisionBumpStatement(db, nextRev)
      ]);
      if (!archiveResult.meta.changes || !reopenResult.meta.changes) {
        return reject('La caja cambió en otro equipo. Actualiza antes de reabrirla.', 409);
      }
      const reopened = await db.prepare('SELECT * FROM cash_shifts WHERE id = ?').bind(shift.id).first();
      return json({ ok: true, revision: nextRev, shift: { ...dbRowToShift(reopened), ...(await computeShiftStats(db, reopened)) } });
    }

    // Manual carta switch for today: 'open' takes public orders now (any hour, also Sunday),
    // 'closed' stops them, 'auto' goes back to the schedule. It does not touch the caja.
    if (path === '/api/business/carta' && method === 'POST') {
      const body = await input(request, 512) || {};
      const mode = ['open', 'closed', 'auto'].includes(body.mode) ? body.mode : null;
      if (!mode) return reject('Modo de carta no válido.', 400);
      const nextRev = crypto.randomUUID();
      await db.batch([
        cartaModeStatement(db, clock.businessDate, mode),
        revisionBumpStatement(db, nextRev)
      ]);
      const businessStatus = await getBusinessStatus(db, now);
      return json({ ok: true, revision: nextRev, businessStatus });
    }

    if (path === '/api/business/day-status' && method === 'POST') {
      const body = await input(request, 1024) || {};
      const targetDate = /^\d{4}-\d{2}-\d{2}$/.test(body.businessDate || '') ? body.businessDate : clock.businessDate;
      const closed = body.closed === true ? 1 : 0;
      const reason = clean(body.reason || '', 160);
      if (closed) {
        const openShift = await db.prepare("SELECT id FROM cash_shifts WHERE business_date = ? AND status = 'OPEN'").bind(targetDate).first();
        if (openShift) {
          return reject('Cierra primero la jornada abierta de hoy antes de marcar el día como cerrado.', 409);
        }
      }
      const nextRev = crypto.randomUUID();
      await db.batch([
        db.prepare(
          `INSERT INTO pos_closed_days (business_date, closed, reason, updated_at)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(business_date) DO UPDATE SET
             closed = excluded.closed, reason = excluded.reason, updated_at = excluded.updated_at`
        ).bind(targetDate, closed, reason, clock.iso),
        revisionBumpStatement(db, nextRev)
      ]);
      const businessStatus = await getBusinessStatus(db, now);
      return json({ ok: true, revision: nextRev, businessStatus });
    }

    // ---- DELETE ORDERS (tests, duplicates) ----
    if (path === '/api/orders/delete' && method === 'POST') {
      const body = await input(request, 8192) || {};
      const ids = Array.isArray(body.ids) ? [...new Set(body.ids)] : [];
      const reason = clean(body.reason || '', 140);
      if (!ids.length || ids.length > 50 || !ids.every(id => typeof id === 'string' && uuid.test(id))) {
        return reject('Selecciona entre 1 y 50 pedidos.', 400);
      }
      if (reason.length < 3) return reject('Escribe el motivo de la eliminación.', 400);

      const deleted = [];
      const touchedDates = new Set();
      for (const id of ids) {
        let done = false;
        for (let attempt = 0; attempt < 3 && !done; attempt++) {
          const { revision } = await currentRevision(db);
          const row = await db.prepare(`SELECT *, ${ORDER_DAY_NUMBER_SQL} FROM pos_orders WHERE id = ?`).bind(id).first();
          if (!row) {
            done = true;
            break;
          }
          const order = dbRowToOrder(row);
          const nextRev = crypto.randomUUID();
          const guard = 'EXISTS (SELECT 1 FROM pos_state WHERE id = 1 AND revision = ?)';
          const { results: movementRows } = await db.prepare('SELECT business_date FROM cash_movements WHERE order_id = ?').bind(id).all();
          const stockStatements = await buildOrderCancelStockStatements(db, order, {
            wasPrepared: false,
            docLabel: 'Eliminación',
            dateLabel: clock.dateTimeLabel,
            businessDate: clock.businessDate,
            createdIso: clock.iso,
            guardRevision: nextRev
          });
          const results = await db.batch([
            revisionCasStatement(db, revision, nextRev),
            db.prepare(
              `INSERT INTO pos_deleted_orders
                (id, code, business_date, customer, status, payment_status, payment_method, boleta_num, total, reason, order_json, deleted_at)
               SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE ${guard}`
            ).bind(
              order.id, order.code, order.businessDate, order.customer, order.status, order.paymentStatus,
              order.paymentMethod, order.boletaNum, order.total, reason, JSON.stringify(row), clock.iso, nextRev
            ),
            db.prepare(`DELETE FROM cash_movements WHERE order_id = ? AND ${guard}`).bind(id, nextRev),
            db.prepare(`DELETE FROM pos_boletas WHERE order_id = ? AND ${guard}`).bind(id, nextRev),
            db.prepare(`DELETE FROM pos_orders WHERE id = ? AND ${guard}`).bind(id, nextRev),
            ...stockStatements
          ]);
          if (!results[0].meta.changes) continue;
          done = true;
          if (results[4].meta.changes) {
            deleted.push(order.code);
            if (order.businessDate) touchedDates.add(order.businessDate);
            for (const movement of movementRows) if (movement.business_date) touchedDates.add(movement.business_date);
          }
        }
        if (!done) return reject('Los pedidos cambiaron en otro equipo. Actualiza e inténtalo de nuevo.', 409, { deleted });
      }

      // Closed cash registers keep stored totals: recompute them without the deleted sales.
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
      const nextRev = crypto.randomUUID();
      if (touchedDates.size) await revisionBumpStatement(db, nextRev).run();
      return json({ ok: true, deleted, revision: nextRev });
    }

    // ---- INCREMENTAL ORDER LIFECYCLE ENDPOINTS ----
    const orderActionMatch = path.match(/^\/api\/orders\/([a-f0-9-]{36})\/(approve|pay|unpay|deliver|finish|cancel|edit|review)$/);
    if (orderActionMatch && method === 'POST') {
      const [, orderId, action] = orderActionMatch;
      if (!uuid.test(orderId)) return reject('Pedido inválido.', 400);
      const body = await input(request, 24000).catch(() => ({}));
      const expected = request.headers.get('If-Match') || null;
      // Without If-Match the client did not pin a revision, so a write from another
      // device between our reads and the batch is retried with fresh data instead of failing.
      const attempts = expected ? 1 : 3;
      let conflictMessage = 'El pedido cambió en otro equipo. Actualiza el panel.';
      for (let attempt = 0; attempt < attempts; attempt++) {
        // The revision, the order and the boleta counter come from ONE statement, so they are a
        // consistent snapshot: any later write bumps the revision and fails the CAS below.
        // (Before, these were separate sequential reads, each a round trip to D1.)
        const row = await db.prepare(
          `SELECT *, ${ORDER_DAY_NUMBER_SQL},
                  (SELECT revision FROM pos_state WHERE id = 1) AS state_revision,
                  (SELECT val FROM pos_counters WHERE name = 'boleta') AS boleta_counter
           FROM pos_orders WHERE id = ?`
        ).bind(orderId).first();
        if (!row) return reject('Pedido no encontrado.', 404);
        const revision = row.state_revision || null;
        const order = dbRowToOrder(row);
        if (expected && revision && expected !== revision) {
          return reject('El estado cambió en otro equipo. Actualiza antes de reintentar.', 409);
        }
        const nextBoletaVal = (Number(row.boleta_counter) || 0) + 1;
        const nextBol = { nextVal: nextBoletaVal, boletaNum: `BI-001-${padNum(nextBoletaVal, 5)}` };

        // Read after the revision, so a change to either one also fails the CAS.
        const [businessStatus, activeShift] = await Promise.all([
          getBusinessStatus(db, now),
          db.prepare('SELECT * FROM cash_shifts WHERE business_date = ?').bind(clock.businessDate).first()
        ]);
        const nextRev = crypto.randomUUID();
        const statements = [revisionCasStatement(db, expected || revision, nextRev)];

        if (action === 'approve') {
          if (order.status !== 'POR_APROBAR') return reject('El pedido ya no está pendiente de aprobación.', 409);
          const delivery = order.channel === 'DELIVERY';
          let paymentStatus = order.paymentStatus;
          let paymentMethod = order.paymentMethod;
          let boletaNum = order.boletaNum;
          if (delivery && paymentStatus !== 'PAGADO') {
            if (body.verifiedPayment !== true) return reject('Confirma el pago del delivery antes de pasarlo a preparación.', 400);
            paymentStatus = 'PAGADO';
            paymentMethod = ['Efectivo', 'Yape', 'Plin', 'Tarjeta'].includes(body.paymentMethod)
              ? body.paymentMethod
              : (['Efectivo', 'Yape', 'Plin', 'Tarjeta'].includes(order.paymentMethod) ? order.paymentMethod : 'Yape');
          }
          const approvedAt = clock.dateTimeLabel;
          const prepStarted = clock.iso;
          const shift = activeShift || (businessStatus.open ? await ensureTodayOpenShift(db, clock.businessDate, clock.iso) : null);

          if (delivery && paymentStatus === 'PAGADO' && !boletaNum) {
            if (activeShift && activeShift.status !== 'OPEN') {
              return reject('La caja de hoy ya fue cerrada.', 409);
            }
            boletaNum = nextBol.boletaNum;
            statements.push(
              db.prepare(`INSERT OR REPLACE INTO pos_counters (name, val) SELECT 'boleta', ? WHERE EXISTS (SELECT 1 FROM pos_state WHERE id = 1 AND revision = ?)`).bind(nextBol.nextVal, nextRev),
              db.prepare(
                `INSERT INTO pos_boletas (boleta_num, code, order_id, shift_id, business_date, customer, payment_method, total, date_label, created_iso)
                 SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM pos_state WHERE id = 1 AND revision = ?)`
              ).bind(boletaNum, order.code, order.id, shift?.id || null, clock.businessDate, order.customer, paymentMethod, order.total, approvedAt, clock.iso, nextRev),
              db.prepare(
                `INSERT INTO cash_movements (id, time, desc, method, amount, type, shift_id, business_date, order_id, boleta_num, created_iso)
                 SELECT ?, ?, ?, ?, ?, 'VENTA', ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM pos_state WHERE id = 1 AND revision = ?)`
              ).bind('cm_' + crypto.randomUUID().slice(0, 12), clock.timeLabel, `Delivery ${order.code} (${boletaNum})`, paymentMethod, order.total, shift?.id || null, clock.businessDate, order.id, boletaNum, clock.iso, nextRev)
            );
          }

          const deductions = await buildOrderDeductions(db, order.items, {
            orderId: order.id,
            code: order.code,
            action: 'Aprobación',
            dateLabel: approvedAt,
            businessDate: clock.businessDate,
            createdIso: clock.iso,
            guardRevision: nextRev
          });
          const orderIndex = statements.length;
          statements.push(
            db.prepare(
              `UPDATE pos_orders
               SET status = 'EN_COCINA',
                   payment_status = ?,
                   payment_method = ?,
                   approved_at = ?,
                   preparation_started_at = ?,
                   boleta_num = COALESCE(?, boleta_num)
               WHERE id = ? AND status = 'POR_APROBAR'
                 AND EXISTS (SELECT 1 FROM pos_state WHERE id = 1 AND revision = ?)`
            ).bind(paymentStatus, paymentMethod, approvedAt, prepStarted, boletaNum, order.id, nextRev),
            ...deductions
          );

          const results = await db.batch(statements);
          if (!results[0].meta.changes || !results[orderIndex].meta.changes) {
            conflictMessage = 'El pedido cambió en otro equipo. Actualiza el panel.';
            continue;
          }
          const savedRow = await db.prepare(`SELECT *, ${ORDER_DAY_NUMBER_SQL} FROM pos_orders WHERE id = ?`).bind(order.id).first();
          return json({ ok: true, revision: nextRev, order: dbRowToOrder(savedRow) });
        }

        if (action === 'pay') {
          if (!['POR_APROBAR', 'EN_COCINA', 'LISTO_CHEF'].includes(order.status) || order.paymentStatus === 'PAGADO') {
            return reject('Este pedido ya no está pendiente de cobro.', 409);
          }
          if (order.paymentRef) {
            return reject('Este pedido tiene un pago reportado pendiente de verificación. Verifica ese pago antes de cobrarlo otra vez.', 409);
          }
          const methodName = body.paymentMethod;
          if (!paymentMethodsFor(order).includes(methodName)) {
            return reject('Selecciona un método de pago válido.', 400);
          }
          // Cash handed over is optional (older clients omit it). When sent, the server
          // recalculates change from its own total and refuses a short payment.
          let cash = null;
          if (methodName === 'Efectivo' && body.cashReceived !== undefined && body.cashReceived !== null) {
            const receivedCents = parseCents(body.cashReceived);
            if (receivedCents === null) return reject('Monto recibido inválido. Usa un importe positivo con hasta dos decimales.', 400);
            cash = cashChange(toCents(order.total), receivedCents);
            if (cash.missing > 0) {
              return reject(`Faltan S/ ${fromCents(cash.missing).toFixed(2)} para cubrir el total.`, 400);
            }
          }
          if (!activeShift || activeShift.status !== 'OPEN') {
            return reject('Abre o reabre la caja de hoy antes de registrar el cobro.', 409);
          }
          const shift = activeShift;
          const boletaNum = nextBol.boletaNum;
          const paidLabel = clock.dateTimeLabel;
          // finish: the counter closes the order while charging it (no kitchen screen in use).
          const finishNow = body.finish === true && order.status === 'EN_COCINA';
          const nextStatus = order.status === 'LISTO_CHEF' || finishNow ? 'ENTREGADO' : order.status;
          const finished = finishNow ? finishedStations(order, clock.iso) : null;

          const orderIndex = statements.length + 1;
          statements.push(
            db.prepare(`INSERT OR REPLACE INTO pos_counters (name, val) SELECT 'boleta', ? WHERE EXISTS (SELECT 1 FROM pos_state WHERE id = 1 AND revision = ?)`).bind(nextBol.nextVal, nextRev),
            db.prepare(
              `UPDATE pos_orders
               SET status = ?,
                   payment_status = 'PAGADO',
                   payment_method = ?,
                   boleta_num = ?,
                   completed_at = COALESCE(?, completed_at),
                   station_completed_json = COALESCE(?, station_completed_json)
               WHERE id = ? AND status = ? AND payment_status != 'PAGADO'
                 AND EXISTS (SELECT 1 FROM pos_state WHERE id = 1 AND revision = ?)`
            ).bind(nextStatus, methodName, boletaNum, finished?.completedAt ?? null, finished?.stationsJson ?? null, order.id, order.status, nextRev),
            db.prepare(
              `INSERT INTO pos_boletas (boleta_num, code, order_id, shift_id, business_date, customer, payment_method, total, date_label, created_iso)
               SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM pos_state WHERE id = 1 AND revision = ?)`
            ).bind(boletaNum, order.code, order.id, shift.id, clock.businessDate, order.customer, methodName, order.total, paidLabel, clock.iso, nextRev),
            db.prepare(
              `INSERT INTO cash_movements (id, time, desc, method, amount, type, shift_id, business_date, order_id, boleta_num, created_iso)
               SELECT ?, ?, ?, ?, ?, 'VENTA', ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM pos_state WHERE id = 1 AND revision = ?)`
            ).bind('cm_' + crypto.randomUUID().slice(0, 12), clock.timeLabel, `${order.channel === 'DELIVERY' ? 'Delivery' : order.channel === 'RECOJO' ? 'Recojo' : order.table} ${order.code} (${boletaNum})`, methodName, order.total, shift.id, clock.businessDate, order.id, boletaNum, clock.iso, nextRev)
          );
          const results = await db.batch(statements);
          if (!results[0].meta.changes || !results[orderIndex].meta.changes) {
            conflictMessage = 'El pedido cambió en otro equipo.';
            continue;
          }
          const savedRow = await db.prepare(`SELECT *, ${ORDER_DAY_NUMBER_SQL} FROM pos_orders WHERE id = ?`).bind(order.id).first();
          return json({
            ok: true,
            revision: nextRev,
            order: dbRowToOrder(savedRow),
            boletaNum,
            ...(cash ? { cashReceived: fromCents(cash.received), cashChange: fromCents(cash.change) } : {})
          });
        }

        if (action === 'unpay') {
          // «Anular cobro» (2026-12-07): undoes a charge registered by mistake, only while today's
          // register is open and the sale is in it. The ticket and its cash sale are removed and the
          // order goes back to «Por cobrar». Delivery payments verified with the customer are not undone here.
          if (order.paymentStatus !== 'PAGADO' || !order.boletaNum) return reject('Este pedido no tiene un cobro registrado.', 409);
          if (order.channel === 'DELIVERY') return reject('El cobro de un delivery no se anula desde aquí.', 409);
          if (!activeShift || activeShift.status !== 'OPEN') return reject('Solo se puede anular un cobro con la caja de hoy abierta.', 409);
          const boleta = await db.prepare('SELECT shift_id FROM pos_boletas WHERE boleta_num = ?').bind(order.boletaNum).first();
          if (!boleta || boleta.shift_id !== activeShift.id) return reject('Solo se pueden anular cobros de la caja de hoy.', 409);
          const kitchenRow = await db.prepare("SELECT val FROM pos_counters WHERE name = 'sin_cocina'").first();
          const kitchenScreen = kitchenRow ? Number(kitchenRow.val) === 0 : false;
          const nextStatus = order.status === 'ENTREGADO' ? (kitchenScreen ? 'LISTO_CHEF' : 'EN_COCINA') : order.status;
          const orderIndex = statements.length;
          statements.push(
            db.prepare(
              `UPDATE pos_orders
               SET status = ?, payment_status = 'PENDIENTE', payment_method = '', boleta_num = NULL
               WHERE id = ? AND payment_status = 'PAGADO' AND boleta_num = ?
                 AND EXISTS (SELECT 1 FROM pos_state WHERE id = 1 AND revision = ?)`
            ).bind(nextStatus, order.id, order.boletaNum, nextRev),
            db.prepare(
              `DELETE FROM cash_movements WHERE order_id = ? AND boleta_num = ? AND type = 'VENTA'
                 AND EXISTS (SELECT 1 FROM pos_state WHERE id = 1 AND revision = ?)`
            ).bind(order.id, order.boletaNum, nextRev),
            db.prepare(
              `DELETE FROM pos_boletas WHERE boleta_num = ? AND order_id = ?
                 AND EXISTS (SELECT 1 FROM pos_state WHERE id = 1 AND revision = ?)`
            ).bind(order.boletaNum, order.id, nextRev)
          );
          const results = await db.batch(statements);
          if (!results[0].meta.changes || !results[orderIndex].meta.changes) {
            conflictMessage = 'El pedido cambió en otro equipo.';
            continue;
          }
          const savedRow = await db.prepare(`SELECT *, ${ORDER_DAY_NUMBER_SQL} FROM pos_orders WHERE id = ?`).bind(order.id).first();
          return json({ ok: true, revision: nextRev, order: dbRowToOrder(savedRow) });
        }

        if (action === 'deliver') {
          if (order.status !== 'LISTO_CHEF') return reject('El pedido aún no está listo para entrega.', 409);
          const orderIndex = statements.length;
          statements.push(
            db.prepare(
              `UPDATE pos_orders SET status = 'ENTREGADO'
               WHERE id = ? AND status = 'LISTO_CHEF'
                 AND EXISTS (SELECT 1 FROM pos_state WHERE id = 1 AND revision = ?)`
            ).bind(order.id, nextRev)
          );
          const results = await db.batch(statements);
          if (!results[0].meta.changes || !results[orderIndex].meta.changes) {
            conflictMessage = 'El pedido cambió.';
            continue;
          }
          const savedRow = await db.prepare(`SELECT *, ${ORDER_DAY_NUMBER_SQL} FROM pos_orders WHERE id = ?`).bind(order.id).first();
          return json({ ok: true, revision: nextRev, order: dbRowToOrder(savedRow) });
        }

        if (action === 'finish') {
          // Admin closes the order from Pedidos without the kitchen screen: paid → ENTREGADO,
          // unpaid → LISTO_CHEF (waits for "Cobrar y entregar"). Stock and cash are not touched.
          if (!['EN_COCINA', 'LISTO_CHEF'].includes(order.status)) {
            return reject('El pedido ya no está en preparación.', 409);
          }
          const paid = order.paymentStatus === 'PAGADO';
          if (order.status === 'LISTO_CHEF' && !paid) return reject('Cobra el pedido para entregarlo.', 409);
          const finished = finishedStations(order, clock.iso);
          const orderIndex = statements.length;
          statements.push(
            db.prepare(
              `UPDATE pos_orders
               SET status = ?,
                   completed_at = ?,
                   station_completed_json = ?
               WHERE id = ? AND status = ?
                 AND EXISTS (SELECT 1 FROM pos_state WHERE id = 1 AND revision = ?)`
            ).bind(paid ? 'ENTREGADO' : 'LISTO_CHEF', finished.completedAt, finished.stationsJson, order.id, order.status, nextRev)
          );
          const results = await db.batch(statements);
          if (!results[0].meta.changes || !results[orderIndex].meta.changes) {
            conflictMessage = 'El pedido cambió.';
            continue;
          }
          const savedRow = await db.prepare(`SELECT *, ${ORDER_DAY_NUMBER_SQL} FROM pos_orders WHERE id = ?`).bind(order.id).first();
          return json({ ok: true, revision: nextRev, order: dbRowToOrder(savedRow) });
        }

        if (action === 'cancel') {
          if (!['POR_APROBAR', 'EN_COCINA', 'LISTO_CHEF'].includes(order.status) || order.boletaNum || order.paymentStatus === 'PAGADO') {
            return reject('Este pedido ya no se puede cancelar.', 409);
          }
          // Approved orders already had their recipe deducted. The client says whether the food was
          // made (stock leaves as MERMA) or not (stock returns). Older clients send nothing: no Kardex change.
          const stockStatements = order.status !== 'POR_APROBAR' && typeof body.wasPrepared === 'boolean'
            ? await buildOrderCancelStockStatements(db, order, {
                wasPrepared: body.wasPrepared,
                dateLabel: clock.dateTimeLabel,
                businessDate: clock.businessDate,
                createdIso: clock.iso,
                guardRevision: nextRev
              })
            : [];
          const orderIndex = statements.length;
          statements.push(
            db.prepare(
              `UPDATE pos_orders SET status = 'CANCELADO'
               WHERE id = ? AND status IN ('POR_APROBAR', 'EN_COCINA', 'LISTO_CHEF')
                 AND EXISTS (SELECT 1 FROM pos_state WHERE id = 1 AND revision = ?)`
            ).bind(order.id, nextRev),
            ...stockStatements
          );
          const results = await db.batch(statements);
          if (!results[0].meta.changes || !results[orderIndex].meta.changes) {
            conflictMessage = 'El pedido cambió.';
            continue;
          }
          const savedRow = await db.prepare(`SELECT *, ${ORDER_DAY_NUMBER_SQL} FROM pos_orders WHERE id = ?`).bind(order.id).first();
          return json({ ok: true, revision: nextRev, order: dbRowToOrder(savedRow) });
        }

        if (action === 'review') {
          if (order.reviewStatus !== 'PENDIENTE' || order.status !== 'CANCELADO') {
            return reject('Este pedido ya no está pendiente de revisión.', 409);
          }
          if (body.resolution === 'void') {
            const orderIndex = statements.length;
            statements.push(
              db.prepare(
                `UPDATE pos_orders SET review_status = 'ANULADO'
                 WHERE id = ? AND review_status = 'PENDIENTE'
                   AND EXISTS (SELECT 1 FROM pos_state WHERE id = 1 AND revision = ?)`
              ).bind(order.id, nextRev)
            );
            const results = await db.batch(statements);
            if (!results[0].meta.changes || !results[orderIndex].meta.changes) {
              conflictMessage = 'El pedido cambió.';
              continue;
            }
            const savedRow = await db.prepare(`SELECT *, ${ORDER_DAY_NUMBER_SQL} FROM pos_orders WHERE id = ?`).bind(order.id).first();
            return json({ ok: true, revision: nextRev, order: dbRowToOrder(savedRow) });
          }
          if (body.resolution !== 'pay') return reject('Elige cobrar o confirmar la anulación.', 400);
          const methodName = body.paymentMethod;
          if (!paymentMethodsFor(order).includes(methodName)) {
            return reject('Selecciona un método de pago válido.', 400);
          }
          if (!activeShift || activeShift.status !== 'OPEN') {
            return reject('Abre o reabre la caja de hoy antes de registrar el cobro.', 409);
          }
          const boletaNum = nextBol.boletaNum;
          // Never approved (only a reported payment): it was delivered, so its recipe leaves stock now.
          const deductions = order.approvedAt ? [] : await buildOrderDeductions(db, order.items, {
            orderId: order.id,
            code: order.code,
            action: 'Cobro tardío',
            dateLabel: clock.dateTimeLabel,
            businessDate: clock.businessDate,
            createdIso: clock.iso,
            guardRevision: nextRev
          });
          const orderIndex = statements.length + 1;
          statements.push(
            db.prepare(`INSERT OR REPLACE INTO pos_counters (name, val) SELECT 'boleta', ? WHERE EXISTS (SELECT 1 FROM pos_state WHERE id = 1 AND revision = ?)`).bind(nextBol.nextVal, nextRev),
            db.prepare(
              `UPDATE pos_orders
               SET status = 'ENTREGADO',
                   payment_status = 'PAGADO',
                   payment_method = ?,
                   boleta_num = ?,
                   review_status = 'COBRADO'
               WHERE id = ? AND status = 'CANCELADO' AND review_status = 'PENDIENTE'
                 AND EXISTS (SELECT 1 FROM pos_state WHERE id = 1 AND revision = ?)`
            ).bind(methodName, boletaNum, order.id, nextRev),
            db.prepare(
              `INSERT INTO pos_boletas (boleta_num, code, order_id, shift_id, business_date, customer, payment_method, total, date_label, created_iso)
               SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM pos_state WHERE id = 1 AND revision = ?)`
            ).bind(boletaNum, order.code, order.id, activeShift.id, clock.businessDate, order.customer, methodName, order.total, clock.dateTimeLabel, clock.iso, nextRev),
            db.prepare(
              `INSERT INTO cash_movements (id, time, desc, method, amount, type, shift_id, business_date, order_id, boleta_num, created_iso)
               SELECT ?, ?, ?, ?, ?, 'VENTA', ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM pos_state WHERE id = 1 AND revision = ?)`
            ).bind('cm_' + crypto.randomUUID().slice(0, 12), clock.timeLabel, `Cobro tardío ${order.code} del ${order.businessDate} (${boletaNum})`, methodName, order.total, activeShift.id, clock.businessDate, order.id, boletaNum, clock.iso, nextRev),
            ...deductions
          );
          const results = await db.batch(statements);
          if (!results[0].meta.changes || !results[orderIndex].meta.changes) {
            conflictMessage = 'El pedido cambió en otro equipo.';
            continue;
          }
          const savedRow = await db.prepare(`SELECT *, ${ORDER_DAY_NUMBER_SQL} FROM pos_orders WHERE id = ?`).bind(order.id).first();
          return json({ ok: true, revision: nextRev, order: dbRowToOrder(savedRow), boletaNum });
        }

        if (action === 'edit') {
          if (!['POR_APROBAR', 'EN_COCINA', 'LISTO_CHEF'].includes(order.status)) {
            return reject('Este pedido ya fue finalizado.', 409);
          }
          const paid = order.paymentStatus === 'PAGADO' || Boolean(order.boletaNum);
          // Manual tápers are allowed on any channel (also Mesa without «Para llevar»), as in Nuevo pedido.
          const currentTapers = order.items.find(i => i.menuId === 'taper')?.qty || 0;
          const tapers = body.tapers === undefined ? currentTapers : Number(body.tapers);
          if (!Number.isInteger(tapers) || tapers < 0 || tapers > 99) {
            return reject('Cantidad de táperes inválida.', 400);
          }
          const note = clean(body.note ?? '', 350);
          const currentProductItems = order.items.filter(item => item.menuId !== 'taper' && item.menuId !== 'delivery-card-fee');
          const catalog = await loadCatalogProducts(db);
          const menuById = new Map(catalog.map(product => [product.id, product]));
          const activeMenuById = new Map(catalog.filter(product => !product.retired).map(product => [product.id, product]));
          // The whole-order mark and the per-line «Para llevar» marks of a Mesa order are normalized together.
          const { takeaway, items: nextProducts } = normalizeTakeawayLines(
            Array.isArray(body.items) ? validateOrderItems(body.items, { menuById }) : currentProductItems,
            { channel: order.channel, takeaway: order.channel === 'MESA' && Boolean(body.takeaway) }
          );
          const addedItems = Array.isArray(body.addedItems) && body.addedItems.length && !paid
            ? validateOrderItems(body.addedItems, { menuById: activeMenuById })
            : [];

          const combinedProducts = nextProducts;
          if (!combinedProducts.length) return reject('Conserva al menos un producto en el pedido.', 400);
          const pricesChanged = addedItems.length > 0 || tapers !== currentTapers ||
            JSON.stringify(currentProductItems.map(i => [i.menuId, i.qty])) !== JSON.stringify(combinedProducts.map(i => [i.menuId, i.qty]));
          if (paid && pricesChanged) return reject('No puedes modificar importes de un pedido ya pagado.', 409);

          // Same lines and amounts: keep the saved prices and only carry over the «Para llevar» marks.
          const priced = pricesChanged
            ? priceOrder(combinedProducts, { tapers, channel: order.channel, paymentMethod: order.paymentMethod })
            : {
                items: [
                  ...currentProductItems.map((item, index) => {
                    const { takeaway: _old, ...rest } = item;
                    return combinedProducts[index]?.takeaway ? { ...rest, takeaway: true } : rest;
                  }),
                  ...order.items.filter(item => item.menuId === 'taper' || item.menuId === 'delivery-card-fee')
                ],
                total: order.total,
                fee: order.fee || 0
              };

          let nextStatus = order.status;
          let nextCompletedAt = order.completedAt;
          let nextStations = order.stationCompletedAt ? { ...order.stationCompletedAt } : null;
          let deductions = [];

          if (addedItems.length && order.status !== 'POR_APROBAR') {
            deductions = await buildOrderDeductions(db, addedItems, {
              orderId: order.id,
              code: order.code,
              action: 'Adición',
              dateLabel: clock.dateTimeLabel,
              businessDate: clock.businessDate,
              createdIso: clock.iso,
              guardRevision: nextRev
            });
            nextStatus = 'EN_COCINA';
            nextCompletedAt = null;
            nextStations ||= {};
            if (order.status === 'LISTO_CHEF') {
              for (const area of orderStations(order)) {
                nextStations[area] ||= order.completedAt || clock.iso;
              }
            }
            for (const area of orderStations({ items: addedItems })) delete nextStations[area];
          }

          const orderIndex = statements.length;
          statements.push(
            db.prepare(
              `UPDATE pos_orders
               SET items_json = ?,
                   total = ?,
                   fee = ?,
                   takeaway = ?,
                   note = ?,
                   status = ?,
                   completed_at = ?,
                   station_completed_json = ?
               WHERE id = ? AND status IN ('POR_APROBAR', 'EN_COCINA', 'LISTO_CHEF')
                 AND EXISTS (SELECT 1 FROM pos_state WHERE id = 1 AND revision = ?)`
            ).bind(
              JSON.stringify(priced.items),
              priced.total,
              priced.fee || 0,
              takeaway ? 1 : 0,
              note,
              nextStatus,
              nextCompletedAt,
              nextStations ? JSON.stringify(nextStations) : null,
              order.id,
              nextRev
            ),
            ...deductions
          );
          const results = await db.batch(statements);
          if (!results[0].meta.changes || !results[orderIndex].meta.changes) {
            conflictMessage = 'La comanda cambió en otro equipo.';
            continue;
          }
          const savedRow = await db.prepare(`SELECT *, ${ORDER_DAY_NUMBER_SQL} FROM pos_orders WHERE id = ?`).bind(order.id).first();
          return json({ ok: true, revision: nextRev, order: dbRowToOrder(savedRow) });
        }
        return reject('Acción de pedido no válida.', 400);
      }
      return reject(conflictMessage, 409);
    }

    // ---- INCREMENTAL CAJA, INVENTORY, SUPPLIERS, PURCHASES ----
    if (path === '/api/caja/expense' && method === 'POST') {
      const body = await input(request, 2048) || {};
      const desc = clean(body.desc || '', 160);
      const amount = roundMoney(body.amount);
      if (!desc || !Number.isFinite(amount) || amount <= 0 || amount > 100000) {
        return reject('Ingresa concepto y monto válido para el egreso.', 400);
      }
      const businessStatus = await getBusinessStatus(db, now);
      if (!businessStatus.open) return reject(businessStatus.message, 409);
      const existing = await db.prepare('SELECT * FROM cash_shifts WHERE business_date = ?').bind(clock.businessDate).first();
      if (existing && existing.status !== 'OPEN') return reject('La jornada de hoy ya está cerrada.', 409);
      const shift = existing || await ensureTodayOpenShift(db, clock.businessDate, clock.iso);
      const nextRev = crypto.randomUUID();
      await db.batch([
        db.prepare(
          `INSERT INTO cash_movements (id, time, desc, method, amount, type, shift_id, business_date, created_iso)
           VALUES (?, ?, ?, 'Efectivo', ?, 'EGRESO', ?, ?, ?)`
        ).bind('cm_' + crypto.randomUUID().slice(0, 12), clock.timeLabel, desc, -amount, shift.id, clock.businessDate, clock.iso),
        revisionBumpStatement(db, nextRev)
      ]);
      return json({ ok: true, revision: nextRev });
    }

    if (path === '/api/inventory/ingredients' && method === 'POST') {
      const body = await input(request, 2048) || {};
      const name = clean(body.name || '', 100);
      const station = ['COCINA', 'BARRA'].includes(body.station) ? body.station : null;
      const unit = ['und', 'bot', 'g', 'ml', 'porc', 'oz', 'kg', 'lt'].includes(body.unit) ? body.unit : null;
      const minStock = stockQty(body.minStock);
      const cost = Number(body.cost ?? 0);
      if (!name || !station || !unit || !Number.isFinite(minStock) || minStock < 0 || !Number.isFinite(cost) || cost < 0 || cost > 100000) {
        return reject('Revisa los datos del insumo.', 400);
      }
      const { results: existing } = await db.prepare('SELECT code, name FROM ingredients').all();
      const duplicate = await db.prepare('SELECT id FROM ingredients WHERE archived_at IS NULL AND lower(name) = lower(?)').bind(name).first();
      if (duplicate) {
        return reject('Ya existe un insumo con ese nombre.', 409);
      }
      const usedCodes = new Set(existing.map(row => row.code));
      let number = existing.length + 1;
      while (usedCodes.has('IN-' + padNum(number, 2))) number++;
      const nextRev = crypto.randomUUID();
      await db.batch([
        db.prepare(
          `INSERT INTO ingredients (id, code, name, station, unit, stock, min_stock, cost)
           VALUES (?, ?, ?, ?, ?, 0, ?, ?)`
        ).bind('ing_' + crypto.randomUUID(), 'IN-' + padNum(number, 2), name, station, unit, minStock, roundMoney(cost)),
        revisionBumpStatement(db, nextRev)
      ]);
      return json({ ok: true, revision: nextRev }, 201);
    }

    const ingredientMatch = path.match(/^\/api\/inventory\/ingredients\/([^/]+)$/);
    if (ingredientMatch && method === 'PUT') {
      const id = decodeURIComponent(ingredientMatch[1]);
      const existing = await db.prepare('SELECT * FROM ingredients WHERE id = ? AND archived_at IS NULL').bind(id).first();
      if (!existing) return reject('Insumo no encontrado.', 404);
      const body = await input(request, 2048) || {};
      const name = clean(body.name || '', 100);
      const station = ['COCINA', 'BARRA'].includes(body.station) ? body.station : null;
      const unit = ['und', 'bot', 'g', 'ml', 'porc', 'oz', 'kg', 'lt'].includes(body.unit) ? body.unit : null;
      const minStock = stockQty(body.minStock);
      const cost = Number(body.cost);
      if (!name || !station || !unit || !Number.isFinite(minStock) || minStock < 0 || !Number.isFinite(cost) || cost < 0 || cost > 100000) {
        return reject('Revisa los datos del insumo.', 400);
      }
      const duplicate = await db.prepare('SELECT id FROM ingredients WHERE archived_at IS NULL AND lower(name) = lower(?) AND id != ?').bind(name, id).first();
      if (duplicate) return reject('Ya existe otro insumo activo con ese nombre.', 409);
      if (unit !== existing.unit) {
        const recipe = await db.prepare('SELECT COUNT(*) AS count FROM pos_recipes WHERE ingredient_id = ? AND qty > 0').bind(id).first();
        if (stockQty(existing.stock) !== 0 || Number(recipe?.count) > 0) {
          return reject('Solo puedes cambiar la unidad con stock en cero y sin recetas vinculadas.', 409);
        }
      }
      const nextRev = crypto.randomUUID();
      await db.batch([
        db.prepare('UPDATE ingredients SET name = ?, station = ?, unit = ?, min_stock = ?, cost = ? WHERE id = ? AND archived_at IS NULL')
          .bind(name, station, unit, minStock, roundMoney(cost), id),
        revisionBumpStatement(db, nextRev)
      ]);
      return json({ ok: true, revision: nextRev });
    }

    if (ingredientMatch && method === 'DELETE') {
      const id = decodeURIComponent(ingredientMatch[1]);
      const existing = await db.prepare('SELECT * FROM ingredients WHERE id = ? AND archived_at IS NULL').bind(id).first();
      if (!existing) return reject('Insumo no encontrado.', 404);
      if (stockQty(existing.stock) !== 0) return reject('Antes de archivar el insumo, registra un conteo físico de cero en Ajustar stock.', 409);
      const recipe = await db.prepare('SELECT COUNT(*) AS count FROM pos_recipes WHERE ingredient_id = ? AND qty > 0').bind(id).first();
      if (Number(recipe?.count) > 0) return reject('Este insumo está vinculado a recetas. Retíralo de esas recetas antes de archivarlo.', 409);
      const nextRev = crypto.randomUUID();
      await db.batch([
        db.prepare('UPDATE ingredients SET archived_at = ? WHERE id = ? AND archived_at IS NULL').bind(clock.iso, id),
        revisionBumpStatement(db, nextRev)
      ]);
      return json({ ok: true, revision: nextRev });
    }

    const ingredientRestoreMatch = path.match(/^\/api\/inventory\/ingredients\/([^/]+)\/restore$/);
    if (ingredientRestoreMatch && method === 'POST') {
      const id = decodeURIComponent(ingredientRestoreMatch[1]);
      const existing = await db.prepare('SELECT * FROM ingredients WHERE id = ? AND archived_at IS NOT NULL').bind(id).first();
      if (!existing) return reject('Insumo archivado no encontrado.', 404);
      const duplicate = await db.prepare('SELECT id FROM ingredients WHERE archived_at IS NULL AND lower(name) = lower(?)').bind(existing.name).first();
      if (duplicate) return reject('Ya hay un insumo activo con ese nombre. Cámbiale el nombre antes de restaurar.', 409);
      const nextRev = crypto.randomUUID();
      await db.batch([
        db.prepare('UPDATE ingredients SET archived_at = NULL WHERE id = ? AND archived_at IS NOT NULL').bind(id),
        revisionBumpStatement(db, nextRev)
      ]);
      return json({ ok: true, revision: nextRev });
    }

    if (path === '/api/inventory/adjust' && method === 'POST') {
      const body = await input(request, 2048) || {};
      const type = ['ENTRADA', 'SALIDA', 'MERMA', 'CONTEO'].includes(body.type) ? body.type : null;
      const quantity = stockQty(body.quantity);
      const reason = clean(body.reason || '', 160);
      if (!body.ingredientId || !type || !reason || !Number.isFinite(quantity) || quantity < 0 || (type !== 'CONTEO' && quantity <= 0)) {
        return reject('Revisa los datos del ajuste de stock.', 400);
      }
      const ing = await db.prepare('SELECT * FROM ingredients WHERE id = ? AND archived_at IS NULL').bind(body.ingredientId).first();
      if (!ing) return reject('Insumo no encontrado.', 404);
      const prev = stockQty(ing.stock);
      const next = type === 'CONTEO' ? quantity : stockQty(prev + (type === 'ENTRADA' ? quantity : -quantity));
      const delta = stockQty(next - prev);
      const counterRow = await db.prepare("SELECT val FROM pos_counters WHERE name = 'kardex'").first();
      const nextKardex = (Number(counterRow?.val) || 0) + 1;
      const nextRev = crypto.randomUUID();
      await db.batch([
        db.prepare('UPDATE ingredients SET stock = ? WHERE id = ?').bind(next, ing.id),
        db.prepare(
          `INSERT INTO kardex_movements
            (id, date, ing_name, type, doc, prev_stock, qty, next_stock, unit, station, ingredient_id, business_date, created_iso)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(`k${nextKardex}`, clock.dateTimeLabel, ing.name, type, reason, prev, delta, next, ing.unit, ing.station, ing.id, clock.businessDate, clock.iso),
        db.prepare("INSERT OR REPLACE INTO pos_counters (name, val) VALUES ('kardex', ?)").bind(nextKardex),
        revisionBumpStatement(db, nextRev)
      ]);
      return json({ ok: true, revision: nextRev, nextStock: next });
    }

    const kardexCorrectionMatch = path.match(/^\/api\/inventory\/kardex\/([^/]+)\/correction$/);
    if (kardexCorrectionMatch && method === 'POST') {
      const movementId = decodeURIComponent(kardexCorrectionMatch[1]);
      const body = await input(request, 2048) || {};
      const reason = clean(body.reason || '', 140);
      if (reason.length < 3) return reject('Escribe un motivo para la corrección.', 400);
      const original = await db.prepare('SELECT * FROM kardex_movements WHERE id = ?').bind(movementId).first();
      if (!original || original.correction_of || stockQty(original.qty) === 0) {
        return reject('Este movimiento no se puede corregir.', 409);
      }
      if (!original.ingredient_id) return reject('Este movimiento antiguo no tiene un insumo asociado. Corrige el saldo desde Ajustar stock.', 409);
      const existingCorrection = await db.prepare('SELECT id FROM kardex_movements WHERE correction_of = ?').bind(original.id).first();
      if (existingCorrection) return reject('Este movimiento ya tiene una corrección registrada.', 409);
      const ing = await db.prepare('SELECT * FROM ingredients WHERE id = ? AND archived_at IS NULL').bind(original.ingredient_id).first();
      if (!ing) return reject('Restaura el insumo antes de corregir su movimiento.', 409);
      if (ing.unit !== original.unit) return reject('La unidad actual del insumo cambió. Corrige el saldo con un ajuste físico.', 409);

      const delta = stockQty(-stockQty(original.qty));
      const counterRow = await db.prepare("SELECT val FROM pos_counters WHERE name = 'kardex'").first();
      const nextKardex = (Number(counterRow?.val) || 0) + 1;
      const correctionId = `k${nextKardex}_${crypto.randomUUID().replaceAll('-', '').slice(0, 8)}`;
      const nextRev = crypto.randomUUID();
      try {
        const results = await db.batch([
          db.prepare('UPDATE ingredients SET stock = stock + ? WHERE id = ? AND archived_at IS NULL').bind(delta, ing.id),
          db.prepare(
            `INSERT INTO kardex_movements
              (id, date, ing_name, type, doc, prev_stock, qty, next_stock, unit, station, ingredient_id, order_id, business_date, created_iso, correction_of)
             SELECT ?, ?, ?, 'CORRECCION', ?, stock - ?, ?, stock, ?, ?, ?, NULL, ?, ?, ?
             FROM ingredients WHERE id = ? AND archived_at IS NULL`
          ).bind(
            correctionId, clock.dateTimeLabel, ing.name, `Corrección de ${original.id}: ${reason}`,
            delta, delta, ing.unit, original.station || ing.station, ing.id, clock.businessDate, clock.iso, original.id, ing.id
          ),
          db.prepare(
            `INSERT INTO pos_counters (name, val) VALUES ('kardex', ?)
             ON CONFLICT(name) DO UPDATE SET val = MAX(pos_counters.val, excluded.val)`
          ).bind(nextKardex),
          revisionBumpStatement(db, nextRev)
        ]);
        if (!results[1]?.meta?.changes) return reject('El insumo cambió de estado. Actualiza la página e inténtalo de nuevo.', 409);
      } catch (error) {
        const correction = await db.prepare('SELECT id FROM kardex_movements WHERE correction_of = ?').bind(original.id).first();
        if (correction) return reject('Este movimiento ya tiene una corrección registrada.', 409);
        throw error;
      }
      const current = await db.prepare('SELECT stock FROM ingredients WHERE id = ?').bind(ing.id).first();
      return json({ ok: true, correctionId, nextStock: stockQty(current?.stock), revision: nextRev }, 201);
    }

    if (path === '/api/inventory/recipes' && method === 'PUT') {
      const body = await input(request, 1024) || {};
      const product = await findCatalogProduct(db, body.productId);
      const ing = await db.prepare('SELECT id FROM ingredients WHERE id = ? AND archived_at IS NULL').bind(body.ingredientId || '').first();
      const quantity = stockQty(body.quantity);
      if (!product || !ing || !Number.isFinite(quantity) || quantity < 0) {
        return reject('Datos de receta inválidos.', 400);
      }
      const nextRev = crypto.randomUUID();
      await db.batch([
        db.prepare('INSERT OR REPLACE INTO pos_recipes (product_id, ingredient_id, qty) VALUES (?, ?, ?)').bind(product.id, ing.id, quantity),
        revisionBumpStatement(db, nextRev)
      ]);
      return json({ ok: true, revision: nextRev });
    }

    if (path === '/api/suppliers' && method === 'POST') {
      const body = await input(request, 2048) || {};
      const name = clean(body.name || '', 100);
      const ruc = clean(body.ruc || '', 20);
      const category = clean(body.category || '', 80);
      const contact = clean(body.contact || '', 100);
      if (!name) return reject('Ingresa el nombre o razón social del proveedor.', 400);
      const duplicate = await db.prepare('SELECT id FROM pos_suppliers WHERE archived_at IS NULL AND lower(name) = lower(?)').bind(name).first();
      if (duplicate) return reject('Ya existe un proveedor activo con ese nombre.', 409);
      const nextRev = crypto.randomUUID();
      await db.batch([
        db.prepare('INSERT INTO pos_suppliers (id, ruc, name, category, contact) VALUES (?, ?, ?, ?, ?)')
          .bind('sup_' + crypto.randomUUID().slice(0, 12), ruc || '-', name, category || 'Insumos', contact || '-'),
        revisionBumpStatement(db, nextRev)
      ]);
      return json({ ok: true, revision: nextRev }, 201);
    }

    const supplierMatch = path.match(/^\/api\/suppliers\/([^/]+)$/);
    if (supplierMatch && method === 'PUT') {
      const id = decodeURIComponent(supplierMatch[1]);
      const existing = await db.prepare('SELECT * FROM pos_suppliers WHERE id = ? AND archived_at IS NULL').bind(id).first();
      if (!existing) return reject('Proveedor no encontrado.', 404);
      const body = await input(request, 2048) || {};
      const name = clean(body.name || '', 100);
      const ruc = clean(body.ruc || '', 20) || '-';
      const category = clean(body.category || '', 80) || 'Insumos';
      const contact = clean(body.contact || '', 100) || '-';
      if (!name) return reject('Ingresa el nombre o razón social del proveedor.', 400);
      const duplicate = await db.prepare('SELECT id FROM pos_suppliers WHERE archived_at IS NULL AND lower(name) = lower(?) AND id != ?').bind(name, id).first();
      if (duplicate) return reject('Ya existe otro proveedor activo con ese nombre.', 409);
      const nextRev = crypto.randomUUID();
      await db.batch([
        db.prepare('UPDATE pos_suppliers SET name = ?, ruc = ?, category = ?, contact = ? WHERE id = ? AND archived_at IS NULL')
          .bind(name, ruc, category, contact, id),
        revisionBumpStatement(db, nextRev)
      ]);
      return json({ ok: true, revision: nextRev });
    }

    if (supplierMatch && method === 'DELETE') {
      const id = decodeURIComponent(supplierMatch[1]);
      const existing = await db.prepare('SELECT id FROM pos_suppliers WHERE id = ? AND archived_at IS NULL').bind(id).first();
      if (!existing) return reject('Proveedor no encontrado.', 404);
      const nextRev = crypto.randomUUID();
      await db.batch([
        db.prepare('UPDATE pos_suppliers SET archived_at = ? WHERE id = ? AND archived_at IS NULL').bind(clock.iso, id),
        revisionBumpStatement(db, nextRev)
      ]);
      return json({ ok: true, revision: nextRev });
    }

    const supplierRestoreMatch = path.match(/^\/api\/suppliers\/([^/]+)\/restore$/);
    if (supplierRestoreMatch && method === 'POST') {
      const id = decodeURIComponent(supplierRestoreMatch[1]);
      const existing = await db.prepare('SELECT * FROM pos_suppliers WHERE id = ? AND archived_at IS NOT NULL').bind(id).first();
      if (!existing) return reject('Proveedor archivado no encontrado.', 404);
      const duplicate = await db.prepare('SELECT id FROM pos_suppliers WHERE archived_at IS NULL AND lower(name) = lower(?)').bind(existing.name).first();
      if (duplicate) return reject('Ya hay un proveedor activo con ese nombre. Cámbiale el nombre antes de restaurar.', 409);
      const nextRev = crypto.randomUUID();
      await db.batch([
        db.prepare('UPDATE pos_suppliers SET archived_at = NULL WHERE id = ? AND archived_at IS NOT NULL').bind(id),
        revisionBumpStatement(db, nextRev)
      ]);
      return json({ ok: true, revision: nextRev });
    }

    if (path === '/api/purchases' && method === 'POST') {
      const body = await input(request, 2048) || {};
      const supplier = clean(body.supplier || '', 120) || 'Proveedor directo';
      const doc = clean(body.doc || '', 80);
      const qty = stockQty(body.quantity);
      const total = roundMoney(body.total);
      if (!body.ingredientId || !doc || !Number.isFinite(qty) || qty <= 0 || !Number.isFinite(total) || total < 0) {
        return reject('Revisa los datos de la compra.', 400);
      }
      const ing = await db.prepare('SELECT * FROM ingredients WHERE id = ?').bind(body.ingredientId).first();
      if (!ing) return reject('Insumo no encontrado.', 404);
      const prev = stockQty(ing.stock);
      const next = stockQty(prev + qty);
      const unitCost = qty > 0 && total > 0 ? roundMoney(total / qty) : roundMoney(ing.cost);
      const counterRow = await db.prepare("SELECT val FROM pos_counters WHERE name = 'kardex'").first();
      const nextKardex = (Number(counterRow?.val) || 0) + 1;
      const nextRev = crypto.randomUUID();
      await db.batch([
        db.prepare('UPDATE ingredients SET stock = ?, cost = ? WHERE id = ?').bind(next, unitCost, ing.id),
        db.prepare(
          `INSERT INTO kardex_movements
            (id, date, ing_name, type, doc, prev_stock, qty, next_stock, unit, station, ingredient_id, business_date, created_iso)
           VALUES (?, ?, ?, 'ENTRADA', ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(`k${nextKardex}`, clock.dateTimeLabel, ing.name, `Compra ${doc}`, prev, qty, next, ing.unit, ing.station, ing.id, clock.businessDate, clock.iso),
        db.prepare(
          `INSERT INTO pos_purchases (id, business_date, date_label, doc, supplier, item, ingredient_id, qty, total, created_iso, kardex_movement_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind('pur_' + crypto.randomUUID().slice(0, 12), clock.businessDate, clock.dateTimeLabel, doc, supplier, `${ing.name} (${qty} ${ing.unit})`, ing.id, qty, total, clock.iso, `k${nextKardex}`),
        db.prepare("INSERT OR REPLACE INTO pos_counters (name, val) VALUES ('kardex', ?)").bind(nextKardex),
        revisionBumpStatement(db, nextRev)
      ]);
      return json({ ok: true, revision: nextRev }, 201);
    }

    if (path === '/api/reports' && method === 'GET') {
      const period = ['day', 'week', 'month', 'year'].includes(url.searchParams.get('period'))
        ? url.searchParams.get('period')
        : 'day';
      const anchorDate = url.searchParams.get('date') || clock.businessDate;
      const report = await buildPeriodReport(db, { period, anchorDate, now });
      return json({ ok: true, ...report });
    }

    return reject('Ruta no encontrada.', 404);
  } catch (error) {
    if (error instanceof RangeError) return reject(error.message, 400);
    console.error('POS API request failed', method, error.name);
    return reject('No se pudo completar la solicitud.', 500);
  }
}
