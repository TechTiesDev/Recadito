const { uuidv7 } = require('../../core/uuidv7');
const { ValidationError, NotFoundError, ConflictError } = require('../../core/errors');
const { recordAudit } = require('../audit/audit.module');

/**
 * Módulo de dominio TallerApp acoplado sobre el Core Blueprint.
 * Tablas en snake_case plural, PKs con UUIDv7, empresa_id obligatorio,
 * restricciones compuestas UNIQUE(empresa_id, ...), importes en centavos
 * y auditoría inmutable en altas, bajas, anulaciones y cierres de caja.
 */
const tallerModule = {
  name: 'taller',
  prefix: '/api/v1/taller',
  permissions: {
    OPERAR_TALLER: ['MECANICO', 'OPERADOR', 'SUPERVISOR', 'DUENO', 'SOPORTE'],
    ADMINISTRAR_TALLER: ['DUENO', 'SOPORTE'],
  },
  init(db) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS vehiculos (
        id TEXT PRIMARY KEY,
        empresa_id TEXT NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
        cliente_id TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
        patente TEXT NOT NULL,
        marca TEXT NOT NULL,
        modelo TEXT NOT NULL,
        anio INTEGER,
        km_actual INTEGER NOT NULL DEFAULT 0 CHECK (km_actual >= 0),
        creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        actualizado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        UNIQUE(empresa_id, patente)
      );
      CREATE INDEX IF NOT EXISTS idx_vehiculos_empresa_patente ON vehiculos(empresa_id, patente);

      CREATE TABLE IF NOT EXISTS ordenes_trabajo (
        id TEXT PRIMARY KEY,
        empresa_id TEXT NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
        numero_ot TEXT NOT NULL,
        vehiculo_id TEXT NOT NULL REFERENCES vehiculos(id) ON DELETE RESTRICT,
        mecanico_id TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
        estado TEXT NOT NULL DEFAULT 'INGRESADO',
        km_ingreso INTEGER NOT NULL DEFAULT 0 CHECK (km_ingreso >= 0),
        nivel_combustible TEXT NOT NULL DEFAULT '1/2',
        observaciones_ingreso TEXT,
        diagnostico_mecanico TEXT,
        total_presupuestado_centavos INTEGER NOT NULL DEFAULT 0 CHECK (total_presupuestado_centavos >= 0),
        monto_pagado_centavos INTEGER NOT NULL DEFAULT 0 CHECK (monto_pagado_centavos >= 0),
        creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        actualizado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        UNIQUE(empresa_id, numero_ot)
      );
      CREATE INDEX IF NOT EXISTS idx_ot_empresa_estado ON ordenes_trabajo(empresa_id, estado, creado_en);

      CREATE TABLE IF NOT EXISTS repuestos (
        id TEXT PRIMARY KEY,
        empresa_id TEXT NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
        codigo TEXT NOT NULL,
        nombre TEXT NOT NULL,
        marca TEXT,
        rubro TEXT NOT NULL DEFAULT 'S/D',
        precio_costo_centavos INTEGER NOT NULL DEFAULT 0 CHECK (precio_costo_centavos >= 0),
        precio_venta_centavos INTEGER NOT NULL DEFAULT 0 CHECK (precio_venta_centavos >= 0),
        stock_actual INTEGER NOT NULL DEFAULT 0,
        stock_minimo INTEGER NOT NULL DEFAULT 0,
        activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
        creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        actualizado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        UNIQUE(empresa_id, codigo)
      );
      CREATE INDEX IF NOT EXISTS idx_repuestos_empresa_codigo ON repuestos(empresa_id, codigo);

      CREATE TABLE IF NOT EXISTS cajas_diarias (
        id TEXT PRIMARY KEY,
        empresa_id TEXT NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
        abierto_por_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
        cerrado_por_id TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
        estado TEXT NOT NULL DEFAULT 'ABIERTA' CHECK (estado IN ('ABIERTA', 'CERRADA')),
        saldo_inicial_centavos INTEGER NOT NULL DEFAULT 0,
        saldo_esperado_centavos INTEGER NOT NULL DEFAULT 0,
        saldo_real_centavos INTEGER,
        diferencia_centavos INTEGER,
        creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        actualizado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      );
      CREATE INDEX IF NOT EXISTS idx_cajas_empresa_estado ON cajas_diarias(empresa_id, estado);
    `);
  },
  routes: [
    {
      method: 'GET',
      path: '/ordenes',
      permission: 'OPERAR_TALLER',
      handler: ({ db, actor }) => {
        const items = db
          .prepare(`
            SELECT ot.*, v.patente, v.marca, v.modelo
            FROM ordenes_trabajo ot
            JOIN vehiculos v ON v.id = ot.vehiculo_id
            WHERE ot.empresa_id = ?
            ORDER BY ot.creado_en DESC
          `)
          .all(actor.empresa_id);
        return { status: 200, data: { items, total: items.length } };
      },
    },
    {
      method: 'POST',
      path: '/ordenes',
      permission: 'OPERAR_TALLER',
      handler: ({ db, actor, body }) => {
        const patente = String(body.patente || '').trim().toUpperCase();
        const marca = String(body.marca || '').trim();
        const modelo = String(body.modelo || '').trim();
        const numeroOt = String(body.numero_ot || '').trim().toUpperCase();
        const kmIngreso = Number(body.km_ingreso ?? 0);

        if (!patente || !marca || !modelo || !numeroOt || Number.isNaN(kmIngreso) || kmIngreso < 0) {
          throw new ValidationError('patente, marca, modelo, numero_ot y km_ingreso (>= 0) son obligatorios.');
        }

        const dupOt = db
          .prepare('SELECT id FROM ordenes_trabajo WHERE empresa_id = ? AND numero_ot = ?')
          .get(actor.empresa_id, numeroOt);
        if (dupOt) {
          throw new ConflictError(`La orden ${numeroOt} ya existe en este taller.`);
        }

        const now = new Date().toISOString();
        let vehiculo = db
          .prepare('SELECT * FROM vehiculos WHERE empresa_id = ? AND patente = ?')
          .get(actor.empresa_id, patente);

        if (!vehiculo) {
          const vehiculoId = uuidv7();
          db.prepare(`
            INSERT INTO vehiculos (id, empresa_id, patente, marca, modelo, km_actual, creado_en, actualizado_en)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `).run(vehiculoId, actor.empresa_id, patente, marca, modelo, kmIngreso, now, now);
          vehiculo = db.prepare('SELECT * FROM vehiculos WHERE id = ?').get(vehiculoId);
        } else {
          db.prepare('UPDATE vehiculos SET km_actual = ?, actualizado_en = ? WHERE id = ?').run(
            kmIngreso,
            now,
            vehiculo.id
          );
        }

        const otId = uuidv7();
        db.prepare(`
          INSERT INTO ordenes_trabajo (id, empresa_id, numero_ot, vehiculo_id, mecanico_id, estado, km_ingreso, observaciones_ingreso, creado_en, actualizado_en)
          VALUES (?, ?, ?, ?, ?, 'INGRESADO', ?, ?, ?, ?)
        `).run(
          otId,
          actor.empresa_id,
          numeroOt,
          vehiculo.id,
          body.mecanico_id || actor.id,
          kmIngreso,
          body.observaciones_ingreso || null,
          now,
          now
        );

        recordAudit(db, {
          empresaId: actor.empresa_id,
          usuarioId: actor.id,
          rolUsuario: actor.rol,
          modulo: 'TALLER_OT',
          accion: 'ALTA_ORDEN_TRABAJO',
          entidadAfectada: 'ordenes_trabajo',
          entidadId: otId,
          detalle: { numero_ot: numeroOt, patente, marca, modelo, km_ingreso: kmIngreso },
        });

        const orden = db.prepare('SELECT * FROM ordenes_trabajo WHERE id = ?').get(otId);
        return { status: 201, data: { orden, vehiculo } };
      },
    },
    {
      method: 'PATCH',
      path: '/ordenes/:id/anular',
      permission: 'ADMINISTRAR_TALLER',
      handler: ({ db, actor, params, body }) => {
        const ot = db
          .prepare('SELECT * FROM ordenes_trabajo WHERE id = ? AND empresa_id = ?')
          .get(params.id, actor.empresa_id);
        if (!ot) {
          throw new NotFoundError('Orden de trabajo no encontrada en este taller.');
        }

        const now = new Date().toISOString();
        db.prepare(`
          UPDATE ordenes_trabajo
          SET estado = 'CANCELADO', actualizado_en = ?
          WHERE id = ? AND empresa_id = ?
        `).run(now, ot.id, actor.empresa_id);

        recordAudit(db, {
          empresaId: actor.empresa_id,
          usuarioId: actor.id,
          rolUsuario: actor.rol,
          modulo: 'TALLER_OT',
          accion: 'ANULAR_ORDEN_TRABAJO',
          entidadAfectada: 'ordenes_trabajo',
          entidadId: ot.id,
          detalle: { numero_ot: ot.numero_ot, motivo: body.motivo || 'Cancelación administrativa' },
        });

        const updated = db.prepare('SELECT * FROM ordenes_trabajo WHERE id = ?').get(ot.id);
        return { status: 200, data: { orden: updated } };
      },
    },
    {
      method: 'GET',
      path: '/repuestos',
      permission: 'OPERAR_TALLER',
      handler: ({ db, actor }) => {
        const items = db
          .prepare('SELECT * FROM repuestos WHERE empresa_id = ? AND activo = 1 ORDER BY nombre ASC')
          .all(actor.empresa_id);
        return { status: 200, data: { items, total: items.length } };
      },
    },
    {
      method: 'POST',
      path: '/repuestos',
      permission: 'ADMINISTRAR_TALLER',
      handler: ({ db, actor, body }) => {
        const codigo = String(body.codigo || '').trim().toUpperCase();
        const nombre = String(body.nombre || '').trim();
        const precioVentaCentavos = Number(body.precio_venta_centavos ?? 0);
        const stockActual = Number(body.stock_actual ?? 0);

        if (!codigo || !nombre || Number.isNaN(precioVentaCentavos) || precioVentaCentavos < 0) {
          throw new ValidationError('codigo, nombre y precio_venta_centavos (>= 0) son obligatorios.');
        }

        const id = uuidv7();
        const now = new Date().toISOString();
        db.prepare(`
          INSERT INTO repuestos (id, empresa_id, codigo, nombre, marca, rubro, precio_costo_centavos, precio_venta_centavos, stock_actual, stock_minimo, activo, creado_en, actualizado_en)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
        `).run(
          id,
          actor.empresa_id,
          codigo,
          nombre,
          body.marca || null,
          body.rubro || 'GENERAL',
          Number(body.precio_costo_centavos ?? 0),
          precioVentaCentavos,
          stockActual,
          Number(body.stock_minimo ?? 0),
          now,
          now
        );

        recordAudit(db, {
          empresaId: actor.empresa_id,
          usuarioId: actor.id,
          rolUsuario: actor.rol,
          modulo: 'TALLER_STOCK',
          accion: 'ALTA_REPUESTO',
          entidadAfectada: 'repuestos',
          entidadId: id,
          detalle: { codigo, nombre, precio_venta_centavos: precioVentaCentavos, stock_actual: stockActual },
        });

        const repuesto = db.prepare('SELECT * FROM repuestos WHERE id = ?').get(id);
        return { status: 201, data: { repuesto } };
      },
    },
    {
      method: 'POST',
      path: '/caja/abrir',
      permission: 'ADMINISTRAR_TALLER',
      handler: ({ db, actor, body }) => {
        const abierta = db
          .prepare("SELECT id FROM cajas_diarias WHERE empresa_id = ? AND estado = 'ABIERTA'")
          .get(actor.empresa_id);
        if (abierta) {
          throw new ConflictError('Ya existe una caja abierta en este taller.');
        }

        const saldoInicial = Number(body.saldo_inicial_centavos ?? 0);
        const id = uuidv7();
        const now = new Date().toISOString();
        db.prepare(`
          INSERT INTO cajas_diarias (id, empresa_id, abierto_por_id, estado, saldo_inicial_centavos, saldo_esperado_centavos, creado_en, actualizado_en)
          VALUES (?, ?, ?, 'ABIERTA', ?, ?, ?, ?)
        `).run(id, actor.empresa_id, actor.id, saldoInicial, saldoInicial, now, now);

        recordAudit(db, {
          empresaId: actor.empresa_id,
          usuarioId: actor.id,
          rolUsuario: actor.rol,
          modulo: 'TALLER_CAJA',
          accion: 'APERTURA_CAJA_DIARIA',
          entidadAfectada: 'cajas_diarias',
          entidadId: id,
          detalle: { saldo_inicial_centavos: saldoInicial },
        });

        const caja = db.prepare('SELECT * FROM cajas_diarias WHERE id = ?').get(id);
        return { status: 201, data: { caja } };
      },
    },
    {
      method: 'POST',
      path: '/caja/:id/cerrar',
      permission: 'ADMINISTRAR_TALLER',
      handler: ({ db, actor, params, body }) => {
        const caja = db
          .prepare("SELECT * FROM cajas_diarias WHERE id = ? AND empresa_id = ? AND estado = 'ABIERTA'")
          .get(params.id, actor.empresa_id);
        if (!caja) {
          throw new NotFoundError('Caja abierta no encontrada en este taller.');
        }

        const saldoReal = Number(body.saldo_real_centavos ?? caja.saldo_esperado_centavos);
        const diferencia = saldoReal - caja.saldo_esperado_centavos;
        const now = new Date().toISOString();

        db.prepare(`
          UPDATE cajas_diarias
          SET estado = 'CERRADA', cerrado_por_id = ?, saldo_real_centavos = ?, diferencia_centavos = ?, actualizado_en = ?
          WHERE id = ? AND empresa_id = ?
        `).run(actor.id, saldoReal, diferencia, now, caja.id, actor.empresa_id);

        recordAudit(db, {
          empresaId: actor.empresa_id,
          usuarioId: actor.id,
          rolUsuario: actor.rol,
          modulo: 'TALLER_CAJA',
          accion: 'CIERRE_CAJA_DIARIA',
          entidadAfectada: 'cajas_diarias',
          entidadId: caja.id,
          detalle: {
            saldo_esperado_centavos: caja.saldo_esperado_centavos,
            saldo_real_centavos: saldoReal,
            diferencia_centavos: diferencia,
          },
        });

        const cerrada = db.prepare('SELECT * FROM cajas_diarias WHERE id = ?').get(caja.id);
        return { status: 200, data: { caja: cerrada } };
      },
    },
  ],
};

module.exports = { tallerModule };
