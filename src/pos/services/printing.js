import { runBixolon, thermalReceiptText } from '../../../public/bixolon.js';
import { receiptPdf } from '../../../public/receipt-pdf.js';

function formatThermalComandaText(order) {
  const sep = '------------------------------------------\n';
  const origin = order.channel === 'DELIVERY' ? 'DELIVERY' : order.channel === 'RECOJO' ? 'PARA LLEVAR' : `${order.table || 'Mesa'}${order.takeaway ? ' · PARA LLEVAR' : ''}`;
  let out = `THE BURGERS BROTHER - COMANDA\n${sep}`;
  out += `ORDEN: ${order.code || ''}  (${origin})\n`;
  out += `CLIENTE: ${order.customer || ''}\n`;
  if (order.channel === 'DELIVERY') {
    if (order.phone) out += `TEL: ${order.phone}\n`;
    if (order.address) out += `DIR: ${order.address}\n`;
  }
  out += `FECHA: ${order.approvedAt || order.createdAt || ''}\n${sep}`;
  for (const item of order.items || []) {
    out += `${item.qty}x ${item.name}  S/ ${(Number(item.qty) * Number(item.unitPrice)).toFixed(2)}\n`;
    if (item.flavors?.length) out += `  Sabores: ${item.flavors.join(', ')}\n`;
    if (item.extras?.length) out += `  Extras: ${item.extras.map(e => e.name || e).join(', ')}\n`;
    if (item.note) out += `  Nota: ${item.note}\n`;
  }
  if (order.note) out += `${sep}NOTA: ${order.note}\n`;
  out += `${sep}TOTAL: S/ ${(Number(order.total) || 0).toFixed(2)}\n\n\n`;
  return out;
}

const BIXOLON_STORAGE_KEY = 'tbb_bixolon_cfg';

export function loadBixolonConfig() {
  try {
    const parsed = JSON.parse(localStorage.getItem(BIXOLON_STORAGE_KEY) || '{}');
    return {
      name: typeof parsed.name === 'string' && parsed.name ? parsed.name : 'Printer1',
      secure: parsed.secure !== false,
    };
  } catch {
    return { name: 'Printer1', secure: true };
  }
}

export function saveBixolonConfig(cfg) {
  try {
    localStorage.setItem(BIXOLON_STORAGE_KEY, JSON.stringify(cfg));
  } catch {}
}

export async function printOrderWithBixolon(order, mode, config) {
  const cfg = config || loadBixolonConfig();
  if (mode === 'comanda') {
    return runBixolon(cfg, formatThermalComandaText(order));
  }
  const issuedAt = order.deliveredAt || order.createdAt || '';
  const text = thermalReceiptText(order, issuedAt);
  return runBixolon(cfg, text);
}

let jsPdfLoadingPromise = null;
function ensureJsPdf() {
  if (window.jspdf?.jsPDF) return Promise.resolve(window.jspdf.jsPDF);
  jsPdfLoadingPromise ||= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = './vendor/jspdf.umd.min.js';
    script.onload = () => (window.jspdf?.jsPDF ? resolve(window.jspdf.jsPDF) : reject(new Error('No se pudo cargar jsPDF.')));
    script.onerror = () => reject(new Error('No se pudo descargar jsPDF.'));
    document.head.appendChild(script);
  });
  return jsPdfLoadingPromise;
}

export async function downloadOrderPdf(order) {
  const Pdf = await ensureJsPdf();
  const issuedAt = order.deliveredAt || order.createdAt || '';
  const safeOrder = {
    ...order,
    boletaNum: order.boletaNum || order.code || 'TICKET',
  };
  // receiptPdf returns a Blob (the legacy page shares it), so download it through a link.
  const blob = receiptPdf(Pdf, safeOrder, issuedAt);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeOrder.boletaNum}-${order.code || 'pedido'}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function printBrowserHtml(html) {
  const win = window.open('', '_blank', 'width=420,height=640');
  if (!win) {
    window.print();
    return;
  }
  win.document.write(
    `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Impresión POS</title>` +
    `<style>body{font-family:monospace;padding:12px;color:#111;max-width:80mm;margin:0 auto;}</style></head>` +
    `<body>${html}<script>window.onload=()=>{setTimeout(()=>{window.print();window.close();},120);};<\/script></body></html>`
  );
  win.document.close();
}

export function buildQrSvgMarkup(text, cellSize = 4, margin = 4) {
  if (typeof window.qrcode !== 'function') return '';
  const qr = window.qrcode(0, 'M');
  qr.addData(String(text || ''));
  qr.make();
  return qr.createSvgTag(cellSize, margin);
}

export function downloadQrPngFile(tableNum, url) {
  if (typeof window.qrcode !== 'function') return false;
  const qr = window.qrcode(0, 'M');
  qr.addData(String(url));
  qr.make();
  const count = qr.getModuleCount();
  const scale = 12;
  const pad = 40;
  const labelH = 56;
  const size = count * scale + pad * 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size + labelH;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#111111';
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (qr.isDark(r, c)) {
        ctx.fillRect(pad + c * scale, pad + r * scale, scale, scale);
      }
    }
  }
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`The Burgers Brother · Mesa ${tableNum}`, size / 2, size + 24);
  ctx.font = '14px sans-serif';
  ctx.fillStyle = '#555555';
  ctx.fillText('Escanea para pedir', size / 2, size + 44);
  const a = document.createElement('a');
  a.download = `mesa-${tableNum}-qr.png`;
  a.href = canvas.toDataURL('image/png');
  a.click();
  return true;
}

export function buildThermalPreviewText(order, mode = 'comanda') {
  if (!order) return '';
  if (mode === 'comanda') return formatThermalComandaText(order);
  return thermalReceiptText(order, order.deliveredAt || order.createdAt || '');
}
