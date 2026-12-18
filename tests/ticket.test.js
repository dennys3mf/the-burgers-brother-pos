import test from 'node:test';
import assert from 'node:assert/strict';
import { thermalComandaBlocks, thermalComandaText, thermalReceiptBlocks, thermalReceiptText } from '../public/bixolon.js';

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
  assert.match(text, /Tipo\s+Recoger/);
  assert.match(text, /Pedido\s+TBB-000013/);
  for (const line of text.split('\n')) assert.ok(line.length <= 42, `line fits 42 columns: ${line}`);
});

test('reprint without cash details shows the method but no change lines', () => {
  const text = thermalReceiptText({ ...order, cashReceived: undefined, cashChange: undefined, paymentMethod: 'Yape' }, '');
  assert.match(text, /Pago\s+Yape/);
  assert.doesNotMatch(text, /Recibido|Vuelto/);
});

test('unpaid ticket says the payment is pending', () => {
  const text = thermalReceiptText({ ...order, paymentStatus: 'PENDIENTE' }, '');
  assert.match(text, /Pago\s+PENDIENTE/);
  assert.doesNotMatch(text, /Recibido|Vuelto/);
});

test('customer ticket prints the logo first, then the ticket title', () => {
  const blocks = thermalReceiptBlocks(order, '03/12/2026 8:53 p. m.');
  assert.equal(blocks[0].logo, true);
  assert.ok(blocks.some(block => block.text === 'TICKET DE CONSUMO' && block.bold));
  assert.ok(blocks.some(block => /^TOTAL\s+S\/ 41\.00$/.test(block.text) && block.size === 'tall'));
});

test('kitchen comanda has no logo or item prices, big code and items by station', () => {
  const kitchenOrder = {
    code: 'TBB-000014', channel: 'MESA', table: 'Mesa 4', customer: 'Cliente demo', total: 52, paymentStatus: 'PENDIENTE',
    note: 'traer servilletas',
    items: [
      { qty: 2, name: 'Hamburguesa demo', unitPrice: 18, station: 'COCINA', note: 'sin cebolla', extras: [{ name: 'Tocino' }] },
      { qty: 2, name: 'Bebida demo', unitPrice: 8, station: 'BARRA' },
      { qty: 1, name: 'Recargo', unitPrice: 2, menuId: 'delivery-card-fee' },
    ],
  };
  const blocks = thermalComandaBlocks(kitchenOrder);
  const text = thermalComandaText(kitchenOrder);
  assert.ok(!blocks.some(block => block.logo));
  assert.ok(blocks.some(block => block.text === 'TBB-000014' && block.size === 'big'));
  assert.ok(blocks.some(block => block.text === '2x Hamburguesa demo' && block.bold && block.size === 'tall'));
  assert.match(text, /\[ COCINA \][\s\S]*Hamburguesa demo[\s\S]*\[ BARRA \][\s\S]*Bebida demo/);
  assert.match(text, />> SIN CEBOLLA/);
  assert.match(text, /NOTA: TRAER SERVILLETAS/);
  assert.match(text, /POR COBRAR/);
  assert.doesNotMatch(text, /Recargo|S\/ 36\.00|THE BURGERS BROTHER/);
  for (const block of blocks) {
    const width = block.size === 'big' ? 21 : 42;
    assert.ok(block.text.length <= width, `line fits ${width} columns: ${block.text}`);
  }
});

test('PDF button downloads the document of the selected tab', async () => {
  const { readFileSync } = await import('node:fs');
  const printing = readFileSync(new URL('../src/pos/services/printing.js', import.meta.url), 'utf8');
  const modals = readFileSync(new URL('../src/pos/components/OrderModals.jsx', import.meta.url), 'utf8');
  assert.match(printing, /mode === 'comanda'\) \{\s*blob = comandaPdf\(Pdf, thermalComandaBlocks\(order\)\)/);
  assert.match(modals, /downloadOrderPdf\(printOrder, tab\)/);
});

test('comanda splits table dishes from the dishes «Para llevar» of a Mesa order', () => {
  const order = {
    code: 'BB-MIX', dayNumber: 7, channel: 'MESA', table: 'Mesa 2', takeaway: false, total: 40,
    items: [
      { menuId: 'm1', name: 'Clásica', qty: 1, station: 'COCINA', unitPrice: 15 },
      { menuId: 'm1', name: 'Clásica', qty: 1, station: 'COCINA', unitPrice: 15, takeaway: true },
      { menuId: 'taper', name: 'Táper', qty: 1, station: 'SERVICIO', unitPrice: 1 }
    ]
  };
  const text = thermalComandaText(order);
  assert.match(text, /MESA 2 \+ LLEVAR/);
  assert.ok(text.indexOf('PARA LA MESA') < text.indexOf('PARA LLEVAR **'));
  assert.ok(text.indexOf('** PARA LLEVAR **') < text.lastIndexOf('1x Clásica'));
  assert.match(thermalReceiptText(order), /Mesa 2 \+ Para llevar/);
});
