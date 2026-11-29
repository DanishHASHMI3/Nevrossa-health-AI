/**
 * Nevrossa Health AI — Admin data layer
 *
 * Every admin API call in the UI goes through this file and nothing else. When
 * the panel is pointed at a different backend (or a direct database client),
 * only this module changes: the pages keep calling `adminApi.*` with the same
 * argument and response shapes.
 *
 * All requests rely on the httpOnly session cookie; no token is stored in JS.
 */

const BASE_URL = '/api/admin';

export class AdminApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'AdminApiError';
    this.status = status;
  }
}

/** Build a query string, skipping empty filters. */
function toQuery(params = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

async function request(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new AdminApiError('Could not reach the server. Is the API running?', 0);
  }

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    throw new AdminApiError(data?.error || `Request failed (${res.status})`, res.status);
  }
  return data;
}

export const adminApi = {
  /* Overview */
  getOverview: () => request('/overview'),

  /* Users */
  listUsers: (params) => request(`/users${toQuery(params)}`),
  createUser: (payload) => request('/users', { method: 'POST', body: payload }),
  updateUser: (id, payload) => request(`/users/${id}`, { method: 'PATCH', body: payload }),
  setUserStatus: (id, status) =>
    request(`/users/${id}/status`, { method: 'POST', body: { status } }),
  resetUserPassword: (id, password) =>
    request(`/users/${id}/reset-password`, {
      method: 'POST',
      body: password ? { password } : {},
    }),

  /* Claims, appointments, audit log */
  listClaims: (params) => request(`/claims${toQuery(params)}`),
  listAppointments: (params) => request(`/appointments${toQuery(params)}`),
  listAuditLog: (params) => request(`/audit-log${toQuery(params)}`),

  /* Settings */
  getSettings: () => request('/settings'),
  updateSettings: (payload) => request('/settings', { method: 'PUT', body: payload }),
};

export default adminApi;
