process.env.LOG_SILENT = 'true';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const zlib = require('node:zlib');

const { createDatabase } = require('../src/core/database');
const { createRecaditoApp } = require('../src/server');

async function requestRaw(app, method, routePath, { token = null, body = null } = {}) {
  const req = new EventEmitter();
  req.method = method;
  req.url = routePath;
  req.headers = {
    host: 'localhost',
    'content-type': 'application/json',
  };
  if (token) req.headers['authorization'] = `Bearer ${token}`;

  let statusCode = 200;
  let headersOut = {};
  const chunks = [];
  const res = {
    writeHead(code, headers = {}) {
      statusCode = code;
      headersOut = headers;
    },
    end(chunk) {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), 'utf8'));
      }
    },
  };

  const promise = app.handleRequest(req, res);
  if (body !== null) {
    req.emit('data', typeof body === 'string' ? body : JSON.stringify(body));
  }
  req.emit('end');
  await promise;

  const rawBuffer = Buffer.concat(chunks);
  const text = rawBuffer.toString('utf8');
  let json = null;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = null;
  }

  return { status: statusCode, headers: headersOut, buffer: rawBuffer, text, json };
}

function parseCsv(csvText) {
  const clean = csvText.replace(/^\uFEFF/, '');
  const lines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const headers = lines[0].split(',');
  return lines.slice(1).map((line) => {
    const values = line.split(',');
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = values[idx] ?? '';
    });
    return obj;
  });
}

test('Módulo `analytics-export` en Recadito: Seguridad, Cero PII, Consistencia Matemática, Seudonimización y Auditoría', async (t) => {
  const db = createDatabase(':memory:');
  const app = createRecaditoApp({ db });

  // Registrar empresa con datos demográficos en config_json
  const regEmp = await requestRaw(app, 'POST', '/api/v1/empresas/registro', {
    body: {
      nombre_empresa: 'Almacén Don Pepe',
      nombre_dueno: 'Pepe Dueño',
      email_dueno: 'pepe@almacen.com',
      password_dueno: 'Clave123',
      config: {
        rubro_comercial: 'ALMACEN',
        provincia: 'Córdoba',
        localidad: 'Balnearia',
        codigo_postal: '5141',
      },
    },
  });
  assert.equal(regEmp.status, 201);
  const tokenDueno = regEmp.json.data.access_token;
  const empresaId = regEmp.json.data.empresa.id;

  // Crear producto y cliente con PII sensible (nombre, email, teléfono, dni_cuit)
  const prodRes = await requestRaw(app, 'POST', '/api/v1/productos', {
    token: tokenDueno,
    body: {
      codigo: 'YER-01',
      nombre: 'Yerba Mate 1kg',
      categoria: 'ALMACEN',
      precio: 3200,
      stock_actual: 20,
      stock_minimo: 2,
    },
  });
  assert.equal(prodRes.status, 201);
  const prodId = prodRes.json.data.producto.id;

  const cliRes = await requestRaw(app, 'POST', '/api/v1/clientes/registro', {
    body: {
      empresa_id: empresaId,
      nombre: 'Juan Pérez',
      email: 'juan@test.com',
      telefono: '3519999999',
      direccion: 'Calle Falsa 123',
      password: 'password123',
      localidad: 'Balnearia',
      codigo_postal: '5141',
      rango_etario: '26-35',
    },
  });
  assert.equal(cliRes.status, 201);
  const tokenCliente = cliRes.json.data.access_token;
  const clienteUuid = cliRes.json.data.usuario.id;

  // Inyectar DNI explícito en core.usuarios para verificar que jamás salga en CSV
  db.prepare('UPDATE usuarios SET dni_cuit = ? WHERE id = ?').run('30111222', clienteUuid);

  // Crear 2 pedidos del mismo cliente
  const o1 = await requestRaw(app, 'POST', '/api/v1/pedidos', {
    token: tokenCliente,
    body: {
      address: 'Calle Falsa 123',
      lat: -31.0149,
      lng: -62.6634,
      items: [{ productId: prodId, quantity: 2 }],
    },
  });
  assert.equal(o1.status, 201);

  const o2 = await requestRaw(app, 'POST', '/api/v1/pedidos', {
    token: tokenCliente,
    body: {
      address: 'Calle Falsa 123',
      lat: -31.0151,
      lng: -62.6638,
      items: [{ productId: prodId, quantity: 1 }],
    },
  });
  assert.equal(o2.status, 201);

  // Login SOPORTE
  const loginSoporte = await requestRaw(app, 'POST', '/api/v1/auth/login', {
    body: { identifier: 'soporte@modular.local', password: 'SoporteSeguridad2026!' },
  });
  assert.equal(loginSoporte.status, 200);
  const tokenSoporte = loginSoporte.json.data.access_token;

  await t.test('Test 1 (Control de Acceso): DUENO y CLIENTE reciben 403 Forbidden en export y preview', async () => {
    const rDuenoExp = await requestRaw(app, 'GET', '/api/v1/sistema/analytics/export?tipo=detalle', {
      token: tokenDueno,
    });
    assert.equal(rDuenoExp.status, 403);

    const rCliExp = await requestRaw(app, 'GET', '/api/v1/sistema/analytics/export?tipo=resumen', {
      token: tokenCliente,
    });
    assert.equal(rCliExp.status, 403);

    const rDuenoPrev = await requestRaw(app, 'GET', '/api/v1/sistema/analytics/preview', {
      token: tokenDueno,
    });
    assert.equal(rDuenoPrev.status, 403);
  });

  let detalleCsvText = '';
  let resumenCsvText = '';

  await t.test('Test 2 (Cero Fuga de PII): Ningún dato personal aparece en los CSVs generados', async () => {
    const detRes = await requestRaw(app, 'GET', '/api/v1/sistema/analytics/export?tipo=detalle', {
      token: tokenSoporte,
    });
    assert.equal(detRes.status, 200);
    detalleCsvText = detRes.text;

    const sumRes = await requestRaw(app, 'GET', '/api/v1/sistema/analytics/export?tipo=resumen', {
      token: tokenSoporte,
    });
    assert.equal(sumRes.status, 200);
    resumenCsvText = sumRes.text;

    const zipRes = await requestRaw(app, 'GET', '/api/v1/sistema/analytics/export?tipo=zip', {
      token: tokenSoporte,
    });
    assert.equal(zipRes.status, 200);
    assert.equal(zipRes.headers['Content-Type'], 'application/zip');
    assert.ok(zipRes.buffer.length > 50);

    const forbiddenValues = ['Juan Pérez', 'juan@test.com', '3519999999', '30111222', 'Calle Falsa 123', 'Almacén Don Pepe'];
    for (const pii of forbiddenValues) {
      assert.equal(detalleCsvText.includes(pii), false, `Fuga de PII en detalle CSV: ${pii}`);
      assert.equal(resumenCsvText.includes(pii), false, `Fuga de PII en resumen CSV: ${pii}`);
    }
  });

  await t.test('Test 3 (Consistencia Matemática): SUM(monto_total) detalle === SUM(monto_sumado) resumen', async () => {
    const detRows = parseCsv(detalleCsvText);
    const sumRows = parseCsv(resumenCsvText);

    assert.equal(detRows.length, 2);
    const sumDetalle = detRows.reduce((acc, r) => acc + Number(r.monto_total), 0);
    const sumResumen = sumRows.reduce((acc, r) => acc + Number(r.monto_sumado), 0);

    assert.equal(Number(sumDetalle.toFixed(2)), 9600);
    assert.equal(Number(sumResumen.toFixed(2)), 9600);
    assert.equal(Math.abs(sumDetalle - sumResumen), 0);
  });

  await t.test('Test 4 (Seudonimización Estable): Mismo cliente_hash de 12 hex distinto del UUID original', async () => {
    const detRows = parseCsv(detalleCsvText);
    assert.equal(detRows.length, 2);
    assert.equal(detRows[0].cliente_hash.length, 12);
    assert.equal(detRows[0].cliente_hash, detRows[1].cliente_hash);
    assert.notEqual(detRows[0].cliente_hash, clienteUuid);
    const lats = detRows.map((r) => r.zona_lat).sort();
    assert.deepEqual(lats, ['-31.01', '-31.02']);
    assert.equal(detRows[0].zona_lng, '-62.66');
  });

  await t.test('Test 5 (Auditoría Inmutable): EXPORT_ANALYTICS_CSV registrado en audit_logs', async () => {
    const logs = db
      .prepare("SELECT * FROM audit_logs WHERE modulo = 'ANALYTICS' AND accion = 'EXPORT_ANALYTICS_CSV'")
      .all();
    assert.ok(logs.length >= 3);
  });
});
