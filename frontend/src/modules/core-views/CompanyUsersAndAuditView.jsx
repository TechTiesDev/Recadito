import React, { useEffect, useState } from 'react';
import { apiRequest } from '../../core/api';

export function CompanyUsersAndAuditView({ section = 'personal' }) {
  const [users, setUsers] = useState([]);
  const [clientesConCompras, setClientesConCompras] = useState(0);
  const [audits, setAudits] = useState([]);
  const [form, setForm] = useState({ nombre: '', username: '', password: '', rol: 'OPERADOR' });
  const [msg, setMsg] = useState(null);

  async function loadData() {
    try {
      if (section === 'personal') {
        const [usersRes, staffRes] = await Promise.all([
          apiRequest('/auth/usuarios'),
          apiRequest('/operaciones/staff').catch(() => ({ clientes_con_compras: 0 })),
        ]);
        setUsers(usersRes.items || []);
        setClientesConCompras(Number(staffRes.clientes_con_compras || 0));
      } else {
        const res = await apiRequest('/auditoria');
        setAudits(res.items || []);
      }
    } catch (err) {
      setMsg(err.message);
    }
  }

  useEffect(() => {
    loadData();
  }, [section]);

  async function handleCreateUser(e) {
    e.preventDefault();
    try {
      await apiRequest('/auth/usuarios', { method: 'POST', body: form });
      setForm({ nombre: '', username: '', password: '', rol: 'OPERADOR' });
      loadData();
    } catch (err) {
      setMsg(err.message);
    }
  }

  return (
    <div className="view-section active stack-md">
      {msg && <div className="card">{msg}</div>}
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

          <div className="grid-cards">
            {users.map((u) => (
              <div key={u.id} className="card flex-between">
                <div>
                  <strong>{u.nombre}</strong>
                  <div style={{ fontSize: '0.84rem', color: 'var(--color-text-muted)' }}>
                    @{u.username}
                  </div>
                </div>
                <span className="badge">{u.rol}</span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="stack-md">
          <h2>Historial de Auditoría Inmutable ({audits.length})</h2>
          <div className="stack-md">
            {audits.map((a) => (
              <div key={a.id} className="card flex-between">
                <div>
                  <strong>
                    [{a.modulo}] {a.accion}
                  </strong>
                  <div style={{ fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>
                    Por: {a.usuario_nombre} ({a.rol_usuario}) — {a.creado_en}
                  </div>
                </div>
                <code style={{ fontSize: '0.78rem' }}>{a.detalle_json}</code>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
