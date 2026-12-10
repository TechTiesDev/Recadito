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

function parseJsonArray(raw, fallback = []) {
  if (Array.isArray(raw)) return raw;
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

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

async function getOrCreateRewardsConfig(db, empresaId) {
  let row = await db.get('SELECT * FROM recompensas_config WHERE empresa_id = ?', [empresaId]);

  const now = new Date().toISOString();
  if (!row) {
    const id = uuidv7();
    const defaultTasksJson = JSON.stringify(DEFAULT_BASE_TASKS);
    if (db.isPostgres) {
      await db.run(
        `INSERT INTO recompensas_config
           (id, empresa_id, top_ganadores, tareas_json, premios_json, lista_tareas_json, productos_premio_json, activo, creado_en, actualizado_en)
         VALUES (?, ?, 3, ?::jsonb, '[]'::jsonb, ?::jsonb, '[]'::jsonb, TRUE, ?, ?)`,
        [id, empresaId, defaultTasksJson, defaultTasksJson, now, now]
      );
    } else {
      await db.run(
        `INSERT INTO recompensas_config
           (id, empresa_id, top_ganadores, lista_tareas_json, productos_premio_json, activo, creado_en, actualizado_en)
         VALUES (?, ?, 3, ?, '[]', TRUE, ?, ?)`,
        [id, empresaId, defaultTasksJson, now, now]
      );
    }
    row = await db.get('SELECT * FROM recompensas_config WHERE id = ?', [id]);
  }

  let tasks = parseJsonArray(row.lista_tareas_json ?? row.tareas_json, []);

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
    const serialized = JSON.stringify(tasks);
    if (db.isPostgres) {
      await db.run(
        'UPDATE recompensas_config SET lista_tareas_json = ?::jsonb, tareas_json = ?::jsonb, actualizado_en = ? WHERE id = ?',
        [serialized, serialized, now, row.id]
      );
    } else {
      await db.run(
        'UPDATE recompensas_config SET lista_tareas_json = ?, actualizado_en = ? WHERE id = ?',
        [serialized, now, row.id]
      );
    }
  }

  const prizeProducts = parseJsonArray(row.productos_premio_json ?? row.premios_json, []);

  return {
    ...row,
    active: Boolean(row.activo),
    topWinners: Number(row.top_ganadores),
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
  async init(db) {
    if (db.isPostgres) {
      await db.exec(`
        CREATE TABLE IF NOT EXISTS recadito.recompensas_config (
          id UUID PRIMARY KEY,
          empresa_id UUID NOT NULL UNIQUE REFERENCES core.empresas(id) ON DELETE CASCADE,
          top_ganadores INTEGER NOT NULL DEFAULT 3,
          tareas_json JSONB NOT NULL DEFAULT '[]'::jsonb,
          premios_json JSONB NOT NULL DEFAULT '[]'::jsonb,
          lista_tareas_json JSONB NOT NULL DEFAULT '[]'::jsonb,
          productos_premio_json JSONB NOT NULL DEFAULT '[]'::jsonb,
          activo BOOLEAN NOT NULL DEFAULT TRUE,
          creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        ALTER TABLE recadito.recompensas_config ADD COLUMN IF NOT EXISTS lista_tareas_json JSONB NOT NULL DEFAULT '[]'::jsonb;
        ALTER TABLE recadito.recompensas_config ADD COLUMN IF NOT EXISTS productos_premio_json JSONB NOT NULL DEFAULT '[]'::jsonb;
        ALTER TABLE recadito.recompensas_config ADD COLUMN IF NOT EXISTS creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW();
        ALTER TABLE recadito.recompensas_config ADD COLUMN IF NOT EXISTS actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW();

        CREATE TABLE IF NOT EXISTS recadito.recompensas_puntaje (
          id UUID PRIMARY KEY,
          empresa_id UUID NOT NULL REFERENCES core.empresas(id) ON DELETE CASCADE,
          usuario_id UUID NOT NULL REFERENCES core.usuarios(id) ON DELETE CASCADE,
          puntos_semanales INTEGER NOT NULL DEFAULT 0,
          numero_semana INTEGER NOT NULL,
          anio INTEGER NOT NULL,
          creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          UNIQUE(empresa_id, usuario_id, numero_semana, anio)
        );
        ALTER TABLE recadito.recompensas_puntaje ADD COLUMN IF NOT EXISTS creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW();
        ALTER TABLE recadito.recompensas_puntaje ADD COLUMN IF NOT EXISTS actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW();
        CREATE INDEX IF NOT EXISTS idx_recompensas_puntaje_empresa ON recadito.recompensas_puntaje(empresa_id, anio, numero_semana, puntos_semanales);

        CREATE TABLE IF NOT EXISTS recadito.tareas_completadas (
          id UUID PRIMARY KEY,
          empresa_id UUID NOT NULL REFERENCES core.empresas(id) ON DELETE CASCADE,
          puntaje_id UUID NOT NULL REFERENCES recadito.recompensas_puntaje(id) ON DELETE CASCADE,
          usuario_id UUID NOT NULL REFERENCES core.usuarios(id) ON DELETE CASCADE,
          codigo_tarea VARCHAR(100) NOT NULL,
          puntos_ganados INTEGER NOT NULL DEFAULT 0,
          estado VARCHAR(30) NOT NULL DEFAULT 'APPROVED',
          evidencia_url VARCHAR(500),
          fecha_dia VARCHAR(20) NOT NULL,
          completado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_tareas_comp_empresa_user ON recadito.tareas_completadas(empresa_id, usuario_id, fecha_dia);
      `);
      return;
    }

    await db.exec(`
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
      handler: async ({ db, actor }) => {
        const config = await getOrCreateRewardsConfig(db, actor.empresa_id);
        return { status: 200, data: { config } };
      },
    },
    {
      method: 'PUT',
      path: '/config',
      permission: 'CONFIGURAR_RECOMPENSAS',
      handler: async ({ db, actor, body }) => {
        const current = await getOrCreateRewardsConfig(db, actor.empresa_id);
        const incomingTasks = Array.isArray(body.taskList) ? body.taskList : current.taskList;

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
        const active = body.active !== undefined ? Boolean(body.active) : Boolean(current.activo);
        const prizeProducts = Array.isArray(body.prizeProducts)
          ? body.prizeProducts
          : current.prizeProducts;
        const now = new Date().toISOString();
        const serializedTasks = JSON.stringify(incomingTasks);
        const serializedPrizes = JSON.stringify(prizeProducts);

        if (db.isPostgres) {
          await db.run(
            `UPDATE recompensas_config
             SET top_ganadores = ?, lista_tareas_json = ?::jsonb, tareas_json = ?::jsonb, productos_premio_json = ?::jsonb, premios_json = ?::jsonb, activo = ?, actualizado_en = ?
             WHERE id = ? AND empresa_id = ?`,
            [
              topWinners,
              serializedTasks,
              serializedTasks,
              serializedPrizes,
              serializedPrizes,
              active,
              now,
              current.id,
              actor.empresa_id,
            ]
          );
        } else {
          await db.run(
            `UPDATE recompensas_config
             SET top_ganadores = ?, lista_tareas_json = ?, productos_premio_json = ?, activo = ?, actualizado_en = ?
             WHERE id = ? AND empresa_id = ?`,
            [
              topWinners,
              serializedTasks,
              serializedPrizes,
              active,
              now,
              current.id,
              actor.empresa_id,
            ]
          );
        }

        await recordAudit(db, {
          empresaId: actor.empresa_id,
          usuarioId: actor.id,
          rolUsuario: actor.rol,
          modulo: 'REWARDS',
          accion: 'ACTUALIZAR_CONFIG_RECOMPENSAS',
          entidadAfectada: 'recompensas_config',
          entidadId: current.id,
          detalle: { total_tareas: incomingTasks.length, top_ganadores: topWinners },
        });

        const updated = await getOrCreateRewardsConfig(db, actor.empresa_id);
        return { status: 200, data: { config: updated } };
      },
    },
    {
      method: 'GET',
      path: '/tasks',
      permission: 'PARTICIPAR_RECOMPENSAS',
      handler: async ({ db, actor }) => {
        const config = await getOrCreateRewardsConfig(db, actor.empresa_id);
        const today = getTodayLocalStr();
        const { weekNumber, year } = getISOWeekAndYear();

        const score = await db.get(
          'SELECT * FROM recompensas_puntaje WHERE empresa_id = ? AND usuario_id = ? AND numero_semana = ? AND anio = ?',
          [actor.empresa_id, actor.id, weekNumber, year]
        );

        const todayTasks = await db.all(
          'SELECT * FROM tareas_completadas WHERE empresa_id = ? AND usuario_id = ? AND fecha_dia = ?',
          [actor.empresa_id, actor.id, today]
        );

        const allHistoricalRows = await db.all(
          "SELECT DISTINCT codigo_tarea FROM tareas_completadas WHERE empresa_id = ? AND usuario_id = ? AND estado = 'APPROVED'",
          [actor.empresa_id, actor.id]
        );
        const allHistorical = allHistoricalRows.map((r) => r.codigo_tarea);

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
            weeklyPoints: Number(score?.puntos_semanales || 0),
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
      handler: async ({ db, actor, body }) => {
        const config = await getOrCreateRewardsConfig(db, actor.empresa_id);
        const taskKey = String(body.taskType || body.taskId || '').trim();
        const taskDef = config.taskList.find((t) => (t.id || t.type) === taskKey || t.type === taskKey);

        if (!taskDef || taskDef.enabled === false) {
          throw new NotFoundError('La tarea solicitada no existe o está deshabilitada.');
        }

        const effectiveKey = taskDef.id || taskDef.type;
        const today = getTodayLocalStr();

        if (taskDef.singleUse || taskDef.type === 'instagram_follow') {
          const prevEver = await db.get(
            "SELECT id FROM tareas_completadas WHERE empresa_id = ? AND usuario_id = ? AND (codigo_tarea = ? OR codigo_tarea = ?) AND estado = 'APPROVED'",
            [actor.empresa_id, actor.id, effectiveKey, taskDef.type]
          );
          if (prevEver) {
            throw new ValidationError('Esta tarea está disponible por única vez y ya fue completada.');
          }
        }

        const doneToday = await db.get(
          "SELECT id FROM tareas_completadas WHERE empresa_id = ? AND usuario_id = ? AND (codigo_tarea = ? OR codigo_tarea = ?) AND fecha_dia = ? AND estado = 'APPROVED'",
          [actor.empresa_id, actor.id, effectiveKey, taskDef.type, today]
        );
        if (doneToday) {
          throw new ValidationError('Ya completaste este desafío en el día de hoy.');
        }

        if (taskDef.type === 'order_completed') {
          const paidOrderToday = await db.get(
            `SELECT id FROM pedidos
             WHERE empresa_id = ? AND cliente_id = ?
               AND (estado_pago = 'APPROVED' OR estado IN ('CONFIRMED', 'PREPARING', 'DELIVERING', 'DELIVERED'))`,
            [actor.empresa_id, actor.id]
          );
          if (!paidOrderToday) {
            throw new ValidationError(
              'Para verificar esta tarea debes tener un pedido con pago confirmado por el administrador.'
            );
          }
        } else if (taskDef.category === 'PURCHASE' && Array.isArray(taskDef.productIds)) {
          const placeholders = taskDef.productIds.map(() => '?').join(',');
          const purchased = await db.get(
            `SELECT ip.id
             FROM items_pedido ip
             JOIN pedidos p ON p.id = ip.pedido_id
             WHERE p.empresa_id = ? AND p.cliente_id = ?
               AND (p.estado_pago = 'APPROVED' OR p.estado IN ('CONFIRMED', 'PREPARING', 'DELIVERING', 'DELIVERED'))
               AND ip.producto_id IN (${placeholders})
             LIMIT 1`,
            [actor.empresa_id, actor.id, ...taskDef.productIds]
          );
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
        let score = await db.get(
          'SELECT * FROM recompensas_puntaje WHERE empresa_id = ? AND usuario_id = ? AND numero_semana = ? AND anio = ?',
          [actor.empresa_id, actor.id, weekNumber, year]
        );

        if (!score) {
          const scoreId = uuidv7();
          await db.run(
            `INSERT INTO recompensas_puntaje
               (id, empresa_id, usuario_id, puntos_semanales, numero_semana, anio, creado_en, actualizado_en)
             VALUES (?, ?, ?, 0, ?, ?, ?, ?)`,
            [scoreId, actor.empresa_id, actor.id, weekNumber, year, now, now]
          );
          score = await db.get('SELECT * FROM recompensas_puntaje WHERE id = ?', [scoreId]);
        }

        const completionId = uuidv7();
        const points = Number(taskDef.points || 10);

        await db.run(
          `INSERT INTO tareas_completadas
             (id, empresa_id, puntaje_id, usuario_id, codigo_tarea, puntos_ganados, estado, evidencia_url, fecha_dia, completado_en)
           VALUES (?, ?, ?, ?, ?, ?, 'APPROVED', ?, ?, ?)`,
          [
            completionId,
            actor.empresa_id,
            score.id,
            actor.id,
            effectiveKey,
            points,
            body.evidenceUrl || null,
            today,
            now,
          ]
        );

        await db.run(
          `UPDATE recompensas_puntaje
           SET puntos_semanales = puntos_semanales + ?, actualizado_en = ?
           WHERE id = ?`,
          [points, now, score.id]
        );

        const updatedScore = await db.get('SELECT * FROM recompensas_puntaje WHERE id = ?', [
          score.id,
        ]);

        return {
          status: 201,
          data: {
            verified: true,
            pointsEarned: points,
            weeklyPoints: Number(updatedScore.puntos_semanales),
            taskCompletionId: completionId,
          },
        };
      },
    },
    {
      method: 'GET',
      path: '/leaderboard',
      permission: 'PARTICIPAR_RECOMPENSAS',
      handler: async ({ db, actor }) => {
        const { weekNumber, year } = getISOWeekAndYear();
        const rows = await db.all(
          `SELECT rp.*, u.nombre AS usuario_nombre, u.email AS usuario_email
           FROM recompensas_puntaje rp
           JOIN usuarios u ON u.id = rp.usuario_id
           WHERE rp.empresa_id = ? AND rp.numero_semana = ? AND rp.anio = ?
           ORDER BY rp.puntos_semanales DESC
           LIMIT 20`,
          [actor.empresa_id, weekNumber, year]
        );

        return { status: 200, data: { items: rows, weekNumber, year } };
      },
    },
  ],
};

module.exports = { rewardsModule, DEFAULT_BASE_TASKS };
