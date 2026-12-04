import test from 'node:test';
import assert from 'node:assert/strict';
import { cashChange, formatPen, parseCents, toCents } from '../public/money.js';

test('S/ 41 paid with S/ 100 gives S/ 59 change and S/ 41 into the drawer', () => {
  const r = cashChange(toCents(41), parseCents('100'));
  assert.equal(r.change, 5900);
  assert.equal(r.missing, 0);
  assert.equal(r.netToDrawer, 4100);
});

test('S/ 30 received for S/ 41 leaves S/ 11 missing and no change', () => {
  const r = cashChange(4100, 3000);
  assert.equal(r.missing, 1100);
  assert.equal(r.change, 0);
});

test('exact cash gives zero change', () => {
  assert.deepEqual(cashChange(4100, 4100), { due: 4100, received: 4100, change: 0, missing: 0, netToDrawer: 4100 });
});

test('cents math does not drift with decimals', () => {
  assert.equal(cashChange(toCents(17.9), parseCents('20')).change, 210);
  assert.equal(toCents(0.1 + 0.2), 30);
});

test('parseCents rejects empty, negative, NaN, letters and more than two decimals', () => {
  for (const bad of ['', '  ', '-5', 'abc', '1.234', 'NaN', '1e3', '10..5', null, undefined, -1, NaN, Infinity]) {
    assert.equal(parseCents(bad), null, String(bad));
  }
  assert.equal(parseCents('41,50'), 4150);
  assert.equal(parseCents('0.5'), 50);
  assert.equal(parseCents(100), 10000);
});

test('formatPen uses Peruvian soles with two decimals', () => {
  assert.equal(formatPen(5900), 'S/ 59.00');
  assert.equal(formatPen(123456), 'S/ 1,234.56');
});
