import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_DELAY_THRESHOLDS,
  normalizeDelayThresholds,
  orderActionPolicy,
  orderDelayLevel,
  orderPaymentSummary,
  orderPrepStatus,
  orderSimpleStatus,
  orderStationSplit,
  sortOrders,
} from '../public/pos/order-board.js';

const now = Date.parse('2026-12-04T20:00:00.000Z');
const ago = minutes => new Date(now - minutes * 60000).toISOString();
const order = (id, status, minutes, extra = {}) => ({ id, status, channel: 'MESA', total: 20, items: [], createdIso: ago(minutes), ...extra });

test('delay level follows the configured thresholds and ignores finished orders', () => {
  const t = { warn: 10, late: 20 };
  assert.equal(orderDelayLevel(order('a', 'POR_APROBAR', 4), now, t), 'ok');
  assert.equal(orderDelayLevel(order('a', 'POR_APROBAR', 10), now, t), 'warn');
  assert.equal(orderDelayLevel(order('a', 'EN_COCINA', 212), now, t), 'late');
  assert.equal(orderDelayLevel(order('a', 'ENTREGADO', 212), now, t), null);
});

test('thresholds are sanitised: late is always after warn', () => {
  assert.deepEqual(normalizeDelayThresholds({ warn: 'x', late: null }), DEFAULT_DELAY_THRESHOLDS);
  assert.deepEqual(normalizeDelayThresholds({ warn: 30, late: 10 }), { warn: 30, late: 31 });
});

test('priority puts late orders first, then the ones waiting for someone, then the oldest', () => {
  const list = [
    order('fresh-cooking', 'EN_COCINA', 2),
    order('fresh-approve', 'POR_APROBAR', 3),
    order('late-cooking', 'EN_COCINA', 212),
    order('ready', 'LISTO_CHEF', 5),
    order('done', 'ENTREGADO', 300),
  ];
  assert.deepEqual(sortOrders(list, 'priority', now).map(o => o.id), ['late-cooking', 'fresh-approve', 'ready', 'fresh-cooking', 'done']);
  assert.deepEqual(sortOrders(list, 'oldest', now).map(o => o.id), ['done', 'late-cooking', 'ready', 'fresh-approve', 'fresh-cooking']);
  assert.deepEqual(sortOrders(list, 'newest', now).map(o => o.id)[0], 'fresh-cooking');
  assert.deepEqual(sortOrders(list, 'status', now).map(o => o.id), ['fresh-approve', 'ready', 'late-cooking', 'fresh-cooking', 'done']);
});

test('preparation and payment are reported separately', () => {
  const paid = order('p', 'EN_COCINA', 4, { paymentStatus: 'PAGADO', paymentMethod: 'Efectivo', cashReceived: 50, cashChange: 7 });
  assert.equal(orderPrepStatus(paid).label, 'En preparación');
  assert.deepEqual(orderPaymentSummary(paid), {
    paid: true,
    label: 'Pagado con efectivo',
    method: 'Efectivo',
    paidAmount: 20,
    pending: 0,
    cashReceived: 50,
    cashChange: 7,
  });
  const unpaid = orderPaymentSummary(order('u', 'LISTO_CHEF', 4));
  assert.equal(unpaid.paid, false);
  assert.equal(unpaid.pending, 20);
  assert.equal(unpaid.cashReceived, null);
  assert.equal(orderPaymentSummary(order('c', 'CANCELADO', 4)).pending, 0);
});

test('paid orders cannot be cancelled and only allow limited edits (mirrors the API)', () => {
  assert.deepEqual(orderActionPolicy(order('a', 'EN_COCINA', 4)), { canEdit: true, editLimited: false, canCancel: true, cancelBlocked: false });
  assert.deepEqual(orderActionPolicy(order('b', 'EN_COCINA', 4, { paymentStatus: 'PAGADO' })), {
    canEdit: true,
    editLimited: true,
    canCancel: false,
    cancelBlocked: true,
  });
  assert.equal(orderActionPolicy(order('c', 'POR_APROBAR', 4, { boletaNum: 'B-1' })).canCancel, false);
  assert.equal(orderActionPolicy(order('d', 'ENTREGADO', 4)).canEdit, false);
});

test('station progress shows only when stations differ', () => {
  const items = [{ station: 'COCINA' }, { station: 'BARRA' }];
  assert.deepEqual(orderStationSplit(order('a', 'EN_COCINA', 4, { items })), []);
  const split = orderStationSplit(order('b', 'EN_COCINA', 4, { items, stationCompletedAt: { BARRA: ago(1) } }));
  assert.deepEqual(split.map(s => [s.label, s.ready]), [['Cocina', false], ['Barra', true]]);
  assert.deepEqual(orderStationSplit(order('c', 'EN_COCINA', 4, { items: [{ station: 'COCINA' }] })), []);
});

test('modo simple: open orders read Por cobrar or Cobrado · por entregar, never kitchen states', () => {
  assert.equal(orderSimpleStatus({ status: 'EN_COCINA', paymentStatus: 'PENDIENTE' }).label, 'Por cobrar');
  assert.equal(orderSimpleStatus({ status: 'LISTO_CHEF', paymentStatus: 'PENDIENTE' }).label, 'Por cobrar');
  assert.equal(orderSimpleStatus({ status: 'EN_COCINA', paymentStatus: 'PAGADO' }).label, 'Cobrado · por entregar');
  assert.equal(orderSimpleStatus({ status: 'ENTREGADO', paymentStatus: 'PAGADO' }).label, 'Cobrado');
  assert.equal(orderSimpleStatus({ status: 'POR_APROBAR', channel: 'MESA' }).label, 'Del QR');
  assert.equal(orderSimpleStatus({ status: 'CANCELADO' }).label, 'Cancelado');
  assert.equal(orderSimpleStatus({ status: 'CANCELADO', reviewStatus: 'PENDIENTE' }).label, 'No cobrado');
});
