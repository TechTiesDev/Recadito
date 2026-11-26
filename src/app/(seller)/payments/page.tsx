'use client';

import { useState, useEffect, useCallback } from 'react';
import { Download, Search, Filter, CreditCard, TrendingUp, Clock, CheckCircle, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import type { Payment, PaymentStatus } from '@/modules/payments';

interface PaymentWithOrder extends Payment {
  order?: {
    id: string;
    total: number;
    client?: { name: string | null; email: string };
    createdAt: string;
  };
}

const STATUS_LABELS: Record<PaymentStatus, string> = {
  PENDING: 'Pendiente',
  APPROVED: 'Aprobado',
  REJECTED: 'Rechazado',
  REFUNDED: 'Reembolsado',
};

const STATUS_BADGE: Record<PaymentStatus, string> = {
  PENDING: 'badge-warning',
  APPROVED: 'badge-success',
  REJECTED: 'badge-error',
  REFUNDED: 'badge-neutral',
};

const STATUS_ICON: Record<PaymentStatus, React.ReactNode> = {
  PENDING: <Clock style={{ width: '14px', height: '14px' }} />,
  APPROVED: <CheckCircle style={{ width: '14px', height: '14px' }} />,
  REJECTED: <XCircle style={{ width: '14px', height: '14px' }} />,
  REFUNDED: <CreditCard style={{ width: '14px', height: '14px' }} />,
};

export default function SellerPaymentsPage() {
  const [payments, setPayments] = useState<PaymentWithOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<PaymentStatus | 'ALL'>('ALL');
  const [search, setSearch] = useState('');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const fetchPayments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/payments/list');
      if (!res.ok) throw new Error('Error al cargar pagos');
      const data = await res.json() as PaymentWithOrder[];
      setPayments(data);
    } catch (err) {
      console.error(err);
      toast.error('No se pudieron cargar los pagos');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchPayments(); }, [fetchPayments]);

  const filtered = payments.filter((p) => {
    const matchesFilter = filter === 'ALL' || p.status === filter;
    const searchLower = search.toLowerCase();
    const matchesSearch =
      !search ||
      p.orderId.toLowerCase().includes(searchLower) ||
      p.order?.client?.name?.toLowerCase().includes(searchLower) ||
      p.order?.client?.email?.toLowerCase().includes(searchLower);
    return matchesFilter && matchesSearch;
  });

  // KPIs
  const totalApproved = payments.filter((p) => p.status === 'APPROVED').reduce((s, p) => s + p.amount, 0);
  const totalPending = payments.filter((p) => p.status === 'PENDING').length;
  const totalRejected = payments.filter((p) => p.status === 'REJECTED').length;

  const handleDownloadReceipt = async (payment: PaymentWithOrder) => {
    setDownloadingId(payment.id);
    try {
      const res = await fetch(`/api/payments/receipt?paymentId=${payment.id}`);
      if (!res.ok) throw new Error('Error generando comprobante');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `comprobante-${payment.orderId.slice(-8).toUpperCase()}.pdf`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      toast.error('No se pudo generar el comprobante');
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      <header>
        <h1 style={{ fontSize: '2rem', fontFamily: 'var(--font-heading)', marginBottom: '0.25rem' }}>
          Cobros y Pagos
        </h1>
        <p style={{ color: 'var(--text-secondary)' }}>
          Historial de pagos de MercadoPago y estado de cada pedido.
        </p>
      </header>

      {/* KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
        <div className="card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
            <TrendingUp style={{ width: '18px', height: '18px', color: 'var(--success)' }} />
            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Recaudado</span>
          </div>
          <strong style={{ fontSize: '1.6rem', color: 'var(--success)', fontFamily: 'var(--font-heading)' }}>
            ${totalApproved.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
          </strong>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>pagos aprobados</span>
        </div>

        <div className="card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
            <Clock style={{ width: '18px', height: '18px', color: 'var(--accent-dark)' }} />
            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Pendientes</span>
          </div>
          <strong style={{ fontSize: '1.6rem', color: 'var(--accent-dark)', fontFamily: 'var(--font-heading)' }}>{totalPending}</strong>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>por confirmar</span>
        </div>

        <div className="card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
            <XCircle style={{ width: '18px', height: '18px', color: 'var(--error)' }} />
            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Rechazados</span>
          </div>
          <strong style={{ fontSize: '1.6rem', color: 'var(--error)', fontFamily: 'var(--font-heading)' }}>{totalRejected}</strong>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>este período</span>
        </div>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: '200px', maxWidth: '320px' }}>
          <Search style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', width: '16px', height: '16px', color: 'var(--text-muted)' }} />
          <input
            type="text"
            className="input-base"
            placeholder="Buscar por cliente o pedido..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ paddingLeft: '2.25rem' }}
          />
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          {(['ALL', 'APPROVED', 'PENDING', 'REJECTED', 'REFUNDED'] as const).map((s) => (
            <button
              key={s}
              onClick={() => setFilter(s)}
              className={filter === s ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
            >
              <Filter style={{ width: '12px', height: '12px' }} />
              {s === 'ALL' ? 'Todos' : STATUS_LABELS[s]}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '4rem' }}>
          <div className="spinner" style={{ width: '36px', height: '36px', borderWidth: '4px' }} />
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <CreditCard className="empty-state-icon" />
          <h3>Sin pagos registrados</h3>
          <p>Cuando un cliente pague un pedido, aparecerá aquí.</p>
        </div>
      ) : (
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>Pedido</th>
                <th>Cliente</th>
                <th>Monto</th>
                <th>Estado</th>
                <th>Fecha</th>
                <th>Comprobante</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((payment) => (
                <tr key={payment.id}>
                  <td>
                    <span style={{ fontWeight: 600, fontFamily: 'var(--font-heading)', fontSize: '0.85rem' }}>
                      #{payment.orderId.slice(-8).toUpperCase()}
                    </span>
                  </td>
                  <td style={{ fontSize: '0.875rem' }}>
                    <div>
                      <p style={{ color: 'var(--text-primary)', fontWeight: 500 }}>
                        {payment.order?.client?.name ?? '—'}
                      </p>
                      <p style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                        {payment.order?.client?.email ?? ''}
                      </p>
                    </div>
                  </td>
                  <td>
                    <strong style={{ fontSize: '0.95rem' }}>
                      ${payment.amount.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                    </strong>
                  </td>
                  <td>
                    <span className={`badge ${STATUS_BADGE[payment.status]}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                      {STATUS_ICON[payment.status]}
                      {STATUS_LABELS[payment.status]}
                    </span>
                  </td>
                  <td style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    {new Date(payment.createdAt).toLocaleDateString('es-AR', {
                      day: '2-digit', month: 'short', year: 'numeric',
                    })}
                  </td>
                  <td>
                    {payment.status === 'APPROVED' && (
                      <button
                        onClick={() => handleDownloadReceipt(payment)}
                        disabled={downloadingId === payment.id}
                        className="btn btn-ghost btn-sm"
                        title="Descargar comprobante PDF"
                        style={{ gap: '0.25rem', minHeight: '36px' }}
                      >
                        <Download style={{ width: '14px', height: '14px' }} />
                        {downloadingId === payment.id ? '...' : 'PDF'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
