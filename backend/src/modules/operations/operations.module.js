const { uuidv7 } = require('../../core/uuidv7');
const { PROYECTO } = require('../../core/database');
const { ValidationError } = require('../../core/errors');
const { hashPassword } = require('../../core/crypto');
const { getStoreStartingPoint } = require('../orders-delivery/orders-delivery.module');

function parseJsonSafe(raw) {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function formatLocalDate(d) {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

async function sendWhatsAppEvolution(phone, type, data = {}) {
  const apiUrl = process.env.EVOLUTION_API_URL;
  const apiKey = process.env.EVOLUTION_API_KEY;
  const instance = process.env.EVOLUTION_INSTANCE || 'recadito';

  if (!apiUrl || !apiKey) {
    return {
      success: true,
      degraded: true,
      messageId: `local-sim-${uuidv7().slice(-8)}`,
    };
  }

  try {
    const res = await fetch(`${apiUrl.replace(/\/$/, '')}/message/sendText/${instance}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: apiKey,
      },
      body: JSON.stringify({
        number: phone,
        text: data.message || `Notificación Recadito: ${type}`,
      }),
    });
    if (!res.ok) {
      return { success: false, error: `HTTP ${res.status}` };
    }
    const payload = await res.json().catch(() => ({}));
    return { success: true, messageId: payload?.key?.id || uuidv7() };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

const operationsModule = {
  name: 'operations',
  prefix: '/api/v1/operaciones',
  permissions: {
    VER_PERFIL_TIENDA: ['CLIENTE', 'OPERADOR', 'SUPERVISOR', 'DUENO', 'SOPORTE'],
    GESTIONAR_OPERACIONES_RECADITO: ['SUPERVISOR', 'DUENO', 'SOPORTE'],
  },
  async init(db) {
    if (db.isPostgres) {
      await db.exec(`
        CREATE TABLE IF NOT EXISTS recadito.notificaciones_log (
          id UUID PRIMARY KEY,
          empresa_id UUID NOT NULL REFERENCES core.empresas(id) ON DELETE RESTRICT,
          cliente_id UUID REFERENCES core.usuarios(id) ON DELETE SET NULL,
          canal VARCHAR(20) NOT NULL DEFAULT 'WHATSAPP',
          tipo VARCHAR(40) NOT NULL,
          destino VARCHAR(100) NOT NULL,
          mensaje TEXT NOT NULL,
          estado VARCHAR(20) NOT NULL DEFAULT 'SENT',
          proveedor_id VARCHAR(120),
          creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        ALTER TABLE recadito.notificaciones_log ADD COLUMN IF NOT EXISTS proveedor_id VARCHAR(120);
        CREATE INDEX IF NOT EXISTS idx_notif_empresa_fecha ON recadito.notificaciones_log(empresa_id, creado_en);
      `);
      return;
    }

    await db.exec(`
      CREATE TABLE IF NOT EXISTS notificaciones_log (
        id TEXT PRIMARY KEY,
        empresa_id TEXT NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
        cliente_id TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
        canal TEXT NOT NULL DEFAULT 'WHATSAPP' CHECK (canal IN ('WHATSAPP', 'EMAIL')),
        tipo TEXT NOT NULL CHECK (tipo IN ('ORDER_CONFIRMED', 'ORDER_READY', 'REWARD_WON', 'STOCK_ALERT')),
        destino TEXT NOT NULL,
        mensaje TEXT NOT NULL,
        estado TEXT NOT NULL DEFAULT 'SENT' CHECK (estado IN ('SENT', 'ERROR', 'PENDING')),
        proveedor_id TEXT,
        creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      );
      CREATE INDEX IF NOT EXISTS idx_notif_empresa_fecha ON notificaciones_log(empresa_id, creado_en);
    `);
  },
  routes: [
    {
      method: 'GET',
      path: '/dashboard/stats',
      permission: 'GESTIONAR_OPERACIONES_RECADITO',
      handler: async ({ db, actor }) => {
        const activeOrdersRow = await db.get(
          `SELECT COUNT(*) AS total FROM pedidos
           WHERE empresa_id = ? AND estado IN ('PENDING', 'CONFIRMED', 'PREPARING', 'DELIVERING')`,
          [actor.empresa_id]
        );

        const revenueRow = await db.get(
          `SELECT COALESCE(SUM(total), 0) AS total_revenue FROM pedidos
           WHERE empresa_id = ? AND (estado_pago = 'APPROVED' OR estado IN ('CONFIRMED', 'PREPARING', 'DELIVERING', 'DELIVERED'))`,
          [actor.empresa_id]
        );

        const lowStockRow = await db.get(
          `SELECT COUNT(*) AS total FROM productos
           WHERE empresa_id = ? AND activo = TRUE AND stock_actual <= stock_minimo`,
          [actor.empresa_id]
        );

        const activeProductsRow = await db.get(
          'SELECT COUNT(*) AS total FROM productos WHERE empresa_id = ? AND activo = TRUE',
          [actor.empresa_id]
        );

        let pendingTasksCount = 0;
        try {
          const row = await db.get(
            "SELECT COUNT(*) AS total FROM tareas_completadas WHERE empresa_id = ? AND estado = 'PENDING'",
            [actor.empresa_id]
          );
          pendingTasksCount = Number(row?.total || 0);
        } catch {
          pendingTasksCount = 0;
        }

        return {
          status: 200,
          data: {
            activeOrdersCount: Number(activeOrdersRow?.total || 0),
            totalRevenue: Number(revenueRow?.total_revenue || 0),
            lowStockCount: Number(lowStockRow?.total || 0),
            pendingTasksCount,
            activeProductsCount: Number(activeProductsRow?.total || 0),
          },
        };
      },
    },
    {
      method: 'GET',
      path: '/analytics',
      permission: 'GESTIONAR_OPERACIONES_RECADITO',
      handler: async ({ db, actor, query }) => {
        const startDateParam = query.get('startDate');
        const endDateParam = query.get('endDate');

        const start = startDateParam ? new Date(startDateParam) : new Date(Date.now() - 14 * 86400000);
        start.setHours(0, 0, 0, 0);

        const end = endDateParam ? new Date(endDateParam) : new Date();
        end.setHours(23, 59, 59, 999);

        const orders = await db.all(
          `SELECT * FROM pedidos
           WHERE empresa_id = ?
             AND (estado_pago = 'APPROVED' OR estado IN ('CONFIRMED', 'PREPARING', 'DELIVERING', 'DELIVERED'))
           ORDER BY creado_en ASC`,
          [actor.empresa_id]
        );

        const currentOrders = orders.filter((o) => {
          const d = new Date(o.creado_en);
          return d >= start && d <= end;
        });

        const totalRevenue = currentOrders.reduce((acc, o) => acc + Number(o.total || 0), 0);
        const totalOrders = currentOrders.length;
        const ticketAverage = totalOrders > 0 ? totalRevenue / totalOrders : 0;

        const dailyMap = new Map();
        const cursor = new Date(start.getTime());
        while (cursor <= end) {
          const key = formatLocalDate(cursor);
          dailyMap.set(key, { date: key, ventas: 0, pedidos: 0 });
          cursor.setDate(cursor.getDate() + 1);
        }

        for (const o of currentOrders) {
          const key = formatLocalDate(new Date(o.creado_en));
          if (!dailyMap.has(key)) {
            dailyMap.set(key, { date: key, ventas: 0, pedidos: 0 });
          }
          const entry = dailyMap.get(key);
          entry.ventas += Number(o.total || 0);
          entry.pedidos += 1;
        }

        const monthNames = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
        const monthlyChartData = monthNames.map((name) => ({ name, ventas: 0 }));
        const currentYear = new Date().getFullYear();

        for (const o of orders) {
          const d = new Date(o.creado_en);
          if (d.getFullYear() === currentYear) {
            monthlyChartData[d.getMonth()].ventas += Number(o.total || 0);
          }
        }

        const topProductsRows = await db.all(
          `SELECT ip.producto_nombre AS name, SUM(ip.cantidad) AS value
           FROM items_pedido ip
           JOIN pedidos p ON p.id = ip.pedido_id
           WHERE p.empresa_id = ?
             AND (p.estado_pago = 'APPROVED' OR p.estado IN ('CONFIRMED', 'PREPARING', 'DELIVERING', 'DELIVERED'))
           GROUP BY ip.producto_id, ip.producto_nombre
           ORDER BY value DESC
           LIMIT 5`,
          [actor.empresa_id]
        );

        return {
          status: 200,
          data: {
            metrics: {
              totalRevenue,
              totalOrders,
              ticketAverage,
              revenueDelta: 0,
              prevRevenue: 0,
            },
            dailyChartData: Array.from(dailyMap.values()),
            monthlyChartData,
            topProducts: topProductsRows.map((r) => ({ name: r.name, value: Number(r.value) })),
          },
        };
      },
    },
    {
      method: 'GET',
      path: '/perfil-tienda',
      permission: 'VER_PERFIL_TIENDA',
      handler: async ({ db, actor }) => {
        return {
          status: 200,
          data: await getStoreStartingPoint(db, actor.empresa_id),
        };
      },
    },
    {
      method: 'PUT',
      path: '/perfil-tienda',
      permission: 'GESTIONAR_OPERACIONES_RECADITO',
      handler: async ({ db, actor, body }) => {
        const empresa = await db.get('SELECT * FROM empresas WHERE id = ?', [actor.empresa_id]);
        const cfg = parseJsonSafe(empresa?.config_json);

        if (body.lat !== undefined) cfg.lat = Number(body.lat);
        if (body.lng !== undefined) cfg.lng = Number(body.lng);

        const nextNombre = body.nombre ? String(body.nombre).trim() : empresa.nombre;
        const nextDireccion =
          body.direccion !== undefined ? String(body.direccion).trim() : empresa.direccion;
        const nextTelefono =
          body.telefono !== undefined ? String(body.telefono).trim() : empresa.telefono;

        await db.run(
          `UPDATE empresas
           SET nombre = ?, direccion = ?, telefono = ?, config_json = ?, actualizado_en = ?
           WHERE id = ?`,
          [
            nextNombre,
            nextDireccion,
            nextTelefono,
            JSON.stringify(cfg),
            new Date().toISOString(),
            actor.empresa_id,
          ]
        );

        return {
          status: 200,
          data: await getStoreStartingPoint(db, actor.empresa_id),
        };
      },
    },
    {
      method: 'GET',
      path: '/staff',
      permission: 'GESTIONAR_OPERACIONES_RECADITO',
      handler: async ({ db, actor }) => {
        const rows = await db.all(
          `SELECT id, empresa_id, nombre, username, email, telefono, rol, activo, creado_en
           FROM usuarios
           WHERE empresa_id = ? AND proyecto = ? AND rol != 'SOPORTE'
           ORDER BY creado_en DESC`,
          [actor.empresa_id, PROYECTO]
        );

        const clientesRow = await db.get(
          `SELECT COUNT(DISTINCT p.cliente_id) AS total_clientes_compra
           FROM pedidos p
           JOIN usuarios u ON u.id = p.cliente_id
           WHERE p.empresa_id = ?
             AND u.rol = 'CLIENTE'
             AND p.estado != 'CANCELLED'
             AND (p.estado_pago = 'APPROVED' OR p.estado IN ('CONFIRMED', 'PREPARING', 'DELIVERING', 'DELIVERED'))`,
          [actor.empresa_id]
        );

        return {
          status: 200,
          data: {
            items: rows,
            total: rows.length,
            clientes_con_compras: Number(clientesRow?.total_clientes_compra || 0),
          },
        };
      },
    },
    {
      method: 'POST',
      path: '/staff',
      permission: 'GESTIONAR_OPERACIONES_RECADITO',
      handler: async ({ db, actor, body }) => {
        const email = String(body.email || body.username || '').trim().toLowerCase();
        const nombre = String(body.nombre || email.split('@')[0] || '').trim();
        const rol = String(body.rol || 'OPERADOR').trim().toUpperCase();

        if (!email) {
          throw new ValidationError('email o username es obligatorio.');
        }

        const existing = await db.get(
          `SELECT * FROM usuarios
           WHERE empresa_id = ? AND proyecto = ? AND (LOWER(email) = ? OR LOWER(username) = ?)`,
          [actor.empresa_id, PROYECTO, email, email]
        );

        const now = new Date().toISOString();
        if (existing) {
          await db.run('UPDATE usuarios SET rol = ?, actualizado_en = ? WHERE id = ?', [
            rol,
            now,
            existing.id,
          ]);
          const updated = await db.get(
            'SELECT id, nombre, email, telefono, rol, activo FROM usuarios WHERE id = ?',
            [existing.id]
          );
          return { status: 200, data: { staff: updated } };
        }

        const id = uuidv7();
        await db.run(
          `INSERT INTO usuarios
             (id, proyecto, empresa_id, nombre, username, email, telefono, password_hash, rol, activo, creado_en, actualizado_en)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE, ?, ?)`,
          [
            id,
            PROYECTO,
            actor.empresa_id,
            nombre,
            email,
            email,
            body.telefono || null,
            hashPassword(body.password || 'del123'),
            rol,
            now,
            now,
          ]
        );

        const created = await db.get(
          'SELECT id, nombre, email, telefono, rol, activo FROM usuarios WHERE id = ?',
          [id]
        );
        return { status: 201, data: { staff: created } };
      },
    },
    {
      method: 'GET',
      path: '/notificaciones',
      permission: 'GESTIONAR_OPERACIONES_RECADITO',
      handler: async ({ db, actor }) => {
        const items = await db.all(
          'SELECT * FROM notificaciones_log WHERE empresa_id = ? ORDER BY creado_en DESC LIMIT 100',
          [actor.empresa_id]
        );
        return { status: 200, data: { items, total: items.length } };
      },
    },
    {
      method: 'POST',
      path: '/notificaciones',
      permission: 'GESTIONAR_OPERACIONES_RECADITO',
      handler: async ({ db, actor, body }) => {
        const phone = String(body.phone || body.destino || '').trim();
        const type = String(body.type || body.tipo || 'ORDER_CONFIRMED').trim();
        const message = String(body.message || body.data?.message || `Notificación ${type}`).trim();

        if (!phone) {
          throw new ValidationError('phone / destino es obligatorio.');
        }

        const waResult = await sendWhatsAppEvolution(phone, type, { message });
        const id = uuidv7();
        const now = new Date().toISOString();

        await db.run(
          `INSERT INTO notificaciones_log
             (id, empresa_id, cliente_id, canal, tipo, destino, mensaje, estado, proveedor_id, creado_en)
           VALUES (?, ?, ?, 'WHATSAPP', ?, ?, ?, ?, ?, ?)`,
          [
            id,
            actor.empresa_id,
            body.clientId || null,
            type,
            phone,
            message,
            waResult.success ? 'SENT' : 'ERROR',
            waResult.messageId || null,
            now,
          ]
        );

        return {
          status: 201,
          data: {
            id,
            sent: waResult.success,
            degraded: Boolean(waResult.degraded),
            messageId: waResult.messageId || null,
          },
        };
      },
    },
  ],
};

module.exports = { operationsModule };
