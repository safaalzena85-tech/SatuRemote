class ApiError extends Error {
  constructor(message, status, body) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body || {};
    this.code = body?.code || '';
  }
}

async function request(path, { method = 'GET', body } = {}) {
  let response;
  try {
    response = await fetch(path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store'
    });
  } catch {
    throw new ApiError('Hub tidak terjangkau. Pastikan server SatuRemote menyala.', 0);
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    throw new ApiError(data?.error || `Permintaan gagal (${response.status})`, response.status, data);
  }
  return data || { ok: true };
}

export const api = {
  state: () => request('/api/state'),
  health: () => request('/api/health'),
  discover: (options = {}) => request('/api/discover', { method: 'POST', body: options }),
  addDevice: (device) => request('/api/devices', { method: 'POST', body: device }),
  patchDevice: (id, patch) => request(`/api/devices/${id}`, { method: 'PATCH', body: patch }),
  deleteDevice: (id) => request(`/api/devices/${id}`, { method: 'DELETE' }),
  command: (id, payload) => request(`/api/devices/${id}/command`, { method: 'POST', body: payload }),
  test: (id) => request(`/api/devices/${id}/test`, { method: 'POST' }),
  connect: (id) => request(`/api/devices/${id}/connect`, { method: 'POST' }),
  learnStart: (id, target) => request(`/api/devices/${id}/learn`, { method: 'POST', body: { target } }),
  learnStatus: (id) => request(`/api/devices/${id}/learn`),
  learnCancel: (id) => request(`/api/devices/${id}/learn`, { method: 'DELETE' }),
  deleteCode: (id, key) =>
    request(`/api/devices/${id}/codes?key=${encodeURIComponent(key)}`, { method: 'DELETE' }),
  importCodes: (id, payload) => request(`/api/devices/${id}/import`, { method: 'POST', body: payload }),
  preferences: (patch) => request('/api/preferences', { method: 'POST', body: patch }),
  exportUrl: (id) => `/api/devices/${id}/export`
};

export { ApiError };
