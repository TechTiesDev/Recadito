'use client';

import { useState, useEffect } from 'react';
import toast, { Toaster } from 'react-hot-toast';
import { ShoppingBag, MapPin, Calendar, Clock, ArrowRight, XCircle, CheckCircle, Package, Eye, CreditCard, FileText } from 'lucide-react';
import dynamic from 'next/dynamic';

// Dynamic import of RouteOptimizer to prevent SSR failures
const RouteOptimizer = dynamic(
  () => import('@/modules/orders/components/RouteOptimizer').then((mod) => mod.RouteOptimizer),
  { ssr: false, loading: () => <div style={{ height: '400px', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--surface-hover)', borderRadius: 'var(--radius-lg)' }}>Cargando mapa de reparto...</div> }
);

export default function SellerOrdersPage() {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('active'); // 'active', 'all', 'delivered', 'cancelled'
  const [selectedReceipt, setSelectedReceipt] = useState<string | null>(null);

  const fetchOrders = async () => {
    try {
      const res = await fetch('/api/orders');
      if (!res.ok) throw new Error('Failed to fetch orders');
      const data = await res.json();
      setOrders(data);
    } catch (err) {
      console.error(err);
      toast.error('Error al cargar pedidos del vendedor');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  const handleConfirmPayment = async (orderId: string) => {
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentStatus: 'APPROVED' }),
      });

      if (!res.ok) throw new Error('Failed to confirm payment');

      toast.success('Pago confirmado. El pedido pasó a estado Confirmado.');
      fetchOrders();
    } catch (err) {
      console.error(err);
      toast.error('No se pudo confirmar el pago');
    }
  };

  const handleUpdateStatus = async (orderId: string, newStatus: string) => {
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });

      if (!res.ok) throw new Error('Failed to update');
      
      toast.success(`Estado actualizado a: ${newStatus}`);
      fetchOrders();
    } catch (err) {
      console.error(err);
      toast.error('No se pudo actualizar el estado del pedido');
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'PENDING': return 'Pendiente';
      case 'CONFIRMED': return 'Confirmado';
      case 'PREPARING': return 'En Preparación';
      case 'DELIVERING': return 'En Reparto';
      case 'DELIVERED': return 'Entregado';
      case 'CANCELLED': return 'Cancelado';
      default: return status;
    }
  };

  const getNextStatus = (status: string) => {
    switch (status) {
      case 'PENDING': return { status: 'CONFIRMED', label: 'Confirmar' };
      case 'CONFIRMED': return { status: 'PREPARING', label: 'Preparar' };
      case 'PREPARING': return { status: 'DELIVERING', label: 'Despachar' };
      case 'DELIVERING': return { status: 'DELIVERED', label: 'Entregar' };
      default: return null;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'PENDING': return 'var(--accent)';
      case 'CONFIRMED': return 'var(--secondary)';
      case 'PREPARING': return '#0984e3';
      case 'DELIVERING': return 'var(--primary)';
      case 'DELIVERED': return 'var(--success)';
      case 'CANCELLED': return 'var(--error)';
      default: return 'var(--text-secondary)';
    }
  };

  // Filter logic
  const filteredOrders = orders.filter(order => {
    if (filter === 'all') return true;
    if (filter === 'delivered') return order.status === 'DELIVERED';
    if (filter === 'cancelled') return order.status === 'CANCELLED';
    // 'active' includes pending, confirmed, preparing, delivering
    return ['PENDING', 'CONFIRMED', 'PREPARING', 'DELIVERING'].includes(order.status);
  });

  return (
    <div style={{ padding: '1rem 0', display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      <Toaster position="top-center" />

      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '2.5rem', color: 'var(--text-primary)', marginBottom: '0.5rem', fontFamily: 'var(--font-heading)' }}>
            Pedidos Recibidos
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '1.1rem' }}>
            Gestiona tus despachos y optimiza los trayectos de tus repartidores.
          </p>
        </div>

        {/* Filter Pills */}
        <div style={{ display: 'flex', gap: '0.5rem', overflowX: 'auto', paddingBottom: '0.25rem' }}>
          <button
            onClick={() => setFilter('active')}
            className={`btn ${filter === 'active' ? 'btn-primary' : 'btn-outline'}`}
            style={{ padding: '0.5rem 1.25rem', fontSize: '0.9rem', borderRadius: 'var(--radius-full)', borderWidth: '1px' }}
          >
            Activos
          </button>
          <button
            onClick={() => setFilter('delivered')}
            className={`btn ${filter === 'delivered' ? 'btn-primary' : 'btn-outline'}`}
            style={{ padding: '0.5rem 1.25rem', fontSize: '0.9rem', borderRadius: 'var(--radius-full)', borderWidth: '1px' }}
          >
            Entregados
          </button>
          <button
            onClick={() => setFilter('cancelled')}
            className={`btn ${filter === 'cancelled' ? 'btn-primary' : 'btn-outline'}`}
            style={{ padding: '0.5rem 1.25rem', fontSize: '0.9rem', borderRadius: 'var(--radius-full)', borderWidth: '1px' }}
          >
            Cancelados
          </button>
          <button
            onClick={() => setFilter('all')}
            className={`btn ${filter === 'all' ? 'btn-primary' : 'btn-outline'}`}
            style={{ padding: '0.5rem 1.25rem', fontSize: '0.9rem', borderRadius: 'var(--radius-full)', borderWidth: '1px' }}
          >
            Todos
          </button>
        </div>
      </header>

      {/* Route Optimizer Section */}
      {!loading && orders.length > 0 && (
        <RouteOptimizer orders={orders} />
      )}

      {/* Orders List */}
      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '4rem' }}>
          <div style={{
            width: '40px',
            height: '40px',
            border: '4px solid var(--primary-light)',
            borderTop: '4px solid var(--primary)',
            borderRadius: '50%',
            animation: 'spin 1s linear infinite'
          }} />
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '5rem 2rem', boxShadow: 'var(--shadow-sm)' }}>
          <ShoppingBag style={{ width: '64px', height: '64px', color: 'var(--text-secondary)', marginBottom: '1.5rem', opacity: 0.5 }} />
          <h2 style={{ color: 'var(--text-primary)', marginBottom: '0.5rem' }}>No hay pedidos</h2>
          <p style={{ color: 'var(--text-secondary)' }}>No se encontraron pedidos con el filtro actual.</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {filteredOrders.map((order) => {
            const orderDate = new Date(order.createdAt);
            const next = getNextStatus(order.status);

            return (
              <div 
                key={order.id} 
                className="card" 
                style={{ 
                  padding: '1.5rem', 
                  borderLeft: `6px solid ${getStatusColor(order.status)}`,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '1.25rem'
                }}
              >
                {/* Top Info Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem', borderBottom: '1px solid var(--surface-hover)', paddingBottom: '1rem' }}>
                  <div>
                    <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                      ID: #{order.id.slice(-6).toUpperCase()}
                    </span>
                    <h3 style={{ fontSize: '1.1rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '4px' }}>
                      Cliente: {order.client?.name || order.client?.email || 'Anónimo'}
                    </h3>
                    <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                      Email: {order.client?.email}
                    </span>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.5rem' }}>
                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                      <span 
                        className="badge" 
                        style={{ 
                          backgroundColor: `${getStatusColor(order.status)}22`, 
                          color: getStatusColor(order.status),
                          border: `1px solid ${getStatusColor(order.status)}33`,
                        }}
                      >
                        {getStatusLabel(order.status)}
                      </span>

                      {order.payment?.status === 'APPROVED' ? (
                        <span className="badge" style={{ backgroundColor: 'rgba(46, 204, 113, 0.15)', color: '#27ae60', border: '1px solid rgba(46, 204, 113, 0.3)' }}>
                          Pago Confirmado ✓
                        </span>
                      ) : (
                        <span className="badge" style={{ backgroundColor: 'rgba(241, 196, 15, 0.15)', color: '#d35400', border: '1px solid rgba(241, 196, 15, 0.3)' }}>
                          Pago Pendiente ⏳
                        </span>
                      )}
                    </div>

                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                      <Calendar style={{ width: '12px', height: '12px' }} />
                      {orderDate.toLocaleDateString('es-AR')}
                      <Clock style={{ width: '12px', height: '12px', marginLeft: '0.5rem' }} />
                      {orderDate.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                </div>

                {/* Items & Address Details */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.5rem' }}>
                  {/* Items */}
                  <div>
                    <h4 style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: '0.5rem', fontWeight: 600, letterSpacing: '0.05em' }}>
                      Detalle de Productos
                    </h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                      {order.orderItems.map((item: any) => (
                        <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem' }}>
                          <span style={{ color: 'var(--text-primary)' }}>
                            <strong style={{ color: 'var(--primary)' }}>{item.quantity}x</strong> {item.product?.name || 'Producto'}
                          </span>
                          <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>
                            ${(item.unitPrice * item.quantity).toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                      ))}
                      <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px dashed var(--text-secondary)', paddingTop: '0.5rem', marginTop: '0.25rem', fontWeight: 700 }}>
                        <span>Total:</span>
                        <span style={{ color: 'var(--primary)', fontSize: '1.1rem' }}>
                          ${order.total.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Delivery Location & Payment Receipt */}
                  <div>
                    <h4 style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: '0.5rem', fontWeight: 600, letterSpacing: '0.05em' }}>
                      Lugar de Entrega & Pago
                    </h4>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start', fontSize: '0.9rem' }}>
                      <MapPin style={{ width: '16px', height: '16px', color: 'var(--primary)', marginTop: '2px', flexShrink: 0 }} />
                      <div>
                        <p style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{order.address || 'Retiro por el local'}</p>
                        {order.notes && (
                          <p style={{ fontStyle: 'italic', fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '4px', backgroundColor: 'var(--surface-hover)', padding: '0.5rem', borderRadius: 'var(--radius-sm)' }}>
                            &ldquo;{order.notes}&rdquo;
                          </p>
                        )}
                      </div>
                    </div>

                    {order.payment?.receiptUrl && (
                      <div style={{ marginTop: '0.75rem' }}>
                        <button
                          type="button"
                          onClick={() => setSelectedReceipt(order.payment.receiptUrl)}
                          className="btn btn-outline"
                          style={{ padding: '0.3rem 0.75rem', fontSize: '0.8rem', gap: '0.35rem', borderColor: 'var(--primary)', color: 'var(--primary)' }}
                        >
                          <Eye style={{ width: '14px', height: '14px' }} />
                          Ver Comprobante de Pago
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Actions Footer */}
                {order.status !== 'DELIVERED' && order.status !== 'CANCELLED' && (
                  <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '0.75rem', borderTop: '1px solid var(--surface-hover)', paddingTop: '1rem', flexWrap: 'wrap' }}>
                    {order.payment?.status !== 'APPROVED' && (
                      <button
                        onClick={() => handleConfirmPayment(order.id)}
                        className="btn btn-outline"
                        style={{ gap: '0.35rem', padding: '0.4rem 1.25rem', fontSize: '0.85rem', borderColor: 'var(--success)', color: 'var(--success)' }}
                      >
                        <CheckCircle style={{ width: '16px', height: '16px' }} />
                        Confirmar Pago
                      </button>
                    )}

                    {next && (
                      <button 
                        onClick={() => handleUpdateStatus(order.id, next.status)} 
                        className="btn btn-primary" 
                        style={{ gap: '0.25rem', padding: '0.4rem 1.25rem', fontSize: '0.85rem' }}
                      >
                        {next.label}
                        <ArrowRight style={{ width: '16px', height: '16px' }} />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Receipt Image Modal */}
      {selectedReceipt && (
        <div 
          onClick={() => setSelectedReceipt(null)} 
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.8)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1.5rem',
            cursor: 'pointer'
          }}
        >
          <div 
            onClick={(e) => e.stopPropagation()} 
            style={{ 
              position: 'relative', 
              maxWidth: '90vw', 
              maxHeight: '90vh', 
              background: 'var(--surface)', 
              padding: '1.5rem', 
              borderRadius: 'var(--radius-lg)',
              display: 'flex',
              flexDirection: 'column',
              gap: '1rem',
              alignItems: 'center'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center' }}>
              <h3 style={{ fontSize: '1.1rem', color: 'var(--text-primary)', fontFamily: 'var(--font-heading)' }}>
                Comprobante de Pago Adjunto
              </h3>
              <button 
                onClick={() => setSelectedReceipt(null)}
                className="btn btn-outline btn-sm"
                style={{ minHeight: 'auto', padding: '0.2rem 0.6rem' }}
              >
                ✕ Cerrar
              </button>
            </div>
            <img 
              src={selectedReceipt} 
              alt="Comprobante de Pago" 
              style={{ maxWidth: '100%', maxHeight: '75vh', borderRadius: 'var(--radius-md)', objectFit: 'contain' }} 
            />
          </div>
        </div>
      )}
      <style>{`
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
