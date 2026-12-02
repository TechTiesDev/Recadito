import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { apiRequest } from '../../core/api';
import { authStore } from '../../core/authStore';
import { registerFrontendModule } from '../../core/moduleRegistry';
import { LeafletMap } from '../../components/LeafletMap';

// ============================================================================
// 1. VISTA SELLER: DASHBOARD Y ANALÍTICAS (Evolución Diaria, Mensual y Top)
// ============================================================================
export function DashboardAnalyticsView() {
  const [stats, setStats] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);

  async function loadAll() {
    setLoading(true);
    try {
      const [sRes, aRes] = await Promise.all([
        apiRequest('/operaciones/dashboard/stats'),
        apiRequest('/operaciones/analytics'),
      ]);
      setStats(sRes);
      setAnalytics(aRes);
    } catch {
      // Ignorar errores iniciales
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  const maxDaily = Math.max(
    1,
    ...(analytics?.dailyChartData || []).map((d) => Number(d.ventas || 0))
  );
  const maxMonthly = Math.max(
    1,
    ...(analytics?.monthlyChartData || []).map((m) => Number(m.ventas || 0))
  );

  return (
    <div className="view-section active stack-md">
      <div className="flex-between">
        <div>
          <h2>📊 Panel del Vendedor y Analíticas</h2>
          <p className="text-secondary">
            Resumen en tiempo real de ingresos aprobados, evolución de ventas diarias e inventario.
          </p>
        </div>
        <button type="button" className="btn btn-outline btn-sm" onClick={loadAll} disabled={loading}>
          🔄 Actualizar datos
        </button>
      </div>

      <div className="grid-cards">
        <div className="card stack-md">
          <span className="text-xs font-bold text-secondary">INGRESOS APROBADOS</span>
          <strong style={{ fontSize: '2rem', color: 'var(--success)' }}>
            ${Number(stats?.totalRevenue || 0).toLocaleString('es-AR', { minimumFractionDigits: 2 })}
          </strong>
          <span className="text-xs text-muted">Facturación confirmada</span>
        </div>

        <div className="card stack-md">
          <span className="text-xs font-bold text-secondary">PEDIDOS ACTIVOS</span>
          <strong style={{ fontSize: '2rem', color: 'var(--primary)' }}>
            {stats?.activeOrdersCount ?? 0}
          </strong>
          <span className="text-xs text-muted">En confirmación, preparación o reparto</span>
        </div>

        <div className="card stack-md">
          <span className="text-xs font-bold text-secondary">ALERTAS DE STOCK</span>
          <strong style={{ fontSize: '2rem', color: (stats?.lowStockCount || 0) > 0 ? 'var(--error)' : 'var(--success)' }}>
            {stats?.lowStockCount ?? 0}
          </strong>
          <span className="text-xs text-muted">Productos en nivel crítico o agotados</span>
        </div>

        <div className="card stack-md">
          <span className="text-xs font-bold text-secondary">TICKET PROMEDIO</span>
          <strong style={{ fontSize: '2rem', color: 'var(--secondary-dark)' }}>
            ${Number(analytics?.metrics?.ticketAverage || 0).toLocaleString('es-AR', { minimumFractionDigits: 2 })}
          </strong>
          <span className="text-xs text-muted">Sobre {analytics?.metrics?.totalOrders ?? 0} pedidos</span>
        </div>
      </div>

      {/* Gráfico: Evolución de Ventas Diarias (Incluyendo el día actual completo 23:59:59.999) */}
      <div className="card stack-md">
        <h3>📈 Evolución de Ventas Diarias</h3>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: '0.5rem', height: '180px', paddingTop: '1rem', overflowX: 'auto' }}>
          {(analytics?.dailyChartData || []).slice(-14).map((d) => {
            const pct = Math.max(6, Math.round((Number(d.ventas || 0) / maxDaily) * 100));
            return (
              <div
                key={d.date}
                style={{ flex: '1 0 44px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.35rem', height: '100%', justifyContent: 'flex-end' }}
                title={`${d.date}: $${Number(d.ventas).toLocaleString('es-AR')} (${d.pedidos} pedidos)`}
              >
                <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--primary)' }}>
                  {d.ventas > 0 ? `$${Math.round(d.ventas)}` : ''}
                </span>
                <div
                  style={{
                    width: '100%',
                    maxWidth: '32px',
                    height: `${pct}%`,
                    background: d.ventas > 0 ? 'linear-gradient(180deg, var(--primary) 0%, var(--primary-dark) 100%)' : 'var(--surface-hover)',
                    borderRadius: '6px 6px 0 0',
                    transition: 'height var(--duration-chart) var(--ease-out-quart)',
                  }}
                />
                <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>{d.date.slice(5)}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid-cards">
        <div className="card stack-md">
          <h3>📅 Ingreso Mensual</h3>
          <div className="stack-md">
            {(analytics?.monthlyChartData || []).filter((m) => m.ventas > 0).length === 0 ? (
              <p className="text-secondary text-sm">Aún no hay ventas confirmadas este año.</p>
            ) : (
              (analytics?.monthlyChartData || [])
                .filter((m) => m.ventas > 0)
                .map((m) => (
                  <div key={m.name} className="stack-md" style={{ gap: '0.25rem' }}>
                    <div className="flex-between text-sm">
                      <strong>{m.name}</strong>
                      <span>${Number(m.ventas).toLocaleString('es-AR', { minimumFractionDigits: 2 })}</span>
                    </div>
                    <div style={{ height: '10px', background: 'var(--surface-hover)', borderRadius: '999px', overflow: 'hidden' }}>
                      <div
                        className="progress-bar-fill"
                        style={{
                          width: `${Math.min(100, (m.ventas / maxMonthly) * 100)}%`,
                          background: 'var(--secondary)',
                        }}
                      />
                    </div>
                  </div>
                ))
            )}
          </div>
        </div>

        <div className="card stack-md">
          <h3>🏆 Productos Más Vendidos</h3>
          {(analytics?.topProducts || []).length === 0 ? (
            <p className="text-secondary text-sm">Sin productos vendidos en el período.</p>
          ) : (
            <div className="stack-md">
              {(analytics?.topProducts || []).map((tp, idx) => (
                <div key={tp.name} className="flex-between">
                  <span>
                    <strong>#{idx + 1}</strong> {tp.name}
                  </span>
                  <span className="badge badge-success">{tp.value} u. vendidas</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 2. VISTA SELLER: PRODUCTOS E INVENTARIO UNIFICADOS
// (Sin badge "Stock Normal", con alertas Stock Bajo/Agotado, CSV y Eliminar)
// ============================================================================
export function ProductosInventarioView() {
  const [data, setData] = useState({
    items: [],
    resumen: { total_activos: 0, stock_normal: 0, stock_bajo: 0, agotados: 0 },
  });
  const [tab, setTab] = useState('all'); // 'all' | 'low_stock' | 'inactive'
  const [search, setSearch] = useState('');
  const [form, setForm] = useState({
    codigo: '',
    nombre: '',
    categoria: '',
    precio: '',
    imagen_url: '',
    stock_actual: '10',
    stock_minimo: '3',
  });
  const [editingId, setEditingId] = useState(null);
  const [showProductForm, setShowProductForm] = useState(false);
  const [feedback, setFeedback] = useState(null);

  async function loadProducts() {
    try {
      const res = await apiRequest('/productos?include_inactive=true');
      setData(res);
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  useEffect(() => {
    loadProducts();
  }, []);

  async function handleSaveProduct(e) {
    e.preventDefault();
    try {
      const payload = {
        codigo: form.codigo || undefined,
        nombre: form.nombre,
        categoria: form.categoria || null,
        imagen_url: form.imagen_url || null,
        precio_centavos: Math.round(Number(form.precio || 0) * 100),
        stock_actual: Number(form.stock_actual || 0),
        stock_minimo: Number(form.stock_minimo || 0),
      };
      if (editingId) {
        await apiRequest(`/productos/${editingId}`, { method: 'PATCH', body: payload });
        setFeedback({ type: 'ok', text: 'Producto e inventario actualizados.' });
      } else {
        await apiRequest('/productos', { method: 'POST', body: payload });
        setFeedback({ type: 'ok', text: 'Producto creado con inventario.' });
      }
      setEditingId(null);
      setForm({ codigo: '', nombre: '', categoria: '', precio: '', imagen_url: '', stock_actual: '10', stock_minimo: '3' });
      loadProducts();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  async function handleQuickStock(prod, delta) {
    const nextStock = Math.max(0, Number(prod.stock_actual || 0) + delta);
    try {
      await apiRequest('/productos/stock', {
        method: 'PUT',
        body: {
          producto_id: prod.id,
          stock_actual: nextStock,
          stock_minimo: prod.stock_minimo,
        },
      });
      loadProducts();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  async function handleToggleActive(prod) {
    try {
      await apiRequest(`/productos/${prod.id}`, {
        method: 'PATCH',
        body: { activo: !prod.activo },
      });
      loadProducts();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  async function handleDeleteProduct(prod) {
    try {
      const res = await apiRequest(`/productos/${prod.id}`, { method: 'DELETE' });
      setFeedback({ type: 'ok', text: res.message || 'Producto eliminado.' });
      loadProducts();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  // Regla solicitada: Quitar span-badge de "Stock Normal (número)"
  function getStockAlertBadge(p) {
    if (p.stock_actual <= 0) {
      return { label: '🔴 Agotado (0)', cls: 'badge badge-error' };
    }
    if (p.stock_actual <= p.stock_minimo) {
      return { label: `🟡 Stock Bajo (${p.stock_actual})`, cls: 'badge badge-warning' };
    }
    return null;
  }

  const filtered = (data.items || []).filter((p) => {
    if (tab === 'inactive' && p.activo) return false;
    if (tab !== 'inactive' && !p.activo) return false;
    if (tab === 'low_stock' && p.stock_actual > p.stock_minimo && p.stock_actual > 0) return false;
    if (search && !p.nombre.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="view-section active stack-md">
      <div className="flex-between">
        <div>
          <h2>📦 Productos e Inventario</h2>
          <p className="text-secondary">
            Cargá productos y controlá existencias de stock en un solo apartado.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => {
            if (showProductForm) {
              setShowProductForm(false);
              setEditingId(null);
              setForm({ codigo: '', nombre: '', categoria: '', precio: '', imagen_url: '', stock_actual: '10', stock_minimo: '3' });
            } else {
              setShowProductForm(true);
            }
          }}
        >
          {showProductForm ? '✕ Cerrar Formulario' : '+ Nuevo Producto'}
        </button>
      </div>

      {feedback && (
        <div className="card" style={{ borderColor: feedback.type === 'error' ? 'var(--error)' : 'var(--success)' }}>
          {feedback.text}
        </div>
      )}

      {/* C1: Indicadores de stock compactos en fila horizontal con scroll en móvil */}
      <div style={{ display: 'flex', gap: '0.6rem', overflowX: 'auto', paddingBottom: '0.25rem' }}>
        <div className="card" style={{ flex: '1 0 110px', padding: '0.6rem 0.85rem' }}>
          <div className="text-xs font-bold text-secondary">TOTAL</div>
          <strong style={{ fontSize: '1.2rem' }}>{data.resumen?.total_activos ?? 0}</strong>
        </div>
        <div className="card" style={{ flex: '1 0 110px', padding: '0.6rem 0.85rem' }}>
          <div className="text-xs font-bold text-secondary">NORMAL</div>
          <strong style={{ fontSize: '1.2rem', color: 'var(--success)' }}>{data.resumen?.stock_normal ?? 0}</strong>
        </div>
        <div className="card" style={{ flex: '1 0 110px', padding: '0.6rem 0.85rem' }}>
          <div className="text-xs font-bold text-secondary">BAJO</div>
          <strong style={{ fontSize: '1.2rem', color: 'var(--accent-dark)' }}>{data.resumen?.stock_bajo ?? 0}</strong>
        </div>
        <div className="card" style={{ flex: '1 0 110px', padding: '0.6rem 0.85rem' }}>
          <div className="text-xs font-bold text-secondary">AGOTADOS</div>
          <strong style={{ fontSize: '1.2rem', color: 'var(--error)' }}>{data.resumen?.agotados ?? 0}</strong>
        </div>
      </div>

      {/* C1: Formulario colapsado por defecto; se expande al presionar "Nuevo Producto" o "Editar" */}
      {showProductForm && (
        <form onSubmit={handleSaveProduct} className="card grid-cards">
          <input
            className="input-base"
            placeholder="Código (opcional)"
            value={form.codigo}
            onChange={(e) => setForm({ ...form, codigo: e.target.value })}
          />
          <input
            className="input-base"
            placeholder="Nombre del producto *"
            required
            value={form.nombre}
            onChange={(e) => setForm({ ...form, nombre: e.target.value })}
          />
          <input
            className="input-base"
            placeholder="Categoría (ej. Dulces, Bebidas)"
            value={form.categoria}
            onChange={(e) => setForm({ ...form, categoria: e.target.value })}
          />
          <input
            className="input-base"
            type="number"
            step="0.01"
            placeholder="Precio ($ ARS) *"
            required
            value={form.precio}
            onChange={(e) => setForm({ ...form, precio: e.target.value })}
          />
          <input
            className="input-base"
            type="number"
            placeholder="Stock Actual"
            value={form.stock_actual}
            onChange={(e) => setForm({ ...form, stock_actual: e.target.value })}
          />
          <input
            className="input-base"
            type="number"
            placeholder="Stock Mínimo (Alerta)"
            value={form.stock_minimo}
            onChange={(e) => setForm({ ...form, stock_minimo: e.target.value })}
          />
          <button type="submit" className="btn btn-primary">
            {editingId ? 'Guardar Cambios' : 'Guardar Nuevo Producto'}
          </button>
        </form>
      )}

      <div className="card flex-between" style={{ flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button type="button" className={`nav-tab ${tab === 'all' ? 'selected' : ''}`} onClick={() => setTab('all')}>
            📦 Todos Activos ({data.resumen?.total_activos ?? 0})
          </button>
          <button type="button" className={`nav-tab ${tab === 'low_stock' ? 'selected' : ''}`} onClick={() => setTab('low_stock')}>
            ⚠️ Stock Bajo / Agotado ({(data.resumen?.stock_bajo ?? 0) + (data.resumen?.agotados ?? 0)})
          </button>
          <button type="button" className={`nav-tab ${tab === 'inactive' ? 'selected' : ''}`} onClick={() => setTab('inactive')}>
            ⚙️ Inactivos
          </button>
        </div>
        <input
          className="input-base"
          style={{ maxWidth: '280px' }}
          placeholder="Buscar por nombre..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="grid-cards">
        {filtered.map((p) => {
          const badge = getStockAlertBadge(p);
          return (
            <div key={p.id} className="card stack-md">
              <div className="flex-between">
                <div>
                  <h3>{p.nombre}</h3>
                  <div className="text-xs text-secondary">
                    {p.codigo} {p.categoria ? `• ${p.categoria}` : ''}
                  </div>
                </div>
                {badge && <span className={badge.cls}>{badge.label}</span>}
              </div>

              <div className="flex-between">
                <strong style={{ fontSize: '1.3rem', color: 'var(--primary)' }}>
                  ${Number(p.precio || 0).toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                </strong>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => handleQuickStock(p, -1)}>
                    -
                  </button>
                  <strong style={{ minWidth: '54px', textAlign: 'center' }}>{p.stock_actual} u.</strong>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => handleQuickStock(p, 1)}>
                    +
                  </button>
                </div>
              </div>

              <div className="flex-between" style={{ borderTop: '1px solid var(--surface-hover)', paddingTop: '0.75rem' }}>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleToggleActive(p)}>
                  {p.activo ? 'Desactivar' : 'Activar'}
                </button>
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      setEditingId(p.id);
                      setShowProductForm(true);
                      setForm({
                        codigo: p.codigo,
                        nombre: p.nombre,
                        categoria: p.categoria || '',
                        precio: String(p.precio),
                        imagen_url: p.imagen_url || '',
                        stock_actual: String(p.stock_actual),
                        stock_minimo: String(p.stock_minimo),
                      });
                    }}
                  >
                    Editar
                  </button>
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDeleteProduct(p)}>
                    🗑️ Eliminar
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================================
// 3. VISTA SELLER: PEDIDOS, CONFIRMACIÓN DE PAGO, VISOR DE COMPROBANTE Y PDF
// ============================================================================
export function PedidosCobrosView() {
  const [orders, setOrders] = useState([]);
  const [clients, setClients] = useState([]);
  const [products, setProducts] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [showNewOrderModal, setShowNewOrderModal] = useState(false);

  // F2: Estado para creación de pedido por personal
  const [clientMode, setClientMode] = useState('existing'); // 'existing' | 'new'
  const [selectedClientId, setSelectedClientId] = useState('');
  const [newClient, setNewClient] = useState({ nombre: '', telefono: '', direccion: '', email: '' });
  const [staffCart, setStaffCart] = useState([]);
  const [staffNotes, setStaffNotes] = useState('');

  const [receiptModalUrl, setReceiptModalUrl] = useState(null);
  const [feedback, setFeedback] = useState(null);

  async function loadOrders() {
    try {
      const [ordRes, cliRes, prodRes, staffRes] = await Promise.all([
        apiRequest('/pedidos'),
        apiRequest('/clientes').catch(() => ({ items: [] })),
        apiRequest('/productos').catch(() => ({ items: [] })),
        apiRequest('/operaciones/staff').catch(() => ({ items: [] })),
      ]);
      setOrders(ordRes.items || []);
      setClients(cliRes.items || []);
      setProducts(prodRes.items || []);
      setDrivers((staffRes.items || []).filter((s) => s.rol === 'DELIVERY'));
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  useEffect(() => {
    loadOrders();
  }, []);

  function addStaffCartItem(prod) {
    setStaffCart((prev) => {
      const existing = prev.find((i) => i.product.id === prod.id);
      if (existing) {
        return prev.map((i) =>
          i.product.id === prod.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { product: prod, quantity: 1 }];
    });
  }

  async function handleCreateStaffOrder(e) {
    e.preventDefault();
    if (staffCart.length === 0) {
      setFeedback({ type: 'error', text: 'Agregá al menos un producto al pedido.' });
      return;
    }

    try {
      const body = {
        items: staffCart.map((i) => ({ productId: i.product.id, quantity: i.quantity })),
        notes: staffNotes || undefined,
      };
      if (clientMode === 'existing') {
        if (!selectedClientId) {
          setFeedback({ type: 'error', text: 'Seleccioná un cliente.' });
          return;
        }
        body.cliente_id = selectedClientId;
      } else {
        body.nuevo_cliente = newClient;
      }

      const res = await apiRequest('/pedidos', { method: 'POST', body });
      setShowNewOrderModal(false);
      setStaffCart([]);
      setStaffNotes('');
      setNewClient({ nombre: '', telefono: '', direccion: '', email: '' });
      setFeedback({
        type: 'ok',
        text: `Pedido #${res.pedido.numero_pedido} creado en nombre del cliente.`,
      });
      loadOrders();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  async function handleConfirmPayment(orderId) {
    try {
      await apiRequest(`/pedidos/${orderId}`, {
        method: 'PATCH',
        body: { paymentStatus: 'APPROVED' },
      });
      setFeedback({
        type: 'ok',
        text: 'Pago confirmado. El pedido pasó a CONFIRMED y descontó stock automáticamente.',
      });
      loadOrders();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  async function handleChangeStatus(orderId, status) {
    try {
      await apiRequest(`/pedidos/${orderId}`, {
        method: 'PATCH',
        body: { status },
      });
      loadOrders();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  async function handleAssignDriver(orderId, repartidorId) {
    try {
      await apiRequest(`/pedidos/${orderId}/estado`, {
        method: 'PATCH',
        body: { repartidor_id: repartidorId || null },
      });
      setFeedback({ type: 'ok', text: 'Repartidor asignado al pedido.' });
      loadOrders();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  function handlePrintReceiptPdf(order) {
    const win = window.open('', '_blank', 'width=640,height=720');
    if (!win) return;
    const rowsHtml = (order.orderItems || [])
      .map(
        (i) =>
          `<tr><td>${i.product?.name || i.producto_nombre}</td><td>${i.quantity}</td><td>$${Number(i.subtotal).toFixed(2)}</td></tr>`
      )
      .join('');
    win.document.write(`
      <html>
        <head><title>Comprobante Recadito #${order.numero_pedido}</title></head>
        <body style="font-family: sans-serif; padding: 24px;">
          <h2>Recadito — Comprobante de Pedido #${order.numero_pedido}</h2>
          <p><strong>Cliente:</strong> ${order.client?.name} (${order.client?.phone})</p>
          <p><strong>Dirección:</strong> ${order.address}</p>
          <p><strong>Estado de Pago:</strong> ${order.payment?.status}</p>
          <table border="1" cellpadding="8" cellspacing="0" width="100%">
            <thead><tr><th>Producto</th><th>Cant.</th><th>Subtotal</th></tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
          <h3>Total: $${Number(order.total).toFixed(2)}</h3>
          <script>window.print();</script>
        </body>
      </html>
    `);
    win.document.close();
  }

  return (
    <div className="view-section active stack-md">
      <div className="flex-between" style={{ flexWrap: 'wrap' }}>
        <div>
          <h2>🛒 Gestión de Pedidos y Cobros</h2>
          <p className="text-secondary">
            Verificá comprobantes, creá pedidos para clientes y asigná repartidores.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setShowNewOrderModal(true)}>
          + Nuevo Pedido (Personal)
        </button>
      </div>

      {feedback && <div className="card">{feedback.text}</div>}

      <div className="grid-cards">
        {orders.map((o) => {
          const isPaid = o.payment?.status === 'APPROVED' || o.estado_pago === 'APPROVED';
          const receiptUrl = o.payment?.receiptUrl || o.comprobante_url;
          return (
            <div key={o.id} className="card stack-md">
              <div className="flex-between">
                <strong>Pedido #{o.numero_pedido}</strong>
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  <span className={`badge ${isPaid ? 'badge-success' : 'badge-warning'}`}>
                    {isPaid ? 'Pago Confirmado ✓' : 'Pago Pendiente ⏳'}
                  </span>
                  <span className="badge">{o.status}</span>
                </div>
              </div>

              <div className="text-sm stack-md" style={{ gap: '0.25rem' }}>
                <div>👤 <strong>{o.client?.name}</strong> — 📞 {o.client?.phone}</div>
                <div>📍 {o.address}</div>
                {o.creado_por && (
                  <div className="text-xs text-secondary">
                    📝 Generado por: <strong>{o.creado_por.nombre}</strong> ({o.creado_por.rol})
                  </div>
                )}
                {(o.orderItems || []).map((item) => (
                  <div key={item.id} className="text-xs text-secondary">
                    • {item.quantity}x {item.product?.name || item.producto_nombre} (${Number(item.subtotal).toLocaleString('es-AR')})
                  </div>
                ))}
              </div>

              <div>
                <label className="text-xs font-semibold text-secondary">Repartidor Asignado (Delivery):</label>
                <select
                  className="input-base"
                  style={{ minHeight: '38px', height: '38px', fontSize: '0.85rem', marginTop: '0.25rem' }}
                  value={o.repartidor_id || ''}
                  onChange={(e) => handleAssignDriver(o.id, e.target.value)}
                >
                  <option value="">Sin asignar</option>
                  {drivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.nombre} ({d.email || d.username})
                    </option>
                  ))}
                </select>
              </div>

              {receiptUrl && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setReceiptModalUrl(receiptUrl)}
                >
                  Ver Comprobante de Pago 📄
                </button>
              )}

              <div className="flex-between" style={{ borderTop: '1px solid var(--surface-hover)', paddingTop: '0.75rem', flexWrap: 'wrap' }}>
                <strong style={{ fontSize: '1.25rem', color: 'var(--primary)' }}>
                  ${Number(o.total).toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                </strong>
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                  {!isPaid && o.status !== 'CANCELLED' && (
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => handleConfirmPayment(o.id)}>
                      Confirmar Pago ✅
                    </button>
                  )}
                  {o.status === 'CONFIRMED' && (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleChangeStatus(o.id, 'PREPARING')}>
                      Preparar 🍳
                    </button>
                  )}
                  {o.status === 'PREPARING' && (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleChangeStatus(o.id, 'DELIVERING')}>
                      Enviar a Reparto 🛵
                    </button>
                  )}
                  {o.status === 'DELIVERING' && (
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => handleChangeStatus(o.id, 'DELIVERED')}>
                      Marcar Entregado ✓
                    </button>
                  )}
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => handlePrintReceiptPdf(o)}>
                    🖨️ PDF
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {showNewOrderModal &&
        createPortal(
          <div className="modal-overlay" onClick={() => setShowNewOrderModal(false)}>
            <form
              className="modal stack-md"
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleCreateStaffOrder}
            >
              <div className="flex-between">
                <h3>📝 Nuevo Pedido por Personal</h3>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowNewOrderModal(false)}>
                  ✕
                </button>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`nav-tab ${clientMode === 'existing' ? 'selected' : ''}`}
                  style={{ flex: '1 1 140px' }}
                  onClick={() => setClientMode('existing')}
                >
                  Cliente Existente
                </button>
                <button
                  type="button"
                  className={`nav-tab ${clientMode === 'new' ? 'selected' : ''}`}
                  style={{ flex: '1 1 140px' }}
                  onClick={() => setClientMode('new')}
                >
                  + Crear Cliente
                </button>
              </div>

              {clientMode === 'existing' ? (
                <div>
                  <label className="input-label">Seleccionar Cliente *</label>
                  <select
                    className="input-base"
                    required
                    value={selectedClientId}
                    onChange={(e) => setSelectedClientId(e.target.value)}
                  >
                    <option value="">Elegir cliente...</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre} — {c.telefono || 'S/Tel'} ({c.direccion || 'S/Dir'})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="stack-md">
                  <input
                    className="input-base"
                    required
                    placeholder="Nombre completo del cliente *"
                    value={newClient.nombre}
                    onChange={(e) => setNewClient({ ...newClient, nombre: e.target.value })}
                  />
                  <input
                    className="input-base"
                    required
                    placeholder="Teléfono *"
                    value={newClient.telefono}
                    onChange={(e) => setNewClient({ ...newClient, telefono: e.target.value })}
                  />
                  <input
                    className="input-base"
                    required
                    placeholder="Dirección de entrega *"
                    value={newClient.direccion}
                    onChange={(e) => setNewClient({ ...newClient, direccion: e.target.value })}
                  />
                  <input
                    className="input-base"
                    type="email"
                    placeholder="Email (opcional)"
                    value={newClient.email}
                    onChange={(e) => setNewClient({ ...newClient, email: e.target.value })}
                  />
                </div>
              )}

              <div className="stack-md">
                <span className="input-label" style={{ marginBottom: 0 }}>Cargar Ítems del Catálogo:</span>
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', maxHeight: '160px', overflowY: 'auto', padding: '0.25rem 0' }}>
                  {products.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => addStaffCartItem(p)}
                    >
                      + {p.nombre} (${Number(p.precio).toLocaleString('es-AR')})
                    </button>
                  ))}
                </div>
                {staffCart.length > 0 && (
                  <div className="card" style={{ padding: '0.75rem', background: 'var(--surface-raised)' }}>
                    {staffCart.map((i) => (
                      <div key={i.product.id} className="flex-between text-sm">
                        <span>{i.quantity}x {i.product.nombre}</span>
                        <strong>${(Number(i.product.precio) * i.quantity).toLocaleString('es-AR')}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <input
                className="input-base"
                placeholder="Notas del pedido (opcional)"
                value={staffNotes}
                onChange={(e) => setStaffNotes(e.target.value)}
              />

              <button type="submit" className="btn btn-primary w-full">
                Confirmar Pedido
              </button>
            </form>
          </div>,
          document.body
        )}

      {receiptModalUrl &&
        createPortal(
          <div className="modal-overlay" onClick={() => setReceiptModalUrl(null)}>
            <div className="modal stack-md" onClick={(e) => e.stopPropagation()}>
              <div className="flex-between">
                <h3>📄 Comprobante de Pago</h3>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setReceiptModalUrl(null)}>
                  ✕
                </button>
              </div>
              <img
                src={receiptModalUrl}
                alt="Comprobante de transferencia"
                style={{ maxHeight: '70vh', margin: '0 auto', borderRadius: 'var(--radius-md)' }}
              />
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

// ============================================================================
// 4. VISTA DELIVERY: REPARTO Y RUTA ÓPTIMA INICIANDO EN LA UBICACIÓN DEL LOCAL
// ============================================================================
export function DeliveryRouteView({ isDeliveryUser = false }) {
  const [deliveryData, setDeliveryData] = useState({ items: [], punto_partida_local: null });
  const [optimizedRoute, setOptimizedRoute] = useState([]);

  async function loadDelivery() {
    try {
      const res = await apiRequest('/pedidos/delivery');
      setDeliveryData(res);
    } catch {
      // Ignorar error
    }
  }

  useEffect(() => {
    loadDelivery();
  }, []);

  function handleGenerateOptimalRoute() {
    const start = deliveryData.punto_partida_local || {
      nombre: 'Local / Comercio',
      direccion: 'Base del Local',
      lat: -31.0145,
      lng: -62.6639,
    };

    const unvisited = (deliveryData.items || []).filter((o) => o.lat && o.lng);
    let current = { lat: Number(start.lat), lng: Number(start.lng) };
    const ordered = [
      {
        step: 0,
        label: `🏪 Local / Comercio (Inicio de Ruta): ${start.nombre}`,
        address: start.direccion,
        lat: current.lat,
        lng: current.lng,
      },
    ];

    while (unvisited.length > 0) {
      let nearestIdx = 0;
      let minDist = Infinity;
      for (let i = 0; i < unvisited.length; i++) {
        const d =
          Math.pow(Number(unvisited[i].lat) - current.lat, 2) +
          Math.pow(Number(unvisited[i].lng) - current.lng, 2);
        if (d < minDist) {
          minDist = d;
          nearestIdx = i;
        }
      }
      const nextOrder = unvisited.splice(nearestIdx, 1)[0];
      current = { lat: Number(nextOrder.lat), lng: Number(nextOrder.lng) };
      ordered.push({
        step: ordered.length,
        id: nextOrder.id,
        label: `Pedido #${nextOrder.numero_pedido} — ${nextOrder.cliente_nombre || nextOrder.client?.name || 'Cliente'}`,
        address: nextOrder.address || nextOrder.direccion,
        total: Number(nextOrder.total || 0),
        lat: current.lat,
        lng: current.lng,
      });
    }

    setOptimizedRoute(ordered);
  }

  const start = deliveryData.punto_partida_local;
  const mapMarkers = (deliveryData.items || [])
    .filter((o) => o.lat && o.lng)
    .map((o) => ({
      lat: Number(o.lat),
      lng: Number(o.lng),
      label: `#${o.numero_pedido}`,
      popupHtml: `<strong>Pedido #${o.numero_pedido}</strong><br/>Cliente: ${o.cliente_nombre || o.client?.name || 'Cliente'}<br/>Dirección: ${o.address || o.direccion}<br/><strong>Monto: $${Number(o.total || 0).toLocaleString('es-AR', { minimumFractionDigits: 2 })}</strong>`,
    }));

  const routePolyline = optimizedRoute.map((r) => [r.lat, r.lng]);

  return (
    <div className="view-section active stack-md">
      <div className="flex-between" style={{ flexWrap: 'wrap' }}>
        <div>
          <h2>🛵 {isDeliveryUser ? 'Mis Entregas Asignadas y Mapa' : 'Mapa de Reparto y Ruta Óptima'}</h2>
          <p className="text-secondary">
            {isDeliveryUser
              ? `Pedidos asignados a entregar (${deliveryData.items?.length || 0}) con mapa integrado.`
              : `El recorrido comienza siempre desde la ubicación del local hacia los pedidos activos (${deliveryData.items?.length || 0}).`}
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          {optimizedRoute.length > 0 ? (
            <button type="button" className="btn btn-outline" onClick={() => setOptimizedRoute([])}>
              Limpiar Ruta
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={handleGenerateOptimalRoute}>
              Generar Ruta Óptima
            </button>
          )}
        </div>
      </div>

      {/* F3: Mapa Leaflet + OpenStreetMap embebido dentro de la aplicación */}
      <div className="card" style={{ padding: '1rem' }}>
        <LeafletMap
          center={start ? [start.lat, start.lng] : [-31.0145, -62.6639]}
          storePoint={start}
          markers={mapMarkers}
          routePolyline={routePolyline}
          height="380px"
        />
      </div>

      {/* F4: Lista de pedidos asignados mostrando el monto de cada uno */}
      <div className="card stack-md">
        <h3>📦 Lista de Pedidos a Entregar ({deliveryData.items?.length || 0})</h3>
        {(deliveryData.items || []).length === 0 ? (
          <p className="text-secondary text-sm">No tenés pedidos asignados para entregar por el momento.</p>
        ) : (
          <div className="grid-cards">
            {(deliveryData.items || []).map((o) => (
              <div key={o.id} className="card stack-md" style={{ background: 'var(--surface-raised)' }}>
                <div className="flex-between">
                  <strong>Pedido #{o.numero_pedido}</strong>
                  <span className="badge badge-info">{o.estado}</span>
                </div>
                <div className="text-sm">
                  <div>👤 {o.cliente_nombre || o.client?.name} — 📞 {o.cliente_telefono || o.client?.phone}</div>
                  <div>📍 {o.address || o.direccion}</div>
                </div>
                <div className="flex-between" style={{ borderTop: '1px solid var(--color-border)', paddingTop: '0.6rem' }}>
                  <span className="text-xs font-bold text-secondary">MONTO DEL PEDIDO</span>
                  <strong style={{ fontSize: '1.35rem', color: 'var(--primary)' }}>
                    ${Number(o.total || 0).toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                  </strong>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 5. VISTA CLIENTE: CATÁLOGO, CARRITO Y CHECKOUT (Autocompletado, GPS y Recibo)
// ============================================================================
export function TiendaClienteView() {
  const user = authStore.getState().user;
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState([]);
  const [name, setName] = useState(user?.nombre || '');
  const [phone, setPhone] = useState(user?.telefono || '');
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState(-31.015);
  const [lng, setLng] = useState(-62.664);
  const [receiptUrl, setReceiptUrl] = useState('');
  const [createdOrder, setCreatedOrder] = useState(null);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    apiRequest('/productos')
      .then((res) => setProducts(res.items || []))
      .catch(() => { });
    apiRequest('/auth/me')
      .then((res) => {
        if (res.usuario?.nombre) setName(res.usuario.nombre);
        if (res.usuario?.telefono) setPhone(res.usuario.telefono);
      })
      .catch(() => { });
  }, []);

  function addToCart(prod) {
    setCart((prev) => {
      const found = prev.find((i) => i.product.id === prod.id);
      if (found) {
        return prev.map((i) =>
          i.product.id === prod.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { product: prod, quantity: 1 }];
    });
  }

  function handleUseGps() {
    if (!navigator.geolocation) {
      setFeedback({ type: 'error', text: 'Tu navegador no soporta geolocalización GPS.' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(Number(pos.coords.latitude.toFixed(6)));
        setLng(Number(pos.coords.longitude.toFixed(6)));
        if (!address) {
          setAddress(`Ubicación GPS (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`);
        }
        setFeedback({ type: 'ok', text: 'Ubicación GPS obtenida con éxito.' });
      },
      () => setFeedback({ type: 'error', text: 'No se pudo obtener la ubicación GPS.' })
    );
  }

  function handleReceiptImageUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      setReceiptUrl(String(reader.result || ''));
    };
    reader.readAsDataURL(file);
  }

  async function handlePlaceOrder(e) {
    e.preventDefault();
    if (cart.length === 0) return;
    try {
      const res = await apiRequest('/pedidos', {
        method: 'POST',
        body: {
          name,
          phone,
          address,
          lat,
          lng,
          receiptUrl: receiptUrl || undefined,
          items: cart.map((i) => ({
            productId: i.product.id,
            quantity: i.quantity,
          })),
        },
      });
      setCreatedOrder(res.pedido);
      setCart([]);
      setFeedback({ type: 'ok', text: `¡Pedido #${res.pedido.numero_pedido} creado exitosamente!` });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  const cartTotal = cart.reduce((acc, i) => acc + Number(i.product.precio) * i.quantity, 0);

  return (
    <div className="view-section active stack-md">
      <h2>🛍️ Catálogo y Pedido Online</h2>
      {feedback && <div className="card">{feedback.text}</div>}

      {createdOrder && (
        <div className="card stack-md" style={{ borderColor: 'var(--success)' }}>
          <h3>✅ Detalle de tu Pedido #{createdOrder.numero_pedido}</h3>
          <p>Estado: <strong>{createdOrder.status}</strong> — Total: <strong>${Number(createdOrder.total).toLocaleString('es-AR')}</strong></p>
          <p className="text-sm text-secondary">Dirección: {createdOrder.address}</p>
        </div>
      )}

      <div className="grid-cards">
        {products.map((p) => (
          <div key={p.id} className="card stack-md">
            <div className="flex-between">
              <strong>{p.nombre}</strong>
              {p.categoria && <span className="badge badge-warning">{p.categoria}</span>}
            </div>
            <strong style={{ fontSize: '1.25rem', color: 'var(--primary)' }}>
              ${Number(p.precio).toLocaleString('es-AR', { minimumFractionDigits: 2 })}
            </strong>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={p.stock_actual <= 0}
              onClick={() => addToCart(p)}
            >
              {p.stock_actual > 0 ? '+ Agregar al Carrito' : 'Sin Stock'}
            </button>
          </div>
        ))}
      </div>

      {cart.length > 0 && (
        <form onSubmit={handlePlaceOrder} className="card stack-md">
          <h3>🧾 Finalizar Pedido (Total: ${cartTotal.toLocaleString('es-AR', { minimumFractionDigits: 2 })})</h3>
          <div className="grid-cards">
            <div>
              <label className="input-label">Nombre Completo (de tu cuenta) *</label>
              <input className="input-base" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <label className="input-label">Número de Contacto (se guardará en tu perfil) *</label>
              <input className="input-base" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Ej. +54 9 3563 ..." />
            </div>
          </div>

          <div>
            <div className="flex-between" style={{ marginBottom: '0.4rem' }}>
              <label className="input-label" style={{ marginBottom: 0 }}>Dirección de Entrega *</label>
              <button type="button" className="btn btn-outline btn-sm" onClick={handleUseGps}>
                📍 Usar mi GPS
              </button>
            </div>
            <input className="input-base" required value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Calle, número y referencias" />
          </div>

          <div>
            <span className="text-xs text-secondary" style={{ display: 'block', marginBottom: '0.4rem' }}>
              Marcá tu ubicación exacta tocando el mapa integrado ({lat}, {lng}):
            </span>
            <LeafletMap
              center={[lat, lng]}
              zoom={15}
              height="240px"
              markers={[{ lat, lng, label: 'Entrega', popupHtml: '<strong>Tu punto de entrega</strong>' }]}
              onSelectLocation={(newLat, newLng) => {
                setLat(newLat);
                setLng(newLng);
              }}
            />
          </div>

          <div>
            <label className="input-label">Comprobante de Pago (Imagen de transferencia)</label>
            <input type="file" accept="image/*" className="input-base" onChange={handleReceiptImageUpload} />
          </div>

          <button type="submit" className="btn btn-primary">
            Continuar con el Envío 🚀
          </button>
        </form>
      )}
    </div>
  );
}

// ============================================================================
// 6. VISTA RECOMPENSAS Y TABLERO DE DESAFÍOS (5 MÁX. + TAREAS BASE PROTEGIDAS)
// ============================================================================
export function RecompensasDesafiosView({ onNavigateToCatalog }) {
  const [boardData, setBoardData] = useState({
    weeklyPoints: 0,
    completedToday: [],
    boardChallenges: [],
    allTasks: [],
  });
  const [products, setProducts] = useState([]);
  const [activeQuestionTask, setActiveQuestionTask] = useState(null);
  const [selectedOptionIdx, setSelectedOptionIdx] = useState(0);

  // Estado formulario creación/edición de tareas (Seller/Admin)
  const [editingTaskId, setEditingTaskId] = useState(null);
  const [title, setTitle] = useState('');
  const [points, setPoints] = useState('30');
  const [category, setCategory] = useState('PURCHASE'); // 'PURCHASE' | 'QUESTION'
  const [selectedProductIds, setSelectedProductIds] = useState([]);
  const [optionsText, setOptionsText] = useState('Respuesta 1, Respuesta 2');
  const [correctOptionIndex, setCorrectOptionIndex] = useState(0);
  const [feedback, setFeedback] = useState(null);

  async function loadRewards() {
    try {
      const [tRes, pRes] = await Promise.all([
        apiRequest('/recompensas/tasks'),
        apiRequest('/productos'),
      ]);
      setBoardData(tRes);
      setProducts(pRes.items || []);
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  useEffect(() => {
    loadRewards();
  }, []);

  function handlePerformTask(task) {
    if (task.type === 'order_completed' || task.category === 'PURCHASE') {
      if (onNavigateToCatalog) onNavigateToCatalog();
      setFeedback({
        type: 'ok',
        text: 'Realizá tu pedido en el catálogo. Una vez aprobado el pago por el admin, presioná "Verificar".',
      });
      return;
    }
    if (task.category === 'QUESTION') {
      setActiveQuestionTask(task);
      setSelectedOptionIdx(0);
      return;
    }
    window.open('https://instagram.com', '_blank');
  }

  async function handleVerifyTask(task, optionIdx = undefined) {
    try {
      const res = await apiRequest('/recompensas/tasks', {
        method: 'POST',
        body: {
          taskType: task.id || task.type,
          selectedOptionIndex: optionIdx,
        },
      });
      setActiveQuestionTask(null);
      setFeedback({ type: 'ok', text: `¡Desafío verificado! Ganaste +${res.pointsEarned} puntos.` });
      loadRewards();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  async function handleToggleBaseOrCustomTask(task) {
    const updatedList = (boardData.allTasks || []).map((t) =>
      (t.id || t.type) === (task.id || task.type) ? { ...t, enabled: !t.enabled } : t
    );
    try {
      await apiRequest('/recompensas/config', {
        method: 'PUT',
        body: { taskList: updatedList },
      });
      loadRewards();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  async function handleDeleteCustomTask(task) {
    if (task.isBase) {
      setFeedback({ type: 'error', text: 'Las tareas base no se pueden eliminar, solo deshabilitar.' });
      return;
    }
    const updatedList = (boardData.allTasks || []).filter(
      (t) => (t.id || t.type) !== (task.id || task.type)
    );
    try {
      await apiRequest('/recompensas/config', {
        method: 'PUT',
        body: { taskList: updatedList },
      });
      loadRewards();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  async function handleSaveTaskForm(e) {
    e.preventDefault();
    const newTask = {
      id: editingTaskId || `custom_${Date.now()}`,
      type: editingTaskId || `custom_${Date.now()}`,
      title,
      points: Number(points || 20),
      isBase: false,
      enabled: true,
      category,
      productIds: category === 'PURCHASE' ? selectedProductIds.slice(0, 3) : undefined,
      question: category === 'QUESTION' ? title : undefined,
      options:
        category === 'QUESTION'
          ? optionsText.split(',').map((s) => s.trim()).filter(Boolean)
          : undefined,
      correctOptionIndex: category === 'QUESTION' ? Number(correctOptionIndex) : undefined,
    };

    const existingList = boardData.allTasks || [];
    const updatedList = editingTaskId
      ? existingList.map((t) => ((t.id || t.type) === editingTaskId ? { ...t, ...newTask, isBase: t.isBase } : t))
      : [...existingList, newTask];

    try {
      await apiRequest('/recompensas/config', {
        method: 'PUT',
        body: { taskList: updatedList },
      });
      setEditingTaskId(null);
      setTitle('');
      setSelectedProductIds([]);
      setFeedback({ type: 'ok', text: 'Configuración de tareas actualizada.' });
      loadRewards();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  function toggleProductSelection(prodId) {
    setSelectedProductIds((prev) => {
      if (prev.includes(prodId)) return prev.filter((id) => id !== prodId);
      if (prev.length >= 3) return prev;
      return [...prev, prodId];
    });
  }

  return (
    <div className="view-section active stack-md">
      <div className="flex-between">
        <div>
          <h2>🏆 Tablero de Desafíos y Configuración de Recompensas</h2>
          <p className="text-secondary">
            Hasta 5 desafíos diarios uno debajo del otro (reseteo diario; Seguir en Instagram por única vez).
          </p>
        </div>
        <span className="badge badge-success" style={{ fontSize: '1rem', padding: '0.5rem 1rem' }}>
          ⭐ Mis Puntos Semanales: {boardData.weeklyPoints} pts
        </span>
      </div>

      {feedback && <div className="card">{feedback.text}</div>}

      {/* Tablero Vertical de Desafíos (Máximo 5 tareas una debajo de la otra) */}
      <div className="card stack-md">
        <h3>🎯 Tablero de Desafíos del Día ({boardData.boardChallenges?.length || 0} / 5 máx.)</h3>
        {(boardData.boardChallenges || []).map((task) => {
          const key = task.id || task.type;
          const isCompleted = (boardData.completedToday || []).includes(key);
          return (
            <div key={key} className="card flex-between" style={{ background: 'var(--surface-raised)' }}>
              <div>
                <strong>{task.title}</strong>{' '}
                <span className="badge badge-warning">+{task.points} pts</span>
                <div className="text-xs text-secondary">
                  {task.singleUse ? 'Disponible por única vez' : 'Se resetea en el cambio del día'}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                {isCompleted ? (
                  <span className="badge badge-success">Completado Hoy ✓</span>
                ) : (
                  <>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => handlePerformTask(task)}>
                      Realizar
                    </button>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => handleVerifyTask(task)}>
                      Verificar
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal para responder tarea tipo QUESTION */}
      {activeQuestionTask && (
        <div className="modal-overlay" onClick={() => setActiveQuestionTask(null)}>
          <div className="modal stack-md" onClick={(e) => e.stopPropagation()}>
            <h3>❓ {activeQuestionTask.question || activeQuestionTask.title}</h3>
            {(activeQuestionTask.options || []).map((opt, idx) => (
              <label key={opt} className="card flex-between" style={{ cursor: 'pointer', padding: '0.75rem 1rem' }}>
                <span>{opt}</span>
                <input
                  type="radio"
                  name="reward_question_opt"
                  checked={selectedOptionIdx === idx}
                  onChange={() => setSelectedOptionIdx(idx)}
                />
              </label>
            ))}
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => handleVerifyTask(activeQuestionTask, selectedOptionIdx)}
            >
              Enviar y Verificar Respuesta
            </button>
          </div>
        </div>
      )}

      {/* Administración de Tareas (Crear / Editar / Deshabilitar Tareas Base) */}
      <div className="card stack-md">
        <h3>⚙️ Administrar Tareas (Compra de 1-3 productos o Pregunta)</h3>
        <form onSubmit={handleSaveTaskForm} className="stack-md">
          <div className="grid-cards">
            <input
              className="input-base"
              placeholder="Título o pregunta de la tarea *"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <select className="input-base" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="PURCHASE">Categoría: Compra de Producto (máx. 3)</option>
              <option value="QUESTION">Categoría: Pregunta con Respuestas Posibles</option>
            </select>
            <input
              className="input-base"
              type="number"
              placeholder="Puntos *"
              required
              value={points}
              onChange={(e) => setPoints(e.target.value)}
            />
          </div>

          {category === 'PURCHASE' ? (
            <div className="stack-md">
              <span className="text-sm font-semibold">
                Seleccioná de 1 a 3 productos del catálogo ({selectedProductIds.length}/3):
              </span>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                {products.map((p) => {
                  const selected = selectedProductIds.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={`btn btn-sm ${selected ? 'btn-primary' : 'btn-outline'}`}
                      onClick={() => toggleProductSelection(p.id)}
                    >
                      {selected ? '✓ ' : ''}{p.nombre}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="grid-cards">
              <input
                className="input-base"
                placeholder="Respuestas posibles separadas por coma"
                value={optionsText}
                onChange={(e) => setOptionsText(e.target.value)}
              />
              <input
                className="input-base"
                type="number"
                min="0"
                placeholder="Índice respuesta correcta (0, 1, 2...)"
                value={correctOptionIndex}
                onChange={(e) => setCorrectOptionIndex(Number(e.target.value))}
              />
            </div>
          )}

          <button type="submit" className="btn btn-primary">
            {editingTaskId ? 'Guardar Tarea Editada' : '+ Crear Tarea'}
          </button>
        </form>

        <div className="stack-md">
          {(boardData.allTasks || []).map((t) => {
            const key = t.id || t.type;
            return (
              <div key={key} className="card flex-between">
                <div>
                  <strong>{t.title}</strong> ({t.points} pts)
                  <div className="text-xs text-secondary">
                    {t.isBase ? '🔒 Tarea Base (No eliminable)' : `Categoría: ${t.category}`}
                    {t.singleUse ? ' • Única vez' : ' • Reseteo diario'}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => {
                      setEditingTaskId(key);
                      setTitle(t.title);
                      setPoints(String(t.points));
                      if (t.category && t.category !== 'BASE') setCategory(t.category);
                      if (Array.isArray(t.productIds)) setSelectedProductIds(t.productIds);
                      if (Array.isArray(t.options)) setOptionsText(t.options.join(', '));
                    }}
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${t.enabled !== false ? 'btn-secondary' : 'btn-outline'}`}
                    onClick={() => handleToggleBaseOrCustomTask(t)}
                  >
                    {t.enabled !== false ? 'Deshabilitar' : 'Habilitar'}
                  </button>
                  {!t.isBase && (
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDeleteCustomTask(t)}>
                      Eliminar
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function registerRecaditoFrontendModules() {
  registerFrontendModule({
    id: 'dashboard-analytics',
    label: 'Dashboard y Análisis',
    icon: '📊',
    roles: ['SUPERVISOR', 'DUENO', 'SOPORTE'],
    component: DashboardAnalyticsView,
  });

  registerFrontendModule({
    id: 'productos-inventario',
    label: 'Productos e Inventario',
    icon: '📦',
    roles: ['SUPERVISOR', 'DUENO', 'SOPORTE'],
    component: ProductosInventarioView,
  });

  registerFrontendModule({
    id: 'pedidos-cobros',
    label: 'Pedidos y Cobros',
    icon: '🛒',
    roles: ['OPERADOR', 'SUPERVISOR', 'DUENO', 'SOPORTE'],
    component: PedidosCobrosView,
  });

  registerFrontendModule({
    id: 'reparto-gps',
    label: 'Delivery y Ruta',
    icon: '🛵',
    roles: ['OPERADOR', 'SUPERVISOR', 'DUENO', 'SOPORTE'],
    component: DeliveryRouteView,
  });

  registerFrontendModule({
    id: 'tienda-cliente',
    label: 'Catálogo y Checkout',
    icon: '🛍️',
    roles: ['CLIENTE'],
    component: TiendaClienteView,
  });

  registerFrontendModule({
    id: 'recompensas',
    label: 'Recompensas',
    icon: '🏆',
    roles: ['CLIENTE', 'SUPERVISOR', 'DUENO', 'SOPORTE'],
    component: RecompensasDesafiosView,
  });
}
