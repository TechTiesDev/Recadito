const { uuidv7 } = require('../../core/uuidv7');
const { PROYECTO } = require('../../core/database');
const { hashPassword } = require('../../core/crypto');
const { ValidationError, NotFoundError, ForbiddenError } = require('../../core/errors');
const { recordAudit } = require('../audit/audit.module');
const { syncProductAndStockConfig } = require('../products-stock/products-stock.module');

function parseJsonSafe(raw) {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

async function getStoreStartingPoint(db, empresaId) {
  const empresa = await db.get(
    'SELECT id, nombre, direccion, telefono, config_json FROM empresas WHERE id = ?',
    [empresaId]
  );
  const cfg = parseJsonSafe(empresa?.config_json);
  return {
    nombre: empresa?.nombre || 'Local / Comercio',
    direccion: empresa?.direccion || 'Av. Principal 100 (Local)',
    lat: Number(cfg.lat ?? -31.0145),
    lng: Number(cfg.lng ?? -62.6639),
  };
}

async function hydrateOrder(db, pedido) {
  const items = await db.all('SELECT * FROM items_pedido WHERE pedido_id = ?', [pedido.id]);

  let pago = null;
  try {
    pago = await db.get(
      'SELECT * FROM pagos WHERE pedido_id = ? AND empresa_id = ?',
      [pedido.id, pedido.empresa_id]
    );
  } catch {
    pago = null;
  }

  let creadoPor = null;
  if (pedido.creado_por_usuario_id) {
    creadoPor = await db.get('SELECT id, nombre, rol FROM usuarios WHERE id = ?', [
      pedido.creado_por_usuario_id,
    ]);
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
  async init(db) {
    if (db.isPostgres) {
      await db.exec(`
        CREATE TABLE IF NOT EXISTS recadito.pedidos (
          id UUID PRIMARY KEY,
          empresa_id UUID NOT NULL REFERENCES core.empresas(id) ON DELETE RESTRICT,
          numero_pedido VARCHAR(60),
          cliente_id UUID NOT NULL REFERENCES core.usuarios(id) ON DELETE RESTRICT,
          creado_por_usuario_id UUID REFERENCES core.usuarios(id) ON DELETE SET NULL,
          repartidor_id UUID REFERENCES core.usuarios(id) ON DELETE SET NULL,
          cliente_nombre VARCHAR(150),
          cliente_telefono VARCHAR(60),
          estado VARCHAR(30) NOT NULL DEFAULT 'PENDING',
          estado_pago VARCHAR(30) NOT NULL DEFAULT 'PENDING',
          total NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (total >= 0),
          total_centavos INTEGER NOT NULL DEFAULT 0 CHECK (total_centavos >= 0),
          direccion VARCHAR(255),
          lat DOUBLE PRECISION,
          lng DOUBLE PRECISION,
          notas TEXT,
          comprobante_url VARCHAR(500),
          mp_payment_id VARCHAR(100),
          mp_status VARCHAR(40),
          creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        ALTER TABLE recadito.pedidos ADD COLUMN IF NOT EXISTS numero_pedido VARCHAR(60);
        ALTER TABLE recadito.pedidos ADD COLUMN IF NOT EXISTS creado_por_usuario_id UUID REFERENCES core.usuarios(id) ON DELETE SET NULL;
        ALTER TABLE recadito.pedidos ADD COLUMN IF NOT EXISTS cliente_nombre VARCHAR(150);
        ALTER TABLE recadito.pedidos ADD COLUMN IF NOT EXISTS cliente_telefono VARCHAR(60);
        ALTER TABLE recadito.pedidos ADD COLUMN IF NOT EXISTS estado_pago VARCHAR(30) NOT NULL DEFAULT 'PENDING';
        ALTER TABLE recadito.pedidos ADD COLUMN IF NOT EXISTS total_centavos INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE recadito.pedidos ADD COLUMN IF NOT EXISTS comprobante_url VARCHAR(500);
        UPDATE recadito.pedidos SET numero_pedido = 'REC-' || UPPER(RIGHT(id::text, 6)) WHERE numero_pedido IS NULL;
        UPDATE recadito.pedidos SET total_centavos = ROUND(total * 100)::INTEGER WHERE total_centavos = 0 AND total > 0;
        CREATE UNIQUE INDEX IF NOT EXISTS idx_pedidos_empresa_numero ON recadito.pedidos(empresa_id, numero_pedido);
        CREATE INDEX IF NOT EXISTS idx_pedidos_empresa_estado ON recadito.pedidos(empresa_id, estado, creado_en);

        CREATE TABLE IF NOT EXISTS recadito.items_pedido (
          id UUID PRIMARY KEY,
          empresa_id UUID REFERENCES core.empresas(id) ON DELETE RESTRICT,
          pedido_id UUID NOT NULL REFERENCES recadito.pedidos(id) ON DELETE CASCADE,
          producto_id UUID NOT NULL REFERENCES recadito.productos(id) ON DELETE RESTRICT,
          producto_nombre VARCHAR(150),
          cantidad INTEGER NOT NULL CHECK (cantidad > 0),
          precio_unitario NUMERIC(14, 2) NOT NULL CHECK (precio_unitario >= 0),
          precio_unitario_centavos INTEGER NOT NULL DEFAULT 0 CHECK (precio_unitario_centavos >= 0),
          subtotal NUMERIC(14, 2) NOT NULL CHECK (subtotal >= 0),
          subtotal_centavos INTEGER NOT NULL DEFAULT 0 CHECK (subtotal_centavos >= 0),
          creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        ALTER TABLE recadito.items_pedido ADD COLUMN IF NOT EXISTS empresa_id UUID REFERENCES core.empresas(id) ON DELETE RESTRICT;
        ALTER TABLE recadito.items_pedido ADD COLUMN IF NOT EXISTS producto_nombre VARCHAR(150);
        ALTER TABLE recadito.items_pedido ADD COLUMN IF NOT EXISTS precio_unitario_centavos INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE recadito.items_pedido ADD COLUMN IF NOT EXISTS subtotal_centavos INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE recadito.items_pedido ADD COLUMN IF NOT EXISTS creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW();
        CREATE INDEX IF NOT EXISTS idx_items_pedido_empresa ON recadito.items_pedido(empresa_id, pedido_id);
      `);
      return;
    }

    await db.exec(`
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

    try {
      await db.exec(
        'ALTER TABLE pedidos ADD COLUMN creado_por_usuario_id TEXT REFERENCES usuarios(id) ON DELETE SET NULL;'
      );
    } catch {
      // La columna ya existe
    }
  },
  routes: [
    {
      method: 'GET',
      path: '',
      permission: 'OPERAR_PEDIDOS',
      handler: async ({ db, actor }) => {
        const rows =
          actor.rol === 'CLIENTE'
            ? await db.all(
                'SELECT * FROM pedidos WHERE empresa_id = ? AND cliente_id = ? ORDER BY creado_en DESC',
                [actor.empresa_id, actor.id]
              )
            : await db.all('SELECT * FROM pedidos WHERE empresa_id = ? ORDER BY creado_en DESC', [
                actor.empresa_id,
              ]);

        const items = [];
        for (const r of rows) {
          items.push(await hydrateOrder(db, r));
        }
        return {
          status: 200,
          data: {
            items,
            total: items.length,
            punto_partida_local: await getStoreStartingPoint(db, actor.empresa_id),
          },
        };
      },
    },
    {
      method: 'GET',
      path: '/delivery',
      permission: 'VER_ENTREGAS_DELIVERY',
      handler: async ({ db, actor }) => {
        if (actor.rol === 'DELIVERY') {
          const rows = await db.all(
            `SELECT id, numero_pedido, estado, total, total_centavos, direccion, lat, lng, cliente_nombre, cliente_telefono, notas
             FROM pedidos
             WHERE empresa_id = ? AND repartidor_id = ? AND estado IN ('CONFIRMED', 'PREPARING', 'DELIVERING')
             ORDER BY creado_en DESC`,
            [actor.empresa_id, actor.id]
          );

          return {
            status: 200,
            data: {
              items: rows.map((r) => ({
                ...r,
                total: Number(r.total),
                address: r.direccion,
              })),
              total: rows.length,
              punto_partida_local: await getStoreStartingPoint(db, actor.empresa_id),
            },
          };
        }

        const rows = await db.all(
          `SELECT * FROM pedidos
           WHERE empresa_id = ? AND estado IN ('PENDING', 'CONFIRMED', 'PREPARING', 'DELIVERING')
           ORDER BY creado_en DESC`,
          [actor.empresa_id]
        );

        const items = [];
        for (const r of rows) {
          items.push(await hydrateOrder(db, r));
        }
        return {
          status: 200,
          data: {
            items,
            total: items.length,
            punto_partida_local: await getStoreStartingPoint(db, actor.empresa_id),
          },
        };
      },
    },
    {
      method: 'GET',
      path: '/:id',
      permission: 'OPERAR_PEDIDOS',
      handler: async ({ db, actor, params }) => {
        const pedido = await db.get('SELECT * FROM pedidos WHERE id = ? AND empresa_id = ?', [
          params.id,
          actor.empresa_id,
        ]);
        if (!pedido) {
          throw new NotFoundError('Pedido no encontrado.');
        }
        if (actor.rol === 'CLIENTE' && pedido.cliente_id !== actor.id) {
          throw new ForbiddenError('No tenés permisos para consultar pedidos de otro cliente.');
        }
        return {
          status: 200,
          data: {
            pedido: await hydrateOrder(db, pedido),
            punto_partida_local: await getStoreStartingPoint(db, actor.empresa_id),
          },
        };
      },
    },
    {
      method: 'POST',
      path: '',
      permission: 'OPERAR_PEDIDOS',
      handler: async ({ db, actor, body }) => {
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
        let pendingNewClient = null;

        if (isStaffOrder) {
          if (body.cliente_id) {
            const clientRow = await db.get(
              'SELECT * FROM usuarios WHERE id = ? AND empresa_id = ?',
              [String(body.cliente_id).trim(), actor.empresa_id]
            );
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

            pendingNewClient = {
              id: ncId,
              nombre: ncNombre,
              username: ncUsername,
              email: ncEmail,
              telefono: ncTel,
              direccion: ncDir,
              passwordHash: hashPassword(ncPass),
            };

            targetClientId = ncId;
            clienteNombre = ncNombre;
            clienteTelefono = ncTel;
            direccion = ncDir;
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

          const prod = await db.get(
            'SELECT * FROM productos WHERE id = ? AND empresa_id = ? AND activo = TRUE',
            [prodId, actor.empresa_id]
          );
          if (!prod) {
            throw new NotFoundError(`El producto '${prodId}' no existe o está inactivo.`);
          }

          const unitCentavos = Number(prod.precio_centavos ?? Math.round(Number(prod.precio || 0) * 100));
          const subtotalCentavos = unitCentavos * cantidad;
          totalCentavos += subtotalCentavos;

          resolvedItems.push({
            id: uuidv7(),
            producto_id: prod.id,
            producto_nombre: prod.nombre,
            cantidad,
            precio_unitario: unitCentavos / 100,
            precio_unitario_centavos: unitCentavos,
            subtotal: subtotalCentavos / 100,
            subtotal_centavos: subtotalCentavos,
          });
        }

        const pedidoId = uuidv7();
        const numeroPedido = String(body.numero_pedido || `REC-${pedidoId.slice(-6).toUpperCase()}`);

        await db.transaction(async () => {
          if (pendingNewClient) {
            await db.run(
              `INSERT INTO usuarios
                 (id, proyecto, empresa_id, nombre, username, email, telefono, direccion, password_hash, rol, activo, creado_en, actualizado_en)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'CLIENTE', TRUE, ?, ?)`,
              [
                pendingNewClient.id,
                PROYECTO,
                actor.empresa_id,
                pendingNewClient.nombre,
                pendingNewClient.username,
                pendingNewClient.email,
                pendingNewClient.telefono,
                pendingNewClient.direccion,
                pendingNewClient.passwordHash,
                now,
                now,
              ]
            );
          } else if (!isStaffOrder) {
            if (!actor.telefono || actor.telefono !== clienteTelefono || actor.nombre !== clienteNombre) {
              await db.run(
                `UPDATE usuarios
                 SET nombre = ?, telefono = ?, direccion = COALESCE(?, direccion), actualizado_en = ?
                 WHERE id = ?`,
                [clienteNombre, clienteTelefono, direccion || null, now, actor.id]
              );
            }
          }

          await db.run(
            `INSERT INTO pedidos
               (id, empresa_id, numero_pedido, cliente_id, creado_por_usuario_id, repartidor_id, cliente_nombre, cliente_telefono, estado, estado_pago, total, total_centavos, direccion, lat, lng, notas, comprobante_url, creado_en, actualizado_en)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 'PENDING', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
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
              now,
            ]
          );

          for (const ri of resolvedItems) {
            await db.run(
              `INSERT INTO items_pedido
                 (id, empresa_id, pedido_id, producto_id, producto_nombre, cantidad, precio_unitario, precio_unitario_centavos, subtotal, subtotal_centavos, creado_en)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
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
                now,
              ]
            );
          }

          try {
            await db.run(
              `INSERT INTO pagos
                 (id, empresa_id, pedido_id, estado, monto, monto_centavos, comprobante_url, creado_en, actualizado_en)
               VALUES (?, ?, ?, 'PENDING', ?, ?, ?, ?, ?)`,
              [
                uuidv7(),
                actor.empresa_id,
                pedidoId,
                totalCentavos / 100,
                totalCentavos,
                comprobanteUrl,
                now,
                now,
              ]
            );
          } catch {
            // Ignorar si tabla pagos no inicializada
          }

          await recordAudit(db, {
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
        });

        const created = await db.get('SELECT * FROM pedidos WHERE id = ?', [pedidoId]);
        return {
          status: 201,
          data: {
            id: pedidoId,
            pedido: await hydrateOrder(db, created),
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

async function updateOrderHandler({ db, actor, params, body }) {
  const pedido = await db.get('SELECT * FROM pedidos WHERE id = ? AND empresa_id = ?', [
    params.id,
    actor.empresa_id,
  ]);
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

  const items = await db.all('SELECT * FROM items_pedido WHERE pedido_id = ?', [pedido.id]);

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

  await db.transaction(async () => {
    if (!wasDeducted && willBeDeducted) {
      for (const item of items) {
        const prod = await db.get('SELECT * FROM productos WHERE id = ? AND empresa_id = ?', [
          item.producto_id,
          actor.empresa_id,
        ]);
        if (prod) {
          const newStock = Math.max(0, Number(prod.stock_actual) - Number(item.cantidad));
          await db.run(
            'UPDATE productos SET stock_actual = ?, actualizado_en = ? WHERE id = ? AND empresa_id = ?',
            [newStock, now, prod.id, actor.empresa_id]
          );
          const scId = await syncProductAndStockConfig(
            db,
            actor.empresa_id,
            prod.id,
            newStock,
            Number(prod.stock_minimo),
            now
          );
          await db.run(
            `INSERT INTO movimientos_stock (id, empresa_id, stock_config_id, producto_id, usuario_id, tipo, cantidad, motivo, creado_en)
             VALUES (?, ?, ?, ?, ?, 'OUT', ?, ?, ?)`,
            [
              uuidv7(),
              actor.empresa_id,
              scId,
              prod.id,
              actor.id,
              Number(item.cantidad),
              `Confirmación pedido ${pedido.numero_pedido}`,
              now,
            ]
          );
        }
      }
    }

    if (wasDeducted && nextEstado === 'CANCELLED') {
      for (const item of items) {
        const prod = await db.get('SELECT * FROM productos WHERE id = ? AND empresa_id = ?', [
          item.producto_id,
          actor.empresa_id,
        ]);
        if (prod) {
          const newStock = Number(prod.stock_actual) + Number(item.cantidad);
          await db.run(
            'UPDATE productos SET stock_actual = ?, actualizado_en = ? WHERE id = ? AND empresa_id = ?',
            [newStock, now, prod.id, actor.empresa_id]
          );
          const scId = await syncProductAndStockConfig(
            db,
            actor.empresa_id,
            prod.id,
            newStock,
            Number(prod.stock_minimo),
            now
          );
          await db.run(
            `INSERT INTO movimientos_stock (id, empresa_id, stock_config_id, producto_id, usuario_id, tipo, cantidad, motivo, creado_en)
             VALUES (?, ?, ?, ?, ?, 'IN', ?, ?, ?)`,
            [
              uuidv7(),
              actor.empresa_id,
              scId,
              prod.id,
              actor.id,
              Number(item.cantidad),
              `Cancelación pedido ${pedido.numero_pedido}`,
              now,
            ]
          );
        }
      }
    }

    await db.run(
      `UPDATE pedidos
       SET estado = ?, estado_pago = ?, repartidor_id = ?, comprobante_url = ?, actualizado_en = ?
       WHERE id = ? AND empresa_id = ?`,
      [
        nextEstado,
        nextEstadoPago,
        nextRepartidorId,
        nextComprobante,
        now,
        pedido.id,
        actor.empresa_id,
      ]
    );

    try {
      await db.run(
        `UPDATE pagos
         SET estado = ?, comprobante_url = COALESCE(?, comprobante_url), actualizado_en = ?
         WHERE pedido_id = ? AND empresa_id = ?`,
        [nextEstadoPago, nextComprobante, now, pedido.id, actor.empresa_id]
      );
    } catch {
      // Ignorar si no existe fila en pagos
    }

    const accionAudit =
      nextEstado === 'CANCELLED'
        ? 'ANULAR_PEDIDO'
        : nextEstadoPago === 'APPROVED' && pedido.estado_pago !== 'APPROVED'
          ? 'CONFIRMAR_PAGO_PEDIDO'
          : 'CAMBIO_ESTADO_PEDIDO';

    await recordAudit(db, {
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
  });

  const updated = await db.get('SELECT * FROM pedidos WHERE id = ?', [pedido.id]);
  return { status: 200, data: { pedido: await hydrateOrder(db, updated) } };
}

module.exports = { ordersDeliveryModule, getStoreStartingPoint, hydrateOrder };
