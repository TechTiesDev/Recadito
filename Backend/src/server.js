const http = require('node:http');
const { config } = require('./core/config');
const { logger } = require('./core/logger');
const { createModularApp } = require('./app');
const { recaditoModule } = require('./modules/recadito/recadito.module');

function startServer(port = config.port) {
  const app = createModularApp({
    extraModules: [recaditoModule],
  });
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

module.exports = { startServer };
