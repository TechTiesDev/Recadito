import React, { useEffect, useState } from 'react';
import { apiRequest } from '../../core/api';
import { registerFrontendModule } from '../../core/moduleRegistry';

/**
 * Vista 1: Productos e Inventario Unificados (Sin badge de "Stock Normal", con alertas Stock Bajo/Agotado y botón Eliminar)
 */
export function ProductosInventarioView() {
  const [data, setData] = useState({ items: [], resumen: { total_activos: 0, stock_normal: 0, stock_bajo: 0, agotados: 0 } });
  const [tab, setTab] = useState('all'); // 'all' | 'low_stock' | 'inactive'
  const [search, setSearch] = useState('');
  const [form, setForm] = useState({ codigo: '', nombre: '', categoria: '', precio: '', stock_actual: '10', stock_minimo: '3' });
  const [editingId, setEditingId] = useState(null);
  const [feedback, setFeedback] = useState(null);

  async function loadProducts() {
    try {
      const res = await apiRequest('/recadito/productos?include_inactive=true');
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
        precio_centavos: Math.round(Number(form.precio || 0) * 100),
        stock_actual: Number(form.stock_actual || 0),
        stock_minimo: Number(form.stock_minimo || 0),
      };
      if (editingId) {
        await apiRequest(`/recadito/productos/${editingId}`, { method: 'PATCH', body: payload });
        setFeedback({ type: 'ok', text: 'Producto e inventario actualizados.' });
      } else {
        await apiRequest('/recadito/productos', { method: 'POST', body: payload });
        setFeedback({ type: 'ok', text: 'Producto creado en catálogo e inventario.' });
      }
      setEditingId(null);
      setForm({ codigo: '', nombre: '', categoria: '', precio: '', stock_actual: '10', stock_minimo: '3' });
      loadProducts();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  async function handleQuickStock(prod, delta) {
    const nextStock = Math.max(0, Number(prod.stock_actual || 0) + delta);
    try {
      await apiRequest(`/recadito/productos/${prod.id}`, {
        method: 'PATCH',
        body: { stock_actual: nextStock },
      });
      loadProducts();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  async function handleToggleActive(prod) {
    try {
      await apiRequest(`/recadito/productos/${prod.id}`, {
        method: 'PATCH',
        body: { activo: prod.activo ? 0 : 1 },
      });
      loadProducts();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  async function handleDeleteProduct(prod) {
    try {
      const res = await apiRequest(`/recadito/productos/${prod.id}`, { method: 'DELETE' });
      setFeedback({
        type: 'ok',
        text: res.soft_deleted ? res.detail : 'Producto eliminado permanentemente.',
      });
      loadProducts();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  const filtered = (data.items || []).filter((p) => {
    if (tab === 'inactive' && p.activo === 1) return false;
    if (tab !== 'inactive' && p.activo === 0) return false;
    if (tab === 'low_stock' && p.stock_actual > p.stock_minimo && p.stock_actual > 0) return false;
    if (search && !p.nombre.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  // Regla solicitada: Sin badge para "Stock Normal", solo alertas Stock Bajo o Agotado
  function getAlertBadge(p) {
    if (p.stock_actual <= 0) return { label: '🔴 Agotado (0)', color: 'var(--color-error)' };
    if (p.stock_actual <= p.stock_minimo) return { label: `🟡 Stock Bajo (${p.stock_actual})`, color: 'var(--color-warning)' };
    return null;
  }

  return (
    <div className="view-section active stack-md">
      <div className="flex-between">
        <div>
          <h2>📦 Productos e Inventario</h2>
          <p style={{ color: 'var(--color-text-muted)' }}>
            Cargá productos y controlá existencias de stock en un solo apartado.
          </p>
        </div>
      </div>

      {feedback && (
        <div className="card" style={{ borderColor: feedback.type === 'error' ? 'var(--color-error)' : 'var(--color-success)' }}>
          {feedback.text}
        </div>
      )}

      <div className="grid-cards">
        <div className="card">
          <div style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>Total Activos</div>
          <strong style={{ fontSize: '1.6rem' }}>{data.resumen?.total_activos ?? 0}</strong>
        </div>
        <div className="card">
          <div style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>Stock Normal</div>
          <strong style={{ fontSize: '1.6rem', color: 'var(--color-success)' }}>{data.resumen?.stock_normal ?? 0}</strong>
        </div>
        <div className="card">
          <div style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>Stock Bajo</div>
          <strong style={{ fontSize: '1.6rem', color: 'var(--color-warning)' }}>{data.resumen?.stock_bajo ?? 0}</strong>
        </div>
        <div className="card">
          <div style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>Agotados</div>
          <strong style={{ fontSize: '1.6rem', color: 'var(--color-error)' }}>{data.resumen?.agotados ?? 0}</strong>
        </div>
      </div>

      <form onSubmit={handleSaveProduct} className="card grid-cards">
        <input
          className="input-field"
          placeholder="Código (ej. ALF-01)"
          value={form.codigo}
          onChange={(e) => setForm({ ...form, codigo: e.target.value })}
        />
        <input
          className="input-field"
          placeholder="Nombre del producto *"
          required
          value={form.nombre}
          onChange={(e) => setForm({ ...form, nombre: e.target.value })}
        />
        <input
          className="input-field"
          placeholder="Categoría (ej. Dulces, Bebidas)"
          value={form.categoria}
          onChange={(e) => setForm({ ...form, categoria: e.target.value })}
        />
        <input
          className="input-field"
          type="number"
          step="0.01"
          placeholder="Precio ($ ARS) *"
          required
          value={form.precio}
          onChange={(e) => setForm({ ...form, precio: e.target.value })}
        />
        <input
          className="input-field"
          type="number"
          placeholder="Stock Actual"
          value={form.stock_actual}
          onChange={(e) => setForm({ ...form, stock_actual: e.target.value })}
        />
        <input
          className="input-field"
          type="number"
          placeholder="Stock Mínimo (Alerta)"
          value={form.stock_minimo}
          onChange={(e) => setForm({ ...form, stock_minimo: e.target.value })}
        />
        <button type="submit" className="touch-btn primary">
          {editingId ? 'Guardar Cambios' : '+ Nuevo Producto e Inventario'}
        </button>
      </form>

      <div className="card flex-between" style={{ flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button type="button" className={`nav-tab ${tab === 'all' ? 'selected' : ''}`} onClick={() => setTab('all')}>
            Todos Activos
          </button>
          <button type="button" className={`nav-tab ${tab === 'low_stock' ? 'selected' : ''}`} onClick={() => setTab('low_stock')}>
            ⚠️ Stock Bajo / Agotado
          </button>
          <button type="button" className={`nav-tab ${tab === 'inactive' ? 'selected' : ''}`} onClick={() => setTab('inactive')}>
            Inactivos
          </button>
        </div>
        <input
          className="input-field"
          style={{ maxWidth: '280px' }}
          placeholder="Buscar producto..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="grid-cards">
        {filtered.map((p) => {
          const alertBadge = getAlertBadge(p);
          return (
            <div key={p.id} className="card stack-md">
              <div className="flex-between">
                <div>
                  <strong>{p.nombre}</strong>
                  <div style={{ fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>
                    {p.codigo} {p.categoria ? `• ${p.categoria}` : ''}
                  </div>
                </div>
                {alertBadge && (
                  <span className="badge" style={{ color: alertBadge.color, borderColor: alertBadge.color }}>
                    {alertBadge.label}
                  </span>
                )}
              </div>

              <div className="flex-between">
                <span style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--color-primary)' }}>
                  ${(p.precio_centavos / 100).toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <button type="button" className="touch-btn" onClick={() => handleQuickStock(p, -1)}>
                    -
                  </button>
                  <span style={{ fontWeight: 700, minWidth: '48px', textAlign: 'center' }}>
                    {p.stock_actual} u.
                  </span>
                  <button type="button" className="touch-btn" onClick={() => handleQuickStock(p, 1)}>
                    +
                  </button>
                </div>
              </div>

              <div className="flex-between" style={{ borderTop: '1px solid var(--color-border)', paddingTop: '0.75rem' }}>
                <button type="button" className="touch-btn" onClick={() => handleToggleActive(p)}>
                  {p.activo ? 'Desactivar' : 'Activar'}
                </button>
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  <button
                    type="button"
                    className="touch-btn primary"
                    onClick={() => {
                      setEditingId(p.id);
                      setForm({
                        codigo: p.codigo,
                        nombre: p.nombre,
                        categoria: p.categoria || '',
                        precio: String(p.precio_centavos / 100),
                        stock_actual: String(p.stock_actual),
                        stock_minimo: String(p.stock_minimo),
                      });
                    }}
                  >
                    Editar
                  </button>
                  <button type="button" className="touch-btn danger" onClick={() => handleDeleteProduct(p)}>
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

/**
 * Vista 2: Pedidos, Confirmación de Pago con Comprobante y Ruta de Reparto desde el Local
 */
export function PedidosRepartoView() {
  const [pedidosData, setPedidosData] = useState({ items: [], punto_partida_local: null });
  const [feedback, setFeedback] = useState(null);

  async function loadPedidos() {
    try {
      const res = await apiRequest('/recadito/pedidos');
      setPedidosData(res);
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  useEffect(() => {
    loadPedidos();
  }, []);

  async function handleConfirmPayment(pedidoId) {
    try {
      await apiRequest(`/recadito/pedidos/${pedidoId}/estado`, {
        method: 'PATCH',
        body: { estado_pago: 'APPROVED' },
      });
      setFeedback({ type: 'ok', text: 'Pago confirmado. El pedido pasó a CONFIRMED y descontó stock.' });
      loadPedidos();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  async function handleUpdateOrderStatus(pedidoId, estado) {
    try {
      await apiRequest(`/recadito/pedidos/${pedidoId}/estado`, {
        method: 'PATCH',
        body: { estado },
      });
      loadPedidos();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  const localStart = pedidosData.punto_partida_local;

  return (
    <div className="view-section active stack-md">
      <div className="flex-between">
        <div>
          <h2>🛒 Pedidos y Reparto</h2>
          <p style={{ color: 'var(--color-text-muted)' }}>
            Confirmación de comprobantes de pago y hoja de ruta iniciando desde la ubicación del local.
          </p>
        </div>
      </div>

      {localStart && (
        <div className="card flex-between">
          <div>
            <strong>🏪 Punto de Partida de Ruta (Local): {localStart.nombre}</strong>
            <div style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>
              {localStart.direccion} — GPS: ({localStart.lat}, {localStart.lng})
            </div>
          </div>
          <span className="badge">Inicio de Recorrido</span>
        </div>
      )}

      {feedback && <div className="card">{feedback.text}</div>}

      <div className="grid-cards">
        {(pedidosData.items || []).map((ped) => (
          <div key={ped.id} className="card stack-md">
            <div className="flex-between">
              <strong>Pedido #{ped.numero_pedido}</strong>
              <span className="badge">{ped.estado}</span>
            </div>
            <div style={{ fontSize: '0.88rem' }}>
              <div>👤 Cliente: <strong>{ped.cliente_nombre}</strong> ({ped.cliente_telefono})</div>
              <div>📍 Entrega: {ped.direccion}</div>
              <div>💳 Pago: <strong>{ped.estado_pago === 'APPROVED' ? 'Pago Confirmado ✓' : 'Pago Pendiente ⏳'}</strong></div>
            </div>
            <div className="flex-between">
              <strong style={{ fontSize: '1.2rem', color: 'var(--color-primary)' }}>
                ${(ped.total_centavos / 100).toLocaleString('es-AR', { minimumFractionDigits: 2 })}
              </strong>
              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                {ped.estado_pago !== 'APPROVED' && ped.estado !== 'CANCELLED' && (
                  <button
                    type="button"
                    className="touch-btn primary"
                    onClick={() => handleConfirmPayment(ped.id)}
                  >
                    Confirmar Pago ✅
                  </button>
                )}
                {ped.estado === 'CONFIRMED' && (
                  <button type="button" className="touch-btn" onClick={() => handleUpdateOrderStatus(ped.id, 'PREPARING')}>
                    Preparar
                  </button>
                )}
                {ped.estado === 'PREPARING' && (
                  <button type="button" className="touch-btn" onClick={() => handleUpdateOrderStatus(ped.id, 'DELIVERING')}>
                    En Reparto
                  </button>
                )}
                {ped.estado === 'DELIVERING' && (
                  <button type="button" className="touch-btn primary" onClick={() => handleUpdateOrderStatus(ped.id, 'DELIVERED')}>
                    Entregado
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Vista 3: Recompensas y Tablero de Desafíos (Tareas base protegidas + Tareas PURCHASE / QUESTION)
 */
export function RecompensasView() {
  const [data, setData] = useState({ items: [], tablero_desafios: [] });
  const [titulo, setTitulo] = useState('');
  const [categoria, setCategoria] = useState('QUESTION');
  const [puntos, setPuntos] = useState('30');
  const [opciones, setOpciones] = useState('Opción A, Opción B');
  const [feedback, setFeedback] = useState(null);

  async function loadRewards() {
    try {
      const res = await apiRequest('/recadito/recompensas');
      setData(res);
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  useEffect(() => {
    loadRewards();
  }, []);

  async function handleToggleTask(tarea) {
    try {
      await apiRequest(`/recadito/recompensas/${tarea.id}`, {
        method: 'PATCH',
        body: { habilitada: !tarea.habilitada },
      });
      loadRewards();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  async function handleCreateTask(e) {
    e.preventDefault();
    try {
      const body =
        categoria === 'QUESTION'
          ? {
              titulo,
              categoria: 'QUESTION',
              puntos: Number(puntos),
              pregunta: titulo,
              opciones: opciones.split(',').map((s) => s.trim()).filter(Boolean),
              respuesta_correcta_idx: 0,
            }
          : {
              titulo,
              categoria: 'PURCHASE',
              puntos: Number(puntos),
              product_ids: ['prod-default-1'],
            };

      await apiRequest('/recadito/recompensas', { method: 'POST', body });
      setTitulo('');
      setFeedback({ type: 'ok', text: 'Tarea de recompensa creada.' });
      loadRewards();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  async function handleDeleteTask(tarea) {
    try {
      await apiRequest(`/recadito/recompensas/${tarea.id}`, { method: 'DELETE' });
      loadRewards();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  return (
    <div className="view-section active stack-md">
      <h2>🏆 Recompensas y Tablero de Desafíos (Máx. 5 diarios)</h2>
      {feedback && <div className="card">{feedback.text}</div>}

      <form onSubmit={handleCreateTask} className="card grid-cards">
        <input
          className="input-field"
          placeholder="Título o Pregunta del desafío *"
          required
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
        />
        <select className="input-field" value={categoria} onChange={(e) => setCategoria(e.target.value)}>
          <option value="QUESTION">Categoría: Pregunta</option>
          <option value="PURCHASE">Categoría: Compra de Producto (1-3)</option>
        </select>
        {categoria === 'QUESTION' && (
          <input
            className="input-field"
            placeholder="Respuestas posibles separadas por coma"
            value={opciones}
            onChange={(e) => setOpciones(e.target.value)}
          />
        )}
        <input
          className="input-field"
          type="number"
          placeholder="Puntos *"
          value={puntos}
          onChange={(e) => setPuntos(e.target.value)}
        />
        <button type="submit" className="touch-btn primary">
          + Crear Tarea
        </button>
      </form>

      <div className="stack-md">
        {(data.items || []).map((t) => (
          <div key={t.id} className="card flex-between">
            <div>
              <strong>{t.titulo}</strong> (+{t.puntos} pts)
              <div style={{ fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>
                {t.es_base ? '🔒 Tarea Base (No eliminable)' : `Categoría: ${t.categoria}`}
                {t.uso_unico ? ' • Disponible por única vez' : ' • Reseteo diario'}
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button type="button" className="touch-btn" onClick={() => handleToggleTask(t)}>
                {t.habilitada ? 'Deshabilitar' : 'Habilitar'}
              </button>
              {!t.es_base && (
                <button type="button" className="touch-btn danger" onClick={() => handleDeleteTask(t)}>
                  Eliminar
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function registerRecaditoFrontendModules() {
  registerFrontendModule({
    id: 'productos-inventario',
    label: 'Productos e Inventario',
    icon: '📦',
    roles: ['SUPERVISOR', 'DUENO', 'SOPORTE'],
    component: ProductosInventarioView,
  });

  registerFrontendModule({
    id: 'pedidos-reparto',
    label: 'Pedidos y Reparto',
    icon: '🛒',
    roles: ['OPERADOR', 'SUPERVISOR', 'DUENO', 'SOPORTE'],
    component: PedidosRepartoView,
  });

  registerFrontendModule({
    id: 'recompensas',
    label: 'Recompensas',
    icon: '🏆',
    roles: ['DUENO', 'SOPORTE'],
    component: RecompensasView,
  });
}
