import React, { useState } from 'react';
import { apiRequest } from '../../core/api';
import { authStore } from '../../core/authStore';

export function LoginAndRegisterView() {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  const [nombreEmpresa, setNombreEmpresa] = useState('');
  const [nombreDueno, setNombreDueno] = useState('');
  const [emailDueno, setEmailDueno] = useState('');
  const [telefonoDueno, setTelefonoDueno] = useState('');
  const [passwordDueno, setPasswordDueno] = useState('');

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
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: '1rem' }}>
      <div className="card view-section active" style={{ width: '100%', maxWidth: '430px' }}>
        <div className="flex-between" style={{ marginBottom: '1.25rem' }}>
          <button
            type="button"
            className={`nav-tab ${mode === 'login' ? 'selected' : ''}`}
            style={{ flex: 1 }}
            onClick={() => {
              setMode('login');
              setError(null);
            }}
          >
            Iniciar Sesión
          </button>
          <button
            type="button"
            className={`nav-tab ${mode === 'register' ? 'selected' : ''}`}
            style={{ flex: 1 }}
            onClick={() => {
              setMode('register');
              setError(null);
            }}
          >
            Registrar Empresa
          </button>
        </div>

        {error && (
          <div
            className="card"
            style={{
              borderColor: 'var(--color-error)',
              marginBottom: '1rem',
              padding: '0.75rem',
              color: '#FCA5A5',
            }}
          >
            {error}
          </div>
        )}

        {mode === 'login' ? (
          <form onSubmit={handleLogin} className="stack-md">
            <div>
              <label>Usuario o Email *</label>
              <input
                className="input-field"
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="email@empresa.com o usuario"
              />
            </div>
            <div>
              <label>Contraseña o PIN *</label>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <input
                  className="input-field"
                  type={showPass ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="touch-btn"
                  onClick={() => setShowPass((v) => !v)}
                  title="Mostrar/Ocultar"
                >
                  {showPass ? '🙈' : '👁️'}
                </button>
              </div>
            </div>
            <button type="submit" className="touch-btn primary" disabled={loading}>
              {loading ? 'Ingresando...' : 'Ingresar'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegisterEmpresa} className="stack-md">
            <p style={{ fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>
              * Campo obligatorio
            </p>
            <div>
              <label>Nombre de la Empresa / Comercio *</label>
              <input
                className="input-field"
                type="text"
                required
                value={nombreEmpresa}
                onChange={(e) => setNombreEmpresa(e.target.value)}
              />
            </div>
            <div>
              <label>Nombre del Dueño *</label>
              <input
                className="input-field"
                type="text"
                required
                value={nombreDueno}
                onChange={(e) => setNombreDueno(e.target.value)}
              />
            </div>
            <div>
              <label>Email del Dueño *</label>
              <input
                className="input-field"
                type="email"
                required
                value={emailDueno}
                onChange={(e) => setEmailDueno(e.target.value)}
              />
            </div>
            <div>
              <label>Teléfono (Opcional)</label>
              <input
                className="input-field"
                type="text"
                value={telefonoDueno}
                onChange={(e) => setTelefonoDueno(e.target.value)}
              />
            </div>
            <div>
              <label>Contraseña *</label>
              <input
                className="input-field"
                type={showPass ? 'text' : 'password'}
                required
                value={passwordDueno}
                onChange={(e) => setPasswordDueno(e.target.value)}
              />
            </div>
            <button type="submit" className="touch-btn primary" disabled={loading}>
              {loading ? 'Creando Empresa...' : 'Crear Empresa e Ingresar'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
