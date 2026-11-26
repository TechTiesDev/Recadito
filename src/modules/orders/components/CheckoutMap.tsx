'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { MapContainer, TileLayer, Marker, useMap } from 'react-leaflet';
import L from 'leaflet';

// Fix default marker icon issues in Leaflet with Next.js
if (typeof window !== 'undefined') {
  delete (L.Icon.Default.prototype as any)._getIconUrl;
  L.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
    iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
    shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  });
}

interface CheckoutMapProps {
  lat: number;
  lng: number;
  onChange: (lat: number, lng: number, address: string) => void;
}

// Component to dynamically pan the map when props change
function MapController({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, map.getZoom());
  }, [center, map]);
  return null;
}

export function CheckoutMap({ lat, lng, onChange }: CheckoutMapProps) {
  const markerRef = useRef<L.Marker>(null);

  const eventHandlers = useMemo(
    () => ({
      async dragend() {
        const marker = markerRef.current;
        if (marker != null) {
          const newPos = marker.getLatLng();
          
          // Reverse geocoding with Nominatim API
          try {
            const res = await fetch(
              `https://nominatim.openstreetmap.org/reverse?format=json&lat=${newPos.lat}&lon=${newPos.lng}&zoom=18&addressdetails=1`,
              {
                headers: {
                  'User-Agent': 'RecaditoApp/1.0',
                },
              }
            );
            if (!res.ok) throw new Error('Geocoding error');
            const data = await res.json();
            const addressText = data.display_name || `${newPos.lat.toFixed(6)}, ${newPos.lng.toFixed(6)}`;
            onChange(newPos.lat, newPos.lng, addressText);
          } catch (err) {
            console.error('Error reverse geocoding:', err);
            onChange(newPos.lat, newPos.lng, `${newPos.lat.toFixed(6)}, ${newPos.lng.toFixed(6)}`);
          }
        }
      },
    }),
    [onChange]
  );

  return (
    <div style={{ height: '240px', width: '100%', borderRadius: 'var(--radius-md)', overflow: 'hidden', border: '1px solid var(--text-secondary)' }}>
      <MapContainer 
        center={[lat, lng]} 
        zoom={14} 
        scrollWheelZoom={true}
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Marker
          draggable={true}
          eventHandlers={eventHandlers}
          position={[lat, lng]}
          ref={markerRef}
        />
        <MapController center={[lat, lng]} />
      </MapContainer>
    </div>
  );
}
