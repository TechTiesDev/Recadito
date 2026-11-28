import React, { useEffect, useState } from 'react';
import { authStore } from './core/authStore';
import { apiRequest } from './core/api';
import { getAvailableModulesForRole } from './core/moduleRegistry';
import { LoginAndRegisterView } from './modules/auth/LoginAndRegisterView';
import { SoporteConsoleView } from './modules/soporte/SoporteConsoleView';
import { CompanyUsersAndAuditView } from './modules/core-views/CompanyUsersAndAuditView';

export function App() {
  const [auth, setAuth] = useState(authStore.getState());
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('empresas');

  useEffect(() => {
    return authStore.subscribe(() => {
      const next = authStore.getState();
      setAuth(next);
      if (next.isSoporte && !next.isInCompany) {
        setActiveTab('empresas');
      } else if (next.isInCompany && activeTab === 'empresas') {
        setActiveTab('personal');
      }
    });
  }, [activeTab]);

  if (!auth.isAuthenticated) {
    return <LoginAndRegisterView />;
  }

  // Estado 1: SOPORTE fuera de una empresa -> Mostrar exclusivamente la Consola de Soporte
  const isSoporteOutside = auth.isSoporte && !auth.isInCompany;
  // Estado 2: Usuario de empresa o SOPORTE dentro de una empresa (adopta vista de DUENO)
  const effectiveRole = auth.isSoporte && auth.isInCompany ? 'DUENO' : auth.user?.rol;
  const projectModules = getAvailableModulesForRole(effectiveRole);

  async function handleExitCompanySoporte() {
    try {
      const data = await apiRequest('/empresas/salir', { method: 'POST' });
      authStore.setSession({
        user: { ...auth.user, empresa_id: null, empresa_nombre: null },
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        activeMaintenanceCompanyId: null,
      });
      setActiveTab('empresas');
    } catch {
      authStore.logout();
    }
  }

  return (
    <div className="app-layout">
      <div
        className={`sidebar-backdrop ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div style={{ padding: '1.25rem', borderBottom: '1px solid var(--color-border)' }}>
          <h3>{isSoporteOutside ? '🛠️ Consola Soporte' : `🏢 ${auth.user?.empresa_nombre || 'Empresa'}`}</h3>
          <div style={{ fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>
            {auth.user?.nombre} ({auth.user?.rol})
          </div>
        </div>

        <nav className="stack-md" style={{ padding: '1rem', flex: 1, overflowY: 'auto' }}>
          {isSoporteOutside ? (
            <>
              <button
                className={`nav-tab ${activeTab === 'empresas' ? 'selected' : ''}`}
                onClick={() => setActiveTab('empresas')}
              >
                🏢 Empresas
              </button>
              <button
                className={`nav-tab ${activeTab === 'usuarios-soporte' ? 'selected' : ''}`}
                onClick={() => setActiveTab('usuarios-soporte')}
              >
                🛡️ Usuarios Soporte
              </button>
              <button
                className={`nav-tab ${activeTab === 'almacenamiento' ? 'selected' : ''}`}
                onClick={() => setActiveTab('almacenamiento')}
              >
                💾 Almacenamiento y Backup
              </button>
              <button
                className={`nav-tab ${activeTab === 'password' ? 'selected' : ''}`}
                onClick={() => setActiveTab('password')}
              >
                🔑 Cambiar Contraseña
              </button>
            </>
          ) : (
            <>
              {projectModules.map((mod) => (
                <button
                  key={mod.id}
                  className={`nav-tab ${activeTab === mod.id ? 'selected' : ''}`}
                  onClick={() => setActiveTab(mod.id)}
                >
                  {mod.icon} {mod.label}
                </button>
              ))}
              {['DUENO', 'SOPORTE'].includes(effectiveRole) && (
                <>
                  <button
                    className={`nav-tab ${activeTab === 'personal' ? 'selected' : ''}`}
                    onClick={() => setActiveTab('personal')}
                  >
                    👥 Personal
                  </button>
                  <button
                    className={`nav-tab ${activeTab === 'auditoria' ? 'selected' : ''}`}
                    onClick={() => setActiveTab('auditoria')}
                  >
                    📜 Auditoría Inmutable
                  </button>
                </>
              )}
            </>
          )}
        </nav>

        <div className="stack-md" style={{ padding: '1rem', borderTop: '1px solid var(--color-border)' }}>
          {auth.isSoporte && auth.isInCompany && (
            <button type="button" className="touch-btn primary" onClick={handleExitCompanySoporte}>
              ← Salir de la empresa
            </button>
          )}
          <button type="button" className="touch-btn danger" onClick={() => authStore.logout()}>
            Cerrar Sesión
          </button>
        </div>
      </aside>

      <main className="app-main">
        {isSoporteOutside ? (
          <SoporteConsoleView activeSection={activeTab} />
        ) : (
          <>
            {activeTab === 'personal' && <CompanyUsersAndAuditView section="personal" />}
            {activeTab === 'auditoria' && <CompanyUsersAndAuditView section="auditoria" />}
            {projectModules.map((mod) =>
              activeTab === mod.id ? <mod.component key={mod.id} /> : null
            )}
          </>
        )}
      </main>
    </div>
  );
}
