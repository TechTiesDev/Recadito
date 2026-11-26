'use client';

import { useRouter } from 'next/navigation';
import { Truck, LogOut } from 'lucide-react';
import { createClient } from '@/modules/core/lib/supabase/client';
import toast, { Toaster } from 'react-hot-toast';

export function DeliveryHeader() {
  const router = useRouter();
  const supabase = createClient();

  const handleSignOut = async () => {
    try {
      await supabase.auth.signOut();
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
      <nav 
        className="glass sticky top-0 z-50 flex items-center justify-between px-6 py-4"
        style={{ height: '70px', borderBottom: '1px solid var(--surface-hover)' }}
      >
        <div className="flex items-center gap-3">
          <Truck className="w-7 h-7 text-primary" />
          <span className="text-xl font-bold font-heading text-primary">
            Recadito <span className="text-xs bg-primary/10 text-primary px-2 py-1 rounded-full font-sans uppercase tracking-wider ml-1">Repartidor</span>
          </span>
        </div>

        <button
          onClick={handleSignOut}
          className="btn btn-outline btn-sm"
          style={{ minHeight: '36px', height: '36px', padding: '0 0.75rem', gap: '0.25rem', fontSize: '0.85rem' }}
        >
          <LogOut style={{ width: '14px', height: '14px' }} />
          Salir
        </button>
      </nav>
    </>
  );
}
