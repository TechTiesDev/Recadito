import { useState, useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';

// Dynamic helper to pan the map
function MapController({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, map.getZoom());
  }, [center, map]);
  return null;
}

// Client-side dynamic loading of leaflet-routing-machine
function RoutingMachine({ waypoints }: { waypoints: [number, number][] }) {
  const map = useMap();

  useEffect(() => {
    if (!map || waypoints.length < 2) return;

    let routingControl: any = null;

    // Dynamically import to ensure window objects are loaded
    import('leaflet-routing-machine').then(() => {
      const leafletWaypoints = waypoints.map(wp => L.latLng(wp[0], wp[1]));

      routingControl = (L as any).Routing.control({
        waypoints: leafletWaypoints,
        routeWhileDragging: false,
        show: false, // hide instructions panel
        addWaypoints: false,
        createMarker: () => null,
        fitSelectedRoutes: true,
        lineOptions: {
          styles: [{ color: '#FF6B35', weight: 6, opacity: 0.8 }]
        }
      }).addTo(map);
    }).catch(err => console.error('Error loading leaflet-routing-machine:', err));

    return () => {
      if (routingControl && map) {
        try {
          map.removeControl(routingControl);
        } catch (e) {
          // Ignore control removal errors on hot-reloading
        }
      }
    };
  }, [map, waypoints]);

  return null;
}

interface OrderPoint {
  id: string;
  lat: number;
  lng: number;
  address: string;
  clientName: string;
}

interface RouteOptimizerProps {
  orders: any[];
}

export function RouteOptimizer({ orders }: RouteOptimizerProps) {
  // Filter orders that have valid lat/lng and are not delivered/cancelled
  const activeOrders: OrderPoint[] = orders
    .filter(o => o.lat && o.lng && o.status !== 'DELIVERED' && o.status !== 'CANCELLED')
    .map(o => ({
      id: o.id,
      lat: Number(o.lat),
      lng: Number(o.lng),
      address: o.address || 'Sin dirección',
      clientName: o.client?.name || o.client?.email || 'Cliente',
    }));

  // Default store starting point (Balnearia, Córdoba: -31.0145, -62.6639)
  const defaultStart: [number, number] = [-31.0145, -62.6639];

  const [startPoint, setStartPoint] = useState<[number, number]>(defaultStart);
  const [storeAddress, setStoreAddress] = useState<string>('Local / Comercio');
  const [optimizedWaypoints, setOptimizedWaypoints] = useState<[number, number][]>([]);
  const [isOptimizing, setIsOptimizing] = useState(false);

  useEffect(() => {
    fetch('/api/seller/profile')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data.lat && data.lng) {
          setStartPoint([Number(data.lat), Number(data.lng)]);
          if (data.address) setStoreAddress(data.address);
        }
      })
      .catch((err) => console.error('Error fetching store starting point:', err));
  }, []);

  const handleOptimize = () => {
    if (activeOrders.length === 0) return;
    setIsOptimizing(true);

    // Run Nearest Neighbor TSP Solver starting from startPoint
    let current: [number, number] = [...startPoint];
    const unvisited = [...activeOrders];
    const route: [number, number][] = [current];

    while (unvisited.length > 0) {
      let nearestIndex = 0;
      let minDistance = Infinity;

      for (let i = 0; i < unvisited.length; i++) {
        // Calculate squared Euclidean distance (fast approximation for sorting)
        const dist = Math.pow(unvisited[i].lat - current[0], 2) + Math.pow(unvisited[i].lng - current[1], 2);
        if (dist < minDistance) {
          minDistance = dist;
          nearestIndex = i;
        }
      }

      const nextPoint = unvisited.splice(nearestIndex, 1)[0];
      route.push([nextPoint.lat, nextPoint.lng]);
      current = [nextPoint.lat, nextPoint.lng];
    }

    setOptimizedWaypoints(route);
    setIsOptimizing(false);
  };

  const handleClearRoute = () => {
    setOptimizedWaypoints([]);
  };

  // Custom marker icon for Starting Point (Store)
  const storeIcon = typeof window !== 'undefined' ? new L.Icon({
    iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-red.png',
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/0.7.7/images/marker-shadow.png',
    iconSize: [25, 41],
    iconAnchor: [12, 41],
    popupAnchor: [1, -34],
    shadowSize: [41, 41]
  }) : undefined;

  // Custom marker icon for Orders
  const orderIcon = typeof window !== 'undefined' ? new L.Icon({
    iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-blue.png',
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/0.7.7/images/marker-shadow.png',
    iconSize: [25, 41],
    iconAnchor: [12, 41],
    popupAnchor: [1, -34],
    shadowSize: [41, 41]
  }) : undefined;

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', padding: '1.5rem' }}>
      <style>{`
        .leaflet-routing-container {
          display: none !important;
        }
      `}</style>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h3 style={{ fontSize: '1.25rem', color: 'var(--text-primary)', fontFamily: 'var(--font-heading)' }}>
            Mapa de Reparto y Rutas
          </h3>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            Visualiza los pedidos pendientes ({activeOrders.length}) y genera la ruta óptima.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem' }}>
          {optimizedWaypoints.length > 0 ? (
            <button onClick={handleClearRoute} className="btn btn-outline" style={{ fontSize: '0.85rem', padding: '0.5rem 1rem' }}>
              Limpiar Ruta
            </button>
          ) : (
            <button 
              onClick={handleOptimize} 
              className="btn btn-primary" 
              style={{ fontSize: '0.85rem', padding: '0.5rem 1rem' }}
              disabled={activeOrders.length === 0 || isOptimizing}
            >
              {isOptimizing ? 'Optimizando...' : 'Generar Ruta Óptima'}
            </button>
          )}
        </div>
      </div>

      <div style={{ height: '400px', width: '100%', borderRadius: 'var(--radius-md)', overflow: 'hidden', border: '1px solid var(--text-secondary)' }}>
        <MapContainer 
          center={startPoint} 
          zoom={12} 
          style={{ height: '100%', width: '100%' }}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          {/* Starting Store Location Marker */}
          <Marker 
            position={startPoint} 
            draggable={true}
            eventHandlers={{
              dragend: (e) => {
                const marker = e.target;
                const position = marker.getLatLng();
                setStartPoint([position.lat, position.lng]);
                setOptimizedWaypoints([]); // Clear existing route on start move
              }
            }}
            icon={storeIcon}
          >
            <Popup>
              <strong>🏪 Local / Comercio (Inicio de Ruta)</strong><br />
              {storeAddress}<br />
              <small style={{ color: 'var(--text-secondary)' }}>Arrastra para ajustar el punto de partida.</small>
            </Popup>
          </Marker>

          {/* Active Orders Markers */}
          {activeOrders.map((o) => (
            <Marker 
              key={o.id} 
              position={[o.lat, o.lng]}
              icon={orderIcon}
            >
              <Popup>
                <strong>Pedido #{o.id.slice(-6).toUpperCase()}</strong><br />
                Cliente: {o.clientName}<br />
                Dirección: {o.address}
              </Popup>
            </Marker>
          ))}

          {/* Routing overlay */}
          {optimizedWaypoints.length > 0 && (
            <RoutingMachine waypoints={optimizedWaypoints} />
          )}

          <MapController center={startPoint} />
        </MapContainer>
      </div>
    </div>
  );
}
