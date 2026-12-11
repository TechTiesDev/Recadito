import React, { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../../core/api';

function formatAuditDetail(rawDetail) {
  if (rawDetail === null || rawDetail === undefined || rawDetail === '') {
    return '{}';
  }
  if (typeof rawDetail === 'string') {
    return rawDetail;
  }
  try {
    return JSON.stringify(rawDetail);
  } catch {
    return String(rawDetail);
  }
}

function formatAuditDate(rawDate) {
  if (!rawDate) return 'Fecha no disponible';
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) {
    return String(rawDate);
  }
  return parsed.toLocaleString('es-AR');
}

export function CompanyUsersAndAuditView({ section = 'personal' }) {
  const [users, setUsers] = useState([]);
  const [clientesConCompras, setClientesConCompras] = useState(0);
  const [audits, setAudits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [form, setForm] = useState({ nombre: '', username: '', password: '', rol: 'OPERADOR' });
  const [msg, setMsg] = useState(null);
  const reqIdRef = useRef(0);

  const loadData = useCallback(async () => {
    const currentReq = ++reqIdRef.current;
    setLoading(true);
    setError(null);
    setMsg(null);

    try {
      if (section === 'personal') {
        const [usersRes, staffRes] = await Promise.all([
          apiRequest('/auth/usuarios'),
          apiRequest('/operaciones/staff').catch(() => ({ clientes_con_compras: 0 })),
        ]);
        if (currentReq !== reqIdRef.current) return;
        setUsers(Array.isArray(usersRes?.items) ? usersRes.items : []);
        setClientesConCompras(Number(staffRes?.clientes_con_compras || 0));
      } else {
        const res = await apiRequest('/auditoria');
        if (currentReq !== reqIdRef.current) return;
        setAudits(Array.isArray(res?.items) ? res.items : []);
      }
    } catch (err) {
      if (currentReq !== reqIdRef.current) return;
      setError(err?.message || 'No se pudieron cargar los datos. Verificá tu conexión.');
    } finally {
      if (currentReq === reqIdRef.current) {
        setLoading(false);
      }
    }
  }, [section]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCreateUser(e) {
    e.preventDefault();
    setMsg(null);
    try {
      await apiRequest('/auth/usuarios', { method: 'POST', body: form });
      setForm({ nombre: '', username: '', password: '', rol: 'OPERADOR' });
      loadData();
    } catch (err) {
      setMsg(err?.message || 'Error al crear el usuario.');
    }
  }

  return (
    <div className="view-section active stack-md">
      {msg && (
        <div className="card" role="alert" style={{ borderColor: 'var(--error)', color: 'var(--error)' }}>
          {msg}
        </div>
      )}

      {section === 'personal' ? (
        <div className="stack-md">
          <div className="flex-between">
            <h2>Personal de la Empresa</h2>
            <div className="card" style={{ padding: '0.65rem 1rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div>
                <div className="text-xs font-bold text-secondary">CLIENTES CON COMPRAS</div>
                <strong style={{ fontSize: '1.35rem', color: 'var(--primary)' }}>{clientesConCompras}</strong>
              </div>
              <span className="badge badge-success">Compras confirmadas</span>
            </div>
          </div>

          <form onSubmit={handleCreateUser} className="card grid-cards">
            <input
              className="input-field"
              placeholder="Nombre *"
              required
              value={form.nombre}
              onChange={(e) => setForm({ ...form, nombre: e.target.value })}
            />
            <input
              className="input-field"
              placeholder="Usuario o Email *"
              required
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
            />
            <input
              className="input-field"
              type="password"
              placeholder="Contraseña / PIN *"
              required
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
            <select
              className="input-field"
              value={form.rol}
              onChange={(e) => setForm({ ...form, rol: e.target.value })}
            >
              <option value="OPERADOR">OPERADOR</option>
              <option value="SUPERVISOR">SUPERVISOR</option>
              <option value="DELIVERY">DELIVERY (Repartidor)</option>
              <option value="DUENO">DUENO</option>
            </select>
            <button type="submit" className="touch-btn primary">
              + Crear Usuario
            </button>
          </form>

          {loading ? (
            <div className="card" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div className="spinner" aria-hidden="true" />
              <span className="text-secondary">Cargando personal...</span>
            </div>
          ) : error ? (
            <div className="card flex-between" role="alert" style={{ borderColor: 'var(--error)' }}>
              <span style={{ color: 'var(--error)' }}>⚠️ {error}</span>
              <button type="button" className="btn btn-outline btn-sm" onClick={loadData}>
                🔄 Reintentar
              </button>
            </div>
          ) : users.length === 0 ? (
            <div className="card text-secondary">No hay personal registrado en esta empresa.</div>
          ) : (
            <div className="grid-cards">
              {users.map((u, idx) => (
                <div key={u?.id || idx} className="card flex-between">
                  <div>
                    <strong>{u?.nombre || 'Sin nombre'}</strong>
                    <div style={{ fontSize: '0.84rem', color: 'var(--color-text-muted)' }}>
                      @{u?.username || '-'}
                    </div>
                  </div>
                  <span className="badge">{u?.rol || 'OPERADOR'}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="stack-md">
          <div className="flex-between">
            <h2>Historial de Auditoría Inmutable ({audits.length})</h2>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={loadData}
              disabled={loading}
            >
              🔄 Actualizar
            </button>
          </div>

          {loading ? (
            <div className="card" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div className="spinner" aria-hidden="true" />
              <span className="text-secondary">Cargando registros de auditoría...</span>
            </div>
          ) : error ? (
            <div className="card flex-between" role="alert" style={{ borderColor: 'var(--error)' }}>
              <div>
                <strong style={{ color: 'var(--error)' }}>⚠️ Error al cargar la auditoría</strong>
                <div className="text-sm text-secondary">{error}</div>
              </div>
              <button type="button" className="btn btn-outline btn-sm" onClick={loadData}>
                🔄 Reintentar
              </button>
            </div>
          ) : audits.length === 0 ? (
            <div className="card text-secondary">
              No hay eventos registrados en el historial de auditoría todavía.
            </div>
          ) : (
            <div className="stack-md">
              {audits.map((a, idx) => (
                <div key={a?.id || idx} className="card flex-between">
                  <div style={{ minWidth: 0 }}>
                    <strong>
                      [{a?.modulo || 'CORE'}] {a?.accion || 'EVENTO'}
                    </strong>
                    <div style={{ fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>
                      Por: {a?.usuario_nombre || 'Sistema'} ({a?.rol_usuario || '-'}) —{' '}
                      {formatAuditDate(a?.creado_en)}
                    </div>
                  </div>
                  <code
                    style={{
                      fontSize: '0.78rem',
                      maxWidth: '100%',
                      wordBreak: 'break-word',
                      whiteSpace: 'pre-wrap',
                    }}
                  >
                    {formatAuditDetail(a?.detalle_json ?? a?.detalle)}
                  </code>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
