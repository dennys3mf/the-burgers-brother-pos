import { receiptLogo } from './receipt-logo.js';
import { formatWingFlavors } from './catalog.js';
import { receiptOrigin } from './bixolon.js';

// BIXOLON paper is 80 mm wide, with a 72 mm printable area.
export function receiptPdf(Pdf, order, issuedAt) {
  const total = Number(order.total) || 0;
  const amount = value => 'S/ ' + Number(value).toFixed(2);
  const layout = new Pdf({ unit: 'mm', format: [80, 100] });
  const lines = [];
  function add(text, { bold = false, center = false, size = 9, right = '' } = {}) {
    layout.setFont('helvetica', bold ? 'bold' : 'normal');
    layout.setFontSize(size);
    const lineWidth = 72 - (right ? layout.getTextWidth(right) + 3 : 0);
    layout.splitTextToSize(String(text), lineWidth).forEach((line, index) => {
      lines.push({ line, right: index === 0 ? right : '', bold, center, size });
    });
  }
  const rule = () => lines.push({ rule: true });
  lines.push({ logo: true });
  add('TICKET DE CONSUMO', { bold: true, center: true, size: 11 });
  add(order.boletaNum || order.code, { bold: true, center: true });
  if (issuedAt) add(issuedAt, { center: true, size: 8 });
  rule();
  add('Pedido', { right: order.dayNumber ? `#${order.dayNumber} · ${order.code || ''}`.replace(/ · $/, '') : order.code });
  add('Tipo', { right: receiptOrigin(order) });
  if (order.customer) add('Cliente: ' + order.customer);
  if (order.channel === 'DELIVERY' && order.address) add('Dirección: ' + order.address);
  rule();
  add('CANT  DESCRIPCIÓN', { right: 'IMPORTE', bold: true, size: 8 });
  rule();
  for (const item of order.items) {
    add(item.qty + ' × ' + item.name, { right: amount(item.qty * item.unitPrice) });
    if (item.flavors?.length) add('Sabores: ' + formatWingFlavors(item.flavors), { size: 8 });
    if (item.extras?.length) add('+ ' + item.extras.map(extra => extra.name || extra).join(', '), { size: 8 });
    if (item.note) add('Nota: ' + item.note, { size: 8 });
    if (item.takeaway) add('Para llevar', { size: 8 });
  }
  if (order.note) {
    rule();
    add('Nota del pedido: ' + order.note, { bold: true, size: 8 });
  }
  rule();
  add('TOTAL', { right: amount(total), bold: true, size: 11 });
  const paid = order.paymentStatus === 'PAGADO';
  add('Pago', { right: paid ? order.paymentMethod : 'PENDIENTE' });
  const received = Number(order.cashReceived);
  if (paid && order.paymentMethod === 'Efectivo' && Number.isFinite(received) && received > 0) {
    add('Recibido', { right: amount(received) });
    add('Vuelto', { right: amount(Number(order.cashChange) || 0) });
  }
  rule();
  add('¡Gracias por tu compra!', { center: true, bold: true });
  add('theburgersbrother.com', { center: true, size: 8 });
  add('Pedidos / WhatsApp: 958 656 930', { center: true, size: 8 });

  // Keep long receipts within limits of mobile PDF viewers and print services.
  const heightOf = row => row.logo ? 32 : row.rule ? 4 : row.size * .46;
  const chunks = [[]];
  let height = 0;
  for (const row of lines) {
    if (height + heightOf(row) > 270) {
      chunks.push([]);
      height = 0;
    }
    chunks.at(-1).push(row);
    height += heightOf(row);
  }
  const format = rows => [80, Math.max(80, 12 + rows.reduce((sum, row) => sum + heightOf(row), 0))];
  const doc = new Pdf({ unit: 'mm', format: format(chunks[0]), compress: true });
  chunks.forEach((rows, page) => {
    if (page) doc.addPage(format(rows), 'portrait');
    let y = 7;
    for (const row of rows) {
      if (row.logo) {
        doc.addImage(receiptLogo, 'PNG', 16, y - 3, 48, 48 * 230 / 384);
      } else if (row.rule) {
        doc.setDrawColor(0);
        doc.line(4, y - 1.5, 76, y - 1.5);
      } else {
        doc.setFont('helvetica', row.bold ? 'bold' : 'normal');
        doc.setFontSize(row.size);
        doc.text(row.line, row.center ? 40 : 4, y, { align: row.center ? 'center' : 'left' });
        if (row.right) doc.text(row.right, 76, y, { align: 'right' });
      }
      y += heightOf(row);
    }
  });
  return doc.output('blob');
}

// Kitchen comanda as PDF, drawn from the same blocks as the thermal print (no logo, no prices per item).
export function comandaPdf(Pdf, blocks) {
  const sizes = { big: 14, tall: 11 };
  const rows = [];
  const measure = new Pdf({ unit: 'mm', format: [80, 100] });
  // Join the lines the 42-column wrap split, so large text re-wraps to the PDF width.
  const merged = [];
  for (const block of blocks) {
    const prev = merged.at(-1);
    if (prev && block.more && block.size) {
      prev.text += ' ' + block.text.trim();
    } else {
      merged.push({ ...block });
    }
  }
  for (const block of merged) {
    if (block.logo) continue;
    const size = sizes[block.size] || 8;
    const bold = Boolean(block.bold || block.size);
    // Rules and label/value pairs keep their monospace columns; large text wraps to the paper.
    if (!block.size || /^[-=]+$/.test(block.text)) {
      rows.push({ text: block.text, size, bold, center: block.align === 'center', invert: block.invert });
      continue;
    }
    measure.setFont('courier', bold ? 'bold' : 'normal');
    measure.setFontSize(size);
    measure.splitTextToSize(block.text.trim(), 72).forEach(text => {
      rows.push({ text, size, bold, center: block.align === 'center', invert: block.invert });
    });
  }
  const heightOf = row => row.size * .45;
  const height = Math.max(60, 12 + rows.reduce((sum, row) => sum + heightOf(row), 0));
  const doc = new Pdf({ unit: 'mm', format: [80, height], compress: true });
  let y = 6;
  for (const row of rows) {
    const h = heightOf(row);
    doc.setFont('courier', row.bold ? 'bold' : 'normal');
    doc.setFontSize(row.size);
    if (row.invert) {
      doc.setFillColor(0, 0, 0);
      doc.rect(4, y - 0.5, 72, h + 0.6, 'F');
      doc.setTextColor(255, 255, 255);
    }
    doc.text(row.text || ' ', row.center ? 40 : 4, y + h * .78, { align: row.center ? 'center' : 'left' });
    doc.setTextColor(0, 0, 0);
    y += h;
  }
  return doc.output('blob');
}
