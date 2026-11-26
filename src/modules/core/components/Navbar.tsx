'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ShoppingCart, Menu, X, LogOut } from 'lucide-react';
import { useCart } from '@/modules/orders/lib/cartStore';
import { createClient } from '@/modules/core/lib/supabase/client';
import toast, { Toaster } from 'react-hot-toast';
import { motion, AnimatePresence } from 'framer-motion';

export function Navbar() {
  const { itemCount, setIsOpen } = useCart();
  const router = useRouter();
  const supabase = createClient();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSignOut = async () => {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      toast.success('Sesión cerrada');
      router.push('/');
      router.refresh();
    } catch (err) {
      console.error(err);
      toast.error('Error al cerrar sesión');
    }
  };

  return (
    <>
      <Toaster position="top-center" />
      <nav className="glass sticky top-0 z-50 flex items-center justify-between px-6 py-4" style={{ height: '70px', borderBottom: '1px solid var(--surface-hover)' }}>
        <div className="flex items-center gap-4">
          <button 
            className="md:hidden p-2 text-primary" 
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            style={{ minHeight: 'auto' }}
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
          <Link href="/catalog" className="text-2xl font-bold font-heading text-primary">
            Recadito
          </Link>
        </div>

        {/* Desktop Links */}
        <div className="hidden md:flex items-center gap-8 font-medium">
          <Link href="/catalog" className="hover:text-primary transition-colors">
            Catálogo
          </Link>
          <Link href="/rewards" className="hover:text-primary transition-colors">
            Recompensas
          </Link>
          <Link href="/orders/history" className="hover:text-primary transition-colors">
            Mis Pedidos
          </Link>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-4">
          <button 
            onClick={() => setIsOpen(true)}
            className="relative p-2 text-text-primary hover:text-primary transition-colors"
            style={{ minHeight: 'auto' }}
          >
            <ShoppingCart className="w-6 h-6" />
            {itemCount > 0 && (
              <span className="absolute top-0 right-0 w-4 h-4 bg-error text-white text-xs rounded-full flex items-center justify-center font-bold">
                {itemCount}
              </span>
            )}
          </button>

          {/* Botón Salir Desktop */}
          <button 
            onClick={handleSignOut}
            className="hidden md:flex btn btn-outline btn-sm"
            style={{ minHeight: '36px', height: '36px', padding: '0 0.75rem', gap: '0.25rem', fontSize: '0.85rem' }}
          >
            <LogOut style={{ width: '14px', height: '14px' }} />
            Salir
          </button>
        </div>
      </nav>

      {/* Mobile Links Drawer Menu */}
      {/* Mobile Links Drawer Menu (Sidebar) */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            style={{ 
              position: 'fixed', 
              top: 0, 
              left: 0, 
              width: '100%', 
              height: '100%', 
              backgroundColor: 'rgba(0, 0, 0, 0.4)', 
              backdropFilter: 'blur(2px)', 
              zIndex: 9998,
              display: 'flex',
              justifyContent: 'flex-start'
            }}
            onClick={() => setMobileMenuOpen(false)}
          >
            <motion.div 
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'tween', duration: 0.3, ease: 'easeOut' }}
              style={{
                width: '260px',
                height: '100%',
                backgroundColor: 'var(--surface)',
                borderRight: '1px solid var(--surface-hover)',
                padding: '1.5rem',
                display: 'flex',
                flexDirection: 'column',
                boxShadow: 'var(--shadow-lg)',
                position: 'relative',
                zIndex: 9999
              }}
              onClick={(e) => e.stopPropagation()}
            >
            <div className="flex justify-between items-center mb-4 md:hidden">
              <span className="text-xl font-bold font-heading text-primary">Menú</span>
              <button onClick={() => setMobileMenuOpen(false)} className="p-2 text-primary" style={{ minHeight: 'auto' }}>
                <X className="w-6 h-6" />
              </button>
            </div>
            
            <div className="flex flex-col gap-2">
              <Link href="/catalog" onClick={() => setMobileMenuOpen(false)} className="mobile-nav-link">
                Catálogo
              </Link>
              <Link href="/rewards" onClick={() => setMobileMenuOpen(false)} className="mobile-nav-link">
                Recompensas
              </Link>
              <Link href="/orders/history" onClick={() => setMobileMenuOpen(false)} className="mobile-nav-link">
                Mis Pedidos
              </Link>
            </div>

            <div className="mt-auto pt-4 border-t border-surface-hover">
              <button 
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleSignOut();
                }}
                className="mobile-nav-link signout-btn"
                style={{ width: '100%', border: 'none', background: 'none' }}
              >
                <LogOut style={{ width: '18px', height: '18px' }} />
                Cerrar Sesión
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>

      {/* Estilos CSS self-contained */}
      <style>{`
        .mobile-nav-link {
          padding: 0.75rem 1rem;
          color: var(--text-primary);
          font-weight: 500;
          font-size: 1rem;
          border-radius: var(--radius-sm);
          display: flex;
          align-items: center;
          gap: 0.5rem;
          transition: background-color var(--transition-fast);
        }
        
        .mobile-nav-link:hover {
          background-color: var(--surface-hover);
          color: var(--primary);
        }

        .signout-btn {
          color: var(--error) !important;
          text-align: left;
        }

        @media (min-width: 769px) {
          .mobile-nav-menu,
          .mobile-backdrop {
            display: none !important;
          }
        }
      `}</style>
    </>
  );
}
