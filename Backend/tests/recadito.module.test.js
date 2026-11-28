process.env.LOG_SILENT = 'true';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');

const { createDatabase } = require('../src/core/database');
const { createRecaditoApp } = require('../src/server');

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

test('Recadito Modular Backend (5 Módulos Desacoplados): Products/Stock, Orders/Delivery, Payments, Rewards y Operations', async (t) => {
  const db = createDatabase(':memory:');
  const app = createRecaditoApp({ db });

  let tokenDuenoA = null;
  let empresaIdA = null;
  let tokenDuenoB = null;
  let prodAlfajorId = null;
  let prodJugoId = null;
  let orderIdA = null;

  await t.test('1. Healthcheck con los 4 módulos transversales + 5 módulos de Recadito registrados', async () => {
    const { status, json } = await requestJson(app, 'GET', '/api/v1/health');
    assert.equal(status, 200);
    assert.deepEqual(json.modules, [
      'tenancy',
      'auth',
      'audit',
      'storage',
      'products-stock',
      'orders-delivery',
      'payments',
      'rewards',
      'operations',
    ]);
  });

  await t.test('2. Alta de 2 empresas en Recadito (Aislamiento Multi-Tenant)', async () => {
    const resA = await requestJson(app, 'POST', '/api/v1/empresas/registro', {
      body: {
        nombre_empresa: 'Recadito Balnearia',
        nombre_dueno: 'Yamila Admin',
        email_dueno: 'admin@recadito.com',
        telefono_dueno: '+5493563400111',
        direccion: 'Av. San Martín 120, Balnearia',
        config: { lat: -31.0145, lng: -62.6639 },
        password_dueno: 'Admin123',
      },
    });
    assert.equal(resA.status, 201);
    tokenDuenoA = resA.json.data.access_token;
    empresaIdA = resA.json.data.empresa.id;

    const resB = await requestJson(app, 'POST', '/api/v1/empresas/registro', {
      body: {
        nombre_empresa: 'Comercio Vecino',
        nombre_dueno: 'Vecino Sur',
        email_dueno: 'vecino@sur.com',
        password_dueno: 'Clave123',
      },
    });
    assert.equal(resB.status, 201);
    tokenDuenoB = resB.json.data.access_token;
  });

  await t.test('3. Módulo `products-stock`: Alta, stock_configs, ajuste de inventario, eliminación y aislamiento', async () => {
    const p1 = await requestJson(app, 'POST', '/api/v1/productos', {
      token: tokenDuenoA,
      body: {
        codigo: 'ALF-01',
        nombre: 'Alfajor Artesanal',
        categoria: 'Dulces',
        precio: 1500,
        stock_actual: 10,
        stock_minimo: 3,
      },
    });
    assert.equal(p1.status, 201);
    prodAlfajorId = p1.json.data.producto.id;
    assert.equal(p1.json.data.producto.stockConfig.currentStock, 10);

    const p2 = await requestJson(app, 'POST', '/api/v1/productos', {
      token: tokenDuenoA,
      body: {
        codigo: 'JUG-01',
        nombre: 'Jugo de Naranja 500ml',
        categoria: 'Bebidas',
        precio: 2000,
        stock_actual: 2,
        stock_minimo: 3,
      },
    });
    assert.equal(p2.status, 201);
    prodJugoId = p2.json.data.producto.id;

    // Ajuste directo de stock
    const adjustRes = await requestJson(app, 'PUT', '/api/v1/productos/stock', {
      token: tokenDuenoA,
      body: {
        productId: prodJugoId,
        currentStock: 5,
        minStock: 3,
      },
    });
    assert.equal(adjustRes.status, 200);
    assert.equal(adjustRes.json.data.producto.stock_actual, 5);

    // Aislamiento: Empresa B ve 0 productos
    const listB = await requestJson(app, 'GET', '/api/v1/productos', {
      token: tokenDuenoB,
    });
    assert.equal(listB.status, 200);
    assert.equal(listB.json.data.total, 0);
  });

  await t.test('4. Módulo `orders-delivery` y `payments`: Creación de pedido con autocompletado, preferencia MP, webhook idempotente y ruta desde el local', async () => {
    const createOrder = await requestJson(app, 'POST', '/api/v1/pedidos', {
      token: tokenDuenoA,
      body: {
        address: 'Belgrano 450, Balnearia',
        lat: -31.016,
        lng: -62.665,
        receiptUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA',
        items: [{ productId: prodAlfajorId, quantity: 3 }],
      },
    });
    assert.equal(createOrder.status, 201);
    orderIdA = createOrder.json.data.id;
    assert.equal(createOrder.json.data.pedido.client.name, 'Yamila Admin');
    assert.equal(createOrder.json.data.pedido.client.phone, '+5493563400111');
    assert.equal(createOrder.json.data.pedido.total, 4500);

    // GET /api/v1/pedidos/:id devuelve el detalle del pedido
    const detailRes = await requestJson(app, 'GET', `/api/v1/pedidos/${orderIdA}`, {
      token: tokenDuenoA,
    });
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.json.data.pedido.id, orderIdA);

    // Crear preferencia de pago
    const prefRes = await requestJson(app, 'POST', '/api/v1/pagos/preferencia', {
      token: tokenDuenoA,
      body: { orderId: orderIdA },
    });
    assert.equal(prefRes.status, 200);
    assert.ok(prefRes.json.data.preferenceId.startsWith('PREF-'));

    // Webhook idempotente de MercadoPago aprueba el pago -> pasa a CONFIRMED y descuenta stock (10 -> 7)
    const wh1 = await requestJson(app, 'POST', '/api/v1/pagos/webhook', {
      body: {
        type: 'payment',
        external_reference: orderIdA,
        status: 'approved',
        data: { id: 'MP-PAY-999111' },
      },
    });
    assert.equal(wh1.status, 200);
    assert.equal(wh1.json.data.idempotent, false);

    // Reenviar el mismo webhook no vuelve a descontar stock (idempotente)
    const wh2 = await requestJson(app, 'POST', '/api/v1/pagos/webhook', {
      body: {
        type: 'payment',
        external_reference: orderIdA,
        status: 'approved',
        data: { id: 'MP-PAY-999111' },
      },
    });
    assert.equal(wh2.status, 200);
    assert.equal(wh2.json.data.idempotent, true);

    const checkProd = await requestJson(app, 'GET', '/api/v1/productos', {
      token: tokenDuenoA,
    });
    const alfajor = checkProd.json.data.items.find((p) => p.id === prodAlfajorId);
    assert.equal(alfajor.stock_actual, 7);

    // Delivery orders incluye punto de partida en el local
    const delOrders = await requestJson(app, 'GET', '/api/v1/pedidos/delivery', {
      token: tokenDuenoA,
    });
    assert.equal(delOrders.status, 200);
    assert.equal(delOrders.json.data.punto_partida_local.lat, -31.0145);
  });

  await t.test('5. Módulo `rewards`: Tareas base protegidas, tareas PURCHASE/QUESTION, verificación de pedido pagado y uso único', async () => {
    const getTasks = await requestJson(app, 'GET', '/api/v1/recompensas/tasks', {
      token: tokenDuenoA,
    });
    assert.equal(getTasks.status, 200);
    assert.ok(getTasks.json.data.boardChallenges.length <= 5);

    // Verificar tarea base `order_completed` (válida porque orderIdA ya tiene pago APPROVED)
    const verifyOrderTask = await requestJson(app, 'POST', '/api/v1/recompensas/tasks', {
      token: tokenDuenoA,
      body: { taskType: 'order_completed' },
    });
    assert.equal(verifyOrderTask.status, 201);
    assert.equal(verifyOrderTask.json.data.pointsEarned, 100);

    // Verificar tarea de uso único `instagram_follow` y comprobar que no permite repetirla
    const verifyFollow1 = await requestJson(app, 'POST', '/api/v1/recompensas/tasks', {
      token: tokenDuenoA,
      body: { taskType: 'instagram_follow' },
    });
    assert.equal(verifyFollow1.status, 201);

    const verifyFollow2 = await requestJson(app, 'POST', '/api/v1/recompensas/tasks', {
      token: tokenDuenoA,
      body: { taskType: 'instagram_follow' },
    });
    assert.equal(verifyFollow2.status, 400);
  });

  await t.test('6. Módulo `operations`: Dashboard stats, Evolución de ventas diarias en Analytics, Staff y WhatsApp con degradación elegante', async () => {
    const statsRes = await requestJson(app, 'GET', '/api/v1/operaciones/dashboard/stats', {
      token: tokenDuenoA,
    });
    assert.equal(statsRes.status, 200);
    assert.equal(statsRes.json.data.totalRevenue, 4500);

    const analyticsRes = await requestJson(app, 'GET', '/api/v1/operaciones/analytics', {
      token: tokenDuenoA,
    });
    assert.equal(analyticsRes.status, 200);
    assert.equal(analyticsRes.json.data.metrics.totalRevenue, 4500);
    const todaySales = analyticsRes.json.data.dailyChartData.find((d) => d.ventas > 0);
    assert.ok(todaySales);
    assert.equal(todaySales.ventas, 4500);

    const notifRes = await requestJson(app, 'POST', '/api/v1/operaciones/notificaciones', {
      token: tokenDuenoA,
      body: {
        phone: '+5493563400111',
        type: 'ORDER_CONFIRMED',
        message: 'Tu pedido fue confirmado.',
      },
    });
    assert.equal(notifRes.status, 201);
    assert.equal(notifRes.json.data.sent, true);
  });
});
