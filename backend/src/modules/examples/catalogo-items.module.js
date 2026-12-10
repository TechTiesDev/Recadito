const { uuidv7 } = require('../../core/uuidv7');
const { ValidationError } = require('../../core/errors');
const { recordAudit } = require('../audit/audit.module');

const catalogoItemsModule = {
  name: 'catalogo-items',
  prefix: '/api/v1/catalogo-items',
  permissions: {
    LEER_CATALOGO: ['OPERADOR', 'SUPERVISOR', 'DUENO', 'SOPORTE'],
    EDITAR_CATALOGO: ['DUENO', 'SOPORTE'],
  },
  async init(db) {
    if (db.isPostgres) {
      await db.exec(`
        CREATE TABLE IF NOT EXISTS catalogo_items (
          id UUID PRIMARY KEY,
          empresa_id UUID NOT NULL REFERENCES core.empresas(id) ON DELETE RESTRICT,
          codigo VARCHAR(80) NOT NULL,
          nombre VARCHAR(150) NOT NULL,
          precio_centavos INTEGER NOT NULL DEFAULT 0 CHECK (precio_centavos >= 0),
          activo BOOLEAN NOT NULL DEFAULT TRUE,
          creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          UNIQUE(empresa_id, codigo)
        );
        CREATE INDEX IF NOT EXISTS idx_catalogo_items_empresa ON catalogo_items(empresa_id, activo);
      `);
      return;
    }

    await db.exec(`
      CREATE TABLE IF NOT EXISTS catalogo_items (
        id TEXT PRIMARY KEY,
        empresa_id TEXT NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
        codigo TEXT NOT NULL,
        nombre TEXT NOT NULL,
        precio_centavos INTEGER NOT NULL DEFAULT 0 CHECK (precio_centavos >= 0),
        activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
        creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        UNIQUE(empresa_id, codigo)
      );
      CREATE INDEX IF NOT EXISTS idx_catalogo_items_empresa ON catalogo_items(empresa_id, activo);
    `);
  },
  routes: [
    {
      method: 'GET',
      path: '',
      permission: 'LEER_CATALOGO',
      handler: async ({ db, actor }) => {
        const items = await db.all(
          'SELECT * FROM catalogo_items WHERE empresa_id = ? ORDER BY nombre ASC',
          [actor.empresa_id]
        );
        return { status: 200, data: { items, total: items.length } };
      },
    },
    {
      method: 'POST',
      path: '',
      permission: 'EDITAR_CATALOGO',
      handler: async ({ db, actor, body }) => {
        const codigo = String(body.codigo || '').trim().toUpperCase();
        const nombre = String(body.nombre || '').trim();
        const precioCentavos = Number(body.precio_centavos ?? 0);

        if (!codigo || !nombre || Number.isNaN(precioCentavos) || precioCentavos < 0) {
          throw new ValidationError('codigo, nombre y precio_centavos (>= 0) son obligatorios.');
        }

        const id = uuidv7();
        await db.run(
          `INSERT INTO catalogo_items (id, empresa_id, codigo, nombre, precio_centavos, activo)
           VALUES (?, ?, ?, ?, ?, TRUE)`,
          [id, actor.empresa_id, codigo, nombre, precioCentavos]
        );

        await recordAudit(db, {
          empresaId: actor.empresa_id,
          usuarioId: actor.id,
          rolUsuario: actor.rol,
          modulo: 'CATALOGO_ITEMS',
          accion: 'CREAR_ITEM',
          entidadAfectada: 'catalogo_items',
          entidadId: id,
          detalle: { codigo, nombre, precio_centavos: precioCentavos },
        });

        const item = await db.get('SELECT * FROM catalogo_items WHERE id = ?', [id]);
        return { status: 201, data: { item } };
      },
    },
  ],
};

module.exports = { catalogoItemsModule };
