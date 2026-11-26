'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { 
  ShoppingBag, 
  AlertTriangle, 
  Trophy, 
  DollarSign, 
  RefreshCw,
  TrendingUp,
  ArrowRight
} from 'lucide-react';
import toast, { Toaster } from 'react-hot-toast';

interface DashboardStats {
  activeOrdersCount: number;
  totalRevenue: number;
  lowStockCount: number;
  pendingTasksCount: number;
  activeProductsCount: number;
}

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchStats = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/dashboard/stats');
      if (!res.ok) throw new Error('Error al cargar métricas');
      const data = await res.json() as DashboardStats;
      setStats(data);
    } catch (err) {
      console.error(err);
      toast.error('No se pudieron actualizar las estadísticas');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      <Toaster position="top-center" />
      
      {/* Header */}
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: '2rem', fontFamily: 'var(--font-heading)', marginBottom: '0.25rem' }}>
            Panel del Vendedor
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            Resumen de actividad, ventas e inventario del día.
          </p>
        </div>
        <button 
          onClick={fetchStats} 
          className="btn btn-outline btn-sm" 
          disabled={loading}
          style={{ gap: '0.5rem', display: 'flex', alignItems: 'center' }}
        >
          <RefreshCw className={loading ? 'spinner' : ''} style={{ width: '14px', height: '14px' }} />
          Actualizar datos
        </button>
      </header>

      {loading && !stats ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '6rem' }}>
          <div className="spinner" style={{ width: '36px', height: '36px', borderWidth: '3px' }} />
        </div>
      ) : (
        <>
          {/* KPI Cards Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.25rem' }}>
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', background: 'linear-gradient(135deg, var(--surface) 0%, var(--surface-hover) 100%)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Ingresos Aprobados</span>
                <div style={{ padding: '0.5rem', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--success-bg)', color: 'var(--success)', display: 'flex' }}>
                  <DollarSign style={{ width: '20px', height: '20px' }} />
                </div>
              </div>
              <strong style={{ fontSize: '2rem', fontFamily: 'var(--font-heading)', color: 'var(--success)' }}>
                ${(stats?.totalRevenue ?? 0).toLocaleString('es-AR', { minimumFractionDigits: 2 })}
              </strong>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Monto total facturado</span>
            </div>

            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Pedidos Activos</span>
                <div style={{ padding: '0.5rem', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--info-bg)', color: 'var(--info)', display: 'flex' }}>
                  <ShoppingBag style={{ width: '20px', height: '20px' }} />
                </div>
              </div>
              <strong style={{ fontSize: '2rem', fontFamily: 'var(--font-heading)', color: 'var(--info)' }}>
                {stats?.activeOrdersCount ?? 0}
              </strong>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Órdenes en preparación/camino</span>
            </div>

            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Alertas de Stock</span>
                <div style={{ 
                  padding: '0.5rem', 
                  borderRadius: 'var(--radius-sm)', 
                  backgroundColor: (stats?.lowStockCount ?? 0) > 0 ? 'var(--error-bg)' : 'var(--success-bg)', 
                  color: (stats?.lowStockCount ?? 0) > 0 ? 'var(--error)' : 'var(--success)',
                  display: 'flex'
                }}>
                  <AlertTriangle style={{ width: '20px', height: '20px' }} />
                </div>
              </div>
              <strong style={{ fontSize: '2rem', fontFamily: 'var(--font-heading)', color: (stats?.lowStockCount ?? 0) > 0 ? 'var(--error)' : 'var(--text-primary)' }}>
                {stats?.lowStockCount ?? 0}
              </strong>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Productos con bajo inventario</span>
            </div>

            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Verificaciones</span>
                <div style={{ padding: '0.5rem', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--warning-bg)', color: 'var(--accent-dark)', display: 'flex' }}>
                  <Trophy style={{ width: '20px', height: '20px' }} />
                </div>
              </div>
              <strong style={{ fontSize: '2rem', fontFamily: 'var(--font-heading)', color: 'var(--accent-dark)' }}>
                {stats?.pendingTasksCount ?? 0}
              </strong>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Desafíos pendientes de validar</span>
            </div>
          </div>

          {/* Clean Dashboard overview card */}
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', padding: '2rem' }}>
            <h2 style={{ fontSize: '1.4rem', fontFamily: 'var(--font-heading)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <TrendingUp style={{ color: 'var(--primary)' }} />
              Resumen de Operaciones
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', lineHeight: '1.6' }}>
              La base de datos está completamente sincronizada. Podés gestionar todas las funcionalidades directamente utilizando el menú desplegable de la barra lateral.
            </p>
            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
              <Link href="/orders" className="btn btn-primary" style={{ gap: '0.5rem' }}>
                Gestionar Pedidos
                <ArrowRight style={{ width: '16px', height: '16px' }} />
              </Link>
              <Link href="/stock" className="btn btn-outline">
                Ver Alertas de Stock
              </Link>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
