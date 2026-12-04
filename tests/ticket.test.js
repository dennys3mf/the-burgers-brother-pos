import test from 'node:test';
import assert from 'node:assert/strict';
import { thermalReceiptText } from '../public/bixolon.js';

// Demo data only: no real customer codes.
const order = {
  code: 'TBB-000013', boletaNum: 'BI-001-00013', channel: 'RECOJO', customer: 'Cliente demo',
  items: [{ qty: 1, name: 'Combo Alas, Risas y Salsas', unitPrice: 38 }, { qty: 3, name: 'Táper', unitPrice: 1 }],
  total: 41, paymentStatus: 'PAGADO', paymentMethod: 'Efectivo', cashReceived: 100, cashChange: 59,
};

test('customer ticket is a consumption ticket without tax wording', () => {
  const text = thermalReceiptText(order, '03/12/2026 8:53 p. m.');
  assert.match(text, /TICKET DE CONSUMO/);
  assert.doesNotMatch(text, /SUNAT|IGV|gravada|sin validez tributaria|BOLETA/i);
  assert.match(text, /TOTAL\s+S\/ 41\.00/);
  assert.match(text, /Recibido\s+S\/ 100\.00/);
  assert.match(text, /Vuelto\s+S\/ 59\.00/);
  assert.match(text, /¡Gracias por tu compra!/);
  assert.match(text, /theburgersbrother\.com/);
  assert.match(text, /\(Recoger\)/);
  for (const line of text.split('\n')) assert.ok(line.length <= 42, `line fits 42 columns: ${line}`);
});

test('reprint without cash details shows the method but no change lines', () => {
  const text = thermalReceiptText({ ...order, cashReceived: undefined, cashChange: undefined, paymentMethod: 'Yape' }, '');
  assert.match(text, /Método: Yape/);
  assert.doesNotMatch(text, /Recibido|Vuelto/);
});
