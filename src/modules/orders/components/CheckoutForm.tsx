'use client';

import { useState, useEffect } from 'react';
import { useCart } from '../lib/cartStore';
import { ArrowLeft, Send, MapPin, Phone, User as UserIcon, FileText, CreditCard, Navigation, Upload } from 'lucide-react';
import dynamic from 'next/dynamic';
import toast from 'react-hot-toast';
import { useRouter } from 'next/navigation';
import { initMercadoPago, Wallet } from '@mercadopago/sdk-react';

// Init MP SDK en el cliente
initMercadoPago(process.env.NEXT_PUBLIC_MP_PUBLIC_KEY ?? '', { locale: 'es-AR' });

const CheckoutMap = dynamic(
  () => import('./CheckoutMap').then((mod) => mod.CheckoutMap),
  { ssr: false, loading: () => <div style={{ height: '240px', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--surface-hover)', borderRadius: 'var(--radius-md)' }}>Cargando mapa...</div> }
);

interface CheckoutFormProps {
  onBack: () => void;
}

export function CheckoutForm({ onBack }: CheckoutFormProps) {
  const { items, clearCart, setIsOpen } = useCart();
  const router = useRouter();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);
  const [lat, setLat] = useState(-31.4135); // Córdoba, Argentina
  const [lng, setLng] = useState(-64.1811);
  const [submitting, setSubmitting] = useState(false);

  const [mpPreferenceId, setMpPreferenceId] = useState<string | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [orderCreated, setOrderCreated] = useState(false);
  const [searchingAddress, setSearchingAddress] = useState(false);
  const [gettingGPS, setGettingGPS] = useState(false);

  // Auto-fill client details from account profile
  useEffect(() => {
    async function loadUserProfile() {
      try {
        const res = await fetch('/api/auth/me');
        if (res.ok) {
          const userData = await res.json();
          if (userData.name) setName(userData.name);
          if (userData.phone) setPhone(userData.phone);
          if (userData.address) setAddress(userData.address);
          if (userData.lat) setLat(userData.lat);
          if (userData.lng) setLng(userData.lng);
        }
      } catch (err) {
        console.error('Error prefilling profile details:', err);
      }
    }
    loadUserProfile();
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        toast.error('La imagen no debe superar los 5MB');
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        setReceiptUrl(reader.result as string);
        toast.success('Comprobante adjuntado');
      };
      reader.readAsDataURL(file);
    }
  };

  const handleLocationChange = (newLat: number, newLng: number, newAddress: string) => {
    setLat(newLat);
    setLng(newLng);
    setAddress(newAddress);
  };

  const handleUseGPS = () => {
    if (!('geolocation' in navigator)) {
      toast.error('Tu navegador o dispositivo no soporta geolocalización GPS');
      return;
    }

    setGettingGPS(true);
    toast.loading('Obteniendo tu ubicación por GPS...', { id: 'gps-toast' });

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const userLat = position.coords.latitude;
        const userLng = position.coords.longitude;
        setLat(userLat);
        setLng(userLng);

        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${userLat}&lon=${userLng}&zoom=18&addressdetails=1`
          );
          if (res.ok) {
            const data = await res.json();
            if (data && data.display_name) {
              setAddress(data.display_name);
            }
          }
        } catch (e) {
          setAddress(`${userLat.toFixed(6)}, ${userLng.toFixed(6)}`);
        } finally {
          setGettingGPS(false);
          toast.success('¡Ubicación GPS obtenida con éxito!', { id: 'gps-toast' });
        }
      },
      (error) => {
        setGettingGPS(false);
        console.error('GPS error:', error);
        toast.error('No se pudo obtener la ubicación GPS. Por favor activa el GPS y otorga permisos.', { id: 'gps-toast' });
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  const handleSearchAddress = async () => {
    if (!address.trim()) {
      toast.error('Escribí una dirección para buscar en el mapa');
      return;
    }
    setSearchingAddress(true);
    try {
      const searchQuery = address.toLowerCase().includes('argentina') ? address : `${address}, Córdoba, Argentina`;
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchQuery)}&limit=1`
      );
      if (!res.ok) throw new Error();
      const results = await res.json();
      if (results && results.length > 0) {
        const first = results[0];
        const newLat = parseFloat(first.lat);
        const newLng = parseFloat(first.lon);
        setLat(newLat);
        setLng(newLng);
        setAddress(first.display_name);
        toast.success('Ubicación encontrada en el mapa');
      } else {
        toast.error('No encontramos esa dirección. Intentá con más detalles (ej. calle, altura, ciudad).');
      }
    } catch (err) {
      toast.error('Error al buscar la dirección en el mapa');
    } finally {
      setSearchingAddress(false);
    }
  };

  const total = items.reduce((sum, i) => sum + i.product.price * i.quantity, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !phone || !address) {
      toast.error('Completá los campos obligatorios');
      return;
    }

    setSubmitting(true);
    try {
      // 1. Crear el pedido
      const orderRes = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: items.map((item) => ({
            productId: item.product.id,
            quantity: item.quantity,
          })),
          name,
          phone,
          address,
          lat,
          lng,
          notes: notes || undefined,
          receiptUrl: receiptUrl || undefined,
        }),
      });

      if (!orderRes.ok) {
        const errData = await orderRes.json();
        throw new Error(errData.error || 'Error al crear el pedido');
      }

      const { id: newOrderId } = await orderRes.json();
      setOrderId(newOrderId);

      // 2. Crear preferencia de pago en MercadoPago
      const payRes = await fetch('/api/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: newOrderId,
          items: items.map((item) => ({
            title: item.product.name,
            quantity: item.quantity,
            unit_price: item.product.price,
          })),
        }),
      });

      if (!payRes.ok) {
        toast.success('¡Pedido creado! Podés pagar más tarde.', { icon: '📦' });
        clearCart();
        setIsOpen(false);
        router.push(`/orders/${newOrderId}`);
        return;
      }

      const { preferenceId } = await payRes.json();
      setMpPreferenceId(preferenceId);
      setOrderCreated(true);
      toast.success('¡Pedido creado! Elegí cómo pagar.', { icon: '🎉', duration: 3000 });
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Ocurrió un error al procesar tu pedido');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Estado post-creación: mostrar Wallet MP
  if (orderCreated && orderId) {
    return (
      <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '3rem', marginBottom: '0.5rem' }}>🎉</div>
          <h3 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.4rem', color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
            ¡Pedido confirmado!
          </h3>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            Tu pedido fue registrado. Ahora podés abonar con MercadoPago.
          </p>
        </div>

        <div style={{ background: 'var(--surface-hover)', borderRadius: 'var(--radius-md)', padding: '1rem', textAlign: 'center' }}>
          <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Total a pagar</span>
          <p style={{ fontSize: '2rem', fontWeight: 700, color: 'var(--primary)', marginTop: '0.25rem' }}>
            ${total.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
          </p>
        </div>

        {mpPreferenceId && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <CreditCard style={{ width: '18px', height: '18px', color: 'var(--primary)' }} />
              <span style={{ fontWeight: 600, fontSize: '0.95rem' }}>Pagar con MercadoPago</span>
            </div>
            <Wallet
              initialization={{ preferenceId: mpPreferenceId, redirectMode: 'self' } as any}
              customization={{ texts: { valueProp: 'smart_option' } } as any}
              onSubmit={async () => {
                clearCart();
                setIsOpen(false);
              }}
            />
          </div>
        )}

        <button
          onClick={() => {
            clearCart();
            setIsOpen(false);
            router.push(`/orders/${orderId}`);
          }}
          style={{
            background: 'none',
            border: 'none',
            color: 'var(--text-secondary)',
            fontSize: '0.85rem',
            cursor: 'pointer',
            textDecoration: 'underline',
            padding: '0.5rem',
            minHeight: 'auto',
          }}
        >
          Pagar más tarde (contra entrega)
        </button>
      </div>
    );
  }

  // ── Formulario de checkout
  return (
    <form onSubmit={handleSubmit} style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <button
        type="button"
        onClick={onBack}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.5rem',
          background: 'none',
          border: 'none',
          color: 'var(--primary)',
          fontWeight: 600,
          cursor: 'pointer',
          alignSelf: 'flex-start',
          minHeight: 'auto',
        }}
      >
        <ArrowLeft style={{ width: '16px', height: '16px' }} />
        Volver al carrito
      </button>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
          <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
            <UserIcon style={{ width: '14px', height: '14px', color: 'var(--primary)' }} />
            Nombre y Apellido *
          </label>
          <input type="text" className="input-base" placeholder="Ej. Juan Pérez" value={name} onChange={(e) => setName(e.target.value)} required />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
          <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
            <Phone style={{ width: '14px', height: '14px', color: 'var(--primary)' }} />
            Teléfono de Contacto *
          </label>
          <input type="tel" className="input-base" placeholder="Ej. +54 9 351 1234-5678" value={phone} onChange={(e) => setPhone(e.target.value)} required />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
          <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
            <MapPin style={{ width: '14px', height: '14px', color: 'var(--primary)' }} />
            Dirección de Entrega *
          </label>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <input
              type="text"
              className="input-base"
              placeholder="Ej: Av. Colón 100, Córdoba"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              style={{ flex: 1, minWidth: '200px' }}
              required
            />
            <button
              type="button"
              onClick={handleSearchAddress}
              className="btn btn-outline"
              disabled={searchingAddress}
              style={{ padding: '0 1rem', height: 'var(--btn-height-md)', minHeight: 'var(--touch-target-min)' }}
            >
              {searchingAddress ? 'Buscando...' : 'Buscar'}
            </button>
            <button
              type="button"
              onClick={handleUseGPS}
              className="btn btn-outline"
              disabled={gettingGPS}
              style={{ 
                padding: '0 1rem', 
                height: 'var(--btn-height-md)', 
                minHeight: 'var(--touch-target-min)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                borderColor: 'var(--primary)',
                color: 'var(--primary)'
              }}
              title="Obtener mi ubicación actual mediante GPS"
            >
              <Navigation style={{ width: '14px', height: '14px' }} />
              {gettingGPS ? 'Obteniendo GPS...' : 'Usar GPS 📍'}
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
            Ubicación precisa en el mapa (mové el marcador para ajustar):
          </span>
          <CheckoutMap lat={lat} lng={lng} onChange={handleLocationChange} />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
          <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
            <FileText style={{ width: '14px', height: '14px', color: 'var(--primary)' }} />
            Notas / Aclaraciones
          </label>
          <textarea className="input-base" placeholder="Ej. Timbre B, puerta verde, dejar en recepción..." value={notes} onChange={(e) => setNotes(e.target.value)} style={{ minHeight: '80px', resize: 'vertical' }} />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', borderTop: '1px dashed var(--surface-hover)', paddingTop: '0.75rem' }}>
          <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
            <Upload style={{ width: '14px', height: '14px', color: 'var(--primary)' }} />
            Comprobante de Pago (Transferencia / Captura)
          </label>
          <input 
            type="file" 
            accept="image/*" 
            onChange={handleFileChange} 
            className="input-base" 
            style={{ padding: '0.4rem', cursor: 'pointer' }} 
          />
          {receiptUrl && (
            <div style={{ marginTop: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <img src={receiptUrl} alt="Comprobante" style={{ maxHeight: '100px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--primary)' }} />
              <span style={{ fontSize: '0.8rem', color: 'var(--success)' }}>✓ Comprobante listo para enviar</span>
            </div>
          )}
        </div>
      </div>

      <div style={{ background: 'var(--surface-hover)', borderRadius: 'var(--radius-md)', padding: '0.75rem 1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Total del pedido</span>
        <strong style={{ fontSize: '1.2rem', color: 'var(--primary)' }}>
          ${total.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
        </strong>
      </div>

      <button
        type="submit"
        className="btn btn-primary"
        style={{ width: '100%', gap: '0.5rem', marginTop: '0.5rem' }}
        disabled={submitting}
      >
        {submitting ? 'Procesando...' : 'Confirmar Pedido →'}
        {!submitting && <Send style={{ width: '16px', height: '16px' }} />}
      </button>
    </form>
  );
}
