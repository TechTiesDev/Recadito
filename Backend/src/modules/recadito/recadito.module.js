const { uuidv7 } = require('../../core/uuidv7');
const { ValidationError, NotFoundError, ConflictError } = require('../../core/errors');
const { recordAudit } = require('../audit/audit.module');

const BASE_REWARD_TASKS = [
  {
    codigo: 'instagram_follow',
    titulo: 'Seguir en Instagram',
    categoria: 'BASE',
    puntos: 50,
    es_base: 1,
    uso_unico: 1,
    habilitada: 1,
  },
  {
    codigo: 'instagram_like',
    titulo: 'Darle MG a una publicación',
    categoria: 'BASE',
    puntos: 20,
    es_base: 1,
    uso_unico: 0,
    habilitada: 1,
  },
  {
    codigo: 'instagram_story',
    titulo: 'Ver una historia',
    categoria: 'BASE',
    puntos: 15,
    es_base: 1,
    uso_unico: 0,
    habilitada: 1,
  },
  {
    codigo: 'order_completed',
    titulo: 'Realizar un pedido',
    categoria: 'BASE',
    puntos: 100,
    es_base: 1,
    uso_unico: 0,
    habilitada: 1,
  },
];

function ensureBaseRewardTasks(db, empresaId) {
  const now = new Date().toISOString();
  const checkStmt = db.prepare(
    'SELECT id FROM recompensas_tareas WHERE empresa_id = ? AND codigo = ?'
  );
  const insertStmt = db.prepare(`
    INSERT INTO recompensas_tareas
      (id, empresa_id, codigo, titulo, categoria, puntos, es_base, uso_unico, habilitada, config_json, creado_en, actualizado_en)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '{}', ?, ?)
  `);

  for (const base of BASE_REWARD_TASKS) {
    const exists = checkStmt.get(empresaId, base.codigo);
    if (!exists) {
      insertStmt.run(
        uuidv7(),
        empresaId,
        base.codigo,
        base.titulo,
        base.categoria,
        base.puntos,
        base.es_base,
        base.uso_unico,
        base.habilitada,
        now,
        now
      );
    }
  }
}

const recaditoModule = {
  name: 'recadito',
  prefix: '/api/v1/recadito',
  permissions: {
    VER_CATALOGO_RECADITO: ['CLIENTE', 'OPERADOR', 'SUPERVISOR', 'DUENO', 'SOPORTE'],
    GESTIONAR_CATALOGO_RECADITO: ['SUPERVISOR', 'DUENO', 'SOPORTE'],
    OPERAR_PEDIDOS_RECADITO: ['CLIENTE', 'OPERADOR', 'SUPERVISOR', 'DUENO', 'SOPORTE'],
    ADMINISTRAR_PEDIDOS_RECADITO: ['OPERADOR', 'SUPERVISOR', 'DUENO', 'SOPORTE'],
    GESTIONAR_RECOMPENSAS_RECADITO: ['DUENO', 'SOPORTE'],
  },
  init(db) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS productos (
        id TEXT PRIMARY KEY,
        empresa_id TEXT NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
        codigo TEXT NOT NULL,
        nombre TEXT NOT NULL,
        categoria TEXT,
        precio_centavos INTEGER NOT NULL DEFAULT 0 CHECK (precio_centavos >= 0),
        imagen_url TEXT,
        stock_actual INTEGER NOT NULL DEFAULT 0 CHECK (stock_actual >= 0),
        stock_minimo INTEGER NOT NULL DEFAULT 0 CHECK (stock_minimo >= 0),
        activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
        creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        actualizado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        UNIQUE(empresa_id, codigo)
      );
      CREATE INDEX IF NOT EXISTS idx_productos_empresa_activo ON productos(empresa_id, activo, categoria);

      CREATE TABLE IF NOT EXISTS movimientos_stock (
        id TEXT PRIMARY KEY,
        empresa_id TEXT NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
        producto_id TEXT NOT NULL REFERENCES productos(id) ON DELETE RESTRICT,
        usuario_id TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
        tipo TEXT NOT NULL CHECK (tipo IN ('IN', 'OUT', 'ADJUSTMENT')),
        cantidad INTEGER NOT NULL,
        motivo TEXT,
        creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      );
      CREATE INDEX IF NOT EXISTS idx_mov_stock_empresa_prod ON movimientos_stock(empresa_id, producto_id, creado_en);

      CREATE TABLE IF NOT EXISTS pedidos (
        id TEXT PRIMARY KEY,
        empresa_id TEXT NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
        numero_pedido TEXT NOT NULL,
        cliente_id TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
        cliente_nombre TEXT NOT NULL,
        cliente_telefono TEXT NOT NULL,
        direccion TEXT NOT NULL,
        lat REAL,
        lng REAL,
        notas TEXT,
        estado TEXT NOT NULL DEFAULT 'PENDING' CHECK (estado IN ('PENDING', 'CONFIRMED', 'PREPARING', 'DELIVERING', 'DELIVERED', 'CANCELLED')),
        estado_pago TEXT NOT NULL DEFAULT 'PENDING' CHECK (estado_pago IN ('PENDING', 'APPROVED', 'REJECTED', 'REFUNDED')),
        comprobante_url TEXT,
        total_centavos INTEGER NOT NULL DEFAULT 0 CHECK (total_centavos >= 0),
        creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        actualizado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        UNIQUE(empresa_id, numero_pedido)
      );
      CREATE INDEX IF NOT EXISTS idx_pedidos_empresa_estado ON pedidos(empresa_id, estado, creado_en);

      CREATE TABLE IF NOT EXISTS pedidos_items (
        id TEXT PRIMARY KEY,
        empresa_id TEXT NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
        pedido_id TEXT NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
        producto_id TEXT NOT NULL REFERENCES productos(id) ON DELETE RESTRICT,
        producto_nombre TEXT NOT NULL,
        cantidad INTEGER NOT NULL CHECK (cantidad > 0),
        precio_unitario_centavos INTEGER NOT NULL CHECK (precio_unitario_centavos >= 0),
        subtotal_centavos INTEGER NOT NULL CHECK (subtotal_centavos >= 0),
        creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      );
      CREATE INDEX IF NOT EXISTS idx_pedidos_items_empresa_pedido ON pedidos_items(empresa_id, pedido_id);

      CREATE TABLE IF NOT EXISTS recompensas_tareas (
        id TEXT PRIMARY KEY,
        empresa_id TEXT NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
        codigo TEXT NOT NULL,
        titulo TEXT NOT NULL,
        categoria TEXT NOT NULL DEFAULT 'BASE' CHECK (categoria IN ('BASE', 'PURCHASE', 'QUESTION')),
        puntos INTEGER NOT NULL DEFAULT 10 CHECK (puntos >= 0),
        es_base INTEGER NOT NULL DEFAULT 0 CHECK (es_base IN (0, 1)),
        uso_unico INTEGER NOT NULL DEFAULT 0 CHECK (uso_unico IN (0, 1)),
        habilitada INTEGER NOT NULL DEFAULT 1 CHECK (habilitada IN (0, 1)),
        config_json TEXT NOT NULL DEFAULT '{}',
        creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        actualizado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        UNIQUE(empresa_id, codigo)
      );
      CREATE INDEX IF NOT EXISTS idx_recompensas_empresa_hab ON recompensas_tareas(empresa_id, habilitada);
    `);
  },
  routes: [
    // =========================================================================
    // 1. PRODUCTOS E INVENTARIO UNIFICADOS
    // =========================================================================
    {
      method: 'GET',
      path: '/productos',
      permission: 'VER_CATALOGO_RECADITO',
      handler: ({ db, actor, query }) => {
        const includeInactive = query.get('include_inactive') === 'true';
        const items = includeInactive
          ? db
              .prepare('SELECT * FROM productos WHERE empresa_id = ? ORDER BY creado_en DESC')
              .all(actor.empresa_id)
          : db
              .prepare('SELECT * FROM productos WHERE empresa_id = ? AND activo = 1 ORDER BY creado_en DESC')
              .all(actor.empresa_id);

        const activeItems = items.filter((p) => p.activo === 1);
        const agotados = activeItems.filter((p) => p.stock_actual <= 0).length;
        const stockBajo = activeItems.filter(
          (p) => p.stock_actual > 0 && p.stock_actual <= p.stock_minimo
        ).length;
        const stockNormal = activeItems.length - agotados - stockBajo;

        return {
          status: 200,
          data: {
            items,
            total: items.length,
            resumen: {
              total_activos: activeItems.length,
              stock_normal: stockNormal,
              stock_bajo: stockBajo,
              agotados,
            },
          },
        };
      },
    },
    {
      method: 'POST',
      path: '/productos',
      permission: 'GESTIONAR_CATALOGO_RECADITO',
      handler: ({ db, actor, body }) => {
        const nombre = String(body.nombre || '').trim();
        const codigo = String(
          body.codigo || `PROD-${Date.now().toString(36).toUpperCase()}`
        )
          .trim()
          .toUpperCase();
        const categoria = body.categoria ? String(body.categoria).trim() : null;
        const precioCentavos = Number(body.precio_centavos ?? Math.round(Number(body.precio || 0) * 100));
        const stockActual = Number(body.stock_actual ?? 0);
        const stockMinimo = Number(body.stock_minimo ?? 0);
        const imagenUrl = body.imagen_url ? String(body.imagen_url).trim() : null;

        if (!nombre || Number.isNaN(precioCentavos) || precioCentavos < 0) {
          throw new ValidationError('nombre y precio_centavos (>= 0) son obligatorios.');
        }
        if (stockActual < 0 || stockMinimo < 0) {
          throw new ValidationError('Los valores de stock no pueden ser negativos.');
        }

        const dup = db
          .prepare('SELECT id FROM productos WHERE empresa_id = ? AND codigo = ?')
          .get(actor.empresa_id, codigo);
        if (dup) {
          throw new ConflictError(`Ya existe un producto con el código '${codigo}' en esta empresa.`);
        }

        const id = uuidv7();
        const now = new Date().toISOString();

        db.prepare(`
          INSERT INTO productos
            (id, empresa_id, codigo, nombre, categoria, precio_centavos, imagen_url, stock_actual, stock_minimo, activo, creado_en, actualizado_en)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
        `).run(
          id,
          actor.empresa_id,
          codigo,
          nombre,
          categoria,
          precioCentavos,
          imagenUrl,
          stockActual,
          stockMinimo,
          now,
          now
        );

        if (stockActual > 0) {
          db.prepare(`
            INSERT INTO movimientos_stock (id, empresa_id, producto_id, usuario_id, tipo, cantidad, motivo, creado_en)
            VALUES (?, ?, ?, ?, 'IN', ?, 'Stock inicial de alta', ?)
          `).run(uuidv7(), actor.empresa_id, id, actor.id, stockActual, now);
        }

        recordAudit(db, {
          empresaId: actor.empresa_id,
          usuarioId: actor.id,
          rolUsuario: actor.rol,
          modulo: 'RECADITO_PRODUCTOS',
          accion: 'ALTA_PRODUCTO',
          entidadAfectada: 'productos',
          entidadId: id,
          detalle: { codigo, nombre, precio_centavos: precioCentavos, stock_actual: stockActual },
        });

        const producto = db.prepare('SELECT * FROM productos WHERE id = ?').get(id);
        return { status: 201, data: { producto } };
      },
    },
    {
      method: 'PATCH',
      path: '/productos/:id',
      permission: 'GESTIONAR_CATALOGO_RECADITO',
      handler: ({ db, actor, params, body }) => {
        const target = db
          .prepare('SELECT * FROM productos WHERE id = ? AND empresa_id = ?')
          .get(params.id, actor.empresa_id);
        if (!target) {
          throw new NotFoundError('Producto no encontrado en la empresa activa.');
        }

        const nextNombre = body.nombre !== undefined ? String(body.nombre).trim() : target.nombre;
        const nextCategoria =
          body.categoria !== undefined ? (body.categoria ? String(body.categoria).trim() : null) : target.categoria;
        const nextPrecio =
          body.precio_centavos !== undefined
            ? Number(body.precio_centavos)
            : body.precio !== undefined
              ? Math.round(Number(body.precio) * 100)
              : target.precio_centavos;
        const nextStockActual =
          body.stock_actual !== undefined ? Number(body.stock_actual) : target.stock_actual;
        const nextStockMinimo =
          body.stock_minimo !== undefined ? Number(body.stock_minimo) : target.stock_minimo;
        const nextActivo =
          body.activo !== undefined ? (body.activo ? 1 : 0) : target.activo;
        const now = new Date().toISOString();

        if (!nextNombre || Number.isNaN(nextPrecio) || nextPrecio < 0 || nextStockActual < 0 || nextStockMinimo < 0) {
          throw new ValidationError('Datos inválidos para actualizar el producto o inventario.');
        }

        db.prepare(`
          UPDATE productos
          SET nombre = ?, categoria = ?, precio_centavos = ?, stock_actual = ?, stock_minimo = ?, activo = ?, actualizado_en = ?
          WHERE id = ? AND empresa_id = ?
        `).run(
          nextNombre,
          nextCategoria,
          nextPrecio,
          nextStockActual,
          nextStockMinimo,
          nextActivo,
          now,
          target.id,
          actor.empresa_id
        );

        if (nextStockActual !== target.stock_actual) {
          db.prepare(`
            INSERT INTO movimientos_stock (id, empresa_id, producto_id, usuario_id, tipo, cantidad, motivo, creado_en)
            VALUES (?, ?, ?, ?, 'ADJUSTMENT', ?, 'Ajuste directo en Productos e Inventario', ?)
          `).run(
            uuidv7(),
            actor.empresa_id,
            target.id,
            actor.id,
            nextStockActual - target.stock_actual,
            now
          );
        }

        recordAudit(db, {
          empresaId: actor.empresa_id,
          usuarioId: actor.id,
          rolUsuario: actor.rol,
          modulo: 'RECADITO_PRODUCTOS',
          accion: 'ACTUALIZAR_PRODUCTO_STOCK',
          entidadAfectada: 'productos',
          entidadId: target.id,
          detalle: {
            nombre: nextNombre,
            stock_anterior: target.stock_actual,
            stock_actual: nextStockActual,
            activo: Boolean(nextActivo),
          },
        });

        const producto = db.prepare('SELECT * FROM productos WHERE id = ?').get(target.id);
        return { status: 200, data: { producto } };
      },
    },
    {
      method: 'DELETE',
      path: '/productos/:id',
      permission: 'GESTIONAR_CATALOGO_RECADITO',
      handler: ({ db, actor, params }) => {
        const target = db
          .prepare('SELECT * FROM productos WHERE id = ? AND empresa_id = ?')
          .get(params.id, actor.empresa_id);
        if (!target) {
          throw new NotFoundError('Producto no encontrado en la empresa activa.');
        }

        const usedCount = db
          .prepare('SELECT COUNT(*) AS total FROM pedidos_items WHERE producto_id = ? AND empresa_id = ?')
          .get(target.id, actor.empresa_id).total;

        if (usedCount > 0) {
          const now = new Date().toISOString();
          db.prepare('UPDATE productos SET activo = 0, actualizado_en = ? WHERE id = ?').run(
            now,
            target.id
          );
          recordAudit(db, {
            empresaId: actor.empresa_id,
            usuarioId: actor.id,
            rolUsuario: actor.rol,
            modulo: 'RECADITO_PRODUCTOS',
            accion: 'DESACTIVAR_PRODUCTO_HISTORICO',
            entidadAfectada: 'productos',
            entidadId: target.id,
            detalle: { codigo: target.codigo, ventas_asociadas: usedCount },
          });
          return {
            status: 200,
            data: {
              deleted_id: target.id,
              soft_deleted: true,
              detail: 'El producto fue desactivado para proteger el historial de pedidos.',
            },
          };
        }

        db.prepare('DELETE FROM movimientos_stock WHERE producto_id = ? AND empresa_id = ?').run(
          target.id,
          actor.empresa_id
        );
        db.prepare('DELETE FROM productos WHERE id = ? AND empresa_id = ?').run(
          target.id,
          actor.empresa_id
        );

        recordAudit(db, {
          empresaId: actor.empresa_id,
          usuarioId: actor.id,
          rolUsuario: actor.rol,
          modulo: 'RECADITO_PRODUCTOS',
          accion: 'ELIMINAR_PRODUCTO',
          entidadAfectada: 'productos',
          entidadId: target.id,
          detalle: { codigo: target.codigo, nombre: target.nombre },
        });

        return { status: 200, data: { deleted_id: target.id, soft_deleted: false } };
      },
    },

    // =========================================================================
    // 2. PEDIDOS, CONFIRMACIÓN DE PAGO Y RUTA DE REPARTO DESDE EL LOCAL
    // =========================================================================
    {
      method: 'GET',
      path: '/pedidos',
      permission: 'OPERAR_PEDIDOS_RECADITO',
      handler: ({ db, actor }) => {
        const pedidos = db
          .prepare('SELECT * FROM pedidos WHERE empresa_id = ? ORDER BY creado_en DESC')
          .all(actor.empresa_id);
        const itemsStmt = db.prepare(
          'SELECT * FROM pedidos_items WHERE pedido_id = ? AND empresa_id = ?'
        );
        const enriched = pedidos.map((p) => ({
          ...p,
          items: itemsStmt.all(p.id, actor.empresa_id),
        }));

        const empresa = db
          .prepare('SELECT id, nombre, direccion, telefono, config_json FROM empresas WHERE id = ?')
          .get(actor.empresa_id);
        let config = {};
        try {
          config = JSON.parse(empresa?.config_json || '{}');
        } catch {
          config = {};
        }

        return {
          status: 200,
          data: {
            items: enriched,
            total: enriched.length,
            punto_partida_local: {
              nombre: empresa?.nombre || 'Local / Comercio',
              direccion: empresa?.direccion || 'Ubicación del Local',
              lat: Number(config.lat ?? -31.0145),
              lng: Number(config.lng ?? -62.6639),
            },
          },
        };
      },
    },
    {
      method: 'POST',
      path: '/pedidos',
      permission: 'OPERAR_PEDIDOS_RECADITO',
      handler: ({ db, actor, body }) => {
        const rawItems = Array.isArray(body.items) ? body.items : [];
        if (rawItems.length === 0) {
          throw new ValidationError('El pedido debe contener al menos un producto.');
        }

        // Autocompletar con nombre y teléfono de la cuenta del usuario si no se especifican, y guardar en perfil si faltaba
        const clienteNombre = String(body.cliente_nombre || actor.nombre || '').trim();
        const clienteTelefono = String(body.cliente_telefono || actor.telefono || '').trim();
        const direccion = String(body.direccion || actor.direccion || '').trim();

        if (!clienteNombre || !clienteTelefono || !direccion) {
          throw new ValidationError(
            'cliente_nombre, cliente_telefono y direccion son obligatorios para realizar el pedido.'
          );
        }

        if (!actor.telefono || actor.nombre !== clienteNombre) {
          db.prepare(
            'UPDATE usuarios SET nombre = ?, telefono = ?, direccion = COALESCE(?, direccion), actualizado_en = ? WHERE id = ?'
          ).run(
            clienteNombre,
            clienteTelefono,
            direccion,
            new Date().toISOString(),
            actor.id
          );
        }

        const pedidoId = uuidv7();
        const numeroPedido = String(
          body.numero_pedido || `REC-${pedidoId.slice(-6).toUpperCase()}`
        );
        const now = new Date().toISOString();

        let totalCentavos = 0;
        const resolvedItems = [];

        for (const item of rawItems) {
          const prod = db
            .prepare('SELECT * FROM productos WHERE id = ? AND empresa_id = ? AND activo = 1')
            .get(item.producto_id, actor.empresa_id);
          if (!prod) {
            throw new NotFoundError(`Producto '${item.producto_id}' no encontrado o inactivo.`);
          }
          const cantidad = Number(item.cantidad || 0);
          if (cantidad <= 0) {
            throw new ValidationError('La cantidad de cada ítem debe ser mayor a 0.');
          }
          const subtotal = prod.precio_centavos * cantidad;
          totalCentavos += subtotal;
          resolvedItems.push({
            id: uuidv7(),
            producto_id: prod.id,
            producto_nombre: prod.nombre,
            cantidad,
            precio_unitario_centavos: prod.precio_centavos,
            subtotal_centavos: subtotal,
          });
        }

        db.exec('BEGIN IMMEDIATE TRANSACTION;');
        try {
          db.prepare(`
            INSERT INTO pedidos
              (id, empresa_id, numero_pedido, cliente_id, cliente_nombre, cliente_telefono, direccion, lat, lng, notas, estado, estado_pago, comprobante_url, total_centavos, creado_en, actualizado_en)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 'PENDING', ?, ?, ?, ?)
          `).run(
            pedidoId,
            actor.empresa_id,
            numeroPedido,
            actor.id,
            clienteNombre,
            clienteTelefono,
            direccion,
            body.lat !== undefined ? Number(body.lat) : null,
            body.lng !== undefined ? Number(body.lng) : null,
            body.notas || null,
            body.comprobante_url || null,
            totalCentavos,
            now,
            now
          );

          const insertItemStmt = db.prepare(`
            INSERT INTO pedidos_items
              (id, empresa_id, pedido_id, producto_id, producto_nombre, cantidad, precio_unitario_centavos, subtotal_centavos, creado_en)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          `);

          for (const ri of resolvedItems) {
            insertItemStmt.run(
              ri.id,
              actor.empresa_id,
              pedidoId,
              ri.producto_id,
              ri.producto_nombre,
              ri.cantidad,
              ri.precio_unitario_centavos,
              ri.subtotal_centavos,
              now
            );
          }

          recordAudit(db, {
            empresaId: actor.empresa_id,
            usuarioId: actor.id,
            rolUsuario: actor.rol,
            modulo: 'RECADITO_PEDIDOS',
            accion: 'CREAR_PEDIDO',
            entidadAfectada: 'pedidos',
            entidadId: pedidoId,
            detalle: {
              numero_pedido: numeroPedido,
              total_centavos: totalCentavos,
              items: resolvedItems.length,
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
            pedido: {
              ...created,
              items: resolvedItems,
            },
          },
        };
      },
    },
    {
      method: 'PATCH',
      path: '/pedidos/:id/estado',
      permission: 'ADMINISTRAR_PEDIDOS_RECADITO',
      handler: ({ db, actor, params, body }) => {
        const pedido = db
          .prepare('SELECT * FROM pedidos WHERE id = ? AND empresa_id = ?')
          .get(params.id, actor.empresa_id);
        if (!pedido) {
          throw new NotFoundError('Pedido no encontrado en la empresa activa.');
        }

        const items = db
          .prepare('SELECT * FROM pedidos_items WHERE pedido_id = ? AND empresa_id = ?')
          .all(pedido.id, actor.empresa_id);

        const nextEstadoPago = body.estado_pago
          ? String(body.estado_pago).trim().toUpperCase()
          : pedido.estado_pago;
        let nextEstado = body.estado
          ? String(body.estado).trim().toUpperCase()
          : pedido.estado;

        // Si el admin confirma el pago antes de la preparación, promover PENDING -> CONFIRMED
        if (nextEstadoPago === 'APPROVED' && pedido.estado === 'PENDING' && !body.estado) {
          nextEstado = 'CONFIRMED';
        }

        const wasDeducted = ['CONFIRMED', 'PREPARING', 'DELIVERING', 'DELIVERED'].includes(
          pedido.estado
        );
        const willBeDeducted = ['CONFIRMED', 'PREPARING', 'DELIVERING', 'DELIVERED'].includes(
          nextEstado
        );
        const now = new Date().toISOString();

        db.exec('BEGIN IMMEDIATE TRANSACTION;');
        try {
          // Descontar stock al pasar de PENDING a CONFIRMED
          if (!wasDeducted && willBeDeducted) {
            for (const item of items) {
              db.prepare(
                'UPDATE productos SET stock_actual = MAX(0, stock_actual - ?), actualizado_en = ? WHERE id = ? AND empresa_id = ?'
              ).run(item.cantidad, now, item.producto_id, actor.empresa_id);
              db.prepare(`
                INSERT INTO movimientos_stock (id, empresa_id, producto_id, usuario_id, tipo, cantidad, motivo, creado_en)
                VALUES (?, ?, ?, ?, 'OUT', ?, ?, ?)
              `).run(
                uuidv7(),
                actor.empresa_id,
                item.producto_id,
                actor.id,
                item.cantidad,
                `Confirmación pedido ${pedido.numero_pedido}`,
                now
              );
            }
          }

          // Restaurar stock si se anula un pedido ya confirmado
          if (wasDeducted && nextEstado === 'CANCELLED') {
            for (const item of items) {
              db.prepare(
                'UPDATE productos SET stock_actual = stock_actual + ?, actualizado_en = ? WHERE id = ? AND empresa_id = ?'
              ).run(item.cantidad, now, item.producto_id, actor.empresa_id);
              db.prepare(`
                INSERT INTO movimientos_stock (id, empresa_id, producto_id, usuario_id, tipo, cantidad, motivo, creado_en)
                VALUES (?, ?, ?, ?, 'IN', ?, ?, ?)
              `).run(
                uuidv7(),
                actor.empresa_id,
                item.producto_id,
                actor.id,
                item.cantidad,
                `Anulación pedido ${pedido.numero_pedido}`,
                now
              );
            }
          }

          db.prepare(`
            UPDATE pedidos
            SET estado = ?, estado_pago = ?, comprobante_url = COALESCE(?, comprobante_url), actualizado_en = ?
            WHERE id = ? AND empresa_id = ?
          `).run(
            nextEstado,
            nextEstadoPago,
            body.comprobante_url || null,
            now,
            pedido.id,
            actor.empresa_id
          );

          recordAudit(db, {
            empresaId: actor.empresa_id,
            usuarioId: actor.id,
            rolUsuario: actor.rol,
            modulo: 'RECADITO_PEDIDOS',
            accion:
              nextEstado === 'CANCELLED'
                ? 'ANULAR_PEDIDO'
                : nextEstadoPago === 'APPROVED' && pedido.estado_pago !== 'APPROVED'
                  ? 'CONFIRMAR_PAGO_PEDIDO'
                  : 'CAMBIO_ESTADO_PEDIDO',
            entidadAfectada: 'pedidos',
            entidadId: pedido.id,
            detalle: {
              numero_pedido: pedido.numero_pedido,
              estado_anterior: pedido.estado,
              estado_nuevo: nextEstado,
              estado_pago: nextEstadoPago,
            },
          });

          db.exec('COMMIT;');
        } catch (err) {
          db.exec('ROLLBACK;');
          throw err;
        }

        const updated = db.prepare('SELECT * FROM pedidos WHERE id = ?').get(pedido.id);
        return { status: 200, data: { pedido: { ...updated, items } } };
      },
    },

    // =========================================================================
    // 3. RECOMPENSAS Y TABLERO DE DESAFÍOS (MÁX. 5 TAREAS)
    // =========================================================================
    {
      method: 'GET',
      path: '/recompensas',
      permission: 'VER_CATALOGO_RECADITO',
      handler: ({ db, actor }) => {
        ensureBaseRewardTasks(db, actor.empresa_id);
        const tareas = db
          .prepare('SELECT * FROM recompensas_tareas WHERE empresa_id = ? ORDER BY es_base DESC, creado_en ASC')
          .all(actor.empresa_id)
          .map((t) => ({
            ...t,
            es_base: Boolean(t.es_base),
            uso_unico: Boolean(t.uso_unico),
            habilitada: Boolean(t.habilitada),
            config: JSON.parse(t.config_json || '{}'),
          }));

        const tableroDesafios = tareas.filter((t) => t.habilitada).slice(0, 5);
        return {
          status: 200,
          data: {
            items: tareas,
            tablero_desafios: tableroDesafios,
            total: tareas.length,
          },
        };
      },
    },
    {
      method: 'POST',
      path: '/recompensas',
      permission: 'GESTIONAR_RECOMPENSAS_RECADITO',
      handler: ({ db, actor, body }) => {
        ensureBaseRewardTasks(db, actor.empresa_id);
        const titulo = String(body.titulo || '').trim();
        const categoria = String(body.categoria || 'PURCHASE').trim().toUpperCase();
        const puntos = Number(body.puntos ?? 25);

        if (!titulo || !['PURCHASE', 'QUESTION'].includes(categoria) || puntos < 0) {
          throw new ValidationError(
            "titulo, categoria ('PURCHASE' o 'QUESTION') y puntos (>= 0) son obligatorios."
          );
        }

        const configObj = {};
        if (categoria === 'PURCHASE') {
          const productIds = Array.isArray(body.product_ids) ? body.product_ids.slice(0, 3) : [];
          if (productIds.length === 0 || productIds.length > 3) {
            throw new ValidationError('Las tareas de compra requieren entre 1 y 3 productos del catálogo.');
          }
          configObj.product_ids = productIds;
        } else if (categoria === 'QUESTION') {
          const pregunta = String(body.pregunta || titulo).trim();
          const opciones = Array.isArray(body.opciones) ? body.opciones.filter(Boolean) : [];
          if (opciones.length < 2) {
            throw new ValidationError('Las tareas de pregunta requieren al menos 2 respuestas posibles.');
          }
          configObj.pregunta = pregunta;
          configObj.opciones = opciones;
          configObj.respuesta_correcta_idx = Number(body.respuesta_correcta_idx ?? 0);
        }

        const id = uuidv7();
        const codigo = String(body.codigo || `TASK-${id.slice(-6).toUpperCase()}`);
        const now = new Date().toISOString();

        db.prepare(`
          INSERT INTO recompensas_tareas
            (id, empresa_id, codigo, titulo, categoria, puntos, es_base, uso_unico, habilitada, config_json, creado_en, actualizado_en)
          VALUES (?, ?, ?, ?, ?, ?, 0, 0, 1, ?, ?, ?)
        `).run(
          id,
          actor.empresa_id,
          codigo,
          titulo,
          categoria,
          puntos,
          JSON.stringify(configObj),
          now,
          now
        );

        recordAudit(db, {
          empresaId: actor.empresa_id,
          usuarioId: actor.id,
          rolUsuario: actor.rol,
          modulo: 'RECADITO_RECOMPENSAS',
          accion: 'CREAR_TAREA_RECOMPENSA',
          entidadAfectada: 'recompensas_tareas',
          entidadId: id,
          detalle: { codigo, titulo, categoria, puntos },
        });

        const created = db.prepare('SELECT * FROM recompensas_tareas WHERE id = ?').get(id);
        return {
          status: 201,
          data: {
            tarea: {
              ...created,
              es_base: Boolean(created.es_base),
              uso_unico: Boolean(created.uso_unico),
              habilitada: Boolean(created.habilitada),
              config: configObj,
            },
          },
        };
      },
    },
    {
      method: 'PATCH',
      path: '/recompensas/:id',
      permission: 'GESTIONAR_RECOMPENSAS_RECADITO',
      handler: ({ db, actor, params, body }) => {
        const tarea = db
          .prepare('SELECT * FROM recompensas_tareas WHERE id = ? AND empresa_id = ?')
          .get(params.id, actor.empresa_id);
        if (!tarea) {
          throw new NotFoundError('Tarea de recompensa no encontrada.');
        }

        const nextTitulo = body.titulo !== undefined ? String(body.titulo).trim() : tarea.titulo;
        const nextPuntos = body.puntos !== undefined ? Number(body.puntos) : tarea.puntos;
        const nextHabilitada =
          body.habilitada !== undefined ? (body.habilitada ? 1 : 0) : tarea.habilitada;
        const now = new Date().toISOString();

        db.prepare(`
          UPDATE recompensas_tareas
          SET titulo = ?, puntos = ?, habilitada = ?, actualizado_en = ?
          WHERE id = ? AND empresa_id = ?
        `).run(nextTitulo, nextPuntos, nextHabilitada, now, tarea.id, actor.empresa_id);

        recordAudit(db, {
          empresaId: actor.empresa_id,
          usuarioId: actor.id,
          rolUsuario: actor.rol,
          modulo: 'RECADITO_RECOMPENSAS',
          accion: 'ACTUALIZAR_TAREA_RECOMPENSA',
          entidadAfectada: 'recompensas_tareas',
          entidadId: tarea.id,
          detalle: { titulo: nextTitulo, puntos: nextPuntos, habilitada: Boolean(nextHabilitada) },
        });

        const updated = db.prepare('SELECT * FROM recompensas_tareas WHERE id = ?').get(tarea.id);
        return {
          status: 200,
          data: {
            tarea: {
              ...updated,
              es_base: Boolean(updated.es_base),
              uso_unico: Boolean(updated.uso_unico),
              habilitada: Boolean(updated.habilitada),
            },
          },
        };
      },
    },
    {
      method: 'DELETE',
      path: '/recompensas/:id',
      permission: 'GESTIONAR_RECOMPENSAS_RECADITO',
      handler: ({ db, actor, params }) => {
        const tarea = db
          .prepare('SELECT * FROM recompensas_tareas WHERE id = ? AND empresa_id = ?')
          .get(params.id, actor.empresa_id);
        if (!tarea) {
          throw new NotFoundError('Tarea de recompensa no encontrada.');
        }
        if (tarea.es_base === 1) {
          throw new ValidationError(
            'Las tareas base no se pueden eliminar, solo se pueden deshabilitar.'
          );
        }

        db.prepare('DELETE FROM recompensas_tareas WHERE id = ? AND empresa_id = ?').run(
          tarea.id,
          actor.empresa_id
        );

        recordAudit(db, {
          empresaId: actor.empresa_id,
          usuarioId: actor.id,
          rolUsuario: actor.rol,
          modulo: 'RECADITO_RECOMPENSAS',
          accion: 'ELIMINAR_TAREA_RECOMPENSA',
          entidadAfectada: 'recompensas_tareas',
          entidadId: tarea.id,
          detalle: { codigo: tarea.codigo, titulo: tarea.titulo },
        });

        return { status: 200, data: { deleted_id: tarea.id } };
      },
    },
  ],
};

module.exports = { recaditoModule };
