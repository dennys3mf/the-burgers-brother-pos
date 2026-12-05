/**
 * Pure SVG chart and business-insight builders for The Burgers Brother POS Reports.
 * Zero external CDN dependencies; uses POS Cream & Brown semantic palette.
 */

import { escapeHtml, money } from './views.js?v=20261202-admin-clarity-1';

const LIMA_HOUR_FMT = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Lima',
  hour: 'numeric',
  hour12: false
});

function parseLimaHour(order) {
  const isoMs = Date.parse(order?.createdIso || '');
  if (Number.isFinite(isoMs)) {
    const h = Number(LIMA_HOUR_FMT.format(new Date(isoMs))) % 24;
    if (Number.isInteger(h)) return h;
  }
  const m = String(order?.createdAt || '').match(/(\d{1,2}):\d{2}\s*(a\.\s*m\.|p\.\s*m\.)?/i);
  if (!m) return null;
  let hour = Number(m[1]);
  const mer = (m[2] || '').toLowerCase();
  if (mer.includes('p') && hour < 12) hour += 12;
  if (mer.includes('a') && hour === 12) hour = 0;
  return hour >= 0 && hour <= 23 ? hour : null;
}

function formatHourShort(h) {
  if (h === 0) return '12a';
  if (h < 12) return `${h}a`;
  if (h === 12) return '12p';
  return `${h - 12}p`;
}

export function computeReportInsights(data) {
  const byMethod = data?.byMethod || {};
  const methodDefs = [
    { key: 'Efectivo', label: 'Efectivo', color: '#1D7A4C' },
    { key: 'Yape', label: 'Yape', color: '#7C3AED' },
    { key: 'Plin', label: 'Plin', color: '#0284C7' },
    { key: 'Tarjeta', label: 'Tarjeta', color: '#D97706' },
    { key: 'Rappi', label: 'Rappi', color: '#E11D48' }
  ];
  const methodTotal = methodDefs.reduce((acc, d) => acc + Math.max(0, Number(byMethod[d.key]) || 0), 0);
  const methodSlices = methodDefs
    .map(d => {
      const amount = Math.max(0, Number(byMethod[d.key]) || 0);
      return {
        ...d,
        amount,
        pct: methodTotal > 0 ? Math.round((amount / methodTotal) * 100) : 0
      };
    })
    .filter(s => s.amount > 0);

  const validOrders = (data?.orders || []).filter(o => !['CANCELADO', 'RECHAZADO'].includes(o.status));
  const channelMap = {
    MESA: { key: 'MESA', label: 'En mesa', color: '#C57C2D', amount: 0, count: 0 },
    DELIVERY: { key: 'DELIVERY', label: 'Delivery', color: '#1D7A4C', amount: 0, count: 0 },
    RECOJO: { key: 'RECOJO', label: 'Para llevar', color: '#0369A1', amount: 0, count: 0 },
    RAPPI: { key: 'RAPPI', label: 'Rappi', color: '#E11D48', amount: 0, count: 0 }
  };
  const productMap = new Map();
  const hourBuckets = new Map();

  for (const ord of validOrders) {
    const ch = (ord.channel === 'RECOJO' && ord.table === 'Rappi' ? channelMap.RAPPI : channelMap[ord.channel]) || channelMap.MESA;
    ch.amount += Math.max(0, Number(ord.total) || 0);
    ch.count += 1;

    const hr = parseLimaHour(ord);
    if (hr !== null) {
      const prev = hourBuckets.get(hr) || { hour: hr, label: formatHourShort(hr), total: 0, count: 0 };
      prev.total += Math.max(0, Number(ord.total) || 0);
      prev.count += 1;
      hourBuckets.set(hr, prev);
    }

    for (const item of ord.items || []) {
      const id = String(item.menuId || '');
      if (id === 'taper' || id === 'delivery-card-fee') continue;
      const name = String(item.name || '').trim();
      if (!name) continue;
      const qty = Math.max(0, Number(item.qty) || 0);
      const rev = qty * (Number(item.unitPrice) || 0);
      const entry = productMap.get(name) || { name, qty: 0, revenue: 0 };
      entry.qty += qty;
      entry.revenue += rev;
      productMap.set(name, entry);
    }
  }

  const channelTotal = Object.values(channelMap).reduce((sum, c) => sum + c.amount, 0);
  const channelSlices = Object.values(channelMap)
    .filter(c => c.count > 0 || c.amount > 0)
    .map(c => ({
      ...c,
      pct: channelTotal > 0 ? Math.round((c.amount / channelTotal) * 100) : 0
    }));

  const hourlyBars = [...hourBuckets.values()].sort((a, b) => a.hour - b.hour);

  const period = data?.range?.period || 'day';
  const timelineBars = period === 'year'
    ? [...(data?.months || [])].reverse().map(m => ({
      label: m.month.slice(5),
      sales: Math.max(0, Number(m.totalSales) || 0),
      expenses: Math.max(0, Number(m.expensesTotal) || 0)
    }))
    : [...(data?.shifts || [])].reverse().map(s => ({
      label: String(s.businessDate || '').slice(5),
      sales: Math.max(0, (Number(s.cashSales) || 0) + (Number(s.digitalSales) || 0)),
      expenses: Math.max(0, Number(s.expensesTotal) || 0)
    }));

  const topProducts = [...productMap.values()]
    .sort((a, b) => b.qty - a.qty || b.revenue - a.revenue)
    .slice(0, 5);

  return {
    methodTotal,
    methodSlices,
    channelTotal,
    channelSlices,
    hourlyBars,
    timelineBars,
    topProducts
  };
}

export function renderDonutChartSvg(slices, { total = 0, centerLabel = 'Total', emptyText = 'Sin datos en este periodo.' } = {}) {
  if (!slices?.length || total <= 0) {
    return `<div class="pos-chart-empty">${escapeHtml(emptyText)}</div>`;
  }
  const r = 56;
  const cx = 80;
  const cy = 80;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  const circles = slices.map(s => {
    const frac = s.amount / total;
    const len = frac * circ;
    const dash = `${len.toFixed(2)} ${(circ - len).toFixed(2)}`;
    const seg = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${s.color}" stroke-width="24" stroke-dasharray="${dash}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})"><title>${escapeHtml(s.label)}: ${money(s.amount)} (${s.pct}%)</title></circle>`;
    offset += len;
    return seg;
  }).join('');

  const legend = slices.map(s => `
    <li class="pos-chart-legend-item">
      <span class="pos-chart-swatch" style="background:${s.color};" aria-hidden="true"></span>
      <span class="pos-chart-legend-name">${escapeHtml(s.label)}${s.count != null ? ` (${s.count})` : ''}</span>
      <strong class="pos-chart-legend-val">${money(s.amount)}</strong>
      <span class="pos-chart-legend-pct">${s.pct}%</span>
    </li>
  `).join('');

  return `
    <div class="pos-donut-wrap">
      <svg class="pos-donut-svg" viewBox="0 0 160 160" role="img" aria-label="${escapeHtml(centerLabel)}: ${money(total)}">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#EFE6DA" stroke-width="24"></circle>
        ${circles}
        <text x="${cx}" y="${cy - 4}" text-anchor="middle" class="pos-donut-center-sub">${escapeHtml(centerLabel)}</text>
        <text x="${cx}" y="${cy + 15}" text-anchor="middle" class="pos-donut-center-val">${money(total)}</text>
      </svg>
      <ul class="pos-chart-legend">${legend}</ul>
    </div>
  `;
}

export function renderHistogramSvg(bars, { mode = 'timeline', emptyText = 'Sin datos suficientes para graficar.' } = {}) {
  if (!bars?.length) {
    return `<div class="pos-chart-empty">${escapeHtml(emptyText)}</div>`;
  }
  const w = 420;
  const h = 190;
  const padL = 44;
  const padR = 12;
  const padT = 14;
  const padB = 30;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const maxVal = Math.max(
    1,
    ...bars.map(b => (mode === 'hourly' ? b.total : Math.max(b.sales || 0, b.expenses || 0)))
  );

  const gridLines = [0, 0.5, 1].map(frac => {
    const y = padT + plotH * (1 - frac);
    const val = Math.round(maxVal * frac);
    return `
      <line x1="${padL}" y1="${y.toFixed(1)}" x2="${w - padR}" y2="${y.toFixed(1)}" stroke="#E8DFD3" stroke-dasharray="${frac === 0 ? 'none' : '3 3'}" />
      <text x="${padL - 6}" y="${(y + 3).toFixed(1)}" text-anchor="end" class="pos-chart-axis-text">S/${val}</text>
    `;
  }).join('');

  const slotW = plotW / bars.length;
  const colXml = bars.map((b, idx) => {
    const xCenter = padL + slotW * idx + slotW / 2;
    if (mode === 'hourly') {
      const barW = Math.min(26, Math.max(10, slotW * 0.58));
      const bh = (b.total / maxVal) * plotH;
      const y = padT + plotH - bh;
      return `
        <g>
          <rect x="${(xCenter - barW / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(2, bh).toFixed(1)}" rx="4" fill="#C57C2D">
            <title>${escapeHtml(b.label)}: ${money(b.total)} (${b.count} pedidos)</title>
          </rect>
          <text x="${xCenter.toFixed(1)}" y="${h - 10}" text-anchor="middle" class="pos-chart-axis-text">${escapeHtml(b.label)}</text>
        </g>
      `;
    }
    const barW = Math.min(20, Math.max(7, slotW * 0.32));
    const sH = ((b.sales || 0) / maxVal) * plotH;
    const eH = ((b.expenses || 0) / maxVal) * plotH;
    const sY = padT + plotH - sH;
    const eY = padT + plotH - eH;
    return `
      <g>
        <rect x="${(xCenter - barW - 1.5).toFixed(1)}" y="${sY.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(2, sH).toFixed(1)}" rx="3" fill="#1D7A4C">
          <title>${escapeHtml(b.label)} · Ventas: ${money(b.sales)}</title>
        </rect>
        <rect x="${(xCenter + 1.5).toFixed(1)}" y="${eY.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(2, eH).toFixed(1)}" rx="3" fill="#B43B2E">
          <title>${escapeHtml(b.label)} · Gastos: ${money(b.expenses)}</title>
        </rect>
        <text x="${xCenter.toFixed(1)}" y="${h - 10}" text-anchor="middle" class="pos-chart-axis-text">${escapeHtml(b.label)}</text>
      </g>
    `;
  }).join('');

  const legendHtml = mode === 'hourly'
    ? '<span class="pos-chart-pill"><span class="pos-chart-swatch" style="background:#C57C2D;"></span>Ventas por hora</span>'
    : '<span class="pos-chart-pill"><span class="pos-chart-swatch" style="background:#1D7A4C;"></span>Ventas</span><span class="pos-chart-pill"><span class="pos-chart-swatch" style="background:#B43B2E;"></span>Gastos</span>';

  return `
    <div class="pos-histogram-wrap">
      <div class="pos-chart-pills">${legendHtml}</div>
      <svg class="pos-histogram-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${mode === 'hourly' ? 'Histograma de ventas por hora' : 'Histograma de ventas y gastos'}">
        ${gridLines}
        ${colXml}
      </svg>
    </div>
  `;
}

export function renderTopProductsBarsHtml(items, emptyText = 'Aún no hay productos vendidos en este periodo.') {
  if (!items?.length) {
    return `<div class="pos-chart-empty">${escapeHtml(emptyText)}</div>`;
  }
  const maxQty = Math.max(1, ...items.map(i => i.qty));
  return `
    <ol class="pos-top-products-list">
      ${items.map((item, idx) => {
        const pct = Math.max(8, Math.round((item.qty / maxQty) * 100));
        return `
          <li class="pos-top-product-row">
            <div class="pos-top-product-head">
              <span class="pos-top-rank">${idx + 1}</span>
              <strong class="pos-top-name">${escapeHtml(item.name)}</strong>
              <span class="pos-top-meta">${item.qty} uds · <strong>${money(item.revenue)}</strong></span>
            </div>
            <div class="pos-top-bar-track" aria-hidden="true">
              <div class="pos-top-bar-fill" style="width:${pct}%;"></div>
            </div>
          </li>
        `;
      }).join('')}
    </ol>
  `;
}

export function renderReportsChartsGridHtml(data) {
  const insights = computeReportInsights(data);
  const isDay = (data?.range?.period || 'day') === 'day';

  const histogramTitle = isDay ? 'Histograma por hora (Hoy)' : 'Histograma: Ventas vs Gastos';
  const histogramSub = isDay
    ? 'Horas con más pedidos y ventas del día.'
    : 'Comparación entre lo que ingresó y lo que salió.';
  const histogramBody = isDay
    ? renderHistogramSvg(insights.hourlyBars, { mode: 'hourly', emptyText: 'Sin pedidos con hora registrada hoy.' })
    : renderHistogramSvg(insights.timelineBars, { mode: 'timeline', emptyText: 'Sin jornadas en este periodo.' });

  return `
    <article class="pos-chart-card">
      <header class="pos-chart-card-head">
        <h4>¿Cómo pagan los clientes?</h4>
        <p>Distribución entre Efectivo, Yape, Plin y Tarjeta.</p>
      </header>
      ${renderDonutChartSvg(insights.methodSlices, { total: insights.methodTotal, centerLabel: 'Cobrado', emptyText: 'Sin cobros registrados aún.' })}
    </article>

    <article class="pos-chart-card">
      <header class="pos-chart-card-head">
        <h4>¿Por dónde piden más?</h4>
        <p>Ingresos por Mesa, Delivery y Para llevar.</p>
      </header>
      ${renderDonutChartSvg(insights.channelSlices, { total: insights.channelTotal, centerLabel: 'Pedidos', emptyText: 'Sin pedidos válidos en este periodo.' })}
    </article>

    <article class="pos-chart-card">
      <header class="pos-chart-card-head">
        <h4>${histogramTitle}</h4>
        <p>${histogramSub}</p>
      </header>
      ${histogramBody}
    </article>

    <article class="pos-chart-card">
      <header class="pos-chart-card-head">
        <h4>Productos más vendidos (Top 5)</h4>
        <p>Platos y bebidas con mayor demanda en el periodo.</p>
      </header>
      ${renderTopProductsBarsHtml(insights.topProducts)}
    </article>
  `;
}
