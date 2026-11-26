'use client';

import { useState, useEffect } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { CheckCircle, XCircle, Clock, Package, MapPin, ArrowLeft } from 'lucide-react';
import { ORDER_STATUS_BADGE, ORDER_STATUS_LABEL, type Order } from '@/modules/orders';

const PAYMENT_CONFIG = {
  success: {
    icon: <CheckCircle style={{ width: '56px', height: '56px', color: 'var(--success)' }} />,
    title: '¡Pago aprobado!',
    message: 'Tu pago fue procesado correctamente. Comenzamos a preparar tu pedido.',
    bg: 'var(--success-bg)',
    border: 'var(--success-border)',
  },
  failure: {
    icon: <XCircle style={{ width: '56px', height: '56px', color: 'var(--error)' }} />,
    title: 'Pago rechazado',
    message: 'Hubo un problema con tu pago. Podés intentarlo de nuevo o pagar contra entrega.',
    bg: 'var(--error-bg)',
    border: 'var(--error-border)',
  },
  pending: {
    icon: <Clock style={{ width: '56px', height: '56px', color: 'var(--accent-dark)' }} />,
    title: 'Pago en proceso',
    message: 'Tu pago está siendo procesado. Te notificaremos cuando se confirme.',
    bg: 'var(--warning-bg)',
    border: 'var(--warning-border)',
  },
};

export default function OrderDetailPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const orderId = params.id as string;
  const paymentStatus = searchParams.get('payment') as keyof typeof PAYMENT_CONFIG | null;

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!orderId) return;

    fetch(`/api/orders/${orderId}`)
      .then((res) => {
        if (!res.ok) throw new Error('Pedido no encontrado');
        return res.json() as Promise<Order>;
      })
      .then(setOrder)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [orderId]);

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
        <div className="spinner" style={{ width: '40px', height: '40px', borderWidth: '4px' }} />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="empty-state">
        <Package className="empty-state-icon" />
        <h3>Pedido no encontrado</h3>
        <p>{error ?? 'No pudimos encontrar este pedido.'}</p>
        <Link href="/orders/history" className="btn btn-primary" style={{ marginTop: '1rem' }}>
          Ver mis pedidos
        </Link>
      </div>
    );
  }

  const paymentInfo = paymentStatus ? PAYMENT_CONFIG[paymentStatus] : null;

  return (
    <div style={{ maxWidth: '640px', margin: '0 auto', padding: '1rem 0', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Back */}
      <Link
        href="/orders/history"
        style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-secondary)', fontSize: '0.9rem', fontWeight: 500 }}
      >
        <ArrowLeft style={{ width: '16px', height: '16px' }} />
        Mis Pedidos
      </Link>

      {/* Payment result banner */}
      {paymentInfo && (
        <div style={{
          background: paymentInfo.bg,
          border: `1px solid ${paymentInfo.border}`,
          borderRadius: 'var(--radius-lg)',
          padding: '1.5rem',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '0.75rem',
          textAlign: 'center',
        }}>
          {paymentInfo.icon}
          <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.5rem' }}>{paymentInfo.title}</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem' }}>{paymentInfo.message}</p>
        </div>
      )}

      {/* Order card */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.25rem' }}>
          <div>
            <h1 style={{ fontSize: '1.4rem', fontFamily: 'var(--font-heading)' }}>
              Pedido #{order.id.slice(-8).toUpperCase()}
            </h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginTop: '0.25rem' }}>
              {new Date(order.createdAt).toLocaleDateString('es-AR', {
                day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit'
              })}
            </p>
          </div>
          <span className={`badge ${ORDER_STATUS_BADGE[order.status]}`}>
            {ORDER_STATUS_LABEL[order.status]}
          </span>
        </div>

        {/* Dirección */}
        {order.address && (
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', padding: '0.75rem', background: 'var(--surface-hover)', borderRadius: 'var(--radius-sm)', marginBottom: '1.25rem' }}>
            <MapPin style={{ width: '16px', height: '16px', color: 'var(--primary)', flexShrink: 0, marginTop: '2px' }} />
            <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>{order.address}</span>
          </div>
        )}

        {/* Items */}
        {order.orderItems && order.orderItems.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1.25rem' }}>
            {order.orderItems.map((item) => (
              <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem', padding: '0.4rem 0', borderBottom: '1px solid var(--surface-hover)' }}>
                <span style={{ color: 'var(--text-primary)' }}>
                  {item.quantity}x {item.product?.name ?? '—'}
                </span>
                <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>
                  ${item.subtotal.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Total */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '0.75rem', borderTop: '2px solid var(--surface-hover)' }}>
          <span style={{ fontWeight: 700, fontSize: '1rem' }}>Total</span>
          <strong style={{ fontSize: '1.4rem', color: 'var(--primary)' }}>
            ${order.total.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
          </strong>
        </div>

        {/* Payment status */}
        {order.payment && (
          <div style={{ marginTop: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.85rem' }}>
            <span style={{ color: 'var(--text-secondary)' }}>Estado del pago</span>
            <span className={`badge ${
              order.payment.status === 'APPROVED' ? 'badge-success' :
              order.payment.status === 'REJECTED' ? 'badge-error' : 'badge-warning'
            }`}>
              {order.payment.status === 'APPROVED' ? 'Aprobado' :
               order.payment.status === 'REJECTED' ? 'Rechazado' :
               order.payment.status === 'REFUNDED' ? 'Reembolsado' : 'Pendiente'}
            </span>
          </div>
        )}
      </div>

      {/* Notes */}
      {order.notes && (
        <div className="card" style={{ padding: '1rem' }}>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '0.25rem', fontWeight: 600 }}>Notas del pedido</p>
          <p style={{ fontSize: '0.9rem', color: 'var(--text-primary)' }}>{order.notes}</p>
        </div>
      )}

      <Link href="/catalog" className="btn btn-outline" style={{ textAlign: 'center' }}>
        Hacer otro pedido
      </Link>
    </div>
  );
}
