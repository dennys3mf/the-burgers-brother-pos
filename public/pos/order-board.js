/**
 * Pure presentation helpers for the Pedidos board: delay levels, sorting, and the
 * separate preparation / payment summaries. Nothing here mutates orders or talks to the API.
 */

import { orderStations, stationReady } from '../preparation.js?v=20261127i';
import { orderElapsedRefMs } from './views.js';

export const ACTIVE_ORDER_STATUSES = ['POR_APROBAR', 'EN_COCINA', 'LISTO_CHEF'];

// Minutes since creation/approval. Display only; each browser can adjust them.
export const DEFAULT_DELAY_THRESHOLDS = { warn: 15, late: 30 };

export function normalizeDelayThresholds(value) {
  const warn = Math.round(Number(value?.warn));
  const late = Math.round(Number(value?.late));
  const safeWarn = Number.isFinite(warn) && warn >= 1 && warn <= 600 ? warn : DEFAULT_DELAY_THRESHOLDS.warn;
  const safeLate = Number.isFinite(late) && late >= 1 && late <= 600 ? late : DEFAULT_DELAY_THRESHOLDS.late;
  return safeLate > safeWarn ? { warn: safeWarn, late: safeLate } : { warn: safeWarn, late: safeWarn + 1 };
}

export function orderElapsedMinutes(order, nowMs = Date.now()) {
  const startMs = orderElapsedRefMs(order);
  if (!Number.isFinite(startMs)) return null;
  return Math.max(0, Math.floor((nowMs - startMs) / 60000));
}

/** 'ok' | 'warn' | 'late' for active orders, null for finished ones. */
export function orderDelayLevel(order, nowMs = Date.now(), thresholds = DEFAULT_DELAY_THRESHOLDS) {
  if (!ACTIVE_ORDER_STATUSES.includes(order?.status)) return null;
  const minutes = orderElapsedMinutes(order, nowMs);
  if (minutes === null) return null;
  const { warn, late } = normalizeDelayThresholds(thresholds);
  if (minutes >= late) return 'late';
  if (minutes >= warn) return 'warn';
  return 'ok';
}

export function isOrderPaid(order) {
  return order?.paymentStatus === 'PAGADO' || Boolean(order?.boletaNum);
}

/** Preparation state only (payment is summarised separately). */
export function orderPrepStatus(order) {
  switch (order?.status) {
    case 'POR_APROBAR':
      return order.channel === 'DELIVERY'
        ? { label: 'Por confirmar', tone: 'error' }
        : { label: 'Por aprobar', tone: 'error' };
    case 'EN_COCINA':
      return { label: 'En preparación', tone: 'warning' };
    case 'LISTO_CHEF':
      return { label: 'Listo para entregar', tone: 'success' };
    case 'ENTREGADO':
      return { label: 'Entregado', tone: 'neutral' };
    case 'RECHAZADO':
      return { label: 'Rechazado', tone: 'neutral' };
    case 'CANCELADO':
      return { label: 'Cancelado', tone: 'neutral' };
    default:
      return { label: 'Por aprobar', tone: 'error' };
  }
}

/**
 * Modo simple (sin cocina): there is no preparation step to show, so an open order
 * only says whether it still has to be charged or handed over.
 */
export function orderSimpleStatus(order) {
  if (['EN_COCINA', 'LISTO_CHEF'].includes(order?.status)) {
    return isOrderPaid(order) ? { label: 'Cobrado · por entregar', tone: 'success' } : { label: 'Por cobrar', tone: 'warning' };
  }
  if (order?.status === 'ENTREGADO') return { label: 'Cobrado', tone: 'success' };
  // Left unpaid when its day closed at 00:00: it stays on that date and waits for review in Caja.
  if (order?.status === 'CANCELADO' && order.reviewStatus === 'PENDIENTE') return { label: 'No cobrado', tone: 'error' };
  // A QR order waiting at the counter (delivery keeps «Por confirmar» its payment).
  if (order?.status === 'POR_APROBAR' && order.channel !== 'DELIVERY') return { label: 'Del QR', tone: 'error' };
  return orderPrepStatus(order);
}

/**
 * Per-station progress, only when it adds information: the order goes to more than
 * one station and they are not at the same point.
 */
export function orderStationSplit(order) {
  if (order?.status !== 'EN_COCINA') return [];
  const stations = orderStations(order);
  if (stations.length < 2) return [];
  const rows = stations.map(area => ({
    area,
    label: area === 'BARRA' ? 'Barra' : 'Cocina',
    ready: stationReady(order, area),
  }));
  return rows.some(r => r.ready) && rows.some(r => !r.ready) ? rows : [];
}

export function orderPaymentSummary(order) {
  const total = Number(order?.total) || 0;
  const paid = isOrderPaid(order);
  const method = order?.paymentMethod || '';
  const cashReceived = Number(order?.cashReceived);
  const cashChange = Number(order?.cashChange);
  const hasCash = paid && method === 'Efectivo' && Number.isFinite(cashReceived) && cashReceived > 0;
  let label;
  if (paid) label = method ? `Pagado con ${method.toLowerCase()}` : 'Pagado';
  else if (order?.channel === 'DELIVERY' && order?.paymentRef) label = `Pago por confirmar (${method || 'transferencia'})`;
  else if (['CANCELADO', 'RECHAZADO'].includes(order?.status)) label = 'Sin cobro';
  else label = 'Por cobrar';
  return {
    paid,
    label,
    method: method || '',
    paidAmount: paid ? total : 0,
    pending: paid || ['CANCELADO', 'RECHAZADO'].includes(order?.status) ? 0 : total,
    cashReceived: hasCash ? cashReceived : null,
    cashChange: hasCash && Number.isFinite(cashChange) ? cashChange : null,
  };
}

/**
 * Mirrors the server rules: a paid order (PAGADO or with ticket number) cannot be cancelled,
 * and its amounts cannot change; only notes and the takeaway option stay editable.
 */
export function orderActionPolicy(order) {
  const active = ACTIVE_ORDER_STATUSES.includes(order?.status);
  const paid = isOrderPaid(order);
  return {
    canEdit: active,
    editLimited: active && paid,
    canCancel: active && !paid,
    cancelBlocked: active && paid,
  };
}

const STATUS_RANK = { POR_APROBAR: 0, LISTO_CHEF: 1, EN_COCINA: 2, ENTREGADO: 3, CANCELADO: 4, RECHAZADO: 5 };
const DELAY_RANK = { late: 0, warn: 1, ok: 2 };

function createdMs(order) {
  const ms = orderElapsedRefMs(order);
  return Number.isFinite(ms) ? ms : Infinity;
}

export const ORDER_SORT_OPTIONS = [
  { value: 'priority', label: 'Prioridad' },
  { value: 'oldest', label: 'Más antiguos' },
  { value: 'newest', label: 'Más recientes' },
  { value: 'status', label: 'Estado' },
];

/**
 * priority: late first, then orders that need someone (por aprobar, listos), then the oldest;
 * finished orders go last, most recent first.
 * oldest/newest: by the same clock the elapsed time uses.
 * status: workflow order (por aprobar, listo, en preparación, entregado, cancelado), oldest first.
 */
export function sortOrders(orders, mode = 'priority', nowMs = Date.now(), thresholds = DEFAULT_DELAY_THRESHOLDS) {
  const list = [...(orders || [])];
  const byOldest = (a, b) => createdMs(a) - createdMs(b);
  if (mode === 'newest') return list.sort((a, b) => byOldest(b, a));
  if (mode === 'oldest') return list.sort(byOldest);
  const statusRank = o => STATUS_RANK[o.status] ?? 9;
  if (mode === 'status') return list.sort((a, b) => statusRank(a) - statusRank(b) || byOldest(a, b));
  const delayRank = o => DELAY_RANK[orderDelayLevel(o, nowMs, thresholds)] ?? 3;
  return list.sort((a, b) => {
    const diff = delayRank(a) - delayRank(b) || statusRank(a) - statusRank(b);
    if (diff) return diff;
    // Finished orders read as history: most recent first.
    return delayRank(a) === 3 ? byOldest(b, a) : byOldest(a, b);
  });
}
