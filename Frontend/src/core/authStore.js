const STORAGE_KEY = 'modular_core_auth_v1';

function loadInitialState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { user: null, accessToken: null, refreshToken: null, activeMaintenanceCompanyId: null };
    return JSON.parse(raw);
  } catch {
    return { user: null, accessToken: null, refreshToken: null, activeMaintenanceCompanyId: null };
  }
}

let state = loadInitialState();
const listeners = new Set();

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignorar si storage está bloqueado
  }
  for (const listener of listeners) {
    listener(state);
  }
}

export const authStore = {
  getState() {
    const isSoporte = state.user?.rol === 'SOPORTE';
    const isInCompany = !isSoporte
      ? Boolean(state.user?.empresa_id)
      : Boolean(state.user?.empresa_id && state.activeMaintenanceCompanyId);
    return {
      ...state,
      isAuthenticated: Boolean(state.user && state.accessToken),
      isSoporte,
      isInCompany,
    };
  },

  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  setSession({ user, accessToken, refreshToken, activeMaintenanceCompanyId = undefined }) {
    const isSoporteOutside = user?.rol === 'SOPORTE' && !user?.empresa_id;
    state = {
      user,
      accessToken,
      refreshToken: refreshToken || state.refreshToken,
      activeMaintenanceCompanyId: isSoporteOutside
        ? null
        : activeMaintenanceCompanyId !== undefined
          ? activeMaintenanceCompanyId
          : user?.empresa_id || state.activeMaintenanceCompanyId,
    };
    persist();
  },

  logout() {
    state = { user: null, accessToken: null, refreshToken: null, activeMaintenanceCompanyId: null };
    persist();
  },
};
