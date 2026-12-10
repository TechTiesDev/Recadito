const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { config } = require('./core/config');
const { logger } = require('./core/logger');
const { getDb } = require('./core/database');
const { createModularApp } = require('./app');

const { productsStockModule } = require('./modules/products-stock/products-stock.module');
const { ordersDeliveryModule } = require('./modules/orders-delivery/orders-delivery.module');
const { paymentsModule } = require('./modules/payments/payments.module');
const { rewardsModule } = require('./modules/rewards/rewards.module');
const { operationsModule } = require('./modules/operations/operations.module');
const { clientsModule } = require('./modules/clients/clients.module');
const { createRecaditoAnalyticsModule } = require('./modules/analytics-export/recadito-analytics.provider');

const RECADITO_MODULES = [
  clientsModule,
  productsStockModule,
  ordersDeliveryModule,
  paymentsModule,
  rewardsModule,
  operationsModule,
  createRecaditoAnalyticsModule(),
];

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

const FRONTEND_DIST = path.join(__dirname, '..', '..', 'frontend', 'dist');

function tryServeFrontend(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;
  const urlPath = new URL(req.url || '/', 'http://localhost').pathname;
  if (urlPath.startsWith('/api/')) return false;
  if (!fs.existsSync(FRONTEND_DIST)) return false;

  const safeRel = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, '');
  let candidate = path.join(FRONTEND_DIST, safeRel);

  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    const ext = path.extname(candidate).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(fs.readFileSync(candidate));
    return true;
  }

  const indexHtml = path.join(FRONTEND_DIST, 'index.html');
  if (fs.existsSync(indexHtml)) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(fs.readFileSync(indexHtml));
    return true;
  }

  return false;
}

function createRecaditoApp({ db } = {}) {
  return createModularApp({
    db,
    extraModules: RECADITO_MODULES,
  });
}

async function startServer(port = config.port) {
  const db = getDb();
  const app = createRecaditoApp({ db });
  await app.ensureInitialized();

  const server = http.createServer((req, res) => {
    if (tryServeFrontend(req, res)) return;
    app.handleRequest(req, res);
  });

  server.listen(port, () => {
    logger.info(`Servidor Modular Recadito escuchando en http://localhost:${port}`, {
      db_engine: db.isPostgres ? 'postgresql' : 'sqlite',
      db_host: db.dbHost || (db.isPostgres ? 'postgresql-host' : 'local-sqlite'),
      modules: Array.from(app.registry.modules.keys()),
    });
  });

  return { server, app };
}

if (require.main === module) {
  startServer().catch((err) => {
    logger.error(`FATAL al iniciar backend Recadito: ${err.message}`);
    console.error(err);
    process.exit(1);
  });
}

module.exports = { startServer, createRecaditoApp, RECADITO_MODULES };
