const { uuidv7 } = require('../../core/uuidv7');
const { hashPassword } = require('../../core/crypto');
const { ValidationError, NotFoundError, ForbiddenError } = require('../../core/errors');
const { recordAudit } = require('../audit/audit.module');
const { syncProductAndStockConfig } = require('../products-stock/products-stock.module');

function getStoreStartingPoint(db, empresaId) {
  const empresa = db
    .prepare('SELECT id, nombre, direccion, telefono, config_json FROM empresas WHERE id = ?')
    .get(empresaId);
  let cfg = {};
  try {
    cfg = JSON.parse(empresa?.config_json || '{}');
  } catch {
    cfg = {};
  }
  return {
    nombre: empresa?.nombre || 'Local / Comercio',
    direccion: empresa?.direccion || 'Av. Principal 100 (Local)',
    lat: Number(cfg.lat ?? -31.0145),
    lng: Number(cfg.lng ?? -62.6639),
  };
}

function hydrateOrder(db, pedido) {
  const items = db
    .prepare('SELECT * FROM items_pedido WHERE pedido_id = ? AND empresa_id = ?')
    .all(pedido.id, pedido.empresa_id);

  let pago = null;
  try {
    pago = db
      .prepare('SELECT * FROM pagos WHERE pedido_id = ? AND empresa_id = ?')
      .get(pedido.id, pedido.empresa_id);
  } catch {
    pago = null;
  }

  let creadoPor = null;
  if (pedido.creado_por_usuario_id) {
    creadoPor = db
      .prepare('SELECT id, nombre, rol FROM usuarios WHERE id = ?')
      .get(pedido.creado_por_usuario_id);
  }

  return {
    ...pedido,
    status: pedido.estado,
    total: Number(pedido.total),
    address: pedido.direccion,
    createdAt: pedido.creado_en,
    creado_por: creadoPor || null,
    client: {
      id: pedido.cliente_id,
      name: pedido.cliente_nombre,
      phone: pedido.cliente_telefono,
    },
    items,
    orderItems: items.map((i) => ({
      ...i,
      quantity: i.cantidad,
      unitPrice: Number(i.precio_unitario),
      subtotal: Number(i.subtotal),
      product: {
        id: i.producto_id,
        name: i.producto_nombre,
        price: Number(i.precio_unitario),
      },
    })),
    payment: pago
      ? {
          id: pago.id,
          status: pago.estado,
          amount: Number(pago.monto),
          mpPaymentId: pago.mp_payment_id,
          mpStatus: pago.mp_status,
          receiptUrl: pago.comprobante_url,
        }
      : {
          status: pedido.estado_pago || 'PENDING',
          amount: Number(pedido.total),
          receiptUrl: pedido.comprobante_url || null,
        },
  };
}

const ordersDeliveryModule = {
  name: 'orders-delivery',
  prefix: '/api/v1/pedidos',
  permissions: {
    OPERAR_PEDIDOS: ['CLIENTE', 'OPERADOR', 'SUPERVISOR', 'DUENO', 'SOPORTE'],
    GESTIONAR_PEDIDOS_Y_REPARTO: ['OPERADOR', 'SUPERVISOR', 'DUENO', 'SOPORTE'],
    VER_ENTREGAS_DELIVERY: ['DELIVERY', 'OPERADOR', 'SUPERVISOR', 'DUENO', 'SOPORTE'],
  },
  init(db) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS pedidos (
        id TEXT PRIMARY KEY,
        empresa_id TEXT NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
        numero_pedido TEXT NOT NULL,
        cliente_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
        creado_por_usuario_id TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
        repartidor_id TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
        cliente_nombre TEXT NOT NULL,
        cliente_telefono TEXT NOT NULL,
        estado TEXT NOT NULL DEFAULT 'PENDING' CHECK (estado IN ('PENDING', 'CONFIRMED', 'PREPARING', 'DELIVERING', 'DELIVERED', 'CANCELLED')),
        estado_pago TEXT NOT NULL DEFAULT 'PENDING' CHECK (estado_pago IN ('PENDING', 'APPROVED', 'REJECTED', 'REFUNDED')),
        total REAL NOT NULL DEFAULT 0 CHECK (total >= 0),
        total_centavos INTEGER NOT NULL DEFAULT 0 CHECK (total_centavos >= 0),
        direccion TEXT NOT NULL,
        lat REAL,
        lng REAL,
        notas TEXT,
        comprobante_url TEXT,
        mp_payment_id TEXT,
        mp_status TEXT,
        creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        actualizado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        UNIQUE(empresa_id, numero_pedido)
      );
      CREATE INDEX IF NOT EXISTS idx_pedidos_empresa_estado ON pedidos(empresa_id, estado, creado_en);

      CREATE TABLE IF NOT EXISTS items_pedido (
        id TEXT PRIMARY KEY,
        empresa_id TEXT NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
        pedido_id TEXT NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
        producto_id TEXT NOT NULL REFERENCES productos(id) ON DELETE RESTRICT,
        producto_nombre TEXT NOT NULL,
        cantidad INTEGER NOT NULL CHECK (cantidad > 0),
        precio_unitario REAL NOT NULL CHECK (precio_unitario >= 0),
        precio_unitario_centavos INTEGER NOT NULL CHECK (precio_unitario_centavos >= 0),
        subtotal REAL NOT NULL CHECK (subtotal >= 0),
        subtotal_centavos INTEGER NOT NULL CHECK (subtotal_centavos >= 0),
        creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      );
      CREATE INDEX IF NOT EXISTS idx_items_pedido_empresa ON items_pedido(empresa_id, pedido_id);
    `);

    // Migración incremental segura para bases SQLite preexistentes
    try {
      db.exec('ALTER TABLE pedidos ADD COLUMN creado_por_usuario_id TEXT REFERENCES usuarios(id) ON DELETE SET NULL;');
    } catch {
      // La columna ya existe
    }
  },
  routes: [
    {
      method: 'GET',
      path: '',
      permission: 'OPERAR_PEDIDOS',
      handler: ({ db, actor }) => {
        const rows =
          actor.rol === 'CLIENTE'
            ? db
                .prepare('SELECT * FROM pedidos WHERE empresa_id = ? AND cliente_id = ? ORDER BY creado_en DESC')
                .all(actor.empresa_id, actor.id)
            : db
                .prepare('SELECT * FROM pedidos WHERE empresa_id = ? ORDER BY creado_en DESC')
                .all(actor.empresa_id);

        const items = rows.map((r) => hydrateOrder(db, r));
        return {
          status: 200,
          data: {
            items,
            total: items.length,
            punto_partida_local: getStoreStartingPoint(db, actor.empresa_id),
          },
        };
      },
    },
    {
      method: 'GET',
      path: '/delivery',
      permission: 'VER_ENTREGAS_DELIVERY',
      handler: ({ db, actor }) => {
        if (actor.rol === 'DELIVERY') {
          const rows = db
            .prepare(`
              SELECT id, numero_pedido, estado, total, total_centavos, direccion, lat, lng, cliente_nombre, cliente_telefono, notas
              FROM pedidos
              WHERE empresa_id = ? AND repartidor_id = ? AND estado IN ('CONFIRMED', 'PREPARING', 'DELIVERING')
              ORDER BY creado_en DESC
            `)
            .all(actor.empresa_id, actor.id);

          return {
            status: 200,
            data: {
              items: rows.map((r) => ({
                ...r,
                total: Number(r.total),
                address: r.direccion,
              })),
              total: rows.length,
              punto_partida_local: getStoreStartingPoint(db, actor.empresa_id),
            },
          };
        }

        const rows = db
          .prepare(`
            SELECT * FROM pedidos
            WHERE empresa_id = ? AND estado IN ('PENDING', 'CONFIRMED', 'PREPARING', 'DELIVERING')
            ORDER BY creado_en DESC
          `)
          .all(actor.empresa_id);

        const items = rows.map((r) => hydrateOrder(db, r));
        return {
          status: 200,
          data: {
            items,
            total: items.length,
            punto_partida_local: getStoreStartingPoint(db, actor.empresa_id),
          },
        };
      },
    },
    {
      method: 'GET',
      path: '/:id',
      permission: 'OPERAR_PEDIDOS',
      handler: ({ db, actor, params }) => {
        const pedido = db
          .prepare('SELECT * FROM pedidos WHERE id = ? AND empresa_id = ?')
          .get(params.id, actor.empresa_id);
        if (!pedido) {
          throw new NotFoundError('Pedido no encontrado.');
        }
        if (actor.rol === 'CLIENTE' && pedido.cliente_id !== actor.id) {
          throw new ForbiddenError('No tenés permisos para consultar pedidos de otro cliente.');
        }
        return {
          status: 200,
          data: {
            pedido: hydrateOrder(db, pedido),
            punto_partida_local: getStoreStartingPoint(db, actor.empresa_id),
          },
        };
      },
    },
    {
      method: 'POST',
      path: '',
      permission: 'OPERAR_PEDIDOS',
      handler: ({ db, actor, body }) => {
        const rawItems = Array.isArray(body.items) ? body.items : [];
        if (rawItems.length === 0) {
          throw new ValidationError('El pedido debe incluir al menos un ítem.');
        }

        const now = new Date().toISOString();
        let targetClientId = actor.id;
        let clienteNombre = String(body.cliente_nombre || body.name || actor.nombre || '').trim();
        let clienteTelefono = String(body.cliente_telefono || body.phone || actor.telefono || '').trim();
        let direccion = String(body.direccion || body.address || actor.direccion || '').trim();
        const isStaffOrder = actor.rol !== 'CLIENTE';

        if (isStaffOrder) {
          if (body.cliente_id) {
            const clientRow = db
              .prepare('SELECT * FROM usuarios WHERE id = ? AND empresa_id = ?')
              .get(String(body.cliente_id).trim(), actor.empresa_id);
            if (!clientRow) {
              throw new NotFoundError('El cliente seleccionado no pertenece a esta empresa.');
            }
            targetClientId = clientRow.id;
            clienteNombre = String(body.cliente_nombre || body.name || clientRow.nombre || '').trim();
            clienteTelefono = String(body.cliente_telefono || body.phone || clientRow.telefono || '').trim();
            direccion = String(body.direccion || body.address || clientRow.direccion || '').trim();
          } else if (body.nuevo_cliente && typeof body.nuevo_cliente === 'object') {
            const nc = body.nuevo_cliente;
            const ncNombre = String(nc.nombre || '').trim();
            const ncTel = String(nc.telefono || '').trim();
            const ncDir = String(nc.direccion || body.direccion || body.address || '').trim();
            if (!ncNombre || !ncTel || !ncDir) {
              throw new ValidationError('Para crear un cliente en el pedido, nombre, teléfono y dirección son obligatorios.');
            }
            const ncId = uuidv7();
            const ncEmail = nc.email
              ? String(nc.email).trim().toLowerCase()
              : `cliente.${ncId.slice(-8)}@recadito.local`;
            const ncUsername = nc.email ? ncEmail : `cli_${ncId.slice(-8)}`;
            const ncPass = String(nc.password || ncTel || '1234');

            db.prepare(`
              INSERT INTO usuarios
                (id, empresa_id, nombre, username, email, telefono, direccion, password_hash, rol, activo, creado_en, actualizado_en)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'CLIENTE', 1, ?, ?)
            `).run(
              ncId,
              actor.empresa_id,
              ncNombre,
              ncUsername,
              ncEmail,
              ncTel,
              ncDir,
              hashPassword(ncPass),
              now,
              now
            );

            targetClientId = ncId;
            clienteNombre = ncNombre;
            clienteTelefono = ncTel;
            direccion = ncDir;
          }
        } else {
          // Autocompletado y guardado automático de datos en cuenta del cliente
          if (!actor.telefono || actor.telefono !== clienteTelefono || actor.nombre !== clienteNombre) {
            db.prepare(`
              UPDATE usuarios
              SET nombre = ?, telefono = ?, direccion = COALESCE(?, direccion), actualizado_en = ?
              WHERE id = ?
            `).run(clienteNombre, clienteTelefono, direccion || null, now, actor.id);
          }
        }

        if (!clienteNombre || !clienteTelefono || !direccion) {
          throw new ValidationError(
            'Nombre completo, número de contacto y dirección de entrega son obligatorios.'
          );
        }

        const comprobanteUrl = body.comprobante_url || body.receiptUrl || null;
        let totalCentavos = 0;
        const resolvedItems = [];

        for (const item of rawItems) {
          const prodId = item.producto_id || item.productId;
          const cantidad = Number(item.cantidad ?? item.quantity ?? 0);
          if (!prodId || cantidad <= 0) {
            throw new ValidationError('Cada ítem requiere producto_id y cantidad (> 0).');
          }

          const prod = db
            .prepare('SELECT * FROM productos WHERE id = ? AND empresa_id = ? AND activo = 1')
            .get(prodId, actor.empresa_id);
          if (!prod) {
            throw new NotFoundError(`El producto '${prodId}' no existe o está inactivo.`);
          }

          const subtotalCentavos = prod.precio_centavos * cantidad;
          totalCentavos += subtotalCentavos;

          resolvedItems.push({
            id: uuidv7(),
            producto_id: prod.id,
            producto_nombre: prod.nombre,
            cantidad,
            precio_unitario: prod.precio_centavos / 100,
            precio_unitario_centavos: prod.precio_centavos,
            subtotal: subtotalCentavos / 100,
            subtotal_centavos: subtotalCentavos,
          });
        }

        const pedidoId = uuidv7();
        const numeroPedido = String(
          body.numero_pedido || `REC-${pedidoId.slice(-6).toUpperCase()}`
        );

        db.exec('BEGIN IMMEDIATE TRANSACTION;');
        try {
          db.prepare(`
            INSERT INTO pedidos
              (id, empresa_id, numero_pedido, cliente_id, creado_por_usuario_id, repartidor_id, cliente_nombre, cliente_telefono, estado, estado_pago, total, total_centavos, direccion, lat, lng, notas, comprobante_url, creado_en, actualizado_en)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 'PENDING', ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            pedidoId,
            actor.empresa_id,
            numeroPedido,
            targetClientId,
            actor.id,
            body.repartidor_id || null,
            clienteNombre,
            clienteTelefono,
            totalCentavos / 100,
            totalCentavos,
            direccion,
            body.lat !== undefined ? Number(body.lat) : null,
            body.lng !== undefined ? Number(body.lng) : null,
            body.notas || body.notes || null,
            comprobanteUrl,
            now,
            now
          );

          const itemStmt = db.prepare(`
            INSERT INTO items_pedido
              (id, empresa_id, pedido_id, producto_id, producto_nombre, cantidad, precio_unitario, precio_unitario_centavos, subtotal, subtotal_centavos, creado_en)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `);

          for (const ri of resolvedItems) {
            itemStmt.run(
              ri.id,
              actor.empresa_id,
              pedidoId,
              ri.producto_id,
              ri.producto_nombre,
              ri.cantidad,
              ri.precio_unitario,
              ri.precio_unitario_centavos,
              ri.subtotal,
              ri.subtotal_centavos,
              now
            );
          }

          try {
            db.prepare(`
              INSERT INTO pagos
                (id, empresa_id, pedido_id, estado, monto, monto_centavos, comprobante_url, creado_en, actualizado_en)
              VALUES (?, ?, ?, 'PENDING', ?, ?, ?, ?, ?)
            `).run(
              uuidv7(),
              actor.empresa_id,
              pedidoId,
              totalCentavos / 100,
              totalCentavos,
              comprobanteUrl,
              now,
              now
            );
          } catch {
            // Ignorar si tabla pagos no inicializada
          }

          recordAudit(db, {
            empresaId: actor.empresa_id,
            usuarioId: actor.id,
            rolUsuario: actor.rol,
            modulo: 'ORDERS_DELIVERY',
            accion: isStaffOrder ? 'CREAR_PEDIDO_PERSONAL' : 'CREAR_PEDIDO',
            entidadAfectada: 'pedidos',
            entidadId: pedidoId,
            detalle: {
              numero_pedido: numeroPedido,
              cliente_id: targetClientId,
              creado_por_usuario_id: actor.id,
              creado_por_nombre: actor.nombre,
              total_centavos: totalCentavos,
              items_count: resolvedItems.length,
            },
          });

          db.exec('COMMIT;');
        } catch (err) {
          db.exec('ROLLBACK;');
          throw err;
        }

        const created = db.prepare('SELECT * FROM pedidos WHERE id = ?').get(pedidoId);
        return {
          status: 201,
          data: {
            id: pedidoId,
            pedido: hydrateOrder(db, created),
          },
        };
      },
    },
    {
      method: 'PATCH',
      path: '/:id',
      permission: 'OPERAR_PEDIDOS',
      handler: ({ db, actor, params, body }) => {
        return updateOrderHandler({ db, actor, params, body });
      },
    },
    {
      method: 'PATCH',
      path: '/:id/estado',
      permission: 'GESTIONAR_PEDIDOS_Y_REPARTO',
      handler: ({ db, actor, params, body }) => {
        return updateOrderHandler({ db, actor, params, body });
      },
    },
  ],
};

function updateOrderHandler({ db, actor, params, body }) {
  const pedido = db
    .prepare('SELECT * FROM pedidos WHERE id = ? AND empresa_id = ?')
    .get(params.id, actor.empresa_id);
  if (!pedido) {
    throw new NotFoundError('Pedido no encontrado en la empresa activa.');
  }

  if (actor.rol === 'CLIENTE') {
    if (pedido.cliente_id !== actor.id) {
      throw new ForbiddenError('No podés modificar pedidos de otro cliente.');
    }
    if (
      body.estado ||
      body.status ||
      body.estado_pago ||
      body.paymentStatus ||
      body.repartidor_id !== undefined
    ) {
      throw new ForbiddenError('Solo el personal puede cambiar estados o asignar repartidores.');
    }
  }

  const items = db
    .prepare('SELECT * FROM items_pedido WHERE pedido_id = ? AND empresa_id = ?')
    .all(pedido.id, actor.empresa_id);

  const rawPaymentStatus = body.estado_pago || body.paymentStatus;
  const nextEstadoPago = rawPaymentStatus
    ? String(rawPaymentStatus).trim().toUpperCase()
    : pedido.estado_pago;

  const rawOrderStatus = body.estado || body.status;
  let nextEstado = rawOrderStatus
    ? String(rawOrderStatus).trim().toUpperCase()
    : pedido.estado;

  if (nextEstadoPago === 'APPROVED' && pedido.estado === 'PENDING' && !rawOrderStatus) {
    nextEstado = 'CONFIRMED';
  }

  const nextRepartidorId =
    body.repartidor_id !== undefined ? body.repartidor_id || null : pedido.repartidor_id;
  const nextComprobante =
    body.comprobante_url || body.receiptUrl || pedido.comprobante_url;

  const wasDeducted = ['CONFIRMED', 'PREPARING', 'DELIVERING', 'DELIVERED'].includes(pedido.estado);
  const willBeDeducted = ['CONFIRMED', 'PREPARING', 'DELIVERING', 'DELIVERED'].includes(nextEstado);
  const now = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE TRANSACTION;');
  try {
    if (!wasDeducted && willBeDeducted) {
      for (const item of items) {
        const prod = db
          .prepare('SELECT * FROM productos WHERE id = ? AND empresa_id = ?')
          .get(item.producto_id, actor.empresa_id);
        if (prod) {
          const newStock = Math.max(0, prod.stock_actual - item.cantidad);
          db.prepare(
            'UPDATE productos SET stock_actual = ?, actualizado_en = ? WHERE id = ? AND empresa_id = ?'
          ).run(newStock, now, prod.id, actor.empresa_id);
          const scId = syncProductAndStockConfig(
            db,
            actor.empresa_id,
            prod.id,
            newStock,
            prod.stock_minimo,
            now
          );
          db.prepare(`
            INSERT INTO movimientos_stock (id, empresa_id, stock_config_id, producto_id, usuario_id, tipo, cantidad, motivo, creado_en)
            VALUES (?, ?, ?, ?, ?, 'OUT', ?, ?, ?)
          `).run(
            uuidv7(),
            actor.empresa_id,
            scId,
            prod.id,
            actor.id,
            item.cantidad,
            `Confirmación pedido ${pedido.numero_pedido}`,
            now
          );
        }
      }
    }

    if (wasDeducted && nextEstado === 'CANCELLED') {
      for (const item of items) {
        const prod = db
          .prepare('SELECT * FROM productos WHERE id = ? AND empresa_id = ?')
          .get(item.producto_id, actor.empresa_id);
        if (prod) {
          const newStock = prod.stock_actual + item.cantidad;
          db.prepare(
            'UPDATE productos SET stock_actual = ?, actualizado_en = ? WHERE id = ? AND empresa_id = ?'
          ).run(newStock, now, prod.id, actor.empresa_id);
          const scId = syncProductAndStockConfig(
            db,
            actor.empresa_id,
            prod.id,
            newStock,
            prod.stock_minimo,
            now
          );
          db.prepare(`
            INSERT INTO movimientos_stock (id, empresa_id, stock_config_id, producto_id, usuario_id, tipo, cantidad, motivo, creado_en)
            VALUES (?, ?, ?, ?, ?, 'IN', ?, ?, ?)
          `).run(
            uuidv7(),
            actor.empresa_id,
            scId,
            prod.id,
            actor.id,
            item.cantidad,
            `Cancelación pedido ${pedido.numero_pedido}`,
            now
          );
        }
      }
    }

    db.prepare(`
      UPDATE pedidos
      SET estado = ?, estado_pago = ?, repartidor_id = ?, comprobante_url = ?, actualizado_en = ?
      WHERE id = ? AND empresa_id = ?
    `).run(
      nextEstado,
      nextEstadoPago,
      nextRepartidorId,
      nextComprobante,
      now,
      pedido.id,
      actor.empresa_id
    );

    try {
      db.prepare(`
        UPDATE pagos
        SET estado = ?, comprobante_url = COALESCE(?, comprobante_url), actualizado_en = ?
        WHERE pedido_id = ? AND empresa_id = ?
      `).run(nextEstadoPago, nextComprobante, now, pedido.id, actor.empresa_id);
    } catch {
      // Ignorar si no existe fila en pagos
    }

    const accionAudit =
      nextEstado === 'CANCELLED'
        ? 'ANULAR_PEDIDO'
        : nextEstadoPago === 'APPROVED' && pedido.estado_pago !== 'APPROVED'
          ? 'CONFIRMAR_PAGO_PEDIDO'
          : 'CAMBIO_ESTADO_PEDIDO';

    recordAudit(db, {
      empresaId: actor.empresa_id,
      usuarioId: actor.id,
      rolUsuario: actor.rol,
      modulo: 'ORDERS_DELIVERY',
      accion: accionAudit,
      entidadAfectada: 'pedidos',
      entidadId: pedido.id,
      detalle: {
        numero_pedido: pedido.numero_pedido,
        estado_anterior: pedido.estado,
        estado_nuevo: nextEstado,
        estado_pago: nextEstadoPago,
        repartidor_id: nextRepartidorId,
      },
    });

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  const updated = db.prepare('SELECT * FROM pedidos WHERE id = ?').get(pedido.id);
  return { status: 200, data: { pedido: hydrateOrder(db, updated) } };
}

module.exports = { ordersDeliveryModule, getStoreStartingPoint, hydrateOrder };
