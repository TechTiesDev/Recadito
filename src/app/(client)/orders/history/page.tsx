'use client';

import { useState, useEffect } from 'react';
import { ShoppingBag, ChevronDown, ChevronUp, MapPin, Calendar, Clock } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';

export default function ClientOrdersPage() {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedOrder, setExpandedOrder] = useState<string | null>(null);

  useEffect(() => {
    async function fetchOrders() {
      try {
        const res = await fetch('/api/orders');
        if (!res.ok) throw new Error('Failed to fetch orders');
        const data = await res.json();
        setOrders(data);
      } catch (err) {
        console.error(err);
        toast.error('Error al cargar historial de pedidos');
      } finally {
        setLoading(false);
      }
    }
    fetchOrders();
  }, []);

  const toggleExpand = (id: string) => {
    setExpandedOrder(expandedOrder === id ? null : id);
  };

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case 'PENDING':
        return 'badge-warning';
      case 'CONFIRMED':
      case 'PREPARING':
      case 'DELIVERING':
        return 'badge-success';
      case 'DELIVERED':
        return 'badge-success';
      case 'CANCELLED':
        return 'badge-error';
      default:
        return '';
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'PENDING':
        return 'Pendiente';
      case 'CONFIRMED':
        return 'Confirmado';
      case 'PREPARING':
        return 'En Preparación';
      case 'DELIVERING':
        return 'En camino';
      case 'DELIVERED':
        return 'Entregado';
      case 'CANCELLED':
        return 'Cancelado';
      default:
        return status;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'PENDING':
        return 'var(--accent)';
      case 'CONFIRMED':
        return 'var(--secondary)';
      case 'PREPARING':
        return '#0984e3';
      case 'DELIVERING':
        return 'var(--primary)';
      case 'DELIVERED':
        return 'var(--success)';
      case 'CANCELLED':
        return 'var(--error)';
      default:
        return 'var(--text-secondary)';
    }
  };

  return (
    <div style={{ padding: '1rem 0', maxWidth: '800px', margin: '0 auto' }}>
      <header style={{ marginBottom: '2rem' }}>
        <h1 style={{ fontSize: '2.5rem', color: 'var(--text-primary)', marginBottom: '0.5rem', fontFamily: 'var(--font-heading)' }}>
          Mis Pedidos
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '1.1rem' }}>
          Sigue el estado de tus compras en tiempo real.
        </p>
      </header>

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
      ) : orders.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '4rem 2rem', backgroundColor: 'var(--surface)', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-sm)' }}>
          <ShoppingBag style={{ width: '48px', height: '48px', color: 'var(--text-secondary)', marginBottom: '1rem', opacity: 0.5 }} />
          <h3 style={{ color: 'var(--text-primary)', marginBottom: '0.5rem' }}>Aún no tienes pedidos</h3>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem' }}>Explora nuestro catálogo y realiza tu primer pedido.</p>
          <a href="/catalog" className="btn btn-primary" style={{ borderRadius: 'var(--radius-full)' }}>
            Ir al Catálogo
          </a>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {orders.map((order) => {
            const isExpanded = expandedOrder === order.id;
            const orderDate = new Date(order.createdAt);

            return (
              <div 
                key={order.id} 
                className="card" 
                style={{ 
                  padding: '1.25rem',
                  borderLeft: `6px solid ${getStatusColor(order.status)}`,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '1rem',
                  overflow: 'hidden'
                }}
              >
                {/* Order Summary Row */}
                <div 
                  onClick={() => toggleExpand(order.id)}
                  style={{ 
                    display: 'flex', 
                    justifyContent: 'space-between', 
                    alignItems: 'center',
                    cursor: 'pointer',
                    flexWrap: 'wrap',
                    gap: '1rem'
                  }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                    <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                      ID: #{order.id.slice(-6).toUpperCase()}
                    </span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                      <Calendar style={{ width: '14px', height: '14px', color: 'var(--primary)' }} />
                      {orderDate.toLocaleDateString('es-AR')}
                      <Clock style={{ width: '14px', height: '14px', color: 'var(--primary)', marginLeft: '0.5rem' }} />
                      {orderDate.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Total</span>
                      <span style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--primary)' }}>
                        ${order.total.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                      </span>
                    </div>

                    <span 
                      className={`badge ${getStatusBadgeClass(order.status)}`}
                      style={{ 
                        backgroundColor: `${getStatusColor(order.status)}22`, 
                        color: getStatusColor(order.status),
                        border: `1px solid ${getStatusColor(order.status)}33`,
                        minWidth: '110px',
                        justifyContent: 'center'
                      }}
                    >
                      {getStatusLabel(order.status)}
                    </span>

                    {isExpanded ? (
                      <ChevronUp style={{ color: 'var(--text-secondary)' }} />
                    ) : (
                      <ChevronDown style={{ color: 'var(--text-secondary)' }} />
                    )}
                  </div>
                </div>

                {/* Collapsible Details */}
                <AnimatePresence>
                  {isExpanded && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      style={{ 
                        borderTop: '1px solid var(--surface-hover)', 
                        paddingTop: '1rem',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '1rem'
                      }}
                    >
                      {/* Delivery Address */}
                      {order.address && (
                        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start', fontSize: '0.9rem' }}>
                          <MapPin style={{ width: '18px', height: '18px', color: 'var(--primary)', flexShrink: 0, marginTop: '2px' }} />
                          <div>
                            <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>Dirección de envío:</span>
                            <p style={{ color: 'var(--text-secondary)', marginTop: '2px' }}>{order.address}</p>
                            {order.notes && (
                              <p style={{ fontSize: '0.8rem', color: 'var(--primary)', fontStyle: 'italic', marginTop: '4px' }}>
                                &ldquo;{order.notes}&rdquo;
                              </p>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Items List */}
                      <div>
                        <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                          Productos
                        </span>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.5rem' }}>
                          {order.orderItems.map((item: any) => (
                            <div 
                              key={item.id} 
                              style={{ 
                                display: 'flex', 
                                justifyContent: 'space-between', 
                                alignItems: 'center', 
                                fontSize: '0.95rem',
                                padding: '0.5rem 0.75rem',
                                backgroundColor: 'var(--surface-hover)',
                                borderRadius: 'var(--radius-sm)'
                              }}
                            >
                              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                                <span style={{ fontWeight: 700, color: 'var(--primary)' }}>{item.quantity}x</span>
                                <span style={{ color: 'var(--text-primary)' }}>{item.product?.name || 'Producto'}</span>
                              </div>
                              <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>
                                ${(item.unitPrice * item.quantity).toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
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
