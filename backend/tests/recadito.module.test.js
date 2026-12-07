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
      'clients',
      'products-stock',
      'orders-delivery',
      'payments',
      'rewards',
      'operations',
      'analytics-export',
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

  await t.test('7. F1 (Autoregistro Cliente + aislamiento), F2 (Pedido por personal + auditoría) y F4 (Rol DELIVERY restringido en backend)', async () => {
    // F1: Autoregistro público de 2 clientes en Empresa A
    const regC1 = await requestJson(app, 'POST', '/api/v1/clientes/registro', {
      body: {
        empresa_id: empresaIdA,
        nombre: 'Camila Cliente',
        email: 'camila@cliente.com',
        telefono: '+549351111222',
        direccion: 'Sarmiento 250, Balnearia',
        password: 'clave123',
      },
    });
    assert.equal(regC1.status, 201);
    assert.equal(regC1.json.data.usuario.rol, 'CLIENTE');
    const tokenC1 = regC1.json.data.access_token;
    const client1Id = regC1.json.data.usuario.id;

    const regC2 = await requestJson(app, 'POST', '/api/v1/clientes/registro', {
      body: {
        empresa_id: empresaIdA,
        nombre: 'Lucas Otro',
        email: 'lucas@cliente.com',
        telefono: '+549351333444',
        direccion: 'Mitre 800, Balnearia',
        password: 'clave123',
      },
    });
    assert.equal(regC2.status, 201);
    const tokenC2 = regC2.json.data.access_token;

    // Cliente 1 crea su pedido
    const orderC1 = await requestJson(app, 'POST', '/api/v1/pedidos', {
      token: tokenC1,
      body: {
        address: 'Sarmiento 250, Balnearia',
        lat: -31.0155,
        lng: -62.6645,
        items: [{ productId: prodAlfajorId, quantity: 1 }],
      },
    });
    assert.equal(orderC1.status, 201);
    const orderC1Id = orderC1.json.data.id;

    // Cliente 2 NO puede ver ni modificar el pedido de Cliente 1 (403 Forbidden)
    const c2ReadC1 = await requestJson(app, 'GET', `/api/v1/pedidos/${orderC1Id}`, {
      token: tokenC2,
    });
    assert.equal(c2ReadC1.status, 403);

    const c2List = await requestJson(app, 'GET', '/api/v1/pedidos', { token: tokenC2 });
    assert.equal(c2List.status, 200);
    assert.equal(c2List.json.data.total, 0);

    // F2: Personal (Dueño) crea pedido en nombre de Cliente 1 y se registra creado_por_usuario_id + auditoría
    const staffOrder = await requestJson(app, 'POST', '/api/v1/pedidos', {
      token: tokenDuenoA,
      body: {
        cliente_id: client1Id,
        lat: -31.017,
        lng: -62.666,
        items: [{ productId: prodJugoId, quantity: 2 }],
      },
    });
    assert.equal(staffOrder.status, 201);
    const staffOrderId = staffOrder.json.data.id;
    assert.equal(staffOrder.json.data.pedido.cliente_id, client1Id);
    assert.equal(staffOrder.json.data.pedido.creado_por.nombre, 'Yamila Admin');

    const auditRes = await requestJson(app, 'GET', '/api/v1/auditoria?accion=CREAR_PEDIDO_PERSONAL', {
      token: tokenDuenoA,
    });
    assert.equal(auditRes.status, 200);
    assert.ok(auditRes.json.data.total >= 1);

    // F4: Crear 2 repartidores DELIVERY y asignar `staffOrderId` solo al Repartidor 1
    const del1Res = await requestJson(app, 'POST', '/api/v1/auth/usuarios', {
      token: tokenDuenoA,
      body: {
        nombre: 'Repartidor Uno',
        username: 'delivery1@recadito.com',
        email: 'delivery1@recadito.com',
        password: 'del123',
        rol: 'DELIVERY',
      },
    });
    assert.equal(del1Res.status, 201);
    const del1Id = del1Res.json.data.usuario.id;

    const del2Res = await requestJson(app, 'POST', '/api/v1/auth/usuarios', {
      token: tokenDuenoA,
      body: {
        nombre: 'Repartidor Dos',
        username: 'delivery2@recadito.com',
        email: 'delivery2@recadito.com',
        password: 'del123',
        rol: 'DELIVERY',
      },
    });
    assert.equal(del2Res.status, 201);

    // Confirmar pedido y asignarlo a Repartidor Uno
    const assignRes = await requestJson(app, 'PATCH', `/api/v1/pedidos/${staffOrderId}/estado`, {
      token: tokenDuenoA,
      body: { estado: 'DELIVERING', repartidor_id: del1Id },
    });
    assert.equal(assignRes.status, 200);

    const loginDel1 = await requestJson(app, 'POST', '/api/v1/auth/login', {
      body: { identifier: 'delivery1@recadito.com', password: 'del123' },
    });
    const tokenDel1 = loginDel1.json.data.access_token;

    const loginDel2 = await requestJson(app, 'POST', '/api/v1/auth/login', {
      body: { identifier: 'delivery2@recadito.com', password: 'del123' },
    });
    const tokenDel2 = loginDel2.json.data.access_token;

    // Repartidor 1 ve solo su pedido asignado con el monto y el punto de partida del local
    const del1List = await requestJson(app, 'GET', '/api/v1/pedidos/delivery', { token: tokenDel1 });
    assert.equal(del1List.status, 200);
    assert.equal(del1List.json.data.total, 1);
    assert.equal(del1List.json.data.items[0].id, staffOrderId);
    assert.equal(del1List.json.data.items[0].total, 4000);
    assert.equal(del1List.json.data.punto_partida_local.lat, -31.0145);

    // Repartidor 2 ve 0 pedidos asignados
    const del2List = await requestJson(app, 'GET', '/api/v1/pedidos/delivery', { token: tokenDel2 });
    assert.equal(del2List.status, 200);
    assert.equal(del2List.json.data.total, 0);

    // Intentos de acceso no autorizado del rol DELIVERY -> todos deben devolver 403 Forbidden
    const forbiddenEndpoints = [
      ['GET', '/api/v1/productos'],
      ['GET', '/api/v1/pedidos'],
      ['GET', `/api/v1/pedidos/${staffOrderId}`],
      ['POST', '/api/v1/pedidos'],
      ['GET', '/api/v1/pagos'],
      ['GET', '/api/v1/recompensas/tasks'],
      ['GET', '/api/v1/operaciones/dashboard/stats'],
      ['GET', '/api/v1/operaciones/analytics'],
      ['GET', '/api/v1/operaciones/staff'],
      ['GET', '/api/v1/clientes'],
      ['GET', '/api/v1/auth/usuarios'],
      ['GET', '/api/v1/auditoria'],
    ];
    for (const [m, p] of forbiddenEndpoints) {
      const r = await requestJson(app, m, p, { token: tokenDel1, body: {} });
      assert.equal(r.status, 403, `Se esperaba 403 para DELIVERY en ${m} ${p}, obtuvo ${r.status}`);
    }

    // C2: Personal consulta /operaciones/staff y verifica clientes_con_compras (solo Cliente 1 tiene compra confirmada; Cliente 2 tiene 0 y cancelados excluidos)
    const staffInfoRes = await requestJson(app, 'GET', '/api/v1/operaciones/staff', {
      token: tokenDuenoA,
    });
    assert.equal(staffInfoRes.status, 200);
    assert.equal(staffInfoRes.json.data.clientes_con_compras, 1);

    // Cancelar el pedido de Cliente 1 hace que deje de contar como compra
    const cancelRes = await requestJson(app, 'PATCH', `/api/v1/pedidos/${staffOrderId}/estado`, {
      token: tokenDuenoA,
      body: { estado: 'CANCELLED' },
    });
    assert.equal(cancelRes.status, 200);

    const staffAfterCancel = await requestJson(app, 'GET', '/api/v1/operaciones/staff', {
      token: tokenDuenoA,
    });
    assert.equal(staffAfterCancel.json.data.clientes_con_compras, 0);
  });
});
