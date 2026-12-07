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

  // Analítica Demográfica Anonimizada (SOPORTE)
  const [analyticsFilters, setAnalyticsFilters] = useState({
    desde: '',
    hasta: '',
    empresa_id: '',
  });
  const [analyticsPreview, setAnalyticsPreview] = useState(null);
  const [downloadingType, setDownloadingType] = useState(null);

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

  function buildAnalyticsQuery(extra = {}) {
    const params = new URLSearchParams();
    if (analyticsFilters.desde) params.set('desde', analyticsFilters.desde);
    if (analyticsFilters.hasta) params.set('hasta', analyticsFilters.hasta);
    if (analyticsFilters.empresa_id) params.set('empresa_id', analyticsFilters.empresa_id);
    Object.entries(extra).forEach(([k, v]) => {
      if (v) params.set(k, v);
    });
    return params.toString();
  }

  async function handlePreviewAnalytics() {
    try {
      const qs = buildAnalyticsQuery();
      const res = await apiRequest(`/sistema/analytics/preview${qs ? `?${qs}` : ''}`);
      setAnalyticsPreview(res);
      setFeedback(null);
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  async function handleDownloadAnalytics(tipo) {
    setDownloadingType(tipo);
    try {
      const token = authStore.getState().accessToken;
      const qs = buildAnalyticsQuery({ tipo });
      const res = await fetch(`/api/v1/sistema/analytics/export?${qs}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson?.error?.message || 'No se pudo exportar el paquete analítico.');
      }
      const blob = await res.blob();
      const disp = res.headers.get('Content-Disposition') || '';
      const match = /filename="([^"]+)"/.exec(disp);
      const filename = match ? match[1] : `recadito_analytics_${tipo}.${tipo === 'zip' ? 'zip' : 'csv'}`;

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setFeedback({ type: 'ok', text: `Descarga generada y auditada (${filename}).` });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setDownloadingType(null);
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

      {activeSection === 'analitica-demografica' && (
        <div className="stack-md">
          <div className="card stack-md">
            <h2>📊 Analítica Demográfica Anonimizada (SOPORTE)</h2>
            <p className="text-sm text-secondary">
              Exportación 100% libre de PII (HMAC-SHA256 + redondeo geográfico a 2 decimales) para análisis en Python / IA.
            </p>

            <div className="grid-cards">
              <div>
                <label className="input-label">Fecha Desde</label>
                <input
                  type="date"
                  className="input-field"
                  value={analyticsFilters.desde}
                  onChange={(e) => setAnalyticsFilters({ ...analyticsFilters, desde: e.target.value })}
                />
              </div>
              <div>
                <label className="input-label">Fecha Hasta</label>
                <input
                  type="date"
                  className="input-field"
                  value={analyticsFilters.hasta}
                  onChange={(e) => setAnalyticsFilters({ ...analyticsFilters, hasta: e.target.value })}
                />
              </div>
              <div>
                <label className="input-label">Empresa</label>
                <select
                  className="input-field"
                  value={analyticsFilters.empresa_id}
                  onChange={(e) => setAnalyticsFilters({ ...analyticsFilters, empresa_id: e.target.value })}
                >
                  <option value="">Todas las empresas</option>
                  {empresas.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.nombre}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-outline" onClick={handlePreviewAnalytics}>
                🔍 Previsualizar Cobertura
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={downloadingType !== null}
                onClick={() => handleDownloadAnalytics('zip')}
              >
                {downloadingType === 'zip' ? 'Generando ZIP...' : '📊 Descargar Paquete Anonimizado (.zip)'}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={downloadingType !== null}
                onClick={() => handleDownloadAnalytics('resumen')}
              >
                📄 Solo Resumen (.csv)
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={downloadingType !== null}
                onClick={() => handleDownloadAnalytics('detalle')}
              >
                📄 Solo Detalle (.csv)
              </button>
            </div>
          </div>

          {analyticsPreview && (
            <div className="grid-cards">
              <div className="card">
                <div className="text-xs font-bold text-secondary">EMPRESAS INCLUIDAS</div>
                <strong className="text-2xl">{analyticsPreview.total_empresas}</strong>
              </div>
              <div className="card">
                <div className="text-xs font-bold text-secondary">TRANSACCIONES</div>
                <strong className="text-2xl">{analyticsPreview.total_filas}</strong>
              </div>
              <div className="card">
                <div className="text-xs font-bold text-secondary">COBERTURA LOCALIDAD</div>
                <strong className="text-2xl text-success">{analyticsPreview.cobertura_localidad_pct}%</strong>
              </div>
              <div className="card">
                <div className="text-xs font-bold text-secondary">MONTO ESTIMADO</div>
                <strong className="text-2xl" style={{ color: 'var(--primary)' }}>
                  ${Number(analyticsPreview.monto_total_estimado || 0).toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                </strong>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
