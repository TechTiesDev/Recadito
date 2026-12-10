const { uuidv7 } = require('../../core/uuidv7');
const { ValidationError, NotFoundError, ConflictError } = require('../../core/errors');
const { recordAudit } = require('../audit/audit.module');

async function syncProductAndStockConfig(db, empresaId, productoId, stockActual, stockMinimo, now) {
  const existing = await db.get(
    'SELECT id FROM stock_configs WHERE empresa_id = ? AND producto_id = ?',
    [empresaId, productoId]
  );

  if (existing) {
    await db.run(
      `UPDATE stock_configs
       SET stock_actual = ?, stock_minimo = ?, alerta_enviada = CASE WHEN ? > ? THEN FALSE ELSE alerta_enviada END, ultimo_movimiento = ?, actualizado_en = ?
       WHERE id = ? AND empresa_id = ?`,
      [
        stockActual,
        stockMinimo,
        stockActual,
        stockMinimo,
        now,
        now,
        existing.id,
        empresaId,
      ]
    );
    return existing.id;
  }

  const scId = uuidv7();
  await db.run(
    `INSERT INTO stock_configs
       (id, empresa_id, producto_id, stock_actual, stock_minimo, alerta_enviada, ultimo_movimiento, creado_en, actualizado_en)
     VALUES (?, ?, ?, ?, ?, FALSE, ?, ?, ?)`,
    [scId, empresaId, productoId, stockActual, stockMinimo, now, now, now]
  );
  return scId;
}

function enrichProductRow(p) {
  const precio = Number(p.precio ?? 0);
  const precioCentavos = Number(p.precio_centavos ?? Math.round(precio * 100));
  const stockActual = Number(p.stock_actual ?? 0);
  const stockMinimo = Number(p.stock_minimo ?? 0);
  return {
    ...p,
    precio,
    precio_centavos: precioCentavos,
    stock_actual: stockActual,
    stock_minimo: stockMinimo,
    activo: Boolean(p.activo),
    active: Boolean(p.activo),
    name: p.nombre,
    price: precio,
    category: p.categoria,
    imageUrl: p.imagen_url,
    stockConfig: {
      currentStock: stockActual,
      minStock: stockMinimo,
    },
  };
}

const productsStockModule = {
  name: 'products-stock',
  prefix: '/api/v1/productos',
  permissions: {
    VER_PRODUCTOS_STOCK: ['CLIENTE', 'OPERADOR', 'SUPERVISOR', 'DUENO', 'SOPORTE'],
    GESTIONAR_PRODUCTOS_STOCK: ['SUPERVISOR', 'DUENO', 'SOPORTE'],
  },
  async init(db) {
    if (db.isPostgres) {
      await db.exec(`
        CREATE TABLE IF NOT EXISTS recadito.productos (
          id UUID PRIMARY KEY,
          empresa_id UUID NOT NULL REFERENCES core.empresas(id) ON DELETE RESTRICT,
          codigo VARCHAR(80),
          nombre VARCHAR(150) NOT NULL,
          precio NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (precio >= 0),
          precio_centavos INTEGER NOT NULL DEFAULT 0 CHECK (precio_centavos >= 0),
          categoria VARCHAR(80),
          imagen_url VARCHAR(500),
          stock_actual INTEGER NOT NULL DEFAULT 0 CHECK (stock_actual >= 0),
          stock_minimo INTEGER NOT NULL DEFAULT 0 CHECK (stock_minimo >= 0),
          activo BOOLEAN NOT NULL DEFAULT TRUE,
          creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        ALTER TABLE recadito.productos ADD COLUMN IF NOT EXISTS codigo VARCHAR(80);
        ALTER TABLE recadito.productos ADD COLUMN IF NOT EXISTS precio_centavos INTEGER NOT NULL DEFAULT 0;
        UPDATE recadito.productos SET codigo = 'PROD-' || UPPER(RIGHT(id::text, 6)) WHERE codigo IS NULL;
        UPDATE recadito.productos SET precio_centavos = ROUND(precio * 100)::INTEGER WHERE precio_centavos = 0 AND precio > 0;
        CREATE UNIQUE INDEX IF NOT EXISTS idx_productos_empresa_codigo ON recadito.productos(empresa_id, codigo);
        CREATE INDEX IF NOT EXISTS idx_productos_empresa_activo ON recadito.productos(empresa_id, activo, categoria);

        CREATE TABLE IF NOT EXISTS recadito.stock_configs (
          id UUID PRIMARY KEY,
          empresa_id UUID NOT NULL REFERENCES core.empresas(id) ON DELETE RESTRICT,
          producto_id UUID NOT NULL REFERENCES recadito.productos(id) ON DELETE CASCADE,
          stock_actual INTEGER NOT NULL DEFAULT 0 CHECK (stock_actual >= 0),
          stock_minimo INTEGER NOT NULL DEFAULT 0 CHECK (stock_minimo >= 0),
          alerta_enviada BOOLEAN NOT NULL DEFAULT FALSE,
          ultimo_movimiento TIMESTAMPTZ,
          creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          UNIQUE(empresa_id, producto_id)
        );
        CREATE INDEX IF NOT EXISTS idx_stock_configs_empresa ON recadito.stock_configs(empresa_id, stock_actual, stock_minimo);

        CREATE TABLE IF NOT EXISTS recadito.movimientos_stock (
          id UUID PRIMARY KEY,
          empresa_id UUID NOT NULL REFERENCES core.empresas(id) ON DELETE RESTRICT,
          stock_config_id UUID REFERENCES recadito.stock_configs(id) ON DELETE CASCADE,
          producto_id UUID NOT NULL REFERENCES recadito.productos(id) ON DELETE CASCADE,
          usuario_id UUID REFERENCES core.usuarios(id) ON DELETE SET NULL,
          tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('IN', 'OUT', 'ADJUSTMENT')),
          cantidad INTEGER NOT NULL,
          motivo VARCHAR(255),
          creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        ALTER TABLE recadito.movimientos_stock ADD COLUMN IF NOT EXISTS stock_config_id UUID REFERENCES recadito.stock_configs(id) ON DELETE CASCADE;
        CREATE INDEX IF NOT EXISTS idx_mov_stock_empresa_prod ON recadito.movimientos_stock(empresa_id, producto_id, creado_en);
      `);
      return;
    }

    await db.exec(`
      CREATE TABLE IF NOT EXISTS productos (
        id TEXT PRIMARY KEY,
        empresa_id TEXT NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
        codigo TEXT NOT NULL,
        nombre TEXT NOT NULL,
        precio REAL NOT NULL DEFAULT 0 CHECK (precio >= 0),
        precio_centavos INTEGER NOT NULL DEFAULT 0 CHECK (precio_centavos >= 0),
        categoria TEXT,
        imagen_url TEXT,
        stock_actual INTEGER NOT NULL DEFAULT 0 CHECK (stock_actual >= 0),
        stock_minimo INTEGER NOT NULL DEFAULT 0 CHECK (stock_minimo >= 0),
        activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
        creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        actualizado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        UNIQUE(empresa_id, codigo)
      );
      CREATE INDEX IF NOT EXISTS idx_productos_empresa_activo ON productos(empresa_id, activo, categoria);

      CREATE TABLE IF NOT EXISTS stock_configs (
        id TEXT PRIMARY KEY,
        empresa_id TEXT NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
        producto_id TEXT NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
        stock_actual INTEGER NOT NULL DEFAULT 0 CHECK (stock_actual >= 0),
        stock_minimo INTEGER NOT NULL DEFAULT 0 CHECK (stock_minimo >= 0),
        alerta_enviada INTEGER NOT NULL DEFAULT 0 CHECK (alerta_enviada IN (0, 1)),
        ultimo_movimiento TEXT,
        creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        actualizado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        UNIQUE(empresa_id, producto_id)
      );
      CREATE INDEX IF NOT EXISTS idx_stock_configs_empresa ON stock_configs(empresa_id, stock_actual, stock_minimo);

      CREATE TABLE IF NOT EXISTS movimientos_stock (
        id TEXT PRIMARY KEY,
        empresa_id TEXT NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
        stock_config_id TEXT REFERENCES stock_configs(id) ON DELETE CASCADE,
        producto_id TEXT NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
        usuario_id TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
        tipo TEXT NOT NULL CHECK (tipo IN ('IN', 'OUT', 'ADJUSTMENT')),
        cantidad INTEGER NOT NULL,
        motivo TEXT,
        creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      );
      CREATE INDEX IF NOT EXISTS idx_mov_stock_empresa_prod ON movimientos_stock(empresa_id, producto_id, creado_en);
    `);
  },
  routes: [
    {
      method: 'GET',
      path: '',
      permission: 'VER_PRODUCTOS_STOCK',
      handler: async ({ db, actor, query }) => {
        const includeInactive =
          query.get('includeInactive') === 'true' || query.get('include_inactive') === 'true';
        const lowStockOnly =
          query.get('lowStock') === 'true' || query.get('low_stock') === 'true';
        const category = (query.get('category') || query.get('categoria') || '').trim();
        const search = (query.get('search') || query.get('q') || '').trim().toLowerCase();

        let rows = includeInactive
          ? await db.all('SELECT * FROM productos WHERE empresa_id = ? ORDER BY creado_en DESC', [
              actor.empresa_id,
            ])
          : await db.all(
              'SELECT * FROM productos WHERE empresa_id = ? AND activo = TRUE ORDER BY creado_en DESC',
              [actor.empresa_id]
            );

        const activeRows = rows.filter((r) => Boolean(r.activo));
        const agotados = activeRows.filter((r) => Number(r.stock_actual) <= 0).length;
        const stockBajo = activeRows.filter(
          (r) => Number(r.stock_actual) > 0 && Number(r.stock_actual) <= Number(r.stock_minimo)
        ).length;
        const stockNormal = activeRows.length - agotados - stockBajo;

        if (category && category !== 'all') {
          rows = rows.filter((r) => (r.categoria || '').toLowerCase() === category.toLowerCase());
        }
        if (search) {
          rows = rows.filter(
            (r) =>
              r.nombre.toLowerCase().includes(search) ||
              (r.codigo || '').toLowerCase().includes(search)
          );
        }
        if (lowStockOnly) {
          rows = rows.filter((r) => Number(r.stock_actual) <= Number(r.stock_minimo));
        }

        const items = rows.map(enrichProductRow);
        return {
          status: 200,
          data: {
            items,
            total: items.length,
            resumen: {
              total_activos: activeRows.length,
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
      path: '',
      permission: 'GESTIONAR_PRODUCTOS_STOCK',
      handler: async ({ db, actor, body }) => {
        const now = new Date().toISOString();

        const batchList = Array.isArray(body)
          ? body
          : Array.isArray(body.items)
            ? body.items
            : null;

        if (batchList) {
          const createdItems = [];
          await db.transaction(async () => {
            for (const row of batchList) {
              const nombre = String(row.nombre || row.name || '').trim();
              const precioNum =
                row.precio_centavos !== undefined
                  ? Number(row.precio_centavos) / 100
                  : Number(row.precio ?? row.price ?? 0);
              if (!nombre || Number.isNaN(precioNum) || precioNum < 0) continue;

              const precioCentavos = Math.round(precioNum * 100);
              const id = uuidv7();
              const codigo = String(row.codigo || `CSV-${id.slice(-6).toUpperCase()}`)
                .trim()
                .toUpperCase();
              const categoria = row.categoria || row.category || null;
              const imagenUrl = row.imagen_url || row.imageUrl || null;
              const stockActual = Number(row.stock_actual ?? row.currentStock ?? 10);
              const stockMinimo = Number(row.stock_minimo ?? row.minStock ?? 3);

              await db.run(
                `INSERT INTO productos
                   (id, empresa_id, codigo, nombre, precio, precio_centavos, categoria, imagen_url, stock_actual, stock_minimo, activo, creado_en, actualizado_en)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE, ?, ?)`,
                [
                  id,
                  actor.empresa_id,
                  codigo,
                  nombre,
                  precioNum,
                  precioCentavos,
                  categoria,
                  imagenUrl,
                  stockActual,
                  stockMinimo,
                  now,
                  now,
                ]
              );

              const scId = await syncProductAndStockConfig(
                db,
                actor.empresa_id,
                id,
                stockActual,
                stockMinimo,
                now
              );
              if (stockActual > 0) {
                await db.run(
                  `INSERT INTO movimientos_stock (id, empresa_id, stock_config_id, producto_id, usuario_id, tipo, cantidad, motivo, creado_en)
                   VALUES (?, ?, ?, ?, ?, 'IN', ?, 'Importación CSV', ?)`,
                  [uuidv7(), actor.empresa_id, scId, id, actor.id, stockActual, now]
                );
              }
              createdItems.push(id);
            }

            await recordAudit(db, {
              empresaId: actor.empresa_id,
              usuarioId: actor.id,
              rolUsuario: actor.rol,
              modulo: 'PRODUCTS_STOCK',
              accion: 'IMPORTAR_PRODUCTOS_CSV',
              entidadAfectada: 'productos',
              detalle: { count: createdItems.length },
            });
          });
          return { status: 201, data: { count: createdItems.length } };
        }

        const nombre = String(body.nombre || body.name || '').trim();
        const precioNum =
          body.precio_centavos !== undefined
            ? Number(body.precio_centavos) / 100
            : Number(body.precio ?? body.price ?? NaN);
        const precioCentavos =
          body.precio_centavos !== undefined
            ? Number(body.precio_centavos)
            : Math.round(precioNum * 100);

        if (!nombre || Number.isNaN(precioCentavos) || precioCentavos < 0) {
          throw new ValidationError('nombre y precio (>= 0) son obligatorios.');
        }

        const id = uuidv7();
        const codigo = String(body.codigo || `PROD-${id.slice(-6).toUpperCase()}`)
          .trim()
          .toUpperCase();
        const categoria = body.categoria || body.category ? String(body.categoria || body.category).trim() : null;
        const imagenUrl = body.imagen_url || body.imageUrl ? String(body.imagen_url || body.imageUrl).trim() : null;
        const stockActual = Number(body.stock_actual ?? body.currentStock ?? 0);
        const stockMinimo = Number(body.stock_minimo ?? body.minStock ?? 0);

        if (stockActual < 0 || stockMinimo < 0) {
          throw new ValidationError('El stock no puede ser negativo.');
        }

        const dup = await db.get(
          'SELECT id FROM productos WHERE empresa_id = ? AND codigo = ?',
          [actor.empresa_id, codigo]
        );
        if (dup) {
          throw new ConflictError(`Ya existe un producto con el código '${codigo}' en esta empresa.`);
        }

        await db.transaction(async () => {
          await db.run(
            `INSERT INTO productos
               (id, empresa_id, codigo, nombre, precio, precio_centavos, categoria, imagen_url, stock_actual, stock_minimo, activo, creado_en, actualizado_en)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE, ?, ?)`,
            [
              id,
              actor.empresa_id,
              codigo,
              nombre,
              precioCentavos / 100,
              precioCentavos,
              categoria,
              imagenUrl,
              stockActual,
              stockMinimo,
              now,
              now,
            ]
          );

          const scId = await syncProductAndStockConfig(
            db,
            actor.empresa_id,
            id,
            stockActual,
            stockMinimo,
            now
          );

          if (stockActual > 0) {
            await db.run(
              `INSERT INTO movimientos_stock (id, empresa_id, stock_config_id, producto_id, usuario_id, tipo, cantidad, motivo, creado_en)
               VALUES (?, ?, ?, ?, ?, 'IN', ?, 'Stock inicial', ?)`,
              [uuidv7(), actor.empresa_id, scId, id, actor.id, stockActual, now]
            );
          }

          await recordAudit(db, {
            empresaId: actor.empresa_id,
            usuarioId: actor.id,
            rolUsuario: actor.rol,
            modulo: 'PRODUCTS_STOCK',
            accion: 'ALTA_PRODUCTO',
            entidadAfectada: 'productos',
            entidadId: id,
            detalle: { codigo, nombre, precio_centavos: precioCentavos, stock_actual: stockActual },
          });
        });

        const created = await db.get('SELECT * FROM productos WHERE id = ?', [id]);
        return { status: 201, data: { producto: enrichProductRow(created) } };
      },
    },
    {
      method: 'PUT',
      path: '/stock',
      permission: 'GESTIONAR_PRODUCTOS_STOCK',
      handler: async ({ db, actor, body }) => {
        const productId = String(body.productId || body.producto_id || '').trim();
        const target = await db.get(
          'SELECT * FROM productos WHERE id = ? AND empresa_id = ?',
          [productId, actor.empresa_id]
        );
        if (!target) {
          throw new NotFoundError('Producto no encontrado en la empresa activa.');
        }

        const nextStock = Number(body.currentStock ?? body.stock_actual ?? target.stock_actual);
        const nextMin = Number(body.minStock ?? body.stock_minimo ?? target.stock_minimo);
        if (Number.isNaN(nextStock) || Number.isNaN(nextMin) || nextStock < 0 || nextMin < 0) {
          throw new ValidationError('Los valores de stock deben ser números mayores o iguales a 0.');
        }

        const now = new Date().toISOString();
        await db.run(
          `UPDATE productos
           SET stock_actual = ?, stock_minimo = ?, actualizado_en = ?
           WHERE id = ? AND empresa_id = ?`,
          [nextStock, nextMin, now, target.id, actor.empresa_id]
        );

        const scId = await syncProductAndStockConfig(
          db,
          actor.empresa_id,
          target.id,
          nextStock,
          nextMin,
          now
        );

        if (nextStock !== Number(target.stock_actual)) {
          await db.run(
            `INSERT INTO movimientos_stock (id, empresa_id, stock_config_id, producto_id, usuario_id, tipo, cantidad, motivo, creado_en)
             VALUES (?, ?, ?, ?, ?, 'ADJUSTMENT', ?, 'Ajuste directo de inventario', ?)`,
            [
              uuidv7(),
              actor.empresa_id,
              scId,
              target.id,
              actor.id,
              nextStock - Number(target.stock_actual),
              now,
            ]
          );
        }

        await recordAudit(db, {
          empresaId: actor.empresa_id,
          usuarioId: actor.id,
          rolUsuario: actor.rol,
          modulo: 'PRODUCTS_STOCK',
          accion: 'AJUSTE_STOCK',
          entidadAfectada: 'productos',
          entidadId: target.id,
          detalle: {
            stock_anterior: Number(target.stock_actual),
            stock_actual: nextStock,
            stock_minimo: nextMin,
          },
        });

        const updated = await db.get('SELECT * FROM productos WHERE id = ?', [target.id]);
        return { status: 200, data: { producto: enrichProductRow(updated) } };
      },
    },
    {
      method: 'PATCH',
      path: '/:id',
      permission: 'GESTIONAR_PRODUCTOS_STOCK',
      handler: ({ db, actor, params, body }) => {
        return updateProductHandler({ db, actor, params, body });
      },
    },
    {
      method: 'PUT',
      path: '/:id',
      permission: 'GESTIONAR_PRODUCTOS_STOCK',
      handler: ({ db, actor, params, body }) => {
        return updateProductHandler({ db, actor, params, body });
      },
    },
    {
      method: 'DELETE',
      path: '/:id',
      permission: 'GESTIONAR_PRODUCTOS_STOCK',
      handler: async ({ db, actor, params }) => {
        const target = await db.get(
          'SELECT * FROM productos WHERE id = ? AND empresa_id = ?',
          [params.id, actor.empresa_id]
        );
        if (!target) {
          throw new NotFoundError('Producto no encontrado en la empresa activa.');
        }

        let usedInOrders = 0;
        try {
          const row = await db.get(
            'SELECT COUNT(*) AS total FROM items_pedido WHERE producto_id = ?',
            [target.id]
          );
          usedInOrders = Number(row?.total || 0);
        } catch {
          usedInOrders = 0;
        }

        if (usedInOrders > 0) {
          const now = new Date().toISOString();
          await db.run('UPDATE productos SET activo = FALSE, actualizado_en = ? WHERE id = ?', [
            now,
            target.id,
          ]);
          await recordAudit(db, {
            empresaId: actor.empresa_id,
            usuarioId: actor.id,
            rolUsuario: actor.rol,
            modulo: 'PRODUCTS_STOCK',
            accion: 'DESACTIVAR_PRODUCTO_CON_HISTORIAL',
            entidadAfectada: 'productos',
            entidadId: target.id,
            detalle: { codigo: target.codigo, pedidos_asociados: usedInOrders },
          });
          return {
            status: 200,
            data: {
              deleted_id: target.id,
              soft_deleted: true,
              message: 'El producto fue desactivado para proteger el historial de ventas anteriores.',
            },
          };
        }

        await db.run('DELETE FROM movimientos_stock WHERE producto_id = ? AND empresa_id = ?', [
          target.id,
          actor.empresa_id,
        ]);
        await db.run('DELETE FROM stock_configs WHERE producto_id = ? AND empresa_id = ?', [
          target.id,
          actor.empresa_id,
        ]);
        await db.run('DELETE FROM productos WHERE id = ? AND empresa_id = ?', [
          target.id,
          actor.empresa_id,
        ]);

        await recordAudit(db, {
          empresaId: actor.empresa_id,
          usuarioId: actor.id,
          rolUsuario: actor.rol,
          modulo: 'PRODUCTS_STOCK',
          accion: 'ELIMINAR_PRODUCTO',
          entidadAfectada: 'productos',
          entidadId: target.id,
          detalle: { codigo: target.codigo, nombre: target.nombre },
        });

        return {
          status: 200,
          data: {
            deleted_id: target.id,
            soft_deleted: false,
            message: 'Producto eliminado permanentemente.',
          },
        };
      },
    },
  ],
};

async function updateProductHandler({ db, actor, params, body }) {
  const target = await db.get(
    'SELECT * FROM productos WHERE id = ? AND empresa_id = ?',
    [params.id, actor.empresa_id]
  );
  if (!target) {
    throw new NotFoundError('Producto no encontrado en la empresa activa.');
  }

  const nextNombre =
    body.nombre !== undefined || body.name !== undefined
      ? String(body.nombre ?? body.name).trim()
      : target.nombre;
  const nextCategoria =
    body.categoria !== undefined || body.category !== undefined
      ? body.categoria || body.category
        ? String(body.categoria ?? body.category).trim()
        : null
      : target.categoria;
  const nextImagen =
    body.imagen_url !== undefined || body.imageUrl !== undefined
      ? body.imagen_url || body.imageUrl
        ? String(body.imagen_url ?? body.imageUrl).trim()
        : null
      : target.imagen_url;
  const currentPrecioCentavos = Number(
    target.precio_centavos ?? Math.round(Number(target.precio || 0) * 100)
  );
  const nextPrecioCentavos =
    body.precio_centavos !== undefined
      ? Number(body.precio_centavos)
      : body.precio !== undefined || body.price !== undefined
        ? Math.round(Number(body.precio ?? body.price) * 100)
        : currentPrecioCentavos;
  const nextStockActual =
    body.stock_actual !== undefined || body.currentStock !== undefined
      ? Number(body.stock_actual ?? body.currentStock)
      : Number(target.stock_actual);
  const nextStockMinimo =
    body.stock_minimo !== undefined || body.minStock !== undefined
      ? Number(body.stock_minimo ?? body.minStock)
      : Number(target.stock_minimo);
  const nextActivo =
    body.activo !== undefined || body.active !== undefined
      ? Boolean(body.activo ?? body.active)
      : Boolean(target.activo);

  if (
    !nextNombre ||
    Number.isNaN(nextPrecioCentavos) ||
    nextPrecioCentavos < 0 ||
    nextStockActual < 0 ||
    nextStockMinimo < 0
  ) {
    throw new ValidationError('Datos inválidos para actualizar el producto.');
  }

  const now = new Date().toISOString();
  await db.run(
    `UPDATE productos
     SET nombre = ?, categoria = ?, imagen_url = ?, precio = ?, precio_centavos = ?, stock_actual = ?, stock_minimo = ?, activo = ?, actualizado_en = ?
     WHERE id = ? AND empresa_id = ?`,
    [
      nextNombre,
      nextCategoria,
      nextImagen,
      nextPrecioCentavos / 100,
      nextPrecioCentavos,
      nextStockActual,
      nextStockMinimo,
      nextActivo,
      now,
      target.id,
      actor.empresa_id,
    ]
  );

  const scId = await syncProductAndStockConfig(
    db,
    actor.empresa_id,
    target.id,
    nextStockActual,
    nextStockMinimo,
    now
  );

  if (nextStockActual !== Number(target.stock_actual)) {
    await db.run(
      `INSERT INTO movimientos_stock (id, empresa_id, stock_config_id, producto_id, usuario_id, tipo, cantidad, motivo, creado_en)
       VALUES (?, ?, ?, ?, ?, 'ADJUSTMENT', ?, 'Actualización de producto e inventario', ?)`,
      [
        uuidv7(),
        actor.empresa_id,
        scId,
        target.id,
        actor.id,
        nextStockActual - Number(target.stock_actual),
        now,
      ]
    );
  }

  await recordAudit(db, {
    empresaId: actor.empresa_id,
    usuarioId: actor.id,
    rolUsuario: actor.rol,
    modulo: 'PRODUCTS_STOCK',
    accion: 'ACTUALIZAR_PRODUCTO_STOCK',
    entidadAfectada: 'productos',
    entidadId: target.id,
    detalle: {
      nombre: nextNombre,
      precio_centavos: nextPrecioCentavos,
      stock_actual: nextStockActual,
      activo: nextActivo,
    },
  });

  const updated = await db.get('SELECT * FROM productos WHERE id = ?', [target.id]);
  return { status: 200, data: { producto: enrichProductRow(updated) } };
}

module.exports = { productsStockModule, syncProductAndStockConfig };
