// Money helpers in integer céntimos so cash math never drifts with binary floats.

const AMOUNT_PATTERN = /^\d{1,7}(?:[.,]\d{1,2})?$/;

// Strict parse of a typed amount: "41", "41.5", "41,50". Returns céntimos or null when the
// value is empty, negative, NaN, has more than two decimals or is otherwise malformed.
export function parseCents(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0) return null;
    const cents = Math.round(value * 100);
    return Math.abs(cents - value * 100) < 1e-6 ? cents : null;
  }
  const text = String(value ?? '').trim();
  if (!AMOUNT_PATTERN.test(text)) return null;
  const [whole, frac = ''] = text.replace(',', '.').split('.');
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}

// Converts a stored decimal total (e.g. 41 or 17.9) to céntimos.
export function toCents(amount) {
  const n = Number(amount);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

export function fromCents(cents) {
  return Math.round(cents) / 100;
}

const penFormat = new Intl.NumberFormat('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatPen(cents) {
  return 'S/ ' + penFormat.format(fromCents(cents));
}

// change = max(0, received - due); missing = max(0, due - received).
// The drawer only keeps the amount due (received minus change), never the bill handed over.
export function cashChange(dueCents, receivedCents) {
  const due = Math.max(0, Math.round(dueCents));
  const received = Math.max(0, Math.round(receivedCents || 0));
  return {
    due,
    received,
    change: Math.max(0, received - due),
    missing: Math.max(0, due - received),
    netToDrawer: Math.min(received, due),
  };
}

export const QUICK_CASH_CENTS = [1000, 2000, 5000, 10000, 20000];
