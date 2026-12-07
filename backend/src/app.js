const { getDb } = require('./core/database');
const { ModuleRegistry } = require('./core/module-registry');
const { serializeError, NotFoundError, ValidationError } = require('./core/errors');
const { logger } = require('./core/logger');
const { uuidv7 } = require('./core/uuidv7');

const { tenancyModule } = require('./modules/tenancy/tenancy.module');
const { authModule } = require('./modules/auth/auth.module');
const { auditModule } = require('./modules/audit/audit.module');
const { storageModule } = require('./modules/storage/storage.module');

function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 5 * 1024 * 1024) {
        reject(new ValidationError('Payload excede el límite de 5 MB.'));
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new ValidationError('El cuerpo de la petición no es un JSON válido.'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, payload, requestId) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Request-Id',
  };
  if (requestId) headers['X-Request-Id'] = requestId;
  res.writeHead(statusCode, headers);
  res.end(JSON.stringify(payload));
}

/**
 * Crea una instancia de aplicación modular con los 4 módulos transversales precargados
 * y permite registrar módulos de proyecto adicionales mediante `app.registerModule(...)`.
 */
function createModularApp({ db = getDb(), extraModules = [] } = {}) {
  const registry = new ModuleRegistry();

  // 1. Registrar módulos transversales del Core Blueprint
  registry
    .registerModule(tenancyModule)
    .registerModule(authModule)
    .registerModule(auditModule)
    .registerModule(storageModule);

  // 2. Registrar módulos específicos del proyecto
  for (const mod of extraModules) {
    registry.registerModule(mod);
  }

  registry.initializeAll(db);

  async function handleRequest(req, res) {
    const requestId = req.headers['x-request-id'] || uuidv7();

    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Request-Id',
      });
      return res.end();
    }

    const urlObj = new URL(req.url || '/', 'http://localhost');
    const pathname = urlObj.pathname;

    try {
      if (req.method === 'GET' && pathname === '/api/v1/health') {
        const migCount = db.prepare('SELECT COUNT(*) AS total FROM schema_migrations').get().total;
        return sendJson(
          res,
          200,
          {
            ok: true,
            status: 'healthy',
            modules: Array.from(registry.modules.keys()),
            migrations_applied: migCount,
            request_id: requestId,
          },
          requestId
        );
      }

      const matched = registry.matchRoute(req.method, pathname);
      if (!matched) {
        throw new NotFoundError(`Ruta no encontrada: ${req.method} ${pathname}`);
      }

      const { route, params } = matched;
      let actor = null;
      if (!route.public) {
        actor = registry.resolveActor(req, db, {
          allowWithoutCompany: Boolean(route.allowWithoutCompany),
          permission: route.permission || null,
        });
      }

      const body = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())
        ? await parseJsonBody(req)
        : {};

      const result = await route.handler({
        req,
        res,
        db,
        actor,
        params,
        query: urlObj.searchParams,
        body,
        requestId,
      });

      const status = result?.status || 200;
      if (result?.rawBody !== undefined) {
        const rawHeaders = {
          'Content-Type': result.contentType || 'application/octet-stream',
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Request-Id, Cache-Control, Pragma, Expires',
          'Access-Control-Expose-Headers': 'Content-Disposition',
          'X-Request-Id': requestId,
          ...(result.headers || {}),
        };
        res.writeHead(status, rawHeaders);
        return res.end(result.rawBody);
      }

      const data = result?.data !== undefined ? result.data : result;

      return sendJson(res, status, { ok: true, data, request_id: requestId }, requestId);
    } catch (err) {
      const { statusCode, body } = serializeError(err, requestId);
      if (statusCode >= 500) {
        logger.error(err.message, { request_id: requestId, path: pathname });
      }
      return sendJson(res, statusCode, body, requestId);
    }
  }

  return {
    db,
    registry,
    registerModule(mod) {
      registry.registerModule(mod);
      if (typeof mod.init === 'function') {
        mod.init(db);
      }
      return this;
    },
    handleRequest,
  };
}

module.exports = { createModularApp };
