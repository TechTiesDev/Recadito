process.env.LOG_SILENT = 'true';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');

const { createDatabase } = require('../src/core/database');
const { createModularApp } = require('../src/app');
const { recaditoModule } = require('../src/modules/recadito/recadito.module');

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

test('Módulo Recadito sobre Core Blueprint: Productos e Inventario, Pedidos/Reparto, Recompensas, Aislamiento Multi-Tenant y Auditoría', async (t) => {
  const db = createDatabase(':memory:');
  const app = createModularApp({ db, extraModules: [recaditoModule] });

  let tokenDuenoA = null;
  let empresaIdA = null;
  let tokenDuenoB = null;
  let prodAlfajorId = null;
  let prodJugoId = null;

  await t.test('1. Registro de 2 comercios independientes en Recadito', async () => {
    const resA = await requestJson(app, 'POST', '/api/v1/empresas/registro', {
      body: {
        nombre_empresa: 'Recadito Balnearia',
        nombre_dueno: 'Yamila Recadito',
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
        nombre_empresa: 'Kiosco Central',
        nombre_dueno: 'Pedro Central',
        email_dueno: 'pedro@central.com',
        password_dueno: 'Clave123',
      },
    });
    assert.equal(resB.status, 201);
    tokenDuenoB = resB.json.data.access_token;
  });

  await t.test('2. Productos e Inventario unificados: Alta, ajuste de stock, eliminación y aislamiento cross-tenant', async () => {
    const p1 = await requestJson(app, 'POST', '/api/v1/recadito/productos', {
      token: tokenDuenoA,
      body: {
        codigo: 'ALF-01',
        nombre: 'Alfajor de Maicena',
        categoria: 'Dulces',
        precio_centavos: 150000,
        stock_actual: 10,
        stock_minimo: 3,
      },
    });
    assert.equal(p1.status, 201);
    prodAlfajorId = p1.json.data.producto.id;

    const p2 = await requestJson(app, 'POST', '/api/v1/recadito/productos', {
      token: tokenDuenoA,
      body: {
        codigo: 'JUG-01',
        nombre: 'Jugo Natural 500ml',
        categoria: 'Bebidas',
        precio_centavos: 200000,
        stock_actual: 2,
        stock_minimo: 3,
      },
    });
    assert.equal(p2.status, 201);
    prodJugoId = p2.json.data.producto.id;

    // Resumen de inventario de Empresa A (1 stock normal, 1 stock bajo)
    const listA = await requestJson(app, 'GET', '/api/v1/recadito/productos', {
      token: tokenDuenoA,
    });
    assert.equal(listA.status, 200);
    assert.equal(listA.json.data.total, 2);
    assert.equal(listA.json.data.resumen.stock_normal, 1);
    assert.equal(listA.json.data.resumen.stock_bajo, 1);

    // Empresa B no ve ningún producto de Empresa A
    const listB = await requestJson(app, 'GET', '/api/v1/recadito/productos', {
      token: tokenDuenoB,
    });
    assert.equal(listB.status, 200);
    assert.equal(listB.json.data.total, 0);

    // Crear un tercer producto temporal y eliminarlo permanentemente
    const pTemp = await requestJson(app, 'POST', '/api/v1/recadito/productos', {
      token: tokenDuenoA,
      body: {
        codigo: 'TMP-99',
        nombre: 'Producto Temporal',
        precio_centavos: 50000,
        stock_actual: 1,
      },
    });
    assert.equal(pTemp.status, 201);
    const delTemp = await requestJson(
      app,
      'DELETE',
      `/api/v1/recadito/productos/${pTemp.json.data.producto.id}`,
      { token: tokenDuenoA }
    );
    assert.equal(delTemp.status, 200);
    assert.equal(delTemp.json.data.soft_deleted, false);
  });

  await t.test('3. Pedidos: Autocompletado de cliente, confirmación de pago con descuento de stock y punto de partida del local', async () => {
    const createOrder = await requestJson(app, 'POST', '/api/v1/recadito/pedidos', {
      token: tokenDuenoA,
      body: {
        direccion: 'Belgrano 450, Balnearia',
        lat: -31.016,
        lng: -62.665,
        comprobante_url: '/uploads/recibos/comp-001.jpg',
        items: [{ producto_id: prodAlfajorId, cantidad: 3 }],
      },
    });
    assert.equal(createOrder.status, 201);
    const pedido = createOrder.json.data.pedido;
    assert.equal(pedido.cliente_nombre, 'Yamila Recadito');
    assert.equal(pedido.cliente_telefono, '+5493563400111');
    assert.equal(pedido.estado, 'PENDING');
    assert.equal(pedido.estado_pago, 'PENDING');
    assert.equal(pedido.total_centavos, 450000);

    // Confirmar pago antes de preparación -> pasa automáticamente a CONFIRMED y descuenta 3 unidades de stock (10 -> 7)
    const approvePay = await requestJson(
      app,
      'PATCH',
      `/api/v1/recadito/pedidos/${pedido.id}/estado`,
      {
        token: tokenDuenoA,
        body: { estado_pago: 'APPROVED' },
      }
    );
    assert.equal(approvePay.status, 200);
    assert.equal(approvePay.json.data.pedido.estado, 'CONFIRMED');
    assert.equal(approvePay.json.data.pedido.estado_pago, 'APPROVED');

    const checkStock = await requestJson(app, 'GET', '/api/v1/recadito/productos', {
      token: tokenDuenoA,
    });
    const alfajor = checkStock.json.data.items.find((p) => p.id === prodAlfajorId);
    assert.equal(alfajor.stock_actual, 7);

    // Intentar eliminar producto con ventas históricas lo desactiva en lugar de romper integridad
    const tryDeleteSold = await requestJson(
      app,
      'DELETE',
      `/api/v1/recadito/productos/${prodAlfajorId}`,
      { token: tokenDuenoA }
    );
    assert.equal(tryDeleteSold.status, 200);
    assert.equal(tryDeleteSold.json.data.soft_deleted, true);

    // Verificar que GET /pedidos incluye la ubicación del local como comienzo de la ruta de delivery
    const getOrders = await requestJson(app, 'GET', '/api/v1/recadito/pedidos', {
      token: tokenDuenoA,
    });
    assert.equal(getOrders.status, 200);
    assert.equal(getOrders.json.data.punto_partida_local.lat, -31.0145);
    assert.equal(getOrders.json.data.punto_partida_local.lng, -62.6639);
  });

  await t.test('4. Recompensas: Protección de tareas base (no eliminables), tareas PURCHASE/QUESTION y límite de 5 en tablero', async () => {
    const initRewards = await requestJson(app, 'GET', '/api/v1/recadito/recompensas', {
      token: tokenDuenoA,
    });
    assert.equal(initRewards.status, 200);
    assert.equal(initRewards.json.data.items.length, 4);

    const baseFollow = initRewards.json.data.items.find((t) => t.codigo === 'instagram_follow');
    assert.equal(baseFollow.es_base, true);
    assert.equal(baseFollow.uso_unico, true);

    // Prohibido eliminar tarea base (debe devolver 400)
    const delBase = await requestJson(
      app,
      'DELETE',
      `/api/v1/recadito/recompensas/${baseFollow.id}`,
      { token: tokenDuenoA }
    );
    assert.equal(delBase.status, 400);

    // Sí se puede deshabilitar tarea base con PATCH
    const disableBase = await requestJson(
      app,
      'PATCH',
      `/api/v1/recadito/recompensas/${baseFollow.id}`,
      {
        token: tokenDuenoA,
        body: { habilitada: false },
      }
    );
    assert.equal(disableBase.status, 200);
    assert.equal(disableBase.json.data.tarea.habilitada, false);

    // Crear tarea personalizada tipo QUESTION y tipo PURCHASE
    const qTask = await requestJson(app, 'POST', '/api/v1/recadito/recompensas', {
      token: tokenDuenoA,
      body: {
        titulo: '¿Cuál es nuestro postre más vendido?',
        categoria: 'QUESTION',
        puntos: 40,
        opciones: ['Alfajor de Maicena', 'Helado', 'Flan'],
        respuesta_correcta_idx: 0,
      },
    });
    assert.equal(qTask.status, 201);

    const pTask = await requestJson(app, 'POST', '/api/v1/recadito/recompensas', {
      token: tokenDuenoA,
      body: {
        titulo: 'Comprá un Jugo Natural',
        categoria: 'PURCHASE',
        puntos: 60,
        product_ids: [prodJugoId],
      },
    });
    assert.equal(pTask.status, 201);

    const listAfter = await requestJson(app, 'GET', '/api/v1/recadito/recompensas', {
      token: tokenDuenoA,
    });
    assert.ok(listAfter.json.data.tablero_desafios.length <= 5);
  });

  await t.test('5. Verificación de Auditoría Inmutable de todas las operaciones de Recadito', async () => {
    const audits = await requestJson(app, 'GET', '/api/v1/auditoria', {
      token: tokenDuenoA,
    });
    assert.equal(audits.status, 200);
    const acciones = audits.json.data.items.map((a) => a.accion);
    assert.ok(acciones.includes('ALTA_PRODUCTO'));
    assert.ok(acciones.includes('CREAR_PEDIDO'));
    assert.ok(acciones.includes('CONFIRMAR_PAGO_PEDIDO'));
    assert.ok(acciones.includes('CREAR_TAREA_RECOMPENSA'));
    assert.equal(audits.json.data.items[0].empresa_id, empresaIdA);
  });
});
