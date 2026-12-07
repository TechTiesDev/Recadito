import React, { useEffect, useState } from 'react';
import { apiRequest } from '../../core/api';
import { authStore } from '../../core/authStore';

export function LoginAndRegisterView() {
  const [mode, setMode] = useState('login'); // 'login' | 'client' | 'company'
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Login
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Autoregistro Cliente (F1)
  const [comercios, setComercios] = useState([]);
  const [clienteEmpresaId, setClienteEmpresaId] = useState('');
  const [clienteNombre, setClienteNombre] = useState('');
  const [clienteTelefono, setClienteTelefono] = useState('');
  const [clienteDireccion, setClienteDireccion] = useState('');
  const [clienteEmail, setClienteEmail] = useState('');
  const [clientePassword, setClientePassword] = useState('');
  const [clienteLocalidad, setClienteLocalidad] = useState('');
  const [clienteRangoEtario, setClienteRangoEtario] = useState('S/D');

  // Registro Empresa
  const [nombreEmpresa, setNombreEmpresa] = useState('');
  const [nombreDueno, setNombreDueno] = useState('');
  const [emailDueno, setEmailDueno] = useState('');
  const [telefonoDueno, setTelefonoDueno] = useState('');
  const [passwordDueno, setPasswordDueno] = useState('');

  useEffect(() => {
    apiRequest('/clientes/comercios', { skipAuth: true })
      .then((res) => {
        const list = res.items || [];
        setComercios(list);
        if (list.length === 1) {
          setClienteEmpresaId(list[0].id);
        }
      })
      .catch(() => {});
  }, [mode]);

  async function handleLogin(e) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest('/auth/login', {
        method: 'POST',
        skipAuth: true,
        body: { identifier, password },
      });
      authStore.setSession({
        user: data.usuario,
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        activeMaintenanceCompanyId: null,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleRegisterCliente(e) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest('/clientes/registro', {
        method: 'POST',
        skipAuth: true,
        body: {
          empresa_id: clienteEmpresaId || undefined,
          nombre: clienteNombre,
          telefono: clienteTelefono,
          direccion: clienteDireccion,
          email: clienteEmail,
          password: clientePassword,
          localidad: clienteLocalidad || undefined,
          rango_etario: clienteRangoEtario || 'S/D',
        },
      });
      authStore.setSession({
        user: data.usuario,
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleRegisterEmpresa(e) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest('/empresas/registro', {
        method: 'POST',
        skipAuth: true,
        body: {
          nombre_empresa: nombreEmpresa,
          nombre_dueno: nombreDueno,
          email_dueno: emailDueno,
          telefono_dueno: telefonoDueno,
          password_dueno: passwordDueno,
        },
      });
      authStore.setSession({
        user: data.usuario,
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: '1.25rem',
        background: 'var(--gradient-brand)',
      }}
    >
      <div className="card view-section active login-card" style={{ width: '100%', maxWidth: '470px' }}>
        <div className="text-center mb-6">
          <h1 style={{ fontSize: '2.2rem', color: 'var(--primary)', fontFamily: 'var(--font-heading)' }}>
            Recadito
          </h1>
          <p className="text-sm text-secondary">Pedidos, entregas y recompensas para tu barrio</p>
        </div>

        <div style={{ display: 'flex', gap: '0.4rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`nav-tab ${mode === 'login' ? 'selected' : ''}`}
            style={{ flex: '1 1 110px', padding: '0.45rem 0.6rem', fontSize: '0.84rem' }}
            onClick={() => {
              setMode('login');
              setError(null);
            }}
          >
            Iniciar Sesión
          </button>
          <button
            type="button"
            className={`nav-tab ${mode === 'client' ? 'selected' : ''}`}
            style={{ flex: '1 1 110px', padding: '0.45rem 0.6rem', fontSize: '0.84rem' }}
            onClick={() => {
              setMode('client');
              setError(null);
            }}
          >
            Soy Cliente
          </button>
          <button
            type="button"
            className={`nav-tab ${mode === 'company' ? 'selected' : ''}`}
            style={{ flex: '1 1 110px', padding: '0.45rem 0.6rem', fontSize: '0.84rem' }}
            onClick={() => {
              setMode('company');
              setError(null);
            }}
          >
            Mi Comercio
          </button>
        </div>

        {error && (
          <div
            className="card mb-4"
            style={{
              borderColor: 'var(--error)',
              backgroundColor: 'var(--error-bg)',
              color: 'var(--error)',
              padding: '0.75rem 1rem',
              fontSize: '0.9rem',
              fontWeight: 600,
            }}
          >
            {error}
          </div>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="stack-md">
            <div>
              <label className="input-label">Usuario o Email *</label>
              <input
                className="input-base"
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="email@recadito.com o usuario"
              />
            </div>
            <div>
              <label className="input-label">Contraseña *</label>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <input
                  className="input-base"
                  type={showPass ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ minHeight: '48px' }}
                  onClick={() => setShowPass((v) => !v)}
                  title="Mostrar/Ocultar"
                >
                  {showPass ? '🙈' : '👁️'}
                </button>
              </div>
            </div>
            <button type="submit" className="btn btn-primary w-full" disabled={loading}>
              {loading ? 'Ingresando...' : 'Ingresar'}
            </button>
          </form>
        )}

        {mode === 'client' && (
          <form onSubmit={handleRegisterCliente} className="stack-md">
            {comercios.length > 1 && (
              <div>
                <label className="input-label">Comercio *</label>
                <select
                  className="input-base"
                  required
                  value={clienteEmpresaId}
                  onChange={(e) => setClienteEmpresaId(e.target.value)}
                >
                  <option value="">Seleccioná un comercio...</option>
                  {comercios.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="input-label">Nombre Completo *</label>
              <input
                className="input-base"
                type="text"
                required
                value={clienteNombre}
                onChange={(e) => setClienteNombre(e.target.value)}
                placeholder="Ej. Camila Pérez"
              />
            </div>
            <div>
              <label className="input-label">Teléfono de Contacto *</label>
              <input
                className="input-base"
                type="tel"
                required
                value={clienteTelefono}
                onChange={(e) => setClienteTelefono(e.target.value)}
                placeholder="Ej. +54 9 3563 400111"
              />
            </div>
            <div>
              <label className="input-label">Dirección de Entrega *</label>
              <input
                className="input-base"
                type="text"
                required
                value={clienteDireccion}
                onChange={(e) => setClienteDireccion(e.target.value)}
                placeholder="Ej. Av. Belgrano 250"
              />
            </div>
            <div className="grid-cards" style={{ gap: '0.5rem' }}>
              <div>
                <label className="input-label">Localidad (Opcional)</label>
                <input
                  className="input-base"
                  type="text"
                  value={clienteLocalidad}
                  onChange={(e) => setClienteLocalidad(e.target.value)}
                  placeholder="Ej. Balnearia"
                />
              </div>
              <div>
                <label className="input-label">Rango Etario (Opcional)</label>
                <select
                  className="input-base"
                  value={clienteRangoEtario}
                  onChange={(e) => setClienteRangoEtario(e.target.value)}
                >
                  <option value="S/D">Prefiero no decir</option>
                  <option value="18-25">18-25</option>
                  <option value="26-35">26-35</option>
                  <option value="36-50">36-50</option>
                  <option value="51-65">51-65</option>
                  <option value="65+">65+</option>
                </select>
              </div>
            </div>
            <div>
              <label className="input-label">Email *</label>
              <input
                className="input-base"
                type="email"
                required
                value={clienteEmail}
                onChange={(e) => setClienteEmail(e.target.value)}
                placeholder="camila@email.com"
              />
            </div>
            <div>
              <label className="input-label">Contraseña *</label>
              <input
                className="input-base"
                type={showPass ? 'text' : 'password'}
                required
                minLength={4}
                value={clientePassword}
                onChange={(e) => setClientePassword(e.target.value)}
                placeholder="Mínimo 4 caracteres"
              />
            </div>
            <button type="submit" className="btn btn-primary w-full" disabled={loading}>
              {loading ? 'Registrando...' : 'Crear mi Cuenta de Cliente'}
            </button>
          </form>
        )}

        {mode === 'company' && (
          <form onSubmit={handleRegisterEmpresa} className="stack-md">
            <div>
              <label className="input-label">Nombre de la Empresa / Comercio *</label>
              <input
                className="input-base"
                type="text"
                required
                value={nombreEmpresa}
                onChange={(e) => setNombreEmpresa(e.target.value)}
              />
            </div>
            <div>
              <label className="input-label">Nombre del Dueño *</label>
              <input
                className="input-base"
                type="text"
                required
                value={nombreDueno}
                onChange={(e) => setNombreDueno(e.target.value)}
              />
            </div>
            <div>
              <label className="input-label">Email del Dueño *</label>
              <input
                className="input-base"
                type="email"
                required
                value={emailDueno}
                onChange={(e) => setEmailDueno(e.target.value)}
              />
            </div>
            <div>
              <label className="input-label">Teléfono (Opcional)</label>
              <input
                className="input-base"
                type="text"
                value={telefonoDueno}
                onChange={(e) => setTelefonoDueno(e.target.value)}
              />
            </div>
            <div>
              <label className="input-label">Contraseña *</label>
              <input
                className="input-base"
                type={showPass ? 'text' : 'password'}
                required
                value={passwordDueno}
                onChange={(e) => setPasswordDueno(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary w-full" disabled={loading}>
              {loading ? 'Creando Comercio...' : 'Crear Comercio e Ingresar'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
