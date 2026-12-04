import assert from 'node:assert/strict';
import test from 'node:test';
import { isPrepLate, PREP_LATE_MINUTES } from '../public/pos/views.js';

const start = Date.parse('2026-12-04T15:00:00.000Z');
const at = minutes => start + minutes * 60000;

test('dine-in and pickup orders turn late at 10 minutes', () => {
  for (const channel of ['MESA', 'RECOJO']) {
    const order = { channel, createdIso: new Date(start).toISOString() };
    assert.equal(isPrepLate(order, at(PREP_LATE_MINUTES.DEFAULT - 1)), false);
    assert.equal(isPrepLate(order, at(PREP_LATE_MINUTES.DEFAULT)), true);
  }
});

test('delivery orders turn late at 60 minutes', () => {
  const order = { channel: 'DELIVERY', createdIso: new Date(start).toISOString() };
  assert.equal(isPrepLate(order, at(59)), false);
  assert.equal(isPrepLate(order, at(60)), true);
});

test('orders without a usable timestamp are never marked late', () => {
  assert.equal(isPrepLate({ channel: 'MESA' }, at(500)), false);
});
