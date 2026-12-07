import { staffLoginUrl } from '../../../public/staff-entry.js';

export function redirectToStaffLogin() {
  location.replace(staffLoginUrl(location.hash));
}

export async function apiRequest(path, { method = 'GET', body, headers = {}, timeoutMs = 15000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(path, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      signal: controller.signal,
    });
    if (res.status === 401) {
      redirectToStaffLogin();
      return null;
    }
    if (res.status === 304) {
      return { notModified: true, headers: res.headers };
    }
    const text = await res.text();
    let data = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = {};
    }
    if (!res.ok) {
      const err = new Error(data.error || `Error HTTP ${res.status}`);
      err.status = res.status;
      err.payload = data;
      throw err;
    }
    return { ...data, headers: res.headers };
  } finally {
    clearTimeout(timer);
  }
}

export const posApi = {
  getState: etag => apiRequest('/api/state', { headers: etag ? { 'If-None-Match': etag } : {} }),
  getKitchen: etag => apiRequest('/api/kitchen', { headers: etag ? { 'If-None-Match': etag } : {} }),
  getCatalog: ({ all = false } = {}) => apiRequest('/api/catalog' + (all ? '?all=1' : '')),
  saveCatalogProduct: (id, payload) =>
    apiRequest(id ? `/api/catalog/${encodeURIComponent(id)}` : '/api/catalog', {
      method: id ? 'PUT' : 'POST',
      body: payload,
    }),

  createAdminOrder: payload => apiRequest('/api/admin/orders', { method: 'POST', body: payload }),
  approveOrder: (id, payload = {}) => apiRequest(`/api/orders/${encodeURIComponent(id)}/approve`, { method: 'POST', body: payload }),
  payOrder: (id, payload) => apiRequest(`/api/orders/${encodeURIComponent(id)}/pay`, { method: 'POST', body: payload }),
  deliverOrder: id => apiRequest(`/api/orders/${encodeURIComponent(id)}/deliver`, { method: 'POST', body: {} }),
  finishOrder: id => apiRequest(`/api/orders/${encodeURIComponent(id)}/finish`, { method: 'POST', body: {} }),
  unpayOrder: id => apiRequest(`/api/orders/${encodeURIComponent(id)}/unpay`, { method: 'POST', body: {} }),
  updateSettings: payload => apiRequest('/api/settings', { method: 'PUT', body: payload }),
  cancelOrder: (id, payload = {}) => apiRequest(`/api/orders/${encodeURIComponent(id)}/cancel`, { method: 'POST', body: payload }),
  getOrders: date => apiRequest(`/api/orders?date=${encodeURIComponent(date)}`),
  deleteOrders: (ids, reason) => apiRequest('/api/orders/delete', { method: 'POST', body: { ids, reason } }),
  reviewOrder: (id, payload) => apiRequest(`/api/orders/${encodeURIComponent(id)}/review`, { method: 'POST', body: payload }),
  editOrder: (id, payload) => apiRequest(`/api/orders/${encodeURIComponent(id)}/edit`, { method: 'POST', body: payload }),
  completeStation: (id, station) => apiRequest('/api/kitchen/complete', { method: 'POST', body: { id, station } }),

  openShift: openingAmount => apiRequest('/api/shifts/open', { method: 'POST', body: { openingAmount } }),
  closeShift: ({ countedCash, notes }) => apiRequest('/api/shifts/close', { method: 'POST', body: { countedCash, notes } }),
  reopenShift: () => apiRequest('/api/shifts/reopen', { method: 'POST', body: {} }),
  setCartaMode: mode => apiRequest('/api/business/carta', { method: 'POST', body: { mode } }),
  setDayStatus: ({ closed, reason = '' }) => apiRequest('/api/business/day-status', { method: 'POST', body: { closed, reason } }),
  addExpense: ({ desc, amount }) => apiRequest('/api/caja/expense', { method: 'POST', body: { desc, amount } }),
  getReport: ({ period = 'day', date = '' }) => {
    const p = new URLSearchParams({ period });
    if (date) p.set('date', date);
    return apiRequest(`/api/reports?${p.toString()}`);
  },

  saveIngredient: (id, payload) =>
    apiRequest(id ? `/api/inventory/ingredients/${encodeURIComponent(id)}` : '/api/inventory/ingredients', {
      method: id ? 'PUT' : 'POST',
      body: payload,
    }),
  archiveIngredient: id => apiRequest(`/api/inventory/ingredients/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  restoreIngredient: id => apiRequest(`/api/inventory/ingredients/${encodeURIComponent(id)}/restore`, { method: 'POST', body: {} }),
  adjustStock: payload => apiRequest('/api/inventory/adjust', { method: 'POST', body: payload }),
  correctKardex: (movementId, reason) =>
    apiRequest(`/api/inventory/kardex/${encodeURIComponent(movementId)}/correction`, { method: 'POST', body: { reason } }),
  saveRecipeRow: ({ productId, ingredientId, quantity }) =>
    apiRequest('/api/inventory/recipes', { method: 'PUT', body: { productId, ingredientId, quantity } }),

  saveSupplier: (id, payload) =>
    apiRequest(id ? `/api/suppliers/${encodeURIComponent(id)}` : '/api/suppliers', {
      method: id ? 'PUT' : 'POST',
      body: payload,
    }),
  archiveSupplier: id => apiRequest(`/api/suppliers/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  restoreSupplier: id => apiRequest(`/api/suppliers/${encodeURIComponent(id)}/restore`, { method: 'POST', body: {} }),
  recordPurchase: payload => apiRequest('/api/purchases', { method: 'POST', body: payload }),

  getEmployees: () => apiRequest('/api/employees'),
  saveEmployee: (id, name) =>
    apiRequest(id ? `/api/employees/${encodeURIComponent(id)}` : '/api/employees', {
      method: id ? 'PUT' : 'POST',
      body: { name },
    }),
  getAttendance: date => apiRequest(`/api/attendance?date=${encodeURIComponent(date)}`),
  recordAttendance: payload => apiRequest('/api/attendance', { method: 'POST', body: payload }),
  updateAttendance: (id, payload) => apiRequest(`/api/attendance/${encodeURIComponent(id)}`, { method: 'PUT', body: payload }),

  updateChefPassword: password => apiRequest('/api/access/chef', { method: 'PUT', body: { password } }),
  signOut: () => apiRequest('/api/session', { method: 'DELETE' }),
};
