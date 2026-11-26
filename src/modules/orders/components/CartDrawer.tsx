'use client';

import { useState } from 'react';
import { useCart } from '../lib/cartStore';
import { X, Trash2, Plus, Minus, ShoppingBag, MapPin } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import dynamic from 'next/dynamic';

// Dynamically import CheckoutForm and CheckoutMap to prevent Leaflet SSR issues
const CheckoutForm = dynamic(() => import('./CheckoutForm').then((mod) => mod.CheckoutForm), { ssr: false });

export function CartDrawer() {
  const { items, isOpen, setIsOpen, updateQuantity, removeItem, getTotal } = useCart();
  const [showCheckout, setShowCheckout] = useState(false);

  if (!isOpen) return null;

  const total = getTotal();

  return (
    <AnimatePresence>
      <div 
        style={{ 
          position: 'fixed', 
          top: 0, 
          left: 0, 
          width: '100%', 
          height: '100%', 
          backgroundColor: 'rgba(0, 0, 0, 0.4)', 
          backdropFilter: 'blur(4px)', 
          zIndex: 1000,
          display: 'flex',
          justifyContent: 'flex-end'
        }}
        onClick={() => {
          setIsOpen(false);
          setShowCheckout(false);
        }}
      >
        <motion.div
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', damping: 25, stiffness: 200 }}
          style={{
            width: '100%',
            maxWidth: showCheckout ? '720px' : '440px',
            height: '100%',
            backgroundColor: 'var(--surface)',
            boxShadow: '-8px 0 24px rgba(0,0,0,0.15)',
            display: 'flex',
            flexDirection: 'column',
            position: 'relative'
          }}
          onClick={(e) => e.stopPropagation()} // Prevent closing when clicking inside
        >
          {/* Header */}
          <div style={{ 
            padding: '1.5rem', 
            borderBottom: '1px solid var(--surface-hover)', 
            display: 'flex', 
            justifyContent: 'space-between', 
            alignItems: 'center' 
          }}>
            <h2 style={{ fontSize: '1.5rem', fontFamily: 'var(--font-heading)', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <ShoppingBag className="text-primary" />
              {showCheckout ? 'Datos de Entrega' : 'Tu Carrito'}
            </h2>
            <button 
              onClick={() => {
                setIsOpen(false);
                setShowCheckout(false);
              }}
              style={{ background: 'none', border: 'none', color: 'var(--text-secondary)' }}
            >
              <X style={{ width: '24px', height: '24px' }} />
            </button>
          </div>

          {/* Body */}
          <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
            {showCheckout ? (
              <CheckoutForm onBack={() => setShowCheckout(false)} />
            ) : items.length === 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1, padding: '2rem', gap: '1rem', color: 'var(--text-secondary)' }}>
                <ShoppingBag style={{ width: '64px', height: '64px', opacity: 0.3 }} />
                <p style={{ fontWeight: 500 }}>Tu carrito está vacío</p>
                <button 
                  onClick={() => setIsOpen(false)} 
                  className="btn btn-primary"
                  style={{ borderRadius: 'var(--radius-full)' }}
                >
                  Ver Catálogo
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', padding: '1.5rem' }}>
                {items.map((item) => (
                  <div 
                    key={item.product.id} 
                    style={{ 
                      display: 'flex', 
                      gap: '1rem', 
                      padding: '1rem', 
                      backgroundColor: 'var(--surface-hover)', 
                      borderRadius: 'var(--radius-md)', 
                      alignItems: 'center'
                    }}
                  >
                    {/* Thumbnail */}
                    <div style={{ 
                      width: '60px', 
                      height: '60px', 
                      borderRadius: 'var(--radius-sm)', 
                      background: 'linear-gradient(135deg, var(--primary-light) 0%, var(--secondary-light) 100%)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden',
                      flexShrink: 0
                    }}>
                      {item.product.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={item.product.imageUrl} alt={item.product.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : (
                        <ShoppingBag style={{ color: 'white', width: '20px', height: '20px' }} />
                      )}
                    </div>

                    {/* Details */}
                    <div style={{ flex: 1 }}>
                      <h4 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)' }}>{item.product.name}</h4>
                      <p style={{ color: 'var(--primary)', fontWeight: 600, fontSize: '0.9rem', marginTop: '2px' }}>
                        ${(item.product.price * item.quantity).toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                      </p>
                    </div>

                    {/* Quantity Controls */}
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.5rem' }}>
                      <button 
                        onClick={() => removeItem(item.product.id)}
                        style={{ background: 'none', border: 'none', color: 'var(--error)', cursor: 'pointer' }}
                      >
                        <Trash2 style={{ width: '16px', height: '16px' }} />
                      </button>

                      <div style={{ 
                        display: 'flex', 
                        alignItems: 'center', 
                        gap: '0.5rem', 
                        backgroundColor: 'var(--surface)', 
                        padding: '0.25rem 0.5rem', 
                        borderRadius: 'var(--radius-sm)', 
                        border: '1px solid var(--text-secondary)',
                        fontSize: '0.85rem'
                      }}>
                        <button 
                          onClick={() => updateQuantity(item.product.id, item.quantity - 1)}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                        >
                          <Minus style={{ width: '14px', height: '14px', color: 'var(--text-secondary)' }} />
                        </button>
                        <span style={{ minWidth: '20px', textAlign: 'center', fontWeight: 600 }}>{item.quantity}</span>
                        <button 
                          onClick={() => updateQuantity(item.product.id, item.quantity + 1)}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                        >
                          <Plus style={{ width: '14px', height: '14px', color: 'var(--text-secondary)' }} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Footer */}
          {items.length > 0 && !showCheckout && (
            <div style={{ 
              padding: '1.5rem', 
              borderTop: '1px solid var(--surface-hover)', 
              backgroundColor: 'var(--surface)', 
              display: 'flex', 
              flexDirection: 'column', 
              gap: '1rem' 
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>Total</span>
                <span style={{ fontSize: '1.6rem', fontWeight: 700, color: 'var(--primary)' }}>
                  ${total.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <button 
                onClick={() => setShowCheckout(true)}
                className="btn btn-primary"
                style={{ width: '100%', borderRadius: 'var(--radius-md)', gap: '0.5rem' }}
              >
                <MapPin style={{ width: '18px', height: '18px' }} />
                Continuar con el Envío
              </button>
            </div>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
