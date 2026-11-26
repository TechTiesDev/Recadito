import React, { useEffect, useState } from 'react';
import { apiRequest } from '../../core/api';
import { authStore } from '../../core/authStore';

/**
 * Consola Global del Rol SOPORTE (Estado 1: Fuera de empresa, referencia TallerApp):
 * 1. Empresas: buscador + tarjetas con botón "🔧 Ingresar / Mantenimiento".
 * 2. Usuarios Soporte: CRUD completo con protección contra auto-eliminación.
 * 3. Cambio de contraseña propia.
 * 4. Almacenamiento y Backups: barra de uso (alertas al 80% y 90%), Hot Backup y limpieza.
 */
export function SoporteConsoleView({ activeSection = 'empresas' }) {
  const currentUser = authStore.getState().user;
  const [empresas, setEmpresas] = useState([]);
  const [search, setSearch] = useState('');
  const [soportes, setSoportes] = useState([]);
  const [storageStatus, setStorageStatus] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const [newSoporte, setNewSoporte] = useState({ nombre: '', email: '', password: '' });
  const [pwdForm, setPwdForm] = useState({ current_password: '', new_password: '' });

  async function loadAll() {
    try {
      const [empRes, sopRes, stRes] = await Promise.all([
        apiRequest(`/empresas?q=${encodeURIComponent(search)}`),
        apiRequest('/auth/soporte/usuarios'),
        apiRequest('/sistema/storage/status'),
      ]);
      setEmpresas(empRes.items || []);
      setSoportes(sopRes.items || []);
      setStorageStatus(stRes);
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  useEffect(() => {
    loadAll();
  }, [search, activeSection]);

  async function handleIngresarEmpresa(empresa) {
    try {
      const data = await apiRequest(`/empresas/${empresa.id}/ingresar`, { method: 'POST' });
      authStore.setSession({
        user: {
          ...currentUser,
          empresa_id: empresa.id,
          empresa_nombre: empresa.nombre,
        },
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        activeMaintenanceCompanyId: empresa.id,
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  async function handleCreateSoporte(e) {
    e.preventDefault();
    try {
      await apiRequest('/auth/soporte/usuarios', { method: 'POST', body: newSoporte });
      setNewSoporte({ nombre: '', email: '', password: '' });
      setFeedback({ type: 'ok', text: 'Usuario Soporte creado.' });
      loadAll();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  async function handleDeleteSoporte(id) {
    try {
      await apiRequest(`/auth/soporte/usuarios/${id}`, { method: 'DELETE' });
      setFeedback({ type: 'ok', text: 'Usuario Soporte eliminado.' });
      loadAll();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    try {
      await apiRequest('/auth/change-password', { method: 'POST', body: pwdForm });
      setPwdForm({ current_password: '', new_password: '' });
      setFeedback({ type: 'ok', text: 'Contraseña actualizada correctamente.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  async function handleHotBackup() {
    try {
      const res = await apiRequest('/sistema/backups/ejecutar', { method: 'POST' });
      setFeedback({
        type: 'ok',
        text: `Hot Backup creado (${res.backup.tamano_bytes} bytes, SHA-256: ${res.backup.checksum_sha256.slice(0, 12)}...)`,
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  async function handleClearStorage() {
    try {
      const res = await apiRequest('/sistema/storage/clear', { method: 'DELETE' });
      setFeedback({ type: 'ok', text: `Almacenamiento liberado (${res.deleted_files} archivos).` });
      loadAll();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  return (
    <div className="soporte-pane stack-md">
      {storageStatus && storageStatus.alert_near_limit && (
        <div
          className="card"
          style={{
            borderColor: storageStatus.alert_critical ? 'var(--color-error)' : 'var(--color-warning)',
          }}
        >
          <strong>
            ⚠️ Alerta de Almacenamiento ({storageStatus.percent_used}% utilizado — {storageStatus.used_mb} MB /{' '}
            {storageStatus.quota_mb} MB)
          </strong>
        </div>
      )}

      {feedback && (
        <div
          className="card"
          style={{
            borderColor: feedback.type === 'error' ? 'var(--color-error)' : 'var(--color-success)',
          }}
        >
          {feedback.text}
        </div>
      )}

      {activeSection === 'empresas' && (
        <div className="stack-md">
          <div className="flex-between">
            <h2>Empresas Registradas ({empresas.length})</h2>
            <input
              className="input-field"
              style={{ maxWidth: '320px' }}
              placeholder="Buscar empresa por nombre..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="grid-cards">
            {empresas.map((emp) => (
              <div key={emp.id} className="card stack-md">
                <div className="flex-between">
                  <h3>🏢 {emp.nombre}</h3>
                  <span className="badge">{emp.activo ? 'ACTIVA' : 'INACTIVA'}</span>
                </div>
                <p style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>
                  Email: {emp.email || 'S/D'} | Tel: {emp.telefono || 'S/D'}
                </p>
                <button
                  type="button"
                  className="touch-btn primary"
                  onClick={() => handleIngresarEmpresa(emp)}
                >
                  🔧 Ingresar / Mantenimiento
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeSection === 'usuarios-soporte' && (
        <div className="stack-md">
          <h2>Gestión de Usuarios Soporte</h2>
          <form onSubmit={handleCreateSoporte} className="card grid-cards">
            <input
              className="input-field"
              placeholder="Nombre completo *"
              required
              value={newSoporte.nombre}
              onChange={(e) => setNewSoporte({ ...newSoporte, nombre: e.target.value })}
            />
            <input
              className="input-field"
              type="email"
              placeholder="Email *"
              required
              value={newSoporte.email}
              onChange={(e) => setNewSoporte({ ...newSoporte, email: e.target.value })}
            />
            <input
              className="input-field"
              type="password"
              placeholder="Contraseña *"
              required
              value={newSoporte.password}
              onChange={(e) => setNewSoporte({ ...newSoporte, password: e.target.value })}
            />
            <button type="submit" className="touch-btn primary">
              + Nuevo Usuario Soporte
            </button>
          </form>

          <div className="grid-cards">
            {soportes.map((u) => (
              <div key={u.id} className="card flex-between">
                <div>
                  <strong>{u.nombre}</strong>
                  <div style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>
                    {u.email}
                  </div>
                </div>
                {u.id !== currentUser?.id && (
                  <button
                    type="button"
                    className="touch-btn danger"
                    onClick={() => handleDeleteSoporte(u.id)}
                  >
                    Eliminar
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {activeSection === 'password' && (
        <form onSubmit={handleChangePassword} className="card stack-md" style={{ maxWidth: '460px' }}>
          <h2>Cambiar Contraseña de Soporte</h2>
          <input
            className="input-field"
            type="password"
            placeholder="Contraseña actual *"
            required
            value={pwdForm.current_password}
            onChange={(e) => setPwdForm({ ...pwdForm, current_password: e.target.value })}
          />
          <input
            className="input-field"
            type="password"
            placeholder="Nueva contraseña (mín. 4 caracteres) *"
            required
            value={pwdForm.new_password}
            onChange={(e) => setPwdForm({ ...pwdForm, new_password: e.target.value })}
          />
          <button type="submit" className="touch-btn primary">
            Actualizar Contraseña
          </button>
        </form>
      )}

      {activeSection === 'almacenamiento' && storageStatus && (
        <div className="card stack-md">
          <h2>Almacenamiento y Backups del Sistema</h2>
          <p>
            Uso actual: <strong>{storageStatus.used_mb} MB</strong> de{' '}
            <strong>{storageStatus.quota_mb} MB</strong> ({storageStatus.total_archivos} archivos)
          </p>
          <div style={{ height: '12px', background: 'var(--color-bg)', borderRadius: '999px', overflow: 'hidden' }}>
            <div
              className="progress-bar-fill"
              style={{
                width: `${Math.min(100, storageStatus.percent_used)}%`,
                background: storageStatus.alert_critical
                  ? 'var(--color-error)'
                  : storageStatus.alert_near_limit
                    ? 'var(--color-warning)'
                    : 'var(--color-primary)',
              }}
            />
          </div>
          <div className="flex-between">
            <button type="button" className="touch-btn primary" onClick={handleHotBackup}>
              💾 Ejecutar Hot Backup (SQLite/WAL SHA-256)
            </button>
            <button
              type="button"
              className="touch-btn danger"
              disabled={storageStatus.total_archivos === 0}
              onClick={handleClearStorage}
            >
              🗑️ Vaciar Almacenamiento
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
