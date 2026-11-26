'use client';

import { useState, useEffect } from 'react';
import { Users, UserPlus, UserMinus, ShieldAlert, CheckCircle, Mail, Phone, RefreshCw } from 'lucide-react';
import toast, { Toaster } from 'react-hot-toast';

interface StaffMember {
  id: string;
  email: string;
  name: string | null;
  phone: string | null;
  role: string;
  active: boolean;
  createdAt: string;
}

export default function StaffManagementPage() {
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [emailInput, setEmailInput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchStaff = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/staff?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('Error al cargar la lista de personal');
      const data = await res.json();
      setStaffList(data);
    } catch (err: any) {
      toast.error(err.message || 'Error al conectar con el servidor');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStaff();
  }, []);

  const handlePromoteStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailInput.trim()) {
      toast.error('Por favor ingresa un correo electrónico válido');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/staff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailInput.trim() }),
        cache: 'no-store',
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'No se pudo asignar el rol');
      }

      toast.success(`El usuario ${data.email} ahora es Repartidor`);
      setEmailInput('');
      fetchStaff();
    } catch (err: any) {
      toast.error(err.message || 'Error al asignar rol de Repartidor');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoteStaff = async (userId: string, email: string) => {
    if (!confirm(`¿Estás seguro de quitar el rol de repartidor a ${email}? Pasará a ser Cliente.`)) {
      return;
    }

    // Optimistic UI update: remove from list immediately
    setStaffList(prev => prev.filter(m => m.id !== userId));

    try {
      const res = await fetch(`/api/staff?userId=${userId}&t=${Date.now()}`, {
        method: 'DELETE',
        cache: 'no-store',
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Error al quitar el rol');
      }

      toast.success(`Se quitó el rol de Repartidor a ${email}`);
      fetchStaff();
    } catch (err: any) {
      toast.error(err.message || 'Error al actualizar el usuario');
      fetchStaff();
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      <Toaster position="top-center" />

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 700, fontFamily: 'var(--font-heading)', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Users className="text-primary" />
            Gestión de Personal (Repartidores)
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '0.25rem' }}>
            Transforma usuarios registrados en Repartidores ingresando su correo electrónico.
          </p>
        </div>

        <button 
          onClick={fetchStaff} 
          className="btn btn-outline btn-sm"
          disabled={loading}
        >
          <RefreshCw className={loading ? 'animate-spin' : ''} style={{ width: '16px', height: '16px' }} />
          Actualizar Lista
        </button>
      </div>

      {/* Form Card */}
      <div className="card" style={{ maxWidth: '600px', width: '100%' }}>
        <h2 style={{ fontSize: '1.15rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <UserPlus className="text-secondary" style={{ width: '20px', height: '20px' }} />
          Asignar Nuevo Repartidor
        </h2>
        <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1.25rem' }}>
          El usuario debe haberse registrado previamente en la aplicación. Al convertirse en Repartidor, tendrá acceso exclusivo a la lista de pedidos activos y a la optimización de rutas.
        </p>

        <form onSubmit={handlePromoteStaff} style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: '240px' }}>
            <input 
              type="email"
              className="input-base"
              placeholder="correo@ejemplo.com"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              disabled={submitting}
              required
            />
          </div>
          <button 
            type="submit" 
            className="btn btn-primary"
            disabled={submitting}
            style={{ whiteSpace: 'nowrap' }}
          >
            {submitting ? 'Guardando...' : 'Asignar como Repartidor'}
          </button>
        </form>
      </div>

      {/* Staff Members List */}
      <div className="card" style={{ width: '100%' }}>
        <h2 style={{ fontSize: '1.15rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '1rem' }}>
          Personal de Reparto Activo ({staffList.length})
        </h2>

        {loading ? (
          <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
            Cargando personal...
          </div>
        ) : staffList.length === 0 ? (
          <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
            <ShieldAlert style={{ width: '48px', height: '48px', opacity: 0.4 }} />
            <p style={{ fontWeight: 500 }}>No hay repartidores registrados actualmente.</p>
            <p style={{ fontSize: '0.85rem' }}>Ingresa el correo de un cliente arriba para asignarle el rol de Repartidor.</p>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.9rem' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid var(--surface-hover)', color: 'var(--text-secondary)' }}>
                  <th style={{ padding: '0.75rem 1rem' }}>Usuario / Email</th>
                  <th style={{ padding: '0.75rem 1rem' }}>Teléfono</th>
                  <th style={{ padding: '0.75rem 1rem' }}>Rol</th>
                  <th style={{ padding: '0.75rem 1rem' }}>Estado</th>
                  <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Acción</th>
                </tr>
              </thead>
              <tbody>
                {staffList.map((member) => (
                  <tr key={member.id} style={{ borderBottom: '1px solid var(--surface-hover)' }}>
                    <td style={{ padding: '0.85rem 1rem' }}>
                      <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                        {member.name || 'Sin Nombre'}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                        <Mail style={{ width: '12px', height: '12px' }} />
                        {member.email}
                      </div>
                    </td>
                    <td style={{ padding: '0.85rem 1rem', color: 'var(--text-secondary)' }}>
                      {member.phone ? (
                        <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                          <Phone style={{ width: '14px', height: '14px' }} />
                          {member.phone}
                        </span>
                      ) : (
                        <span style={{ opacity: 0.5 }}>-</span>
                      )}
                    </td>
                    <td style={{ padding: '0.85rem 1rem' }}>
                      <span className="badge badge-info" style={{ textTransform: 'uppercase', fontSize: '0.75rem' }}>
                        Repartidor
                      </span>
                    </td>
                    <td style={{ padding: '0.85rem 1rem' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', color: 'var(--success)', fontSize: '0.85rem', fontWeight: 500 }}>
                        <CheckCircle style={{ width: '14px', height: '14px' }} />
                        Activo
                      </span>
                    </td>
                    <td style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>
                      <button
                        onClick={() => handleDemoteStaff(member.id, member.email)}
                        className="btn btn-outline btn-sm"
                        style={{ borderColor: 'var(--error)', color: 'var(--error)' }}
                        title="Quitar rol de repartidor y volver a cliente"
                      >
                        <UserMinus style={{ width: '14px', height: '14px' }} />
                        Quitar Rol
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
