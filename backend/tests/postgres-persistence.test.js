process.env.LOG_SILENT = 'true';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');

const {
  createDatabase,
  sanitizeDatabaseUrl,
  cleanPgConnectionString,
  extractMaskedDbHost,
  convertPlaceholdersToPg,
  seedInitialSoporte,
  runWithDbContext,
} = require('../src/core/database');
const { createModularApp } = require('../src/app');
const { createRecaditoApp } = require('../src/server');

async function requestJson(app, method, routePath, { token = null, body = null } = {}) {
  const req = new EventEmitter();
  req.method = method;
  req.url = routePath;
  req.headers = { host: 'localhost', 'content-type': 'application/json' };
  if (token) req.headers['authorization'] = `Bearer ${token}`;

  let statusCode = 200;
  let responseBody = '';
  const res = {
    writeHead(code) {
      statusCode = code;
    },
    end(chunk) {
      if (chunk) responseBody += chunk;
    },
  };

  const promise = app.handleRequest(req, res);
  if (body !== null) {
    req.emit('data', JSON.stringify(body));
  }
  req.emit('end');
  await promise;

  return {
    status: statusCode,
    json: responseBody ? JSON.parse(responseBody) : {},
  };
}

test('Persistencia PostgreSQL (Supabase), Fail-Fast en Render, Sanitización URL y Seed Idempotente', async (t) => {
  await t.test('1. Sanitización de DATABASE_URL, limpieza Supavisor y extracción segura de db_host', () => {
    const dirty = '  "postgresql://app_recadito:secreto@aws-0-sa-east-1.pooler.supabase.com:6543/postgres?pgbouncer=true&schema=recadito&sslmode=require"  ';
    const sanitized = sanitizeDatabaseUrl(dirty);
    assert.ok(sanitized.startsWith('postgresql://'));

    const cleaned = cleanPgConnectionString(sanitized);
    assert.equal(cleaned.includes('pgbouncer='), false);
    assert.equal(cleaned.includes('schema='), false);
    assert.equal(cleaned.includes('sslmode=require'), true);

    const maskedHost = extractMaskedDbHost(sanitized);
    assert.equal(maskedHost, 'aws-0-sa-east-1.pooler.supabase.com');
    assert.equal(maskedHost.includes('secreto'), false);

    assert.equal(
      convertPlaceholdersToPg("SELECT * FROM usuarios WHERE nombre = '?' AND id = ?"),
      "SELECT * FROM usuarios WHERE nombre = '?' AND id = $1"
    );
  });

  await t.test('2. Fail-Fast obligatorio en producción (RENDER=true o NODE_ENV=production sin DATABASE_URL)', () => {
    const prevRender = process.env.RENDER;
    const prevNodeEnv = process.env.NODE_ENV;
    const prevDbUrl = process.env.DATABASE_URL;

    try {
      delete process.env.DATABASE_URL;
      process.env.RENDER = 'true';
      process.env.NODE_ENV = 'production';

      assert.throws(() => createDatabase(), /DATABASE_URL PostgreSQL obligatoria/);
    } finally {
      if (prevRender === undefined) delete process.env.RENDER;
      else process.env.RENDER = prevRender;

      if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevNodeEnv;

      if (prevDbUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = prevDbUrl;
    }
  });

  await t.test('3. Seed 100% idempotente: cambiar email y password de SOPORTE y reiniciar no los pisa', async () => {
    const db = createDatabase(':memory:');
    const app = createRecaditoApp({ db });

    const loginOld = await requestJson(app, 'POST', '/api/v1/auth/login', {
      body: { identifier: 'soporte@modular.local', password: 'SoporteSeguridad2026!' },
    });
    assert.equal(loginOld.status, 200);
    const token = loginOld.json.data.access_token;
    const soporteId = loginOld.json.data.usuario.id;

    // Cambiar email y contraseña del usuario Soporte
    const patchRes = await requestJson(app, 'PATCH', `/api/v1/auth/soporte/usuarios/${soporteId}`, {
      token,
      body: {
        email: 'admin.nuevo@recadito.app',
        password: 'NuevaClaveUltraSegura2026!',
      },
    });
    assert.equal(patchRes.status, 200);

    // Simular reinicio ejecutando seedInitialSoporte nuevamente
    await seedInitialSoporte(db);

    // Debe conservar 1 solo usuario SOPORTE y entrar con la nueva clave (no volver a la vieja)
    const countRow = await db.get("SELECT COUNT(*) AS total FROM usuarios WHERE rol = 'SOPORTE'");
    assert.equal(Number(countRow.total), 1);

    const loginNew = await requestJson(app, 'POST', '/api/v1/auth/login', {
      body: { identifier: 'admin.nuevo@recadito.app', password: 'NuevaClaveUltraSegura2026!' },
    });
    assert.equal(loginNew.status, 200);

    const loginDefault = await requestJson(app, 'POST', '/api/v1/auth/login', {
      body: { identifier: 'soporte@modular.local', password: 'SoporteSeguridad2026!' },
    });
    assert.equal(loginDefault.status, 401);
  });

  await t.test('4. Adaptador PostgreSQL inyecta search_path/RLS context y /api/v1/health expone db_engine=postgresql', async () => {
    const executedQueries = [];
    const fakePool = {
      async connect() {
        return {
          async query(sql, params = []) {
            executedQueries.push({ sql: String(sql).trim(), params });
            if (sql.includes('FROM schema_migrations')) {
              return { rows: [{ total: 1 }], rowCount: 1 };
            }
            if (sql.includes("WHERE rol = 'SOPORTE'")) {
              return { rows: [{ id: '01900000-0000-7000-8000-000000000001' }], rowCount: 1 };
            }
            if (sql.includes('SELECT 1 AS ok')) {
              return { rows: [{ ok: 1 }], rowCount: 1 };
            }
            return { rows: [], rowCount: 0 };
          },
          release() {},
        };
      },
      async end() {},
    };

    const pgDb = createDatabase({
      connectionString: 'postgresql://app_recadito:pass@aws-0-sa-east-1.pooler.supabase.com:6543/postgres',
      customPool: fakePool,
    });

    const app = createModularApp({ db: pgDb });
    const health = await requestJson(app, 'GET', '/api/v1/health');
    assert.equal(health.status, 200);
    assert.equal(health.json.db_engine, 'postgresql');
    assert.equal(health.json.db_host, 'aws-0-sa-east-1.pooler.supabase.com');

    assert.ok(
      executedQueries.some((q) => q.sql.includes('SET LOCAL search_path TO recadito, core, public'))
    );
    assert.ok(
      executedQueries.some(
        (q) =>
          q.sql.includes("set_config('app.current_proyecto'") &&
          q.params[0] === 'recadito' &&
          q.params[1] === 'SOPORTE'
      )
    );

    // Probar contexto de un usuario autenticado propagando rol y empresa_id
    await runWithDbContext(
      {
        proyecto: 'recadito',
        userRole: 'DUENO',
        empresaId: '01900000-0000-7000-8000-000000000099',
        userId: '01900000-0000-7000-8000-000000000088',
      },
      async () => {
        await pgDb.get('SELECT 1 AS ok');
      }
    );

    assert.ok(
      executedQueries.some(
        (q) =>
          q.sql.includes("set_config('app.current_user_role'") &&
          q.params[1] === 'DUENO' &&
          q.params[2] === '01900000-0000-7000-8000-000000000099'
      )
    );
  });

  await t.test('5. E2 Regresión PostgreSQL JSONB: listAuditLogs normaliza detalle_json objeto a string y usa LEFT JOIN', async () => {
    const { listAuditLogs } = require('../src/modules/audit/audit.module');
    let capturedSql = '';
    const mockPgDb = {
      isPostgres: true,
      async all(sql) {
        capturedSql = sql;
        return [
          {
            id: '01900000-0000-7000-8000-000000000500',
            proyecto: 'recadito',
            empresa_id: '01900000-0000-7000-8000-000000000099',
            usuario_id: '01900000-0000-7000-8000-000000000001',
            rol_usuario: 'SOPORTE',
            modulo: 'TENANCY',
            accion: 'SOPORTE_INGRESO_EMPRESA',
            detalle_json: { ip_origen: '127.0.0.1' }, // Objeto JSONB devuelto por `pg`
            usuario_nombre: 'SOPORTE',
            usuario_username: 'sistema',
            creado_en: '2026-12-11T13:00:00.000Z',
          },
        ];
      },
    };

    const rows = await listAuditLogs(mockPgDb, {
      empresaId: '01900000-0000-7000-8000-000000000099',
    });
    assert.ok(capturedSql.includes('LEFT JOIN usuarios u'));
    assert.equal(rows.length, 1);
    assert.equal(typeof rows[0].detalle_json, 'string');
    assert.equal(rows[0].detalle_json, '{"ip_origen":"127.0.0.1"}');
    assert.deepEqual(rows[0].detalle, { ip_origen: '127.0.0.1' });
  });
});
