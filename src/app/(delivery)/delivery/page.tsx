'use client';

import { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { Truck, MapPin, Phone, CheckCircle, Navigation, Package, RefreshCw, ShoppingBag, Clock, MessageSquare } from 'lucide-react';
import toast from 'react-hot-toast';

// Dynamically import RouteOptimizer to prevent Leaflet SSR window errors
const RouteOptimizer = dynamic(
  () => import('@/modules/orders/components/RouteOptimizer').then((mod) => mod.RouteOptimizer),
  { ssr: false }
);

interface DeliveryOrder {
  id: string;
  status: string;
  total: number;
  lat?: number | null;
  lng?: number | null;
  address?: string | null;
  notes?: string | null;
  createdAt: string;
  client: {
    id: string;
    name: string | null;
    email: string;
    phone: string | null;
  };
  orderItems: {
    id: string;
    quantity: number;
    price: number;
    product: {
      id: string;
      name: string;
      price: number;
    };
  }[];
}

export default function DeliveryDriverPage() {
  const [orders, setOrders] = useState<DeliveryOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'orders' | 'route'>('orders');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const fetchDeliveryOrders = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/delivery/orders');
      if (!res.ok) throw new Error('Error al obtener pedidos de entrega');
      const data = await res.json();
      setOrders(data);
    } catch (err: any) {
      toast.error(err.message || 'Error al conectar con el servidor');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDeliveryOrders();
  }, []);

  const handleUpdateStatus = async (orderId: string, newStatus: 'DELIVERING' | 'DELIVERED') => {
    setUpdatingId(orderId);
    try {
      const res = await fetch('/api/delivery/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, status: newStatus }),
      });

      if (!res.ok) throw new Error('Error al actualizar el estado del pedido');

      const label = newStatus === 'DELIVERING' ? 'Marcado en camino 🛵' : '¡Pedido entregado con éxito! 🎉';
      toast.success(label);
      fetchDeliveryOrders();
    } catch (err: any) {
      toast.error(err.message || 'No se pudo actualizar el estado');
    } finally {
      setUpdatingId(null);
    }
  };

  const formatPhone = (phone?: string | null) => {
    if (!phone) return null;
    const cleaned = phone.replace(/\D/g, '');
    if (cleaned.startsWith('549') || cleaned.startsWith('54')) return cleaned;
    return `549${cleaned}`;
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'CONFIRMED':
        return <span className="badge badge-order-confirmed">Confirmado</span>;
      case 'PREPARING':
        return <span className="badge badge-order-preparing">En Preparación</span>;
      case 'DELIVERING':
        return <span className="badge badge-order-delivering">En Camino 🛵</span>;
      default:
        return <span className="badge badge-neutral">{status}</span>;
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Header Info Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 700, fontFamily: 'var(--font-heading)', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Truck className="text-primary" />
            Panel de Despacho y Reparto
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '0.25rem' }}>
            Visualiza los pedidos a entregar, comunícate con los clientes y genera la ruta óptima.
          </p>
        </div>

        <button 
          onClick={fetchDeliveryOrders} 
          className="btn btn-outline btn-sm"
          disabled={loading}
        >
          <RefreshCw className={loading ? 'animate-spin' : ''} style={{ width: '16px', height: '16px' }} />
          Actualizar Pedidos
        </button>
      </div>

      {/* Navigation Tabs */}
      <div style={{
        display: 'flex',
        backgroundColor: 'var(--surface-hover)',
        padding: '4px',
        borderRadius: 'var(--radius-md)',
        maxWidth: '400px'
      }}>
        <button
          type="button"
          onClick={() => setActiveTab('orders')}
          style={{
            flex: 1,
            padding: '0.6rem 1rem',
            fontSize: '0.9rem',
            fontWeight: 600,
            border: 'none',
            borderRadius: 'calc(var(--radius-md) - 2px)',
            backgroundColor: activeTab === 'orders' ? 'var(--surface)' : 'transparent',
            color: activeTab === 'orders' ? 'var(--primary)' : 'var(--text-secondary)',
            boxShadow: activeTab === 'orders' ? 'var(--shadow-sm)' : 'none',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.5rem',
            transition: 'all 0.2s ease-in-out'
          }}
        >
          <ShoppingBag style={{ width: '18px', height: '18px' }} />
          Pedidos ({orders.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('route')}
          style={{
            flex: 1,
            padding: '0.6rem 1rem',
            fontSize: '0.9rem',
            fontWeight: 600,
            border: 'none',
            borderRadius: 'calc(var(--radius-md) - 2px)',
            backgroundColor: activeTab === 'route' ? 'var(--surface)' : 'transparent',
            color: activeTab === 'route' ? 'var(--primary)' : 'var(--text-secondary)',
            boxShadow: activeTab === 'route' ? 'var(--shadow-sm)' : 'none',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.5rem',
            transition: 'all 0.2s ease-in-out'
          }}
        >
          <Navigation style={{ width: '18px', height: '18px' }} />
          Ruta Óptima
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'route' ? (
        <div className="card" style={{ width: '100%', minHeight: '500px' }}>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 600, marginBottom: '1rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Navigation className="text-primary" />
            Trazado de Ruta Óptima de Reparto
          </h2>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
            Presiona el botón "Optimizar Ruta" dentro del mapa para calcular la secuencia más rápida desde tu ubicación o la tienda hacia cada punto de entrega.
          </p>
          <RouteOptimizer orders={orders} />
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {loading ? (
            <div className="card" style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
              Cargando pedidos pendientes...
            </div>
          ) : orders.length === 0 ? (
            <div className="card" style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem' }}>
              <CheckCircle className="text-success" style={{ width: '64px', height: '64px', opacity: 0.5 }} />
              <h3 style={{ fontSize: '1.25rem', fontWeight: 600, color: 'var(--text-primary)' }}>¡Todo al día!</h3>
              <p>No hay pedidos pendientes de entrega en este momento.</p>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '1.25rem' }}>
              {orders.map((order) => {
                const phoneNum = formatPhone(order.client.phone);
                const isDelivering = order.status === 'DELIVERING';

                return (
                  <div key={order.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem', border: isDelivering ? '2px solid var(--primary)' : '1px solid var(--surface-hover)' }}>
                    {/* Card Header */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <div>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                          PEDIDO #{order.id.slice(-6).toUpperCase()}
                        </span>
                        <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}>
                          {order.client.name || order.client.email.split('@')[0]}
                        </h3>
                      </div>
                      {getStatusBadge(order.status)}
                    </div>

                    {/* Address & Contact */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', backgroundColor: 'var(--surface-hover)', padding: '0.85rem', borderRadius: 'var(--radius-sm)', fontSize: '0.85rem' }}>
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.4rem', color: 'var(--text-primary)' }}>
                        <MapPin className="text-primary" style={{ width: '16px', height: '16px', marginTop: '2px', flexShrink: 0 }} />
                        <span style={{ fontWeight: 600 }}>{order.address || 'Sin dirección especificada'}</span>
                      </div>

                      {order.client.phone && (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '0.25rem' }}>
                          <span style={{ color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                            <Phone style={{ width: '14px', height: '14px' }} />
                            {order.client.phone}
                          </span>
                          {phoneNum && (
                            <a
                              href={`https://wa.me/${phoneNum}?text=${encodeURIComponent(`Hola ${order.client.name || ''}, te hablo de Recadito. Voy en camino con tu pedido #${order.id.slice(-6).toUpperCase()}.`)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn btn-outline btn-sm"
                              style={{ height: '28px', padding: '0 0.5rem', fontSize: '0.75rem', borderColor: '#25D366', color: '#25D366' }}
                            >
                              <MessageSquare style={{ width: '12px', height: '12px' }} />
                              WhatsApp
                            </a>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Products List */}
                    <div style={{ fontSize: '0.85rem' }}>
                      <div style={{ fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                        <Package style={{ width: '14px', height: '14px' }} />
                        Productos ({order.orderItems.reduce((acc, i) => acc + i.quantity, 0)}):
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                        {order.orderItems.map((item) => (
                          <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-primary)' }}>
                            <span>{item.quantity}x {item.product.name}</span>
                            <span style={{ fontWeight: 500 }}>${(item.price * item.quantity).toLocaleString()}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Total & Action Buttons */}
                    <div style={{ marginTop: 'auto', paddingTop: '0.75rem', borderTop: '1px solid var(--surface-hover)', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Total a cobrar:</span>
                        <span style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--primary)' }}>
                          ${order.total.toLocaleString()}
                        </span>
                      </div>

                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        {order.status !== 'DELIVERING' && (
                          <button
                            onClick={() => handleUpdateStatus(order.id, 'DELIVERING')}
                            className="btn btn-primary btn-sm"
                            style={{ flex: 1 }}
                            disabled={updatingId === order.id}
                          >
                            🛵 Marcar en Camino
                          </button>
                        )}

                        <button
                          onClick={() => handleUpdateStatus(order.id, 'DELIVERED')}
                          className="btn btn-secondary btn-sm"
                          style={{ flex: 1 }}
                          disabled={updatingId === order.id}
                        >
                          <CheckCircle style={{ width: '14px', height: '14px' }} />
                          Entregado
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
