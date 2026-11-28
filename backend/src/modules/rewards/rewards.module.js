const { uuidv7 } = require('../../core/uuidv7');
const { ValidationError, NotFoundError } = require('../../core/errors');
const { recordAudit } = require('../audit/audit.module');

const DEFAULT_BASE_TASKS = [
  {
    id: 'base_instagram_follow',
    type: 'instagram_follow',
    title: 'Seguir en Instagram',
    points: 50,
    isBase: true,
    enabled: true,
    category: 'BASE',
    singleUse: true,
  },
  {
    id: 'base_instagram_like',
    type: 'instagram_like',
    title: 'Darle MG a una publicación',
    points: 20,
    isBase: true,
    enabled: true,
    category: 'BASE',
    singleUse: false,
  },
  {
    id: 'base_instagram_story',
    type: 'instagram_story',
    title: 'Ver una historia',
    points: 15,
    isBase: true,
    enabled: true,
    category: 'BASE',
    singleUse: false,
  },
  {
    id: 'base_order_completed',
    type: 'order_completed',
    title: 'Realizar un pedido',
    points: 100,
    isBase: true,
    enabled: true,
    category: 'BASE',
    singleUse: false,
  },
];

function getTodayLocalStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getISOWeekAndYear(d = new Date()) {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((date - yearStart) / 86400000 + 1) / 7);
  return { weekNumber: weekNo, year: date.getUTCFullYear() };
}

function getOrCreateRewardsConfig(db, empresaId) {
  let row = db
    .prepare('SELECT * FROM recompensas_config WHERE empresa_id = ?')
    .get(empresaId);

  const now = new Date().toISOString();
  if (!row) {
    const id = uuidv7();
    db.prepare(`
      INSERT INTO recompensas_config
        (id, empresa_id, top_ganadores, lista_tareas_json, productos_premio_json, activo, creado_en, actualizado_en)
      VALUES (?, ?, 3, ?, '[]', 1, ?, ?)
    `).run(id, empresaId, JSON.stringify(DEFAULT_BASE_TASKS), now, now);
    row = db.prepare('SELECT * FROM recompensas_config WHERE id = ?').get(id);
  }

  let tasks = [];
  try {
    tasks = JSON.parse(row.lista_tareas_json || '[]');
  } catch {
    tasks = [];
  }

  // Asegurar que las 4 tareas base siempre existan y nunca hayan sido eliminadas
  let changed = false;
  for (const baseTask of DEFAULT_BASE_TASKS) {
    const exists = tasks.find((t) => t.type === baseTask.type || t.id === baseTask.id);
    if (!exists) {
      tasks.unshift({ ...baseTask });
      changed = true;
    } else {
      exists.isBase = true;
      if (baseTask.type === 'instagram_follow') exists.singleUse = true;
    }
  }

  if (changed) {
    db.prepare(
      'UPDATE recompensas_config SET lista_tareas_json = ?, actualizado_en = ? WHERE id = ?'
    ).run(JSON.stringify(tasks), now, row.id);
  }

  let prizeProducts = [];
  try {
    prizeProducts = JSON.parse(row.productos_premio_json || '[]');
  } catch {
    prizeProducts = [];
  }

  return {
    ...row,
    active: Boolean(row.activo),
    topWinners: row.top_ganadores,
    taskList: tasks,
    prizeProducts,
  };
}

const rewardsModule = {
  name: 'rewards',
  prefix: '/api/v1/recompensas',
  permissions: {
    PARTICIPAR_RECOMPENSAS: ['CLIENTE', 'OPERADOR', 'SUPERVISOR', 'DUENO', 'SOPORTE'],
    CONFIGURAR_RECOMPENSAS: ['DUENO', 'SOPORTE'],
  },
  init(db) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS recompensas_config (
        id TEXT PRIMARY KEY,
        empresa_id TEXT NOT NULL UNIQUE REFERENCES empresas(id) ON DELETE RESTRICT,
        top_ganadores INTEGER NOT NULL DEFAULT 3,
        lista_tareas_json TEXT NOT NULL DEFAULT '[]',
        productos_premio_json TEXT NOT NULL DEFAULT '[]',
        activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
        creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        actualizado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      );

      CREATE TABLE IF NOT EXISTS recompensas_puntaje (
        id TEXT PRIMARY KEY,
        empresa_id TEXT NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
        usuario_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        puntos_semanales INTEGER NOT NULL DEFAULT 0,
        numero_semana INTEGER NOT NULL,
        anio INTEGER NOT NULL,
        creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        actualizado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        UNIQUE(empresa_id, usuario_id, numero_semana, anio)
      );
      CREATE INDEX IF NOT EXISTS idx_recompensas_puntaje_empresa ON recompensas_puntaje(empresa_id, anio, numero_semana, puntos_semanales);

      CREATE TABLE IF NOT EXISTS tareas_completadas (
        id TEXT PRIMARY KEY,
        empresa_id TEXT NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
        puntaje_id TEXT NOT NULL REFERENCES recompensas_puntaje(id) ON DELETE CASCADE,
        usuario_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        codigo_tarea TEXT NOT NULL,
        puntos_ganados INTEGER NOT NULL DEFAULT 0,
        estado TEXT NOT NULL DEFAULT 'APPROVED' CHECK (estado IN ('PENDING', 'APPROVED', 'REJECTED')),
        evidencia_url TEXT,
        fecha_dia TEXT NOT NULL,
        completado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      );
      CREATE INDEX IF NOT EXISTS idx_tareas_comp_empresa_user ON tareas_completadas(empresa_id, usuario_id, fecha_dia);
    `);
  },
  routes: [
    {
      method: 'GET',
      path: '/config',
      permission: 'PARTICIPAR_RECOMPENSAS',
      handler: ({ db, actor }) => {
        const config = getOrCreateRewardsConfig(db, actor.empresa_id);
        return { status: 200, data: { config } };
      },
    },
    {
      method: 'PUT',
      path: '/config',
      permission: 'CONFIGURAR_RECOMPENSAS',
      handler: ({ db, actor, body }) => {
        const current = getOrCreateRewardsConfig(db, actor.empresa_id);
        const incomingTasks = Array.isArray(body.taskList) ? body.taskList : current.taskList;

        // Validar que ninguna tarea base haya sido eliminada
        for (const baseTask of DEFAULT_BASE_TASKS) {
          const found = incomingTasks.find((t) => t.type === baseTask.type || t.id === baseTask.id);
          if (!found) {
            throw new ValidationError(
              `La tarea base '${baseTask.title}' no se puede eliminar, solo se puede deshabilitar.`
            );
          }
          found.isBase = true;
          if (baseTask.type === 'instagram_follow') found.singleUse = true;
        }

        // Validar tareas personalizadas PURCHASE (1 a 3 productos) y QUESTION (opciones)
        for (const task of incomingTasks) {
          if (!task.isBase && task.category === 'PURCHASE') {
            if (!Array.isArray(task.productIds) || task.productIds.length === 0 || task.productIds.length > 3) {
              throw new ValidationError('Las tareas de compra requieren seleccionar entre 1 y 3 productos del catálogo.');
            }
          }
          if (!task.isBase && task.category === 'QUESTION') {
            if (!Array.isArray(task.options) || task.options.length < 2) {
              throw new ValidationError('Las tareas de pregunta requieren al menos 2 respuestas posibles.');
            }
          }
        }

        const topWinners = Number(body.topWinners ?? current.topWinners ?? 3);
        const active = body.active !== undefined ? (body.active ? 1 : 0) : current.activo;
        const prizeProducts = Array.isArray(body.prizeProducts)
          ? body.prizeProducts
          : current.prizeProducts;
        const now = new Date().toISOString();

        db.prepare(`
          UPDATE recompensas_config
          SET top_ganadores = ?, lista_tareas_json = ?, productos_premio_json = ?, activo = ?, actualizado_en = ?
          WHERE id = ? AND empresa_id = ?
        `).run(
          topWinners,
          JSON.stringify(incomingTasks),
          JSON.stringify(prizeProducts),
          active,
          now,
          current.id,
          actor.empresa_id
        );

        recordAudit(db, {
          empresaId: actor.empresa_id,
          usuarioId: actor.id,
          rolUsuario: actor.rol,
          modulo: 'REWARDS',
          accion: 'ACTUALIZAR_CONFIG_RECOMPENSAS',
          entidadAfectada: 'recompensas_config',
          entidadId: current.id,
          detalle: { total_tareas: incomingTasks.length, top_ganadores: topWinners },
        });

        const updated = getOrCreateRewardsConfig(db, actor.empresa_id);
        return { status: 200, data: { config: updated } };
      },
    },
    {
      method: 'GET',
      path: '/tasks',
      permission: 'PARTICIPAR_RECOMPENSAS',
      handler: ({ db, actor }) => {
        const config = getOrCreateRewardsConfig(db, actor.empresa_id);
        const today = getTodayLocalStr();
        const { weekNumber, year } = getISOWeekAndYear();

        const score = db
          .prepare(
            'SELECT * FROM recompensas_puntaje WHERE empresa_id = ? AND usuario_id = ? AND numero_semana = ? AND anio = ?'
          )
          .get(actor.empresa_id, actor.id, weekNumber, year);

        const todayTasks = db
          .prepare(
            'SELECT * FROM tareas_completadas WHERE empresa_id = ? AND usuario_id = ? AND fecha_dia = ?'
          )
          .all(actor.empresa_id, actor.id, today);

        const allHistorical = db
          .prepare(
            "SELECT DISTINCT codigo_tarea FROM tareas_completadas WHERE empresa_id = ? AND usuario_id = ? AND estado = 'APPROVED'"
          )
          .all(actor.empresa_id, actor.id)
          .map((r) => r.codigo_tarea);

        // Tablero de desafíos: tareas habilitadas (filtrando singleUse ya completadas) con máximo 5 tareas una debajo de otra
        const enabledTasks = config.taskList.filter((t) => {
          if (t.enabled === false) return false;
          const key = t.id || t.type;
          if (t.singleUse && allHistorical.includes(key) && !todayTasks.some((td) => td.codigo_tarea === key)) {
            return false;
          }
          return true;
        });

        const boardChallenges = enabledTasks.slice(0, 5);

        return {
          status: 200,
          data: {
            weeklyPoints: score?.puntos_semanales || 0,
            completedToday: todayTasks.map((t) => t.codigo_tarea),
            historicalTaskTypes: allHistorical,
            boardChallenges,
            allTasks: config.taskList,
          },
        };
      },
    },
    {
      method: 'POST',
      path: '/tasks',
      permission: 'PARTICIPAR_RECOMPENSAS',
      handler: ({ db, actor, body }) => {
        const config = getOrCreateRewardsConfig(db, actor.empresa_id);
        const taskKey = String(body.taskType || body.taskId || '').trim();
        const taskDef = config.taskList.find((t) => (t.id || t.type) === taskKey || t.type === taskKey);

        if (!taskDef || taskDef.enabled === false) {
          throw new NotFoundError('La tarea solicitada no existe o está deshabilitada.');
        }

        const effectiveKey = taskDef.id || taskDef.type;
        const today = getTodayLocalStr();

        // 1. Verificar si es de uso único (ej. instagram_follow)
        if (taskDef.singleUse || taskDef.type === 'instagram_follow') {
          const prevEver = db
            .prepare(
              "SELECT id FROM tareas_completadas WHERE empresa_id = ? AND usuario_id = ? AND (codigo_tarea = ? OR codigo_tarea = ?) AND estado = 'APPROVED'"
            )
            .get(actor.empresa_id, actor.id, effectiveKey, taskDef.type);
          if (prevEver) {
            throw new ValidationError('Esta tarea está disponible por única vez y ya fue completada.');
          }
        }

        // 2. Verificar si ya se completó hoy (reseteo diario)
        const doneToday = db
          .prepare(
            "SELECT id FROM tareas_completadas WHERE empresa_id = ? AND usuario_id = ? AND (codigo_tarea = ? OR codigo_tarea = ?) AND fecha_dia = ? AND estado = 'APPROVED'"
          )
          .get(actor.empresa_id, actor.id, effectiveKey, taskDef.type, today);
        if (doneToday) {
          throw new ValidationError('Ya completaste este desafío en el día de hoy.');
        }

        // 3. Validación específica según tipo/categoría de tarea
        if (taskDef.type === 'order_completed') {
          const paidOrderToday = db
            .prepare(`
              SELECT id FROM pedidos
              WHERE empresa_id = ? AND cliente_id = ?
                AND (estado_pago = 'APPROVED' OR estado IN ('CONFIRMED', 'PREPARING', 'DELIVERING', 'DELIVERED'))
            `)
            .get(actor.empresa_id, actor.id);
          if (!paidOrderToday) {
            throw new ValidationError(
              'Para verificar esta tarea debes tener un pedido con pago confirmado por el administrador.'
            );
          }
        } else if (taskDef.category === 'PURCHASE' && Array.isArray(taskDef.productIds)) {
          const placeholders = taskDef.productIds.map(() => '?').join(',');
          const purchased = db
            .prepare(`
              SELECT ip.id
              FROM items_pedido ip
              JOIN pedidos p ON p.id = ip.pedido_id
              WHERE p.empresa_id = ? AND p.cliente_id = ?
                AND (p.estado_pago = 'APPROVED' OR p.estado IN ('CONFIRMED', 'PREPARING', 'DELIVERING', 'DELIVERED'))
                AND ip.producto_id IN (${placeholders})
              LIMIT 1
            `)
            .get(actor.empresa_id, actor.id, ...taskDef.productIds);
          if (!purchased) {
            throw new ValidationError(
              'Aún no registramos una compra con pago aprobado que incluya los productos de este desafío.'
            );
          }
        } else if (taskDef.category === 'QUESTION') {
          const selectedIdx = Number(body.selectedOptionIndex ?? -1);
          const correctIdx = Number(taskDef.correctOptionIndex ?? 0);
          if (selectedIdx !== correctIdx) {
            throw new ValidationError('Respuesta incorrecta. ¡Intentalo nuevamente!');
          }
        }

        const { weekNumber, year } = getISOWeekAndYear();
        const now = new Date().toISOString();
        let score = db
          .prepare(
            'SELECT * FROM recompensas_puntaje WHERE empresa_id = ? AND usuario_id = ? AND numero_semana = ? AND anio = ?'
          )
          .get(actor.empresa_id, actor.id, weekNumber, year);

        if (!score) {
          const scoreId = uuidv7();
          db.prepare(`
            INSERT INTO recompensas_puntaje
              (id, empresa_id, usuario_id, puntos_semanales, numero_semana, anio, creado_en, actualizado_en)
            VALUES (?, ?, ?, 0, ?, ?, ?, ?)
          `).run(scoreId, actor.empresa_id, actor.id, weekNumber, year, now, now);
          score = db.prepare('SELECT * FROM recompensas_puntaje WHERE id = ?').get(scoreId);
        }

        const completionId = uuidv7();
        const points = Number(taskDef.points || 10);

        db.prepare(`
          INSERT INTO tareas_completadas
            (id, empresa_id, puntaje_id, usuario_id, codigo_tarea, puntos_ganados, estado, evidencia_url, fecha_dia, completado_en)
          VALUES (?, ?, ?, ?, ?, ?, 'APPROVED', ?, ?, ?)
        `).run(
          completionId,
          actor.empresa_id,
          score.id,
          actor.id,
          effectiveKey,
          points,
          body.evidenceUrl || null,
          today,
          now
        );

        db.prepare(`
          UPDATE recompensas_puntaje
          SET puntos_semanales = puntos_semanales + ?, actualizado_en = ?
          WHERE id = ?
        `).run(points, now, score.id);

        const updatedScore = db
          .prepare('SELECT * FROM recompensas_puntaje WHERE id = ?')
          .get(score.id);

        return {
          status: 201,
          data: {
            verified: true,
            pointsEarned: points,
            weeklyPoints: updatedScore.puntos_semanales,
            taskCompletionId: completionId,
          },
        };
      },
    },
    {
      method: 'GET',
      path: '/leaderboard',
      permission: 'PARTICIPAR_RECOMPENSAS',
      handler: ({ db, actor }) => {
        const { weekNumber, year } = getISOWeekAndYear();
        const rows = db
          .prepare(`
            SELECT rp.*, u.nombre AS usuario_nombre, u.email AS usuario_email
            FROM recompensas_puntaje rp
            JOIN usuarios u ON u.id = rp.usuario_id
            WHERE rp.empresa_id = ? AND rp.numero_semana = ? AND rp.anio = ?
            ORDER BY rp.puntos_semanales DESC
            LIMIT 20
          `)
          .all(actor.empresa_id, weekNumber, year);

        return { status: 200, data: { items: rows, weekNumber, year } };
      },
    },
  ],
};

module.exports = { rewardsModule, DEFAULT_BASE_TASKS };
