'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { 
  LayoutDashboard, 
  Package, 
  ShoppingCart, 
  BarChart3, 
  Trophy, 
  CreditCard,
  Users,
  Settings,
  LogOut,
  Menu,
  X
} from 'lucide-react';
import { createClient } from '@/modules/core/lib/supabase/client';
import toast from 'react-hot-toast';

const MENU_ITEMS = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/orders', label: 'Pedidos', icon: ShoppingCart },
  { href: '/products', label: 'Productos e Inventario', icon: Package },
  { href: '/staff', label: 'Personal', icon: Users },
  { href: '/analytics', label: 'Análisis', icon: BarChart3 },
  { href: '/rewards-config', label: 'Recompensas', icon: Trophy },
  { href: '/payments', label: 'Cobros', icon: CreditCard },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();
  const [isOpen, setIsOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth <= 768;
      setIsMobile(mobile);
      if (!mobile) setIsOpen(true); // Siempre abierto en desktop
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const handleSignOut = async () => {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      toast.success('Sesión cerrada con éxito');
      router.push('/');
      router.refresh();
    } catch (err: any) {
      console.error(err);
      toast.error('No se pudo cerrar la sesión');
    }
  };

  const toggleSidebar = () => setIsOpen(!isOpen);
  const closeSidebar = () => {
    if (isMobile) setIsOpen(false);
  };

  return (
    <>
      {/* Botón Flotante Hamburguesa (Solo en Móvil) */}
      {isMobile && !isOpen && (
        <button 
          onClick={toggleSidebar}
          className="mobile-toggle-btn"
          aria-label="Abrir Menú"
        >
          <Menu className="w-6 h-6" />
        </button>
      )}

      {/* Backdrop para cerrar sidebar al hacer clic afuera (Solo en Móvil) */}
      {isMobile && isOpen && (
        <div 
          onClick={closeSidebar}
          className="sidebar-backdrop"
        />
      )}

      {/* Barra Lateral Sidebar */}
      <aside className={`sidebar-container ${isOpen ? 'open' : 'closed'}`}>
        <div style={{ padding: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--surface-hover)' }}>
          <div>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 700, fontFamily: 'var(--font-heading)', color: 'var(--primary)' }}>Recadito</h1>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '2px' }}>Panel de Vendedor</p>
          </div>
          {isMobile && (
            <button onClick={closeSidebar} style={{ color: 'var(--text-secondary)', minHeight: 'auto' }}>
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <nav style={{ flex: 1, padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.25rem', overflowY: 'auto' }}>
          {MENU_ITEMS.map((item) => {
            const isActive = pathname.startsWith(item.href);
            const Icon = item.icon;
            
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={closeSidebar}
                className={`sidebar-link ${isActive ? 'active' : ''}`}
              >
                <Icon className="w-5 h-5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div style={{ padding: '1rem', borderTop: '1px solid var(--surface-hover)', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <Link 
            href="/settings"
            onClick={closeSidebar}
            className="sidebar-link"
          >
            <Settings className="w-5 h-5" />
            <span>Configuración</span>
          </Link>
          <button 
            onClick={handleSignOut}
            className="sidebar-link signout-btn"
          >
            <LogOut className="w-5 h-5" />
            <span>Cerrar Sesión</span>
          </button>
        </div>
      </aside>

      {/* Estilos CSS self-contained */}
      <style>{`
        /* Botón Hamburguesa Móvil */
        .mobile-toggle-btn {
          position: fixed;
          top: 1rem;
          left: 1rem;
          z-index: 250;
          display: flex;
          align-items: center;
          justify-content: center;
          width: 48px;
          height: 48px;
          background-color: var(--surface);
          border: 1.5px solid var(--surface-hover);
          border-radius: var(--radius-sm);
          color: var(--text-primary);
          box-shadow: var(--shadow-sm);
          cursor: pointer;
        }

        /* Backdrop */
        .sidebar-backdrop {
          position: fixed;
          inset: 0;
          background-color: rgba(0, 0, 0, 0.4);
          backdrop-filter: blur(2px);
          z-index: 180;
        }

        /* Contenedor Sidebar */
        .sidebar-container {
          display: flex;
          flex-direction: column;
          width: 260px;
          height: 100vh;
          background-color: var(--surface);
          border-right: 1px solid var(--surface-hover);
          position: sticky;
          top: 0;
          z-index: 190;
          transition: transform var(--transition-normal);
        }

        /* Enlaces del Sidebar */
        .sidebar-link {
          display: flex;
          align-items: center;
          gap: 0.75rem;
          padding: 0.75rem 1rem;
          border-radius: var(--radius-sm);
          color: var(--text-secondary);
          font-weight: 500;
          font-size: 0.9rem;
          transition: all var(--transition-fast);
          min-height: 44px;
        }
        .sidebar-link:hover {
          background-color: var(--surface-hover);
          color: var(--primary);
        }
        .sidebar-link.active {
          background-color: var(--success-bg);
          color: var(--primary);
          font-weight: 700;
        }

        /* Botón salir */
        .signout-btn {
          color: var(--error) !important;
          width: 100%;
          text-align: left;
        }
        .signout-btn:hover {
          background-color: var(--error-bg) !important;
        }

        /* Media Queries Responsivos */
        @media (max-width: 768px) {
          .sidebar-container {
            position: fixed;
            left: 0;
            top: 0;
            transform: translateX(-100%);
            box-shadow: var(--shadow-lg);
          }
          .sidebar-container.open {
            transform: translateX(0);
          }
          
          /* Evitar solapar botón hamburguesa con contenido del main */
          body {
            padding-top: 4rem;
          }
        }

        @media (min-width: 769px) {
          .mobile-toggle-btn {
            display: none !important;
          }
        }
      `}</style>
    </>
  );
}
