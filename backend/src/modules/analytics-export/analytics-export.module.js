const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { config } = require('../../core/config');
const { ValidationError } = require('../../core/errors');
const { recordAudit } = require('../audit/audit.module');

const SUMMARY_COLUMNS = [
  'proyecto',
  'empresa_hash',
  'empresa_rubro',
  'empresa_localidad',
  'anio_mes',
  'categoria_principal',
  'medio_pago',
  'total_operaciones',
  'clientes_unicos_estimados',
  'unidades_totales',
  'monto_sumado',
  'ticket_promedio',
  'ticket_mediana',
];

const DETAIL_COLUMNS = [
  'proyecto',
  'empresa_hash',
  'empresa_rubro',
  'empresa_provincia',
  'empresa_localidad',
  'empresa_cp',
  'cliente_hash',
  'cliente_localidad',
  'cliente_cp',
  'cliente_rango_etario',
  'zona_lat',
  'zona_lng',
  'fecha_utc',
  'dia_semana',
  'hora_local',
  'categoria_principal',
  'cantidad_items',
  'monto_total',
  'moneda',
  'medio_pago',
  'estado_operacion',
  'canal_origen',
];

function pseudonymizeId(rawId, salt = config.analyticsAnonSalt) {
  if (rawId === null || rawId === undefined || String(rawId).trim() === '') {
    return null;
  }
  return crypto
    .createHmac('sha256', String(salt))
    .update(String(rawId))
    .digest('hex')
    .slice(0, 12);
}

function roundCoord2(val) {
  if (val === null || val === undefined || val === '') return '';
  const n = Number(val);
  if (Number.isNaN(n)) return '';
  return (Math.round(n * 100) / 100).toFixed(2);
}

function formatMoney2(val) {
  const n = Number(val ?? 0);
  if (Number.isNaN(n)) return '0.00';
  return n.toFixed(2);
}

function parseJsonSafe(raw) {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function extractTimeParts(isoDate) {
  const d = isoDate ? new Date(isoDate) : new Date();
  if (Number.isNaN(d.getTime())) {
    return { fecha_utc: '', anio_mes: '', dia_semana: '', hora_local: '' };
  }
  const fecha_utc = d.toISOString().slice(0, 10);
  const anio_mes = fecha_utc.slice(0, 7);
  const dia_semana = String(d.getUTCDay());
  // America/Argentina/Buenos_Aires (UTC-3)
  const argDate = new Date(d.getTime() - 3 * 3600 * 1000);
  const hora_local = String(argDate.getUTCHours()).padStart(2, '0');
  return { fecha_utc, anio_mes, dia_semana, hora_local };
}

function sanitizeTransactionRow(row, proyectoDefault, salt) {
  const empConfig = parseJsonSafe(row.empresa_config_json);
  const cliMeta = parseJsonSafe(row.cliente_metadata_json);
  const timeParts = extractTimeParts(row.fecha_iso || row.creado_en);

  const empresaHash = row.empresa_hash || pseudonymizeId(row.empresa_id, salt) || 'S/D';
  const clienteHash = row.cliente_hash
    || (row.cliente_id ? pseudonymizeId(row.cliente_id, salt) : 'ANONIMO');

  return {
    proyecto: String(row.proyecto || proyectoDefault || 'modular'),
    empresa_hash: empresaHash,
    empresa_rubro: String(row.empresa_rubro ?? empConfig.rubro_comercial ?? 'S/D'),
    empresa_provincia: String(row.empresa_provincia ?? empConfig.provincia ?? 'S/D'),
    empresa_localidad: String(row.empresa_localidad ?? empConfig.localidad ?? 'S/D'),
    empresa_cp: String(row.empresa_cp ?? empConfig.codigo_postal ?? ''),
    cliente_hash: clienteHash,
    cliente_localidad: String(row.cliente_localidad ?? cliMeta.localidad ?? 'S/D'),
    cliente_cp: String(row.cliente_cp ?? cliMeta.codigo_postal ?? ''),
    cliente_rango_etario: String(row.cliente_rango_etario ?? cliMeta.rango_etario ?? 'S/D'),
    zona_lat: roundCoord2(row.zona_lat ?? cliMeta.zona_lat ?? empConfig.zona_lat),
    zona_lng: roundCoord2(row.zona_lng ?? cliMeta.zona_lng ?? empConfig.zona_lng),
    fecha_utc: row.fecha_utc || timeParts.fecha_utc,
    dia_semana: row.dia_semana !== undefined && row.dia_semana !== null ? String(row.dia_semana) : timeParts.dia_semana,
    hora_local: row.hora_local !== undefined && row.hora_local !== null ? String(row.hora_local).padStart(2, '0') : timeParts.hora_local,
    categoria_principal: String(row.categoria_principal || 'GENERAL'),
    cantidad_items: String(parseInt(row.cantidad_items ?? 1, 10) || 1),
    monto_total: formatMoney2(row.monto_total),
    moneda: String(row.moneda || 'ARS'),
    medio_pago: String(row.medio_pago || 'EFECTIVO'),
    estado_operacion: String(row.estado_operacion || 'COMPLETADA'),
    canal_origen: String(row.canal_origen || 'WEB'),
  };
}

function sanitizeSummaryRow(row, proyectoDefault, salt) {
  const empConfig = parseJsonSafe(row.empresa_config_json);
  return {
    proyecto: String(row.proyecto || proyectoDefault || 'modular'),
    empresa_hash: row.empresa_hash || pseudonymizeId(row.empresa_id, salt) || 'S/D',
    empresa_rubro: String(row.empresa_rubro ?? empConfig.rubro_comercial ?? 'S/D'),
    empresa_localidad: String(row.empresa_localidad ?? empConfig.localidad ?? 'S/D'),
    anio_mes: String(row.anio_mes || ''),
    categoria_principal: String(row.categoria_principal || 'GENERAL'),
    medio_pago: String(row.medio_pago || 'EFECTIVO'),
    total_operaciones: String(parseInt(row.total_operaciones ?? 0, 10) || 0),
    clientes_unicos_estimados: String(parseInt(row.clientes_unicos_estimados ?? 0, 10) || 0),
    unidades_totales: String(parseInt(row.unidades_totales ?? 0, 10) || 0),
    monto_sumado: formatMoney2(row.monto_sumado),
    ticket_promedio: formatMoney2(row.ticket_promedio),
    ticket_mediana: formatMoney2(row.ticket_mediana ?? row.ticket_promedio),
  };
}

function csvEscape(val) {
  const str = val === null || val === undefined ? '' : String(val);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsvBuffer(columns, rows) {
  const lines = [columns.join(',')];
  for (const row of rows) {
    lines.push(columns.map((col) => csvEscape(row[col])).join(','));
  }
  // BOM UTF-8 (\uFEFF) para Excel en español
  return Buffer.from('\uFEFF' + lines.join('\r\n'), 'utf8');
}

// CRC32 + escritor ZIP estándar (cero dependencias externas)
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const uncompressed = Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8');
    const compressed = zlib.deflateRawSync(uncompressed);
    const crc = crc32(uncompressed);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8
    localHeader.writeUInt16LE(8, 8); // deflate
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(uncompressed.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, compressed);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(uncompressed.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function createAnalyticsExportModule({
  proyecto = 'modular',
  fetchRawTransactions,
  fetchAggregatedSummary,
} = {}) {
  if (typeof fetchRawTransactions !== 'function' || typeof fetchAggregatedSummary !== 'function') {
    throw new Error('analytics-export requiere fetchRawTransactions y fetchAggregatedSummary.');
  }

  return {
    name: 'analytics-export',
    prefix: '/api/v1/sistema/analytics',
    permissions: {
      SOPORTE_PLATAFORMA: ['SOPORTE'],
    },
    routes: [
      {
        method: 'GET',
        path: '/preview',
        permission: 'SOPORTE_PLATAFORMA',
        allowWithoutCompany: true,
        handler: async ({ db, query }) => {
          const desde = query.get('desde') || null;
          const hasta = query.get('hasta') || null;
          const empresaId = query.get('empresa_id') || null;
          const salt = config.analyticsAnonSalt;

          const rawRows = await fetchRawTransactions(db, { desde, hasta, empresaId });
          const sanitized = rawRows.map((r) => sanitizeTransactionRow(r, proyecto, salt));
          const empresasSet = new Set(sanitized.map((r) => r.empresa_hash));
          const conLocalidad = sanitized.filter((r) => r.empresa_localidad && r.empresa_localidad !== 'S/D').length;
          const montoTotal = sanitized.reduce((acc, r) => acc + Number(r.monto_total || 0), 0);

          return {
            status: 200,
            data: {
              proyecto,
              desde,
              hasta,
              empresa_id_filtrada: empresaId,
              total_empresas: empresasSet.size,
              total_filas: sanitized.length,
              cobertura_localidad_pct: sanitized.length > 0 ? Number(((conLocalidad / sanitized.length) * 100).toFixed(1)) : 0,
              monto_total_estimado: Number(montoTotal.toFixed(2)),
            },
          };
        },
      },
      {
        method: 'GET',
        path: '/export',
        permission: 'SOPORTE_PLATAFORMA',
        allowWithoutCompany: true,
        handler: async ({ db, actor, query }) => {
          const desde = query.get('desde') || null;
          const hasta = query.get('hasta') || null;
          const empresaId = query.get('empresa_id') || null;
          const tipo = String(query.get('tipo') || query.get('formato') || 'zip').toLowerCase();
          const salt = config.analyticsAnonSalt;

          if (!['resumen', 'detalle', 'zip'].includes(tipo)) {
            throw new ValidationError('Parámetro tipo inválido. Use resumen, detalle o zip.');
          }

          const rawDetalle = await fetchRawTransactions(db, { desde, hasta, empresaId });
          const detalleRows = rawDetalle.map((r) => sanitizeTransactionRow(r, proyecto, salt));

          const rawResumen = await fetchAggregatedSummary(db, { desde, hasta, empresaId });
          const resumenRows = rawResumen.map((r) => sanitizeSummaryRow(r, proyecto, salt));

          await recordAudit(db, {
            empresaId: empresaId || actor.empresa_id || null,
            usuarioId: actor.id,
            rolUsuario: actor.rol,
            modulo: 'ANALYTICS',
            accion: 'EXPORT_ANALYTICS_CSV',
            entidadAfectada: 'analytics_export',
            detalle: {
              proyecto,
              desde,
              hasta,
              empresa_id_filtrada: empresaId,
              tipo,
              filas_exportadas: detalleRows.length,
              filas_resumen: resumenRows.length,
            },
          });

          const stamp = new Date().toISOString().slice(0, 10);

          if (tipo === 'resumen') {
            return {
              status: 200,
              rawBody: toCsvBuffer(SUMMARY_COLUMNS, resumenRows),
              contentType: 'text/csv; charset=utf-8',
              headers: {
                'Content-Disposition': `attachment; filename="01_resumen_metricas_${proyecto}_${stamp}.csv"`,
              },
            };
          }

          if (tipo === 'detalle') {
            return {
              status: 200,
              rawBody: toCsvBuffer(DETAIL_COLUMNS, detalleRows),
              contentType: 'text/csv; charset=utf-8',
              headers: {
                'Content-Disposition': `attachment; filename="02_transacciones_anonimizadas_${proyecto}_${stamp}.csv"`,
              },
            };
          }

          const zipBuf = buildZipBuffer([
            { name: '01_resumen_metricas.csv', data: toCsvBuffer(SUMMARY_COLUMNS, resumenRows) },
            { name: '02_transacciones_anonimizadas.csv', data: toCsvBuffer(DETAIL_COLUMNS, detalleRows) },
          ]);

          return {
            status: 200,
            rawBody: zipBuf,
            contentType: 'application/zip',
            headers: {
              'Content-Disposition': `attachment; filename="analytics_${proyecto}_${stamp}.zip"`,
            },
          };
        },
      },
    ],
  };
}

module.exports = {
  createAnalyticsExportModule,
  pseudonymizeId,
  sanitizeTransactionRow,
  sanitizeSummaryRow,
  SUMMARY_COLUMNS,
  DETAIL_COLUMNS,
};
