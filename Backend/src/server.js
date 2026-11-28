const http = require('node:http');
const { config } = require('./core/config');
const { logger } = require('./core/logger');
const { createModularApp } = require('./app');

const { productsStockModule } = require('./modules/products-stock/products-stock.module');
const { ordersDeliveryModule } = require('./modules/orders-delivery/orders-delivery.module');
const { paymentsModule } = require('./modules/payments/payments.module');
const { rewardsModule } = require('./modules/rewards/rewards.module');
const { operationsModule } = require('./modules/operations/operations.module');

const RECADITO_MODULES = [
  productsStockModule,
  ordersDeliveryModule,
  paymentsModule,
  rewardsModule,
  operationsModule,
];

function createRecaditoApp({ db } = {}) {
  return createModularApp({
    db,
    extraModules: RECADITO_MODULES,
  });
}

function startServer(port = config.port) {
  const app = createRecaditoApp();
  const server = http.createServer((req, res) => app.handleRequest(req, res));

  server.listen(port, () => {
    logger.info(`Servidor Modular Recadito escuchando en http://localhost:${port}`, {
      modules: Array.from(app.registry.modules.keys()),
    });
  });

  return { server, app };
}

if (require.main === module) {
  startServer();
}

module.exports = { startServer, createRecaditoApp, RECADITO_MODULES };
