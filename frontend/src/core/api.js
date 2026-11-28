import { authStore } from './authStore';

const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

export class ApiClientError extends Error {
  constructor(status, code, message, details = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function apiRequest(endpoint, { method = 'GET', body = null, skipAuth = false } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const state = authStore.getState();

  if (!skipAuth && state.accessToken) {
    headers['Authorization'] = `Bearer ${state.accessToken}`;
  }

  let res = await fetch(`${API_BASE}${endpoint}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
  });

  // Si expira el access_token (401), intentar refresh automático
  if (res.status === 401 && !skipAuth && state.refreshToken) {
    const refreshed = await tryRefreshToken(state.refreshToken);
    if (refreshed) {
      headers['Authorization'] = `Bearer ${authStore.getState().accessToken}`;
      res = await fetch(`${API_BASE}${endpoint}`, {
        method,
        headers,
        body: body !== null ? JSON.stringify(body) : undefined,
      });
    } else {
      authStore.logout();
      throw new ApiClientError(401, 'SESSION_EXPIRED', 'La sesión ha expirado. Inicie sesión nuevamente.');
    }
  }

  const payload = await res.json().catch(() => ({}));
  if (!res.ok || payload.ok === false) {
    const errObj = payload.error || {};
    throw new ApiClientError(
      res.status,
      errObj.code || 'API_ERROR',
      errObj.message || payload.detail || 'Error en la comunicación con el servidor.',
      errObj.details || null
    );
  }

  return payload.data !== undefined ? payload.data : payload;
}

async function tryRefreshToken(refreshToken) {
  try {
    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    if (!res.ok) return false;
    const payload = await res.json();
    const data = payload.data || payload;
    authStore.setSession({
      user: data.usuario,
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
    });
    return true;
  } catch {
    return false;
  }
}
