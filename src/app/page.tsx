'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/modules/core/lib/supabase/client';
import toast, { Toaster } from 'react-hot-toast';
import { motion, AnimatePresence } from 'framer-motion';

export default function Home() {
  const router = useRouter();
  const supabase = createClient();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [isSignUp, setIsSignUp] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    // Check if user is logged in
    const checkUser = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          const res = await fetch(`/api/auth/me?t=${Date.now()}`, { cache: 'no-store' });
          if (res.ok) {
            const dbUser = await res.json();
            if (dbUser.role === 'DELIVERY') {
              router.replace('/delivery');
              return;
            }
            if (dbUser.role === 'ADMIN' || dbUser.role === 'SELLER' || dbUser.email === 'admin@recadito.com') {
              router.replace('/dashboard');
              return;
            }
          }
          router.replace('/catalog');
        } else {
          setCheckingAuth(false);
        }
      } catch (err) {
        setCheckingAuth(false);
      }
    };
    checkUser();

    // Listen for auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      try {
        if (session?.user) {
          const res = await fetch(`/api/auth/me?t=${Date.now()}`, { cache: 'no-store' });
          if (res.ok) {
            const dbUser = await res.json();
            if (dbUser.role === 'DELIVERY') {
              router.replace('/delivery');
              return;
            }
            if (dbUser.role === 'ADMIN' || dbUser.role === 'SELLER' || dbUser.email === 'admin@recadito.com') {
              router.replace('/dashboard');
              return;
            }
          }
          router.replace('/catalog');
        } else {
          setCheckingAuth(false);
        }
      } catch (err) {
        setCheckingAuth(false);
      }
    });

    return () => subscription.unsubscribe();
  }, [supabase.auth, router]);

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password || (isSignUp && !name)) {
      toast.error('Por favor completa todos los campos requeridos');
      return;
    }

    setLoading(true);
    try {
      if (isSignUp) {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { name },
            emailRedirectTo: `${window.location.origin}/auth/callback?next=/catalog`,
          },
        });
        if (error) throw error;
        toast.success('¡Registro exitoso! Revisa tu email para confirmar tu cuenta.');
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
        toast.success('¡Sesión iniciada!');

        const meRes = await fetch(`/api/auth/me?t=${Date.now()}`, { cache: 'no-store' });
        if (meRes.ok) {
          const me = await meRes.json();
          if (me.role === 'DELIVERY') {
            router.push('/delivery');
            return;
          }
          if (me.role === 'ADMIN' || me.role === 'SELLER' || me.email === 'admin@recadito.com') {
            router.push('/dashboard');
            return;
          }
        }
        router.push('/catalog');
      }
    } catch (err: any) {
      toast.error(err.message || 'Error en la autenticación');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=/catalog`,
        },
      });
      if (error) throw error;
    } catch (err: any) {
      toast.error(err.message || 'Error al conectar con Google');
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    setLoading(true);
    await supabase.auth.signOut();
    toast.success('Sesión cerrada');
    setLoading(false);
  };

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
      alignItems: 'center',
      background: 'radial-gradient(circle at top right, var(--primary-light) 0%, transparent 40%), radial-gradient(circle at bottom left, var(--secondary-light) 0%, transparent 40%)',
      padding: '2rem',
      textAlign: 'center'
    }}>
      <Toaster position="top-center" />
      
      <main className="glass" style={{
        maxWidth: '440px',
        width: '100%',
        padding: '2.5rem 2rem',
        borderRadius: 'var(--radius-lg)',
        boxShadow: 'var(--shadow-lg)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '1.25rem'
      }}>
        <div>
          <span className="badge badge-success" style={{ marginBottom: '0.5rem' }}>
            Recadito App
          </span>
          <h1 style={{ fontSize: '2.25rem', color: 'var(--primary)', marginBottom: '0.25rem' }}>
            Recadito
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            {isSignUp ? 'Crea tu cuenta para empezar a pedir' : 'Ingresa a tu cuenta para continuar'}
          </p>
        </div>

        {checkingAuth ? (
          <div style={{ padding: '2rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
            Verificando sesión...
          </div>
        ) : (
          <div style={{ width: '100%' }}>
            {/* Tab Selector Segmentado */}
            <div style={{
              display: 'flex',
              backgroundColor: 'var(--surface-hover)',
              padding: '4px',
              borderRadius: 'var(--radius-md)',
              marginBottom: '1.25rem',
              position: 'relative'
            }}>
              <button
                type="button"
                onClick={() => setIsSignUp(false)}
                style={{
                  flex: 1,
                  padding: '0.6rem',
                  fontSize: '0.875rem',
                  fontWeight: 600,
                  border: 'none',
                  borderRadius: 'calc(var(--radius-md) - 2px)',
                  backgroundColor: !isSignUp ? 'var(--surface)' : 'transparent',
                  color: !isSignUp ? 'var(--primary)' : 'var(--text-secondary)',
                  boxShadow: !isSignUp ? 'var(--shadow-sm)' : 'none',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease-in-out'
                }}
              >
                Iniciar Sesión
              </button>
              <button
                type="button"
                onClick={() => setIsSignUp(true)}
                style={{
                  flex: 1,
                  padding: '0.6rem',
                  fontSize: '0.875rem',
                  fontWeight: 600,
                  border: 'none',
                  borderRadius: 'calc(var(--radius-md) - 2px)',
                  backgroundColor: isSignUp ? 'var(--surface)' : 'transparent',
                  color: isSignUp ? 'var(--primary)' : 'var(--text-secondary)',
                  boxShadow: isSignUp ? 'var(--shadow-sm)' : 'none',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease-in-out'
                }}
              >
                Registrarse
              </button>
            </div>

            <form onSubmit={handleEmailAuth} style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <AnimatePresence mode="wait">
                {isSignUp && (
                  <motion.div
                    key="name-field"
                    initial={{ opacity: 0, height: 0, y: -10 }}
                    animate={{ opacity: 1, height: 'auto', y: 0 }}
                    exit={{ opacity: 0, height: 0, y: -10 }}
                    transition={{ duration: 0.25, ease: 'easeInOut' }}
                    style={{ overflow: 'hidden' }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', textAlign: 'left', marginBottom: '0.5rem' }}>
                      <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                        Nombre Completo
                      </label>
                      <input 
                        type="text" 
                        className="input-base" 
                        placeholder="Ej: María García" 
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        disabled={loading}
                        required={isSignUp}
                      />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', textAlign: 'left' }}>
                <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                  Email
                </label>
                <input 
                  type="email" 
                  className="input-base" 
                  placeholder="tu@email.com" 
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={loading}
                  required
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', textAlign: 'left' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                    Contraseña
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.75rem', color: 'var(--text-secondary)', cursor: 'pointer', userSelect: 'none' }}>
                    <input
                      type="checkbox"
                      checked={showPassword}
                      onChange={(e) => setShowPassword(e.target.checked)}
                      style={{ cursor: 'pointer' }}
                    />
                    Mostrar
                  </label>
                </div>
                <input 
                  type={showPassword ? 'text' : 'password'} 
                  className="input-base" 
                  placeholder="••••••••" 
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={loading}
                  required
                />
              </div>

              <button 
                type="submit" 
                className="btn btn-primary" 
                style={{ width: '100%', marginTop: '0.5rem', height: '44px' }}
                disabled={loading}
              >
                {loading ? 'Procesando...' : (isSignUp ? 'Crear Cuenta Gratis' : 'Iniciar Sesión')}
              </button>

              <button 
                type="button" 
                onClick={handleGoogleLogin} 
                className="btn btn-outline" 
                style={{ width: '100%', height: '44px' }}
                disabled={loading}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" style={{ marginRight: '8px' }}>
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l3.66-2.85z" fillRule="evenodd" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.85c.87-2.6 3.3-4.53 6.16-4.53z" fillRule="evenodd" />
                </svg>
                Continuar con Google
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
