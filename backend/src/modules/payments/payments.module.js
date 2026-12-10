const { uuidv7 } = require('../../core/uuidv7');
const { ValidationError, NotFoundError } = require('../../core/errors');
const { recordAudit } = require('../audit/audit.module');
const { syncProductAndStockConfig } = require('../products-stock/products-stock.module');

const paymentsModule = {
  name: 'payments',
  prefix: '/api/v1/pagos',
  permissions: {
    OPERAR_PAGOS: ['CLIENTE', 'OPERADOR', 'SUPERVISOR', 'DUENO', 'SOPORTE'],
    ADMINISTRAR_PAGOS: ['SUPERVISOR', 'DUENO', 'SOPORTE'],
  },
  async init(db) {
    if (db.isPostgres) {
      await db.exec(`
        CREATE TABLE IF NOT EXISTS recadito.pagos (
          id UUID PRIMARY KEY,
          empresa_id UUID NOT NULL REFERENCES core.empresas(id) ON DELETE RESTRICT,
          pedido_id UUID NOT NULL UNIQUE REFERENCES recadito.pedidos(id) ON DELETE CASCADE,
          mp_payment_id VARCHAR(100),
          preference_id VARCHAR(120),
          estado VARCHAR(30) NOT NULL DEFAULT 'PENDING',
          monto NUMERIC(14, 2) NOT NULL DEFAULT 0,
          monto_centavos INTEGER NOT NULL DEFAULT 0,
          mp_status VARCHAR(50),
          comprobante_url VARCHAR(500),
          creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        ALTER TABLE recadito.pagos ADD COLUMN IF NOT EXISTS preference_id VARCHAR(120);
        ALTER TABLE recadito.pagos ADD COLUMN IF NOT EXISTS monto_centavos INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE recadito.pagos ADD COLUMN IF NOT EXISTS actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW();
        CREATE INDEX IF NOT EXISTS idx_pagos_empresa_estado ON recadito.pagos(empresa_id, estado, creado_en);
      `);
      return;
    }

    await db.exec(`
      CREATE TABLE IF NOT EXISTS pagos (
        id TEXT PRIMARY KEY,
        empresa_id TEXT NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
        pedido_id TEXT NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
        mp_payment_id TEXT,
        preference_id TEXT,
        estado TEXT NOT NULL DEFAULT 'PENDING' CHECK (estado IN ('PENDING', 'APPROVED', 'REJECTED', 'REFUNDED')),
        monto REAL NOT NULL DEFAULT 0 CHECK (monto >= 0),
        monto_centavos INTEGER NOT NULL DEFAULT 0 CHECK (monto_centavos >= 0),
        mp_status TEXT,
        comprobante_url TEXT,
        creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        actualizado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        UNIQUE(empresa_id, pedido_id)
      );
      CREATE INDEX IF NOT EXISTS idx_pagos_empresa_estado ON pagos(empresa_id, estado, creado_en);
    `);
  },
  routes: [
    {
      method: 'GET',
      path: '',
      permission: 'ADMINISTRAR_PAGOS',
      handler: async ({ db, actor }) => {
        const rows = await db.all(
          `SELECT p.*, ped.numero_pedido, ped.cliente_nombre, ped.cliente_telefono, ped.estado AS pedido_estado
           FROM pagos p
           JOIN pedidos ped ON ped.id = p.pedido_id
           WHERE p.empresa_id = ?
           ORDER BY p.creado_en DESC
           LIMIT 200`,
          [actor.empresa_id]
        );

        return { status: 200, data: { items: rows, total: rows.length } };
      },
    },
    {
      method: 'POST',
      path: '/preferencia',
      permission: 'OPERAR_PAGOS',
      handler: async ({ db, actor, body }) => {
        const orderId = String(body.orderId || body.pedido_id || '').trim();
        if (!orderId) {
          throw new ValidationError('orderId / pedido_id es obligatorio.');
        }

        const pedido = await db.get('SELECT * FROM pedidos WHERE id = ? AND empresa_id = ?', [
          orderId,
          actor.empresa_id,
        ]);
        if (!pedido) {
          throw new NotFoundError('Pedido no encontrado en la empresa activa.');
        }

        const preferenceId = `PREF-${pedido.numero_pedido}-${Date.now().toString(36).toUpperCase()}`;
        const now = new Date().toISOString();
        const montoCentavos = Number(
          pedido.total_centavos ?? Math.round(Number(pedido.total || 0) * 100)
        );

        const existing = await db.get(
          'SELECT id FROM pagos WHERE pedido_id = ? AND empresa_id = ?',
          [pedido.id, actor.empresa_id]
        );

        if (existing) {
          await db.run(
            'UPDATE pagos SET preference_id = ?, actualizado_en = ? WHERE id = ? AND empresa_id = ?',
            [preferenceId, now, existing.id, actor.empresa_id]
          );
        } else {
          await db.run(
            `INSERT INTO pagos
               (id, empresa_id, pedido_id, preference_id, estado, monto, monto_centavos, comprobante_url, creado_en, actualizado_en)
             VALUES (?, ?, ?, ?, 'PENDING', ?, ?, ?, ?, ?)`,
            [
              uuidv7(),
              actor.empresa_id,
              pedido.id,
              preferenceId,
              Number(pedido.total),
              montoCentavos,
              pedido.comprobante_url || null,
              now,
              now,
            ]
          );
        }

        return {
          status: 200,
          data: {
            preferenceId,
            preference_id: preferenceId,
            initPoint: `https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=${preferenceId}`,
          },
        };
      },
    },
    {
      method: 'POST',
      path: '/comprobante',
      permission: 'OPERAR_PAGOS',
      handler: async ({ db, actor, body }) => {
        const orderId = String(body.orderId || body.pedido_id || '').trim();
        const comprobanteUrl = String(body.comprobante_url || body.receiptUrl || '').trim();

        if (!orderId || !comprobanteUrl) {
          throw new ValidationError('pedido_id y comprobante_url son obligatorios.');
        }

        const pedido = await db.get('SELECT * FROM pedidos WHERE id = ? AND empresa_id = ?', [
          orderId,
          actor.empresa_id,
        ]);
        if (!pedido) {
          throw new NotFoundError('Pedido no encontrado.');
        }

        const now = new Date().toISOString();
        const montoCentavos = Number(
          pedido.total_centavos ?? Math.round(Number(pedido.total || 0) * 100)
        );
        await db.run(
          'UPDATE pedidos SET comprobante_url = ?, actualizado_en = ? WHERE id = ? AND empresa_id = ?',
          [comprobanteUrl, now, pedido.id, actor.empresa_id]
        );

        const existing = await db.get(
          'SELECT id FROM pagos WHERE pedido_id = ? AND empresa_id = ?',
          [pedido.id, actor.empresa_id]
        );

        if (existing) {
          await db.run('UPDATE pagos SET comprobante_url = ?, actualizado_en = ? WHERE id = ?', [
            comprobanteUrl,
            now,
            existing.id,
          ]);
        } else {
          await db.run(
            `INSERT INTO pagos
               (id, empresa_id, pedido_id, estado, monto, monto_centavos, comprobante_url, creado_en, actualizado_en)
             VALUES (?, ?, ?, 'PENDING', ?, ?, ?, ?, ?)`,
            [
              uuidv7(),
              actor.empresa_id,
              pedido.id,
              Number(pedido.total),
              montoCentavos,
              comprobanteUrl,
              now,
              now,
            ]
          );
        }

        await recordAudit(db, {
          empresaId: actor.empresa_id,
          usuarioId: actor.id,
          rolUsuario: actor.rol,
          modulo: 'PAYMENTS',
          accion: 'SUBIR_COMPROBANTE_PAGO',
          entidadAfectada: 'pagos',
          entidadId: pedido.id,
          detalle: { numero_pedido: pedido.numero_pedido },
        });

        return { status: 200, data: { pedido_id: pedido.id, comprobante_url: comprobanteUrl } };
      },
    },
    {
      method: 'POST',
      path: '/webhook',
      public: true,
      handler: async ({ db, body }) => {
        if (body.type !== 'payment' || !body.data?.id) {
          return { status: 200, data: { received: true, ignored: true } };
        }

        const mpPaymentId = String(body.data.id);
        const orderId = String(body.external_reference || body.data.external_reference || '');
        const rawStatus = String(body.status || body.data.status || 'approved').toLowerCase();

        const statusMap = {
          pending: 'PENDING',
          approved: 'APPROVED',
          authorized: 'APPROVED',
          rejected: 'REJECTED',
          cancelled: 'REJECTED',
          refunded: 'REFUNDED',
          charged_back: 'REFUNDED',
          in_process: 'PENDING',
        };
        const mappedStatus = statusMap[rawStatus] || 'PENDING';

        if (!orderId) {
          return { status: 200, data: { received: true } };
        }

        const pedido = await db.get('SELECT * FROM pedidos WHERE id = ?', [orderId]);
        if (!pedido) {
          return { status: 200, data: { received: true, order_found: false } };
        }

        if (pedido.mp_payment_id === mpPaymentId && pedido.estado_pago === mappedStatus) {
          return { status: 200, data: { received: true, idempotent: true } };
        }

        const now = new Date().toISOString();
        const nextOrderStatus =
          mappedStatus === 'APPROVED' && pedido.estado === 'PENDING' ? 'CONFIRMED' : pedido.estado;
        const montoCentavos = Number(
          pedido.total_centavos ?? Math.round(Number(pedido.total || 0) * 100)
        );

        await db.transaction(async () => {
          if (pedido.estado === 'PENDING' && nextOrderStatus === 'CONFIRMED') {
            const items = await db.all('SELECT * FROM items_pedido WHERE pedido_id = ?', [
              pedido.id,
            ]);
            for (const item of items) {
              const prod = await db.get(
                'SELECT * FROM productos WHERE id = ? AND empresa_id = ?',
                [item.producto_id, pedido.empresa_id]
              );
              if (prod) {
                const newStock = Math.max(0, Number(prod.stock_actual) - Number(item.cantidad));
                await db.run(
                  'UPDATE productos SET stock_actual = ?, actualizado_en = ? WHERE id = ?',
                  [newStock, now, prod.id]
                );
                await syncProductAndStockConfig(
                  db,
                  pedido.empresa_id,
                  prod.id,
                  newStock,
                  Number(prod.stock_minimo),
                  now
                );
              }
            }
          }

          await db.run(
            `UPDATE pedidos
             SET estado = ?, estado_pago = ?, mp_payment_id = ?, mp_status = ?, actualizado_en = ?
             WHERE id = ?`,
            [nextOrderStatus, mappedStatus, mpPaymentId, rawStatus, now, pedido.id]
          );

          const existingPago = await db.get(
            'SELECT id FROM pagos WHERE pedido_id = ? AND empresa_id = ?',
            [pedido.id, pedido.empresa_id]
          );

          if (existingPago) {
            await db.run(
              `UPDATE pagos
               SET mp_payment_id = ?, estado = ?, mp_status = ?, actualizado_en = ?
               WHERE id = ?`,
              [mpPaymentId, mappedStatus, rawStatus, now, existingPago.id]
            );
          } else {
            await db.run(
              `INSERT INTO pagos
                 (id, empresa_id, pedido_id, mp_payment_id, estado, monto, monto_centavos, mp_status, creado_en, actualizado_en)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                uuidv7(),
                pedido.empresa_id,
                pedido.id,
                mpPaymentId,
                mappedStatus,
                Number(pedido.total),
                montoCentavos,
                rawStatus,
                now,
                now,
              ]
            );
          }
        });

        return {
          status: 200,
          data: {
            received: true,
            idempotent: false,
            estado_pago: mappedStatus,
            estado_pedido: nextOrderStatus,
          },
        };
      },
    },
  ],
};

module.exports = { paymentsModule };
