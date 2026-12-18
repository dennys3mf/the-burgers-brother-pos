
import { receiptLogo } from './receipt-logo.js';
import { formatWingFlavors } from './catalog.js';

const statusCommand = { checkPrinterStatus: [] };

const wait = ms =>
  new Promise(resolve => setTimeout(resolve, ms));

async function request(url, data) {
  let response;

  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Accept': 'application/json'
      },
      body: JSON.stringify(data),
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
      targetAddressSpace: 'loopback',
      signal: AbortSignal.timeout(12000)
    });
  } catch (error) {
    throw new Error(
      'No se pudo comunicar con BIXOLON por HTTPS. ' +
      'Verifica que WebPrintSDK esté abierto y que Chrome permita ' +
      'el acceso a la red local. Detalle: ' +
      (error?.message || 'Error de conexión')
    );
  }

  if (response.status === 404) {
    throw new Error(
      'BIXOLON no encontró ese nombre de impresora.'
    );
  }

  const responseText = await response.text();

  if (!response.ok) {
    throw new Error(
      'Error HTTP ' + response.status + ': ' +
      responseText.slice(0, 200)
    );
  }

  try {
    return JSON.parse(responseText);
  } catch {
    throw new Error(
      'BIXOLON devolvió una respuesta no válida: ' +
      responseText.slice(0, 200)
    );
  }
}

function getStatus(result) {
  return String(result?.Result ?? '')
    .trim()
    .toLowerCase();
}

function isPending(status) {
  return /^(ready|progress|in progress|timeout)$/i.test(status);
}

function isSuccessful(status) {
  return /^(success|ok|complete|completed|0)$/i.test(status);
}

export async function runBixolon(
  { name, secure },
  text,
  qrCode
) {
  const url = printerUrl({ name, secure });

  const id =
    crypto.getRandomValues(new Uint32Array(1))[0] & 0x7fffffff;

  const functions = {
    func1: statusCommand
  };

  if (text) {
    functions.func2 = {
      setCharacterset: [1252]
    };

    const printText = value => ({
      printText: [
        value,
        0, 0,
        false, false, false,
        0, 0
      ]
    });

    const feed = '\n\n\n\n';
    const heading = 'THE BURGERS BROTHER\n';

    const brandedReceipt =
      !qrCode && text.startsWith(heading);

    if (brandedReceipt) {
      functions.func3 = {
        printBitmap: [
          receiptLogo,
          384,
          1,
          false
        ]
      };
    }

    const comandaHeading = 'COMANDA DE SERVICIO\n';

    const brandedComanda =
      Boolean(qrCode) && text.startsWith(comandaHeading);

    const body = brandedReceipt
      ? text.slice(heading.length)
      : brandedComanda
        ? text.slice(comandaHeading.length)
        : text;

    if (brandedComanda) {
      functions.func3 = {
        printText: [
          comandaHeading,
          0, 1,
          true, false, false,
          0, 1
        ]
      };
    }

    let nextCommand =
      brandedComanda || brandedReceipt ? 4 : 3;

    const append = command => {
      functions['func' + nextCommand++] = command;
    };

    if (brandedComanda) {
      const parts = body.trimEnd()
        .split(/(^\d+x [^\n]*\n?)/m)
        .filter(Boolean);

      for (const part of parts) {
        if (/^\d+x /.test(part)) {
          append({
            printText: [
              part.trimEnd() + '\n',
              0, 0,
              true, false, false,
              0, 0
            ]
          });
        } else {
          append(
            printText(
              part.endsWith('\n') ? part : part + '\n'
            )
          );
        }
      }
    } else {
      append(
        printText(
          body.trimEnd() + (qrCode ? '\n' : feed)
        )
      );
    }

    if (qrCode) {
      append({
        printQRCode: [
          qrCode,
          1, 1,
          brandedComanda ? 5 : 6,
          1
        ]
      });

      append(printText(feed));
    }
  }

  return sendJob(url, id, functions, Boolean(text));
}


function printerUrl({ name, secure }) {
  if (!/^[a-zA-Z0-9]{1,32}$/.test(name)) {
    throw new Error(
      'Indica el nombre lógico de la impresora registrado en BIXOLON.'
    );
  }
  return (secure ? 'https' : 'http') +
    '://127.0.0.1:18080/WebPrintSDK/' + name;
}

async function sendJob(url, id, functions, isPrint) {
  // 1. Enviar el trabajo de impresión UNA sola vez.
  let result = await request(url, {
    id,
    functions
  });

  let status = getStatus(result);

  // 2. Comprobación de disponibilidad sin imprimir.
  if (!isPrint) {
    if (isSuccessful(status) || status === 'ready') {
      return;
    }

    throw new Error(
      'Estado de BIXOLON: ' +
      (status || 'sin respuesta')
    );
  }

  // 3. Consultar el resultado de impresión.
  // Nunca volver a enviar el ticket durante estas consultas.
  const responseId = result?.ResponseID;
  const requestId = result?.RequestID ?? id;

  if (responseId == null) {
    if (isSuccessful(status)) {
      return;
    }

    throw new Error(
      'BIXOLON recibió la solicitud, pero no devolvió ' +
      'un ResponseID. Revisa la impresora antes de reenviar.'
    );
  }

  let attempts = 0;
  const maxAttempts = 8;

  while (isPending(status) && attempts < maxAttempts) {
    attempts++;

    await wait(300);

    result = await request(url + '/checkStatus', {
      RequestID: requestId,
      ResponseID: responseId,
      Timeout: 5
    });

    status = getStatus(result);
  }

  // 4. Resultado final.
  if (isSuccessful(status)) {
    return;
  }

  if (isPending(status)) {
    throw new Error(
      'BIXOLON todavía no confirmó la impresión. ' +
      'Revisa si salió el ticket antes de reenviar. ' +
      'Último estado: ' + status
    );
  }

  throw new Error(
    'BIXOLON informó un problema de impresión: ' +
    (status || 'respuesta sin estado')
  );
}
// Customer ticket (non-fiscal). It never shows tax breakdowns or tax-authority wording,
// so it cannot be mistaken for an electronic boleta.
export function receiptOrigin(order) {
  if (order.channel === 'DELIVERY') return 'Delivery';
  if (order.channel === 'RECOJO') return order.table === 'Rappi' ? 'RAPPI' : 'Recoger';
  const mixed = (order.items || []).some(item => item.takeaway === true);
  return (order.table || 'Mesa') + (order.takeaway ? ' · Para llevar' : (mixed ? ' + Para llevar' : ''));
}

// Thermal layout: a document is a list of blocks. Each block is a line of text with a style,
// or the logo bitmap. The same blocks drive the BIXOLON job and the on-screen preview.
// Paper: 42 columns in font A. "tall" doubles the height only (still 42 columns),
// "big" doubles width and height (21 columns).
export const THERMAL_COLUMNS = 42;
const BRAND_NAME = 'THE BURGERS BROTHER';

const cleanText = value =>
  String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function wrapText(value, width = THERMAL_COLUMNS) {
  const text = cleanText(value);
  if (!text) return [];
  return text.match(new RegExp('.{1,' + width + '}(?:\\s|$)|.{1,' + width + '}', 'g'))
    .map(line => line.trim())
    .filter(Boolean);
}

const columnsFor = size => (size === 'big' ? THERMAL_COLUMNS / 2 : THERMAL_COLUMNS);

// One text block per printed line; long text is wrapped to the line width of its size.
function lines(value, style = {}, indent = 0) {
  const pad = ' '.repeat(indent);
  // "more" marks a line that continues the previous one after wrapping.
  return wrapText(value, columnsFor(style.size) - indent)
    .map((text, index) => ({ ...style, text: pad + text, ...(index ? { more: true } : {}) }));
}

// Label on the left, value on the right; wraps when both do not fit on one line.
function pairLine(label, value, style = {}) {
  const width = columnsFor(style.size);
  const left = cleanText(label);
  const right = cleanText(value);
  if (left.length + right.length + 1 <= width) {
    return [{ ...style, text: left.padEnd(width - right.length) + right }];
  }
  return [
    ...lines(left, style),
    { ...style, text: right.padStart(width) }
  ];
}

const ruleLine = (char = '-') => ({ text: char.repeat(THERMAL_COLUMNS) });
const amountText = value => 'S/ ' + (Number(value) || 0).toFixed(2);

// Plain text for previews, the browser print and the old text-only path.
export function thermalBlocksToText(blocks) {
  return blocks.map(block => {
    const text = block.logo ? BRAND_NAME : block.text;
    if (block.align !== 'center') return text;
    const width = THERMAL_COLUMNS;
    return text.length >= width ? text : ' '.repeat(Math.floor((width - text.length) / 2)) + text;
  }).join('\n');
}

// Daily number first (#1, #2… restarts each day); the internal code stays for lookups.
export function orderRef(order) {
  if (!order?.dayNumber) return order?.code || '';
  return order.code ? `#${order.dayNumber} · ${order.code}` : `#${order.dayNumber}`;
}

export function thermalReceiptBlocks(order, issuedAt) {
  const paid = order.paymentStatus === 'PAGADO';
  const received = Number(order.cashReceived);
  const change = Number(order.cashChange);
  const showCash = paid && order.paymentMethod === 'Efectivo' && Number.isFinite(received) && received > 0;
  const center = { align: 'center' };

  return [
    { logo: true, align: 'center' },
    { text: '' },
    ...lines('TICKET DE CONSUMO', { ...center, bold: true, size: 'tall' }),
    ...lines(order.boletaNum || order.code, { ...center, bold: true }),
    ...(issuedAt ? lines(issuedAt, center) : []),
    ruleLine('='),
    ...pairLine('Pedido', orderRef(order)),
    ...pairLine('Tipo', receiptOrigin(order)),
    ...(order.customer ? pairLine('Cliente', order.customer) : []),
    ...(order.channel === 'DELIVERY' && order.address ? lines('Dirección: ' + order.address) : []),
    ruleLine(),
    ...pairLine('CANT  DESCRIPCIÓN', 'IMPORTE', { bold: true }),
    ruleLine(),
    ...order.items.flatMap(item => [
      ...pairLine(item.qty + ' x ' + item.name, amountText(item.qty * item.unitPrice)),
      ...(item.flavors?.length ? lines('Sabores: ' + formatWingFlavors(item.flavors), {}, 4) : []),
      ...(item.extras?.length ? lines('+ ' + item.extras.map(extra => extra.name || extra).join(', '), {}, 4) : []),
      ...(item.note ? lines('Nota: ' + item.note, {}, 4) : []),
      ...(item.takeaway ? lines('Para llevar', {}, 4) : [])
    ]),
    ...(order.note ? [ruleLine(), ...lines('Nota del pedido: ' + order.note)] : []),
    ruleLine(),
    ...pairLine('TOTAL', amountText(order.total), { bold: true, size: 'tall' }),
    ...pairLine('Pago', paid ? order.paymentMethod : 'PENDIENTE'),
    ...(showCash ? [
      ...pairLine('Recibido', amountText(received)),
      ...pairLine('Vuelto', amountText(Number.isFinite(change) ? change : 0))
    ] : []),
    ruleLine('='),
    { text: '' },
    ...lines('¡Gracias por tu compra!', { ...center, bold: true }),
    ...lines('theburgersbrother.com', center),
    ...lines('Pedidos / WhatsApp: 958 656 930', center)
  ];
}

export function thermalReceiptText(order, issuedAt) {
  return thermalBlocksToText(thermalReceiptBlocks(order, issuedAt));
}

function comandaOrigin(order) {
  if (order.channel === 'DELIVERY') return 'DELIVERY';
  if (order.channel === 'RECOJO') return order.table === 'Rappi' ? 'RAPPI' : 'PARA RECOGER';
  const mixed = (order.items || []).some(item => item.takeaway === true);
  return cleanText(order.table || 'Mesa').toUpperCase() + (order.takeaway ? ' · LLEVAR' : (mixed ? ' + LLEVAR' : ''));
}

// Inside a station, dishes for the table come first and the dishes to go under their own heading.
function tableThenTakeaway(items, itemBlocks) {
  const here = items.filter(item => !item.takeaway);
  const out = items.filter(item => item.takeaway);
  if (!out.length) return items.flatMap(itemBlocks);
  return [
    ...(here.length ? [...lines('-- PARA LA MESA --', { align: 'center', bold: true }), ...here.flatMap(itemBlocks)] : []),
    ...lines('** PARA LLEVAR **', { align: 'center', bold: true, invert: true }),
    ...out.flatMap(itemBlocks)
  ];
}

// Kitchen ticket: no logo and no prices per item. Big order code and origin,
// tall bold items grouped by station, notes in capitals.
export function thermalComandaBlocks(order) {
  const center = { align: 'center' };
  const items = (order.items || []).filter(item => item.menuId !== 'delivery-card-fee');
  const stationOf = item => item.station || 'COCINA';
  const stations = [...new Set(items.map(stationOf))];
  const itemBlocks = item => [
    ...lines(item.qty + 'x ' + item.name, { bold: true, size: 'tall' }),
    ...(item.flavors?.length ? lines('Sabores: ' + formatWingFlavors(item.flavors), {}, 3) : []),
    ...(item.extras?.length ? lines('+ Extra: ' + item.extras.map(extra => extra.name || extra).join(', '), {}, 3) : []),
    ...(item.note ? lines('>> ' + cleanText(item.note).toUpperCase(), { bold: true }, 3) : [])
  ];
  const when = order.approvedAt || order.createdAt;

  return [
    ...lines('COMANDA', { ...center, bold: true, size: 'big' }),
    ...lines(order.dayNumber ? `PEDIDO #${order.dayNumber}` : order.code, { ...center, bold: true, size: 'big' }),
    ...(order.dayNumber && order.code ? lines(order.code, center) : []),
    ...lines(comandaOrigin(order), { ...center, bold: true, size: 'tall', invert: true }),
    ...(order.takeaway && order.channel === 'MESA' ? lines('PARA LLEVAR', { ...center, bold: true }) : []),
    ruleLine(),
    ...(order.customer ? pairLine('Cliente', order.customer) : []),
    ...(order.channel === 'DELIVERY' && order.phone ? pairLine('Tel', order.phone) : []),
    ...(order.channel === 'DELIVERY' && order.address ? lines('Dir: ' + order.address) : []),
    ...(when ? pairLine('Hora', when) : []),
    ruleLine('='),
    ...(stations.length > 1
      ? stations.flatMap((station, index) => [
          ...(index ? [{ text: '' }] : []),
          ...lines('[ ' + station + ' ]', { ...center, bold: true }),
          ...tableThenTakeaway(items.filter(item => stationOf(item) === station), itemBlocks)
        ])
      : tableThenTakeaway(items, itemBlocks)),
    ...(order.note ? [ruleLine(), ...lines('NOTA: ' + cleanText(order.note).toUpperCase(), { bold: true, size: 'tall' })] : []),
    ruleLine('='),
    ...pairLine('Total ' + amountText(order.total), order.paymentStatus === 'PAGADO' ? 'PAGADO' : 'POR COBRAR', { bold: true })
  ];
}

export function thermalComandaText(order) {
  return thermalBlocksToText(thermalComandaBlocks(order));
}

const SIZES = { tall: [0, 1], big: [1, 1] };

// Sends a block document: logo as bitmap, consecutive lines with the same style in one printText.
export async function printBixolonBlocks(config, blocks) {
  const url = printerUrl(config);
  const id = crypto.getRandomValues(new Uint32Array(1))[0] & 0x7fffffff;
  const functions = { func1: statusCommand, func2: { setCharacterset: [1252] } };
  let next = 3;
  const append = command => { functions['func' + next++] = command; };
  let run = null;
  const flush = () => {
    if (!run) return;
    const [horizontal, vertical] = SIZES[run.size] || [0, 0];
    append({
      printText: [
        run.text + '\n',
        horizontal, vertical,
        Boolean(run.bold), Boolean(run.invert), false,
        0, run.align === 'center' ? 1 : 0
      ]
    });
    run = null;
  };
  for (const block of blocks) {
    if (block.logo) {
      flush();
      append({ printBitmap: [receiptLogo, 384, 1, false] });
      continue;
    }
    const key = [block.size, block.bold, block.invert, block.align].join('|');
    if (block.more && run?.key === key) {
      run.text += '\n' + block.text;
      continue;
    }
    // Inverted text is sent line by line so the black band covers just that line.
    if (run && run.key === key && !block.invert) {
      run.text += '\n' + block.text;
    } else {
      flush();
      run = { ...block, key, text: block.text };
    }
  }
  flush();
  append({ printText: ['\n\n\n\n', 0, 0, false, false, false, 0, 0] });
  return sendJob(url, id, functions, true);
}
