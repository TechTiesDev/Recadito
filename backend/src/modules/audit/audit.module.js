const { uuidv7 } = require('../../core/uuidv7');
const { logger } = require('../../core/logger');

function recordAudit(
  db,
  {
    empresaId = null,
    usuarioId,
    rolUsuario,
    terminal = 'WEB-01',
    modulo = 'CORE',
    accion,
    entidadAfectada = null,
    entidadId = null,
    detalle = {},
  }
) {
  const id = uuidv7();
  const creadoEn = new Date().toISOString();
  db.prepare(`
    INSERT INTO audit_logs (id, empresa_id, usuario_id, rol_usuario, terminal, modulo, accion, entidad_afectada, entidad_id, detalle_json, creado_en)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    empresaId,
    usuarioId,
    rolUsuario,
    terminal,
    modulo,
    accion,
    entidadAfectada,
    entidadId,
    JSON.stringify(detalle || {}),
    creadoEn
  );

  logger.audit(`${modulo}:${accion}`, {
    audit_id: id,
    empresa_id: empresaId,
    usuario_id: usuarioId,
    entidad: entidadAfectada,
    entidad_id: entidadId,
  });

  return { id, empresa_id: empresaId, modulo, accion, creado_en: creadoEn };
}

function listAuditLogs(db, { empresaId, modulo = null, accion = null, limit = 100 }) {
  const clauses = ['a.empresa_id = ?'];
  const params = [empresaId];

  if (modulo) {
    clauses.push('a.modulo = ?');
    params.push(modulo);
  }
  if (accion) {
    clauses.push('a.accion = ?');
    params.push(accion);
  }
  params.push(Math.min(Number(limit) || 100, 500));

  return db
    .prepare(`
      SELECT a.*, u.nombre AS usuario_nombre, u.username AS usuario_username
      FROM audit_logs a
      JOIN usuarios u ON u.id = a.usuario_id
      WHERE ${clauses.join(' AND ')}
      ORDER BY a.creado_en DESC
      LIMIT ?
    `)
    .all(...params);
}

const auditModule = {
  name: 'audit',
  prefix: '/api/v1/auditoria',
  permissions: {
    VER_AUDITORIA_EMPRESA: ['DUENO', 'SOPORTE'],
  },
  routes: [
    {
      method: 'GET',
      path: '',
      permission: 'VER_AUDITORIA_EMPRESA',
      handler: ({ db, actor, query }) => {
        const items = listAuditLogs(db, {
          empresaId: actor.empresa_id,
          modulo: query.get('modulo') || null,
          accion: query.get('accion') || null,
          limit: query.get('limit') || 100,
        });
        return { status: 200, data: { items, total: items.length } };
      },
    },
  ],
};

module.exports = { auditModule, recordAudit, listAuditLogs };
