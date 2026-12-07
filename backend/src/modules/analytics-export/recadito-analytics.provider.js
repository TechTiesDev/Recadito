const { createAnalyticsExportModule } = require('./analytics-export.module');

function buildDateAndTenantWhere({ desde, hasta, empresaId }) {
  const clauses = ['1=1'];
  const params = [];

  if (empresaId) {
    clauses.push('p.empresa_id = ?');
    params.push(empresaId);
  }
  if (desde) {
    clauses.push('substr(p.creado_en, 1, 10) >= ?');
    params.push(desde);
  }
  if (hasta) {
    clauses.push('substr(p.creado_en, 1, 10) <= ?');
    params.push(hasta);
  }

  return { whereSql: clauses.join(' AND '), params };
}

function createRecaditoAnalyticsModule() {
  return createAnalyticsExportModule({
    proyecto: 'recadito',
    async fetchRawTransactions(db, filters) {
      const { whereSql, params } = buildDateAndTenantWhere(filters);

      const rows = db
        .prepare(`
          SELECT
            p.id AS pedido_id,
            p.empresa_id,
            e.config_json AS empresa_config_json,
            p.cliente_id,
            u.metadata_json AS cliente_metadata_json,
            p.lat AS zona_lat,
            p.lng AS zona_lng,
            p.creado_en,
            p.total AS monto_total,
            p.estado,
            p.estado_pago,
            p.comprobante_url,
            p.mp_payment_id,
            COALESCE(
              (SELECT COALESCE(prod.categoria, 'GENERAL')
               FROM items_pedido ip
               LEFT JOIN productos prod ON prod.id = ip.producto_id
               WHERE ip.pedido_id = p.id
               ORDER BY ip.subtotal DESC
               LIMIT 1),
              'GENERAL'
            ) AS categoria_principal,
            COALESCE(
              (SELECT SUM(ip.cantidad) FROM items_pedido ip WHERE ip.pedido_id = p.id),
              1
            ) AS cantidad_items
          FROM pedidos p
          JOIN empresas e ON e.id = p.empresa_id
          LEFT JOIN usuarios u ON u.id = p.cliente_id
          WHERE ${whereSql}
          ORDER BY p.creado_en DESC
        `)
        .all(...params);

      return rows.map((r) => ({
        proyecto: 'recadito',
        empresa_id: r.empresa_id,
        empresa_config_json: r.empresa_config_json,
        cliente_id: r.cliente_id,
        cliente_metadata_json: r.cliente_metadata_json,
        zona_lat: r.zona_lat,
        zona_lng: r.zona_lng,
        creado_en: r.creado_en,
        categoria_principal: r.categoria_principal || 'GENERAL',
        cantidad_items: r.cantidad_items || 1,
        monto_total: r.monto_total,
        moneda: 'ARS',
        medio_pago: r.mp_payment_id
          ? 'MERCADOPAGO'
          : r.comprobante_url
            ? 'QR_TRANSFERENCIA'
            : 'EFECTIVO',
        estado_operacion: r.estado === 'CANCELLED' ? 'CANCELADA' : 'COMPLETADA',
        canal_origen: 'WEB',
      }));
    },

    async fetchAggregatedSummary(db, filters) {
      const { whereSql, params } = buildDateAndTenantWhere(filters);

      const rows = db
        .prepare(`
          SELECT
            'recadito' AS proyecto,
            p.empresa_id,
            e.config_json AS empresa_config_json,
            substr(p.creado_en, 1, 7) AS anio_mes,
            COALESCE(
              (SELECT COALESCE(prod.categoria, 'GENERAL')
               FROM items_pedido ip
               LEFT JOIN productos prod ON prod.id = ip.producto_id
               WHERE ip.pedido_id = p.id
               ORDER BY ip.subtotal DESC
               LIMIT 1),
              'GENERAL'
            ) AS categoria_principal,
            CASE
              WHEN p.mp_payment_id IS NOT NULL THEN 'MERCADOPAGO'
              WHEN p.comprobante_url IS NOT NULL THEN 'QR_TRANSFERENCIA'
              ELSE 'EFECTIVO'
            END AS medio_pago,
            COUNT(DISTINCT p.id) AS total_operaciones,
            COUNT(DISTINCT p.cliente_id) AS clientes_unicos_estimados,
            COALESCE(SUM(
              COALESCE((SELECT SUM(ip.cantidad) FROM items_pedido ip WHERE ip.pedido_id = p.id), 1)
            ), 0) AS unidades_totales,
            COALESCE(SUM(p.total), 0) AS monto_sumado,
            COALESCE(AVG(p.total), 0) AS ticket_promedio
          FROM pedidos p
          JOIN empresas e ON e.id = p.empresa_id
          WHERE ${whereSql}
          GROUP BY
            p.empresa_id,
            anio_mes,
            categoria_principal,
            medio_pago
          ORDER BY anio_mes DESC, monto_sumado DESC
        `)
        .all(...params);

      return rows;
    },
  });
}

module.exports = { createRecaditoAnalyticsModule };
