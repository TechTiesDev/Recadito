'use client';

import { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import toast, { Toaster } from 'react-hot-toast';
import { Settings as SettingsIcon, MapPin, Phone, User as UserIcon, Save } from 'lucide-react';

const CheckoutMap = dynamic(
  () => import('@/modules/orders/components/CheckoutMap').then((mod) => mod.CheckoutMap),
  { ssr: false, loading: () => <div style={{ height: '240px', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--surface-hover)', borderRadius: 'var(--radius-md)' }}>Cargando mapa...</div> }
);

export default function SellerSettingsPage() {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState(-31.4135); // Córdoba por defecto
  const [lng, setLng] = useState(-64.1811);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [searchingAddress, setSearchingAddress] = useState(false);

  useEffect(() => {
    fetch('/api/seller/profile')
      .then((res) => {
        if (!res.ok) throw new Error('Error al cargar perfil');
        return res.json();
      })
      .then((data) => {
        setName(data.name || '');
        setPhone(data.phone || '');
        setAddress(data.address || '');
        if (data.lat && data.lng) {
          setLat(data.lat);
          setLng(data.lng);
        }
      })
      .catch((err) => {
        console.error(err);
        toast.error('Error al cargar datos del perfil');
      })
      .finally(() => setLoading(false));
  }, []);

  const geocodeAddress = async (addr: string) => {
    if (!addr.trim()) return null;
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(addr)}&limit=1`
      );
      if (!res.ok) return null;
      const results = await res.json();
      if (results && results.length > 0) {
        const first = results[0];
        return {
          lat: parseFloat(first.lat),
          lng: parseFloat(first.lon),
          displayName: first.display_name,
        };
      }
    } catch (err) {
      console.error('Error geocoding:', err);
    }
    return null;
  };

  const handleAddressKeyDown = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      setSearchingAddress(true);
      const geocoded = await geocodeAddress(address);
      setSearchingAddress(false);
      if (geocoded) {
        setLat(geocoded.lat);
        setLng(geocoded.lng);
        setAddress(geocoded.displayName);
        toast.success('Ubicación encontrada y pin reubicado');
      } else {
        toast.error('No encontramos esa dirección. Intentá con más detalles.');
      }
    }
  };

  const handleLocationChange = (newLat: number, newLng: number, newAddress: string) => {
    setLat(newLat);
    setLng(newLng);
    setAddress(newAddress);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      let currentLat = lat;
      let currentLng = lng;
      let currentAddr = address;

      // Geocodificar automáticamente al presionar Guardar
      const geocoded = await geocodeAddress(address);
      if (geocoded) {
        currentLat = geocoded.lat;
        currentLng = geocoded.lng;
        currentAddr = geocoded.displayName;
        setLat(currentLat);
        setLng(currentLng);
        setAddress(currentAddr);
      }

      const res = await fetch('/api/seller/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, phone, address: currentAddr, lat: currentLat, lng: currentLng }),
      });

      if (!res.ok) throw new Error('Error al actualizar datos');
      
      toast.success('Configuración guardada correctamente');
    } catch (err: any) {
      toast.error(err.message || 'Error al guardar configuración');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '50vh' }}>
        <div className="spinner" style={{ width: '40px', height: '40px', borderWidth: '4px' }} />
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '640px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      <Toaster position="top-center" />
      
      <header>
        <h1 style={{ fontSize: '2rem', fontFamily: 'var(--font-heading)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <SettingsIcon className="text-primary" />
          Configuración del Negocio
        </h1>
        <p style={{ color: 'var(--text-secondary)' }}>
          Configura la información básica y el punto de origen de los repartos.
        </p>
      </header>

      <form onSubmit={handleSave} className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
              <UserIcon style={{ width: '14px', height: '14px', color: 'var(--primary)' }} />
              Nombre del Negocio / Encargado *
            </label>
            <input
              type="text"
              className="input-base"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
              <Phone style={{ width: '14px', height: '14px', color: 'var(--primary)' }} />
              Teléfono de Contacto
            </label>
            <input
              type="tel"
              className="input-base"
              placeholder="Ej. +54 9 351 1234-5678"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
              <MapPin style={{ width: '14px', height: '14px', color: 'var(--primary)' }} />
              Dirección de Origen / Local *
            </label>
            <input
              type="text"
              className="input-base"
              placeholder="Ej. Av. Colón 150, Córdoba (Presioná Enter para ver en el mapa)"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              onKeyDown={handleAddressKeyDown}
              required
            />
          </div>

          {/* Selector de Mapa */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              Ubicación exacta en el mapa (el punto de salida para optimizar los repartos):
            </span>
            <CheckoutMap lat={lat} lng={lng} onChange={handleLocationChange} />
          </div>

        </div>

        <button
          type="submit"
          className="btn btn-primary"
          style={{ width: '100%', gap: '0.5rem', marginTop: '0.5rem' }}
          disabled={submitting}
        >
          <Save style={{ width: '18px', height: '18px' }} />
          {submitting ? 'Guardando...' : 'Guardar Configuración'}
        </button>
      </form>
    </div>
  );
}
