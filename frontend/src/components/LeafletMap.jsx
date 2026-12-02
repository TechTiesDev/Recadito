import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

function createPinIcon(color, labelText = '') {
  return L.divIcon({
    className: 'recadito-map-pin',
    html: `<div style="
      background:${color};
      color:#fff;
      width:28px;
      height:28px;
      border-radius:50% 50% 50% 0;
      transform:rotate(-45deg);
      border:2px solid #fff;
      box-shadow:0 2px 6px rgba(0,0,0,0.35);
      display:flex;
      align-items:center;
      justify-content:center;
      font-size:11px;
      font-weight:700;
    "><span style="transform:rotate(45deg);">${labelText}</span></div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 28],
    popupAnchor: [0, -28],
  });
}

/**
 * Mapa integrado Leaflet + OpenStreetMap embebido en la aplicación (sin redirecciones externas).
 */
export function LeafletMap({
  center = [-31.0145, -62.6639],
  zoom = 14,
  height = '380px',
  storePoint = null,
  markers = [],
  routePolyline = [],
  onSelectLocation = null,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current).setView(center, zoom);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    if (onSelectLocation) {
      map.on('click', (e) => {
        onSelectLocation(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
      });
    }

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const boundsPoints = [];

    if (storePoint && storePoint.lat && storePoint.lng) {
      const latLng = [Number(storePoint.lat), Number(storePoint.lng)];
      boundsPoints.push(latLng);
      L.marker(latLng, { icon: createPinIcon('#FF6B35', '🏪') })
        .bindPopup(
          `<strong>${storePoint.nombre || 'Local / Comercio'}</strong><br/>${storePoint.direccion || 'Inicio de Ruta'}`
        )
        .addTo(group);
    }

    markers.forEach((m, idx) => {
      if (!m.lat || !m.lng) return;
      const latLng = [Number(m.lat), Number(m.lng)];
      boundsPoints.push(latLng);
      L.marker(latLng, { icon: createPinIcon('#2EC4B6', String(idx + 1)) })
        .bindPopup(m.popupHtml || `<strong>${m.label || 'Punto'}</strong>`)
        .addTo(group);
    });

    if (routePolyline.length >= 2) {
      L.polyline(routePolyline, {
        color: '#FF6B35',
        weight: 5,
        opacity: 0.85,
      }).addTo(group);
    }

    if (boundsPoints.length > 1) {
      map.fitBounds(boundsPoints, { padding: [36, 36], maxZoom: 16 });
    } else if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], zoom);
    } else if (center) {
      map.setView(center, zoom);
    }
  }, [storePoint, markers, routePolyline, center, zoom]);

  return (
    <div
      ref={containerRef}
      style={{
        height,
        width: '100%',
        borderRadius: 'var(--radius-md)',
        overflow: 'hidden',
        border: '1px solid var(--color-border)',
        zIndex: 1,
      }}
    />
  );
}
