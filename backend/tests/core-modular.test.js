process.env.LOG_SILENT = 'true';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const { createDatabase } = require('../src/core/database');
const { createModularApp } = require('../src/app');
const { catalogoItemsModule } = require('../src/modules/examples/catalogo-items.module');

async function requestJson(app, method, routePath, { token = null, body = null } = {}) {
  const req = new EventEmitter();
  req.method = method;
  req.url = routePath;
  req.headers = {
    host: 'localhost',
    'content-type': 'application/json',
  };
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
    req.emit('data', typeof body === 'string' ? body : JSON.stringify(body));
  }
  req.emit('end');
  await promise;

  return {
    status: statusCode,
    json: responseBody ? JSON.parse(responseBody) : {},
  };
}

test('Core Blueprint Modular: Migraciones, Multi-Tenant, RBAC, Auditoría Inmutable, Extensión por Módulo y Hot Backup', async (t) => {
  const db = createDatabase(':memory:');
  const app = createModularApp({ db, extraModules: [catalogoItemsModule] });
  const baseUrl = app;

  await t.test('1. Healthcheck y verificación de módulos registrados y migraciones', async () => {
    const { status, json } = await requestJson(baseUrl, 'GET', '/api/v1/health');
    assert.equal(status, 200);
    assert.equal(json.ok, true);
    assert.deepEqual(json.modules, ['tenancy', 'auth', 'audit', 'storage', 'catalogo-items']);
    assert.ok(json.migrations_applied >= 1);
  });

  let tokenTenantA = null;
  let empresaIdA = null;
  let tokenTenantB = null;
  let tokenOperadorA = null;

  await t.test('2. Alta atómica de 2 empresas independientes (Aislamiento Multi-Tenant)', async () => {
    const resA = await requestJson(baseUrl, 'POST', '/api/v1/empresas/registro', {
      body: {
        nombre_empresa: 'Minimercado Norte',
        nombre_dueno: 'Lucas Norte',
        email_dueno: 'lucas@norte.com',
        password_dueno: 'Clave1234',
      },
    });
    assert.equal(resA.status, 201);
    tokenTenantA = resA.json.data.access_token;
    empresaIdA = resA.json.data.empresa.id;

    const resB = await requestJson(baseUrl, 'POST', '/api/v1/empresas/registro', {
      body: {
        nombre_empresa: 'Taller Sur',
        nombre_dueno: 'Martina Sur',
        email_dueno: 'martina@sur.com',
        password_dueno: 'Clave5678',
      },
    });
    assert.equal(resB.status, 201);
    tokenTenantB = resB.json.data.access_token;
    assert.notEqual(empresaIdA, resB.json.data.empresa.id);
  });

  await t.test('3. Gestión de usuarios con RBAC y bloqueo de escalación a SOPORTE', async () => {
    const attemptSoporte = await requestJson(baseUrl, 'POST', '/api/v1/auth/usuarios', {
      token: tokenTenantA,
      body: {
        nombre: 'Hacker',
        username: 'hacker',
        password: '123',
        rol: 'SOPORTE',
      },
    });
    assert.equal(attemptSoporte.status, 403);

    const createOp = await requestJson(baseUrl, 'POST', '/api/v1/auth/usuarios', {
      token: tokenTenantA,
      body: {
        nombre: 'Cajero Uno',
        username: 'cajero1',
        password: '1111',
        rol: 'OPERADOR',
      },
    });
    assert.equal(createOp.status, 201);
    assert.equal(createOp.json.data.usuario.empresa_id, empresaIdA);

    const loginOp = await requestJson(baseUrl, 'POST', '/api/v1/auth/login', {
      body: { identifier: 'cajero1', password: '1111' },
    });
    assert.equal(loginOp.status, 200);
    tokenOperadorA = loginOp.json.data.access_token;
  });

  await t.test('4. Extensibilidad por Módulo (`catalogo-items`) y aislamiento entre Tenant A y Tenant B', async () => {
    // Dueño de A crea un ítem
    const createItem = await requestJson(baseUrl, 'POST', '/api/v1/catalogo-items', {
      token: tokenTenantA,
      body: { codigo: 'BEB-01', nombre: 'Agua Mineral 1.5L', precio_centavos: 150000 },
    });
    assert.equal(createItem.status, 201);

    // Operador de A puede leer pero NO crear (RBAC)
    const opRead = await requestJson(baseUrl, 'GET', '/api/v1/catalogo-items', {
      token: tokenOperadorA,
    });
    assert.equal(opRead.status, 200);
    assert.equal(opRead.json.data.total, 1);

    const opCreate = await requestJson(baseUrl, 'POST', '/api/v1/catalogo-items', {
      token: tokenOperadorA,
      body: { codigo: 'BEB-02', nombre: 'Gaseosa', precio_centavos: 200000 },
    });
    assert.equal(opCreate.status, 403);

    // Tenant B consulta su catálogo y ve 0 ítems (Aislamiento Multi-Tenant estricto)
    const listB = await requestJson(baseUrl, 'GET', '/api/v1/catalogo-items', {
      token: tokenTenantB,
    });
    assert.equal(listB.status, 200);
    assert.equal(listB.json.data.total, 0);
  });

  await t.test('5. Rol Global SOPORTE: Inmersión contextual auditada (`INGRESO` y `SALIDA`)', async () => {
    const loginSoporte = await requestJson(baseUrl, 'POST', '/api/v1/auth/login', {
      body: { identifier: 'soporte@modular.local', password: 'SoporteSeguridad2026!' },
    });
    assert.equal(loginSoporte.status, 200);
    const globalSoporteToken = loginSoporte.json.data.access_token;

    // Sin ingresar a empresa, SOPORTE no puede consultar módulos operativos de empresa
    const blockedNoCompany = await requestJson(baseUrl, 'GET', '/api/v1/catalogo-items', {
      token: globalSoporteToken,
    });
    assert.equal(blockedNoCompany.status, 403);

    // Ingresa a Empresa A
    const enterRes = await requestJson(
      baseUrl,
      'POST',
      `/api/v1/empresas/${empresaIdA}/ingresar`,
      { token: globalSoporteToken }
    );
    assert.equal(enterRes.status, 200);
    const immersedToken = enterRes.json.data.access_token;

    // Ahora puede ver el catálogo de Empresa A
    const readAsSoporte = await requestJson(baseUrl, 'GET', '/api/v1/catalogo-items', {
      token: immersedToken,
    });
    assert.equal(readAsSoporte.status, 200);
    assert.equal(readAsSoporte.json.data.total, 1);

    // Sale de Empresa A hacia consola global
    const exitRes = await requestJson(baseUrl, 'POST', '/api/v1/empresas/salir', {
      token: immersedToken,
    });
    assert.equal(exitRes.status, 200);
    assert.equal(exitRes.json.data.modo_soporte_activo, false);

    // CRUD completo de usuarios SOPORTE y protección contra auto-eliminación (Test 6 de TallerApp)
    const createSoporte2 = await requestJson(baseUrl, 'POST', '/api/v1/auth/soporte/usuarios', {
      token: globalSoporteToken,
      body: {
        nombre: 'Soporte Secundario',
        email: 'soporte2@modular.local',
        password: 'ClaveSoporte2!',
      },
    });
    assert.equal(createSoporte2.status, 201);
    const soporte2Id = createSoporte2.json.data.usuario.id;

    const listSoporte = await requestJson(baseUrl, 'GET', '/api/v1/auth/soporte/usuarios', {
      token: globalSoporteToken,
    });
    assert.equal(listSoporte.status, 200);
    assert.equal(listSoporte.json.data.total, 2);

    const patchSoporte2 = await requestJson(
      baseUrl,
      'PATCH',
      `/api/v1/auth/soporte/usuarios/${soporte2Id}`,
      {
        token: globalSoporteToken,
        body: { nombre: 'Soporte Nivel 2', telefono: '+549351000000' },
      }
    );
    assert.equal(patchSoporte2.status, 200);
    assert.equal(patchSoporte2.json.data.usuario.nombre, 'Soporte Nivel 2');

    // Prohibir auto-eliminación del propio usuario Soporte en sesión (400 Bad Request)
    const selfId = loginSoporte.json.data.usuario.id;
    const selfDelete = await requestJson(
      baseUrl,
      'DELETE',
      `/api/v1/auth/soporte/usuarios/${selfId}`,
      { token: globalSoporteToken }
    );
    assert.equal(selfDelete.status, 400);

    // Eliminar otro usuario Soporte y probar cambio de contraseña propia + backup/restore/clear de storage
    const deleteSoporte2 = await requestJson(
      baseUrl,
      'DELETE',
      `/api/v1/auth/soporte/usuarios/${soporte2Id}`,
      { token: globalSoporteToken }
    );
    assert.equal(deleteSoporte2.status, 200);

    const restoreStorage = await requestJson(baseUrl, 'POST', '/api/v1/sistema/storage/restore', {
      token: globalSoporteToken,
      body: {
        archivos: [
          {
            empresa_id: empresaIdA,
            modulo: 'OT',
            entidad_id: 'ot-01',
            ruta_objeto: 'ots/ot-01/frente.jpg',
            url_publica: '/uploads/ots/ot-01/frente.jpg',
            tamano_bytes: 120000,
          },
        ],
      },
    });
    assert.equal(restoreStorage.status, 200);
    assert.equal(restoreStorage.json.data.restored_files, 1);

    const statusStorage = await requestJson(baseUrl, 'GET', '/api/v1/sistema/storage/status', {
      token: globalSoporteToken,
    });
    assert.equal(statusStorage.status, 200);
    assert.equal(statusStorage.json.data.total_archivos, 1);

    const clearStorage = await requestJson(baseUrl, 'DELETE', '/api/v1/sistema/storage/clear', {
      token: globalSoporteToken,
    });
    assert.equal(clearStorage.status, 200);
    assert.equal(clearStorage.json.data.deleted_files, 1);
  });

  await t.test('6. Inmutabilidad de `audit_logs` (Triggers anti-edición y anti-borrado) y Hot Backup', async () => {
    const auditRes = await requestJson(baseUrl, 'GET', '/api/v1/auditoria', {
      token: tokenTenantA,
    });
    assert.equal(auditRes.status, 200);
    assert.ok(auditRes.json.data.total >= 3);

    // Intentar borrar o modificar directamente en SQL debe lanzar VIOLACION_SEGURIDAD_RNF04
    await assert.rejects(() => db.exec('DELETE FROM audit_logs;'), /VIOLACION_SEGURIDAD_RNF04/);

    await assert.rejects(
      () => db.exec("UPDATE audit_logs SET accion = 'MANIPULADO';"),
      /VIOLACION_SEGURIDAD_RNF04/
    );

    // Ejecutar Hot Backup en caliente con checksum SHA-256
    const tmpBackupDir = fs.mkdtempSync(path.join(os.tmpdir(), 'modular-backup-test-'));
    const { runHotBackup } = require('../src/core/database');
    const backupInfo = await runHotBackup(db, tmpBackupDir, null, empresaIdA);
    assert.ok(fs.existsSync(backupInfo.archivo));
    assert.ok(backupInfo.tamano_bytes > 0);
    assert.equal(backupInfo.checksum_sha256.length, 64);
    fs.rmSync(tmpBackupDir, { recursive: true, force: true });
  });
});
