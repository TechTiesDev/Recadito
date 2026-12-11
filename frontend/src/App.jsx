import React, { useEffect, useState } from 'react';
import { authStore } from './core/authStore';
import { apiRequest } from './core/api';
import { getAvailableModulesForRole } from './core/moduleRegistry';
import { LoginAndRegisterView } from './modules/auth/LoginAndRegisterView';
import { SoporteConsoleView } from './modules/soporte/SoporteConsoleView';
import { CompanyUsersAndAuditView } from './modules/core-views/CompanyUsersAndAuditView';
import { DeliveryRouteView } from './modules/recadito/RecaditoModules';
import { InstallPWAButton } from './components/InstallPWAButton';
import { ViewErrorBoundary } from './components/ViewErrorBoundary';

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
      } else if (next.user?.rol === 'CLIENTE') {
        setActiveTab('tienda-cliente');
      } else if (next.isInCompany && activeTab === 'empresas') {
        setActiveTab('dashboard-analytics');
      }
    });
  }, [activeTab]);

  if (!auth.isAuthenticated) {
    return <LoginAndRegisterView />;
  }

  const isSoporteOutside = auth.isSoporte && !auth.isInCompany;
  const effectiveRole = auth.isSoporte && auth.isInCompany ? 'DUENO' : auth.user?.rol;

  // F4: Rol DELIVERY solo accede a su vista restringida (Mapa + Lista de pedidos asignados con monto)
  if (!isSoporteOutside && effectiveRole === 'DELIVERY') {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--bg-color)' }}>
        <header
          className="glass"
          style={{
            minHeight: '64px',
            padding: '0.65rem 1rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.5rem',
            borderBottom: '1px solid var(--color-border)',
            position: 'sticky',
            top: 0,
            zIndex: 50,
          }}
        >
          <div>
            <strong style={{ fontSize: '1.35rem', fontFamily: 'var(--font-heading)', color: 'var(--primary)' }}>
              Recadito Delivery
            </strong>
            <div className="text-xs text-secondary">{auth.user?.nombre}</div>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => authStore.logout()}>
            Cerrar Sesión
          </button>
        </header>
        <main style={{ flex: 1, maxWidth: '1120px', width: '100%', margin: '0 auto', padding: '1.5rem' }}>
          <DeliveryRouteView isDeliveryUser={true} />
        </main>
      </div>
    );
  }

  const projectModules = getAvailableModulesForRole(effectiveRole);
  const currentTab =
    !isSoporteOutside &&
    activeTab !== 'personal' &&
    activeTab !== 'auditoria' &&
    !projectModules.some((m) => m.id === activeTab)
      ? projectModules[0]?.id || 'personal'
      : activeTab;

  // X1: Estética clásica de Recadito para CLIENTE (Navbar superior sticky glass)
  if (!isSoporteOutside && effectiveRole === 'CLIENTE') {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--bg-color)' }}>
        <nav
          className="glass"
          style={{
            minHeight: '64px',
            padding: '0.65rem 1rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.5rem',
            borderBottom: '1px solid var(--color-border)',
            position: 'sticky',
            top: 0,
            zIndex: 50,
          }}
        >
          <strong style={{ fontSize: '1.35rem', fontFamily: 'var(--font-heading)', color: 'var(--primary)' }}>
            Recadito
          </strong>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
            {projectModules.map((mod) => (
              <button
                key={mod.id}
                type="button"
                className={`nav-tab ${currentTab === mod.id ? 'selected' : ''}`}
                style={{ minHeight: '40px', padding: '0.35rem 0.75rem', fontSize: '0.85rem' }}
                onClick={() => setActiveTab(mod.id)}
              >
                {mod.icon} {mod.label}
              </button>
            ))}
          </div>

          <button type="button" className="btn btn-outline btn-sm" onClick={() => authStore.logout()}>
            Salir
          </button>
        </nav>

        <main style={{ flex: 1, maxWidth: '1120px', width: '100%', margin: '0 auto', padding: '1rem' }}>
          {projectModules.map((mod) =>
            currentTab === mod.id ? (
              <mod.component
                key={mod.id}
                onNavigateToCatalog={() => setActiveTab('tienda-cliente')}
              />
            ) : null
          )}
        </main>
      </div>
    );
  }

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
          <h3 style={{ color: 'var(--primary)', fontFamily: 'var(--font-heading)' }}>
            {isSoporteOutside ? '🛠️ Consola Soporte' : `Recadito • ${auth.user?.empresa_nombre || 'Local'}`}
          </h3>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            {auth.user?.nombre} ({auth.user?.rol})
          </div>
        </div>

        <nav className="stack-md" style={{ padding: '1rem', flex: 1, overflowY: 'auto', gap: '0.5rem' }}>
          {isSoporteOutside ? (
            <>
              <button
                className={`nav-tab ${activeTab === 'empresas' ? 'selected' : ''}`}
                style={{ justifyContent: 'flex-start' }}
                onClick={() => {
                  setActiveTab('empresas');
                  setSidebarOpen(false);
                }}
              >
                🏢 Empresas
              </button>
              <button
                className={`nav-tab ${activeTab === 'usuarios-soporte' ? 'selected' : ''}`}
                style={{ justifyContent: 'flex-start' }}
                onClick={() => {
                  setActiveTab('usuarios-soporte');
                  setSidebarOpen(false);
                }}
              >
                🛡️ Usuarios Soporte
              </button>
              <button
                className={`nav-tab ${activeTab === 'almacenamiento' ? 'selected' : ''}`}
                style={{ justifyContent: 'flex-start' }}
                onClick={() => {
                  setActiveTab('almacenamiento');
                  setSidebarOpen(false);
                }}
              >
                💾 Almacenamiento y Backup
              </button>
              <button
                className={`nav-tab ${activeTab === 'analitica-demografica' ? 'selected' : ''}`}
                style={{ justifyContent: 'flex-start' }}
                onClick={() => {
                  setActiveTab('analitica-demografica');
                  setSidebarOpen(false);
                }}
              >
                📊 Analítica Demográfica
              </button>
              <button
                className={`nav-tab ${activeTab === 'password' ? 'selected' : ''}`}
                style={{ justifyContent: 'flex-start' }}
                onClick={() => {
                  setActiveTab('password');
                  setSidebarOpen(false);
                }}
              >
                🔑 Cambiar Contraseña
              </button>
            </>
          ) : (
            <>
              {projectModules.map((mod) => (
                <button
                  key={mod.id}
                  className={`nav-tab ${currentTab === mod.id ? 'selected' : ''}`}
                  style={{ justifyContent: 'flex-start' }}
                  onClick={() => {
                    setActiveTab(mod.id);
                    setSidebarOpen(false);
                  }}
                >
                  {mod.icon} {mod.label}
                </button>
              ))}
              {['DUENO', 'SOPORTE'].includes(effectiveRole) && (
                <>
                  <button
                    className={`nav-tab ${currentTab === 'personal' ? 'selected' : ''}`}
                    style={{ justifyContent: 'flex-start' }}
                    onClick={() => {
                      setActiveTab('personal');
                      setSidebarOpen(false);
                    }}
                  >
                    👥 Personal
                  </button>
                  <button
                    className={`nav-tab ${currentTab === 'auditoria' ? 'selected' : ''}`}
                    style={{ justifyContent: 'flex-start' }}
                    onClick={() => {
                      setActiveTab('auditoria');
                      setSidebarOpen(false);
                    }}
                  >
                    📜 Auditoría Inmutable
                  </button>
                </>
              )}
            </>
          )}
        </nav>

        <div className="stack-md" style={{ padding: '1rem', borderTop: '1px solid var(--color-border)' }}>
          <InstallPWAButton />
          {auth.isSoporte && auth.isInCompany && (
            <button type="button" className="btn btn-primary" onClick={handleExitCompanySoporte}>
              ← Salir de la empresa
            </button>
          )}
          <button type="button" className="btn btn-danger" onClick={() => authStore.logout()}>
            Cerrar Sesión
          </button>
        </div>
      </aside>

      <main className="app-main">
        <div className="hide-desktop mb-4">
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setSidebarOpen(true)}>
            ☰ Menú
          </button>
        </div>
        <ViewErrorBoundary resetKey={`${auth.isInCompany}-${currentTab}`}>
          {isSoporteOutside ? (
            <SoporteConsoleView activeSection={activeTab} />
          ) : (
            <>
              {currentTab === 'personal' && <CompanyUsersAndAuditView section="personal" />}
              {currentTab === 'auditoria' && <CompanyUsersAndAuditView section="auditoria" />}
              {projectModules.map((mod) =>
                currentTab === mod.id ? (
                  <mod.component
                    key={mod.id}
                    onNavigateToCatalog={() => setActiveTab('tienda-cliente')}
                  />
                ) : null
              )}
            </>
          )}
        </ViewErrorBoundary>
      </main>
    </div>
  );
}
