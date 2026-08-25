export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

// dms-edge's local Flask/SSE UI — MJPEG stream + health probe for the Live Feed card
export const EDGE_BASE_URL = import.meta.env.VITE_EDGE_BASE_URL || 'http://localhost:5050';
export const EDGE_FEED_URL = import.meta.env.VITE_EDGE_FEED_URL || `${EDGE_BASE_URL}/video_feed`;

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`${options.method || 'GET'} ${path} failed: ${res.status} ${body}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

export function getVehicles() {
  return request('/api/vehicles');
}

export function getAlerts(status = 'active') {
  return request(`/api/alerts?status=${encodeURIComponent(status)}`);
}

export function getAlertDetail(id, options = {}) {
  return request(`/api/alerts/${encodeURIComponent(id)}`, options);
}

export function acknowledgeAlert(id, acknowledgedBy = 'dispatcher') {
  return request(`/api/alerts/${encodeURIComponent(id)}/acknowledge`, {
    method: 'POST',
    body: JSON.stringify({ acknowledged_by: acknowledgedBy }),
  });
}

export function sendAdvisory(id, message) {
  return request(`/api/alerts/${encodeURIComponent(id)}/advisory`, {
    method: 'POST',
    body: JSON.stringify({ message: message ?? null }),
  });
}

export function evidenceUrl(path) {
  if (!path) return null;
  return `${API_BASE_URL}${path}`;
}
