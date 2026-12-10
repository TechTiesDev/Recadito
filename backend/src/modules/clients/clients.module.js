const { uuidv7 } = require('../../core/uuidv7');
const { PROYECTO } = require('../../core/database');
const { hashPassword, issueSessionTokens } = require('../../core/crypto');
const { ValidationError, ConflictError, NotFoundError } = require('../../core/errors');
const { recordAudit } = require('../audit/audit.module');
const { sanitizeUser } = require('../auth/auth.module');

const clientsModule = {
  name: 'clients',
  prefix: '/api/v1/clientes',
  permissions: {
    PERFIL_CLIENTE: ['CLIENTE'],
    GESTIONAR_CLIENTES_EMPRESA: ['OPERADOR', 'SUPERVISOR', 'DUENO', 'SOPORTE'],
  },
  routes: [
    {
      method: 'GET',
      path: '/comercios',
      public: true,
      handler: async ({ db }) => {
        const items = await db.all(
          'SELECT id, nombre, direccion FROM empresas WHERE proyecto = ? AND activo = TRUE ORDER BY nombre ASC',
          [PROYECTO]
        );
        return { status: 200, data: { items, total: items.length } };
      },
    },
    {
      method: 'POST',
      path: '/registro',
      public: true,
      handler: async ({ db, body }) => {
        const nombre = String(body.nombre || '').trim();
        const email = String(body.email || '').trim().toLowerCase();
        const telefono = String(body.telefono || '').trim();
        const direccion = String(body.direccion || '').trim();
        const password = String(body.password || '');

        if (!nombre || !email || !telefono || !direccion || !password) {
          throw new ValidationError(
            'nombre, email, telefono, direccion y password son obligatorios para registrarse como cliente.'
          );
        }
        if (password.length < 4) {
          throw new ValidationError('La contraseña debe tener al menos 4 caracteres.');
        }

        let empresa = null;
        if (body.empresa_id) {
          empresa = await db.get(
            'SELECT * FROM empresas WHERE id = ? AND proyecto = ? AND activo = TRUE',
            [String(body.empresa_id).trim(), PROYECTO]
          );
        } else {
          const activas = await db.all(
            'SELECT * FROM empresas WHERE proyecto = ? AND activo = TRUE',
            [PROYECTO]
          );
          if (activas.length === 1) {
            empresa = activas[0];
          } else if (activas.length > 1) {
            throw new ValidationError('Debe seleccionar el comercio (empresa_id) donde desea registrarse.');
          }
        }

        if (!empresa) {
          throw new NotFoundError('No existe un comercio activo disponible para el registro.');
        }

        const dup = await db.get(
          `SELECT id FROM usuarios
           WHERE proyecto IN (?, 'global') AND (LOWER(email) = ? OR LOWER(username) = ?)`,
          [PROYECTO, email, email]
        );
        if (dup) {
          throw new ConflictError('Ya existe una cuenta registrada con ese email.');
        }

        const id = uuidv7();
        const now = new Date().toISOString();
        const metadataJson = JSON.stringify({
          provincia: body.provincia ? String(body.provincia).trim() : 'S/D',
          localidad: body.localidad ? String(body.localidad).trim() : 'S/D',
          codigo_postal: body.codigo_postal ? String(body.codigo_postal).trim() : '',
          rango_etario: body.rango_etario ? String(body.rango_etario).trim() : 'S/D',
          genero: body.genero ? String(body.genero).trim() : 'S/D',
        });

        await db.run(
          `INSERT INTO usuarios
             (id, proyecto, empresa_id, nombre, username, email, telefono, direccion, metadata_json, password_hash, rol, activo, creado_en, actualizado_en)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'CLIENTE', TRUE, ?, ?)`,
          [
            id,
            PROYECTO,
            empresa.id,
            nombre,
            email,
            email,
            telefono,
            direccion,
            metadataJson,
            hashPassword(password),
            now,
            now,
          ]
        );

        await recordAudit(db, {
          empresaId: empresa.id,
          usuarioId: id,
          rolUsuario: 'CLIENTE',
          modulo: 'CLIENTS',
          accion: 'AUTOREGISTRO_CLIENTE',
          entidadAfectada: 'usuarios',
          entidadId: id,
          detalle: { email, nombre, telefono },
        });

        const created = await db.get('SELECT * FROM usuarios WHERE id = ?', [id]);
        const tokens = issueSessionTokens(created, empresa.nombre);
        return {
          status: 201,
          data: {
            ...tokens,
            usuario: sanitizeUser(created, empresa.nombre),
          },
        };
      },
    },
    {
      method: 'GET',
      path: '/mi-perfil',
      permission: 'PERFIL_CLIENTE',
      handler: ({ actor }) => {
        return {
          status: 200,
          data: {
            cliente: sanitizeUser(actor, actor.empresa_nombre),
          },
        };
      },
    },
    {
      method: 'GET',
      path: '',
      permission: 'GESTIONAR_CLIENTES_EMPRESA',
      handler: async ({ db, actor }) => {
        const rows = await db.all(
          `SELECT id, empresa_id, nombre, username, email, telefono, direccion, rol, activo, creado_en
           FROM usuarios
           WHERE empresa_id = ? AND proyecto = ? AND rol = 'CLIENTE' AND activo = TRUE
           ORDER BY nombre ASC`,
          [actor.empresa_id, PROYECTO]
        );
        return { status: 200, data: { items: rows, total: rows.length } };
      },
    },
  ],
};

module.exports = { clientsModule };
