import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeKardexMovement } from '../public/pos/views.js';

const ingredients = [{ id: 'ing1', name: 'Carne Asado de Tira', station: 'COCINA', unit: 'g' }];

test('Kardex maps server fields (ingName, prev, next) to the columns the view shows', () => {
  const row = normalizeKardexMovement(
    { id: 'k1', ingName: 'Carne Asado de Tira', ingId: 'ing1', prev: 300, qty: -150, next: 150, unit: 'g', station: 'COCINA' },
    ingredients
  );
  assert.equal(row.item, 'Carne Asado de Tira');
  assert.equal(row.prevStock, 300);
  assert.equal(row.qty, -150);
  assert.equal(row.newStock, 150);
  assert.equal(row.unit, 'g');
});

test('Kardex fills station from the ingredient on legacy rows and keeps missing stock as null, not zero', () => {
  const row = normalizeKardexMovement({ id: 'k2', ingName: 'carne asado de tira', qty: -2, station: null }, ingredients);
  assert.equal(row.station, 'COCINA');
  assert.equal(row.prevStock, null);
  assert.equal(row.newStock, null);
  const zero = normalizeKardexMovement({ id: 'k3', ingName: 'X', prev: 0, qty: 5, next: 5 }, []);
  assert.equal(zero.prevStock, 0);
});
