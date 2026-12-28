const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { AsyncLocalStorage } = require('node:async_hooks');
const { config } = require('./config');
const { hashPassword } = require('./crypto');
const { uuidv7 } = require('./uuidv7');

const SCHEMA_SQLITE_PATH = path.join(__dirname, '..', '..', '..', 'DB', 'schema.sqlite.sql');
const MIGRATIONS_DIR = path.join(__dirname, '..', '..', '..', 'DB', 'migrations');
const PROYECTO = 'recadito';
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const dbContextStorage = new AsyncLocalStorage();

let dbInstance = null;
let pgConfigured = false;

function isValidUuid(value) {
  return typeof value === 'string' && UUID_REGEX.test(value);
}

function sanitizeDatabaseUrl(rawUrl) {
  return String(rawUrl || '')
    .trim()
    .replace(/^["']|["']$/g, '');
}

function isPostgresUrl(rawUrl) {
  const clean = sanitizeDatabaseUrl(rawUrl).toLowerCase();
  return clean.startsWith('postgres://') || clean.startsWith('postgresql://');
}

function isProductionEnv() {
  return (
    process.env.RENDER === 'true' ||
    process.env.NODE_ENV === 'production' ||
    process.env.DEBUG === 'false'
  );
}

function extractMaskedDbHost(rawUrl) {
  const clean = sanitizeDatabaseUrl(rawUrl);
  if (!clean || !isPostgresUrl(clean)) return 'local-sqlite';
  try {
    const parsed = new URL(clean);
    return parsed.hostname || 'postgresql-host';
  } catch {
    return 'postgresql-host';
  }
}

function runWithDbContext(context, fn) {
  const parent = dbContextStorage.getStore() || {};
  return dbContextStorage.run(
    {
      ...parent,
      ...context,
    },
    fn
  );
}

/**
 * Convierte placeholders `?` (fuera de comillas simples) al formato posicional `$1, $2, ...` de PostgreSQL.
 */
function convertPlaceholdersToPg(sql) {
  let index = 0;
  let inSingleQuote = false;
  let result = '';

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      if (inSingleQuote && sql[i + 1] === "'") {
        result += "''";
        i++;
        continue;
      }
      inSingleQuote = !inSingleQuote;
      result += ch;
      continue;
    }
    if (ch === '?' && !inSingleQuote) {
      index += 1;
      result += `$${index}`;
    } else {
      result += ch;
    }
  }
  return result;
}

function normalizePgRow(row) {
  if (!row || typeof row !== 'object') return row;
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    out[k] = v instanceof Date ? v.toISOString() : v;
  }
  return out;
}

function sanitizeSqliteParams(params = []) {
  return params.map((p) => {
    if (p === undefined) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    return p;
  });
}

function sanitizePgParams(params = []) {
  return params.map((p) => (p === undefined ? null : p));
}

/**
 * Limpia parámetros de query incompatibles con Supabase Transaction Pooler (puerto 6543 / Supavisor),
 * como `pgbouncer=true`, `schema=...` u `options=...`, ya que el adaptador fija `search_path` con `SET LOCAL`.
 */
function cleanPgConnectionString(rawUrl) {
  const sanitized = sanitizeDatabaseUrl(rawUrl);
  try {
    const parsed = new URL(sanitized);
    parsed.searchParams.delete('pgbouncer');
    parsed.searchParams.delete('schema');
    parsed.searchParams.delete('options');
    return parsed.toString();
  } catch {
    return sanitized;
  }
}

function isLocalPostgresUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return ['localhost', '127.0.0.1', '::1', 'ecosistema-postgres'].includes(parsed.hostname);
  } catch {
    return false;
  }
}

function configurePgTypesOnce(pg) {
  if (pgConfigured) return;
  pg.types.setTypeParser(1700, (val) => (val === null ? null : parseFloat(val)));
  pg.types.setTypeParser(20, (val) => (val === null ? null : Number(val)));
  pgConfigured = true;
}

async function seedInitialSoporte(db) {
  const existing = await db.get(
    `SELECT id FROM usuarios WHERE rol = 'SOPORTE' AND proyecto IN (?, 'global') LIMIT 1`,
    [PROYECTO]
  );
  if (existing) return existing.id;

  const email = (process.env.INITIAL_SOPORTE_EMAIL || config.initialSoporteEmail || 'soporte@modular.local')
    .trim()
    .toLowerCase();
  const password = process.env.INITIAL_SOPORTE_PASSWORD || config.initialSoportePassword;
  if (!email || !password) return null;

  const id = uuidv7();
  const now = new Date().toISOString();

  await db.run(
    `INSERT INTO usuarios
       (id, proyecto, empresa_id, nombre, username, email, password_hash, rol, activo, creado_en, actualizado_en)
     VALUES (?, 'global', NULL, 'Soporte Global', ?, ?, ?, 'SOPORTE', TRUE, ?, ?)
     ON CONFLICT DO NOTHING`,
    [id, email, email, hashPassword(password), now, now]
  );

  return id;
}

function createPostgresAdapter(connectionString, customPool = null) {
  const pg = require('pg');
  configurePgTypesOnce(pg);

  const cleanUrl = cleanPgConnectionString(connectionString || '');
  const useSsl = cleanUrl && String(process.env.PGSSLMODE || '').toLowerCase() !== 'disable' && !/sslmode=disable/i.test(connectionString || '') && !isLocalPostgresUrl(cleanUrl); const useSsl = cleanUrl &&  && !isLocalPostgresUrl(cleanUrl);
  const dbHost = extractMaskedDbHost(cleanUrl);

  const pool =
    customPool ||
    new pg.Pool({
      connectionString: cleanUrl,
      max: Number(process.env.PG_POOL_MAX || 10),
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
      ssl: useSsl ? { rejectUnauthorized: false } : false,
    });

  async function applySessionContext(client, store = {}) {
    const proyecto = store.proyecto || PROYECTO;
    const role = store.bypassRls || !store.userRole ? 'SOPORTE' : String(store.userRole);
    const empresaId = isValidUuid(store.empresaId) ? store.empresaId : '';
    const userId = isValidUuid(store.userId) ? store.userId : '';

    await client.query('SET LOCAL search_path TO recadito, core, public');
    await client.query(
      `SELECT
         set_config('app.current_proyecto', $1, true),
         set_config('app.current_user_role', $2, true),
         set_config('app.current_empresa_id', $3, true),
         set_config('app.current_user_id', $4, true)`,
      [proyecto, role, empresaId, userId]
    );
  }

  async function executeRaw(sql, params = []) {
    const pgSql = convertPlaceholdersToPg(sql);
    const pgParams = sanitizePgParams(params);
    const store = dbContextStorage.getStore() || {};

    if (store.txClient) {
      return store.txClient.query(pgSql, pgParams);
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await applySessionContext(client, store);
      const res = await client.query(pgSql, pgParams);
      await client.query('COMMIT');
      return res;
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Ignorar fallo secundario en rollback
      }
      throw err;
    } finally {
      client.release();
    }
  }

  const adapter = {
    isPostgres: true,
    dialect: 'postgres',
    dbHost,
    proyecto: PROYECTO,
    pool,
    initPromise: null,

    async exec(sql) {
      const store = dbContextStorage.getStore() || {};
      if (store.txClient) {
        await store.txClient.query(sql);
        return;
      }
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await applySessionContext(client, store);
        await client.query(sql);
        await client.query('COMMIT');
      } catch (err) {
        try {
          await client.query('ROLLBACK');
        } catch {
          // Ignorar fallo secundario en rollback
        }
        throw err;
      } finally {
        client.release();
      }
    },

    async query(sql, params = []) {
      const res = await executeRaw(sql, params);
      return {
        rows: (res.rows || []).map(normalizePgRow),
        rowCount: res.rowCount || 0,
      };
    },

    async get(sql, params = []) {
      const res = await executeRaw(sql, params);
      return res.rows && res.rows[0] ? normalizePgRow(res.rows[0]) : undefined;
    },

    async all(sql, params = []) {
      const res = await executeRaw(sql, params);
      return (res.rows || []).map(normalizePgRow);
    },

    async run(sql, params = []) {
      const res = await executeRaw(sql, params);
      return {
        changes: res.rowCount || 0,
        rows: (res.rows || []).map(normalizePgRow),
      };
    },

    async transaction(fn) {
      const currentStore = dbContextStorage.getStore() || {};
      if (currentStore.txClient) {
        return fn(adapter);
      }

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await applySessionContext(client, currentStore);
        const result = await dbContextStorage.run(
          { ...currentStore, txClient: client },
          () => fn(adapter)
        );
        await client.query('COMMIT');
        return result;
      } catch (err) {
        try {
          await client.query('ROLLBACK');
        } catch {
          // Ignorar fallo secundario en rollback
        }
        throw err;
      } finally {
        client.release();
      }
    },

    async ensureReady() {
      if (!adapter.initPromise) {
        adapter.initPromise = runWithDbContext({ bypassRls: true, proyecto: PROYECTO }, async () => {
          await adapter.get('SELECT 1 AS ok');
          await seedInitialSoporte(adapter);
        }).catch((err) => {
          adapter.initPromise = null;
          throw err;
        });
      }
      return adapter.initPromise;
    },

    async close() {
      await pool.end();
    },
  };

  return adapter;
}

function ensureSqliteProyectoColumns(sqlite) {
  const tables = [
    { name: 'schema_migrations', def: "TEXT NOT NULL DEFAULT 'core'" },
    { name: 'empresas', def: "TEXT NOT NULL DEFAULT 'recadito'" },
    { name: 'usuarios', def: "TEXT NOT NULL DEFAULT 'recadito'" },
    { name: 'soporte_accesos_log', def: "TEXT NOT NULL DEFAULT 'recadito'" },
    { name: 'audit_logs', def: "TEXT NOT NULL DEFAULT 'recadito'" },
    { name: 'archivos_storage', def: "TEXT NOT NULL DEFAULT 'recadito'" },
    { name: 'respaldos_sistema', def: "TEXT NOT NULL DEFAULT 'recadito'" },
  ];
  for (const t of tables) {
    const exists = sqlite
      .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?")
      .get(t.name);
    if (!exists) continue;
    const hasCol = sqlite
      .prepare(`SELECT 1 FROM pragma_table_info('${t.name}') WHERE name = 'proyecto'`)
      .get();
    if (!hasCol) {
      sqlite.exec(`ALTER TABLE ${t.name} ADD COLUMN proyecto ${t.def};`);
    }
  }
}

function applyMigrations(sqlite) {
  ensureSqliteProyectoColumns(sqlite);
  const schemaSql = fs.readFileSync(SCHEMA_SQLITE_PATH, 'utf8');
  sqlite.exec(schemaSql);

  if (!fs.existsSync(MIGRATIONS_DIR)) return;
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  for (const file of files) {
    const fullPath = path.join(MIGRATIONS_DIR, file);
    const sql = fs.readFileSync(fullPath, 'utf8');
    const checksum = crypto.createHash('sha256').update(sql).digest('hex');

    const already = sqlite
      .prepare('SELECT version FROM schema_migrations WHERE version = ?')
      .get(file);

    if (!already) {
      sqlite.exec(sql);
      sqlite
        .prepare("INSERT INTO schema_migrations (version, proyecto, checksum) VALUES (?, 'core', ?)")
        .run(file, checksum);
    }
  }
}

function createSqliteAdapter(dbPath = config.dbPath) {
  const { DatabaseSync } = require('node:sqlite');

  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const sqlite = new DatabaseSync(dbPath);
  sqlite.exec('PRAGMA journal_mode = WAL;');
  sqlite.exec('PRAGMA synchronous = NORMAL;');
  sqlite.exec('PRAGMA foreign_keys = ON;');

  applyMigrations(sqlite);

  let txDepth = 0;
  let txQueue = Promise.resolve();

  const adapter = {
    isPostgres: false,
    dialect: 'sqlite',
    dbHost: 'local-sqlite',
    proyecto: PROYECTO,
    raw: sqlite,
    initPromise: null,

    prepare(sql) {
      return sqlite.prepare(sql);
    },

    async exec(sql) {
      return sqlite.exec(sql);
    },

    async query(sql, params = []) {
      const trimmed = sql.trim().toUpperCase();
      const cleanParams = sanitizeSqliteParams(params);
      if (trimmed.startsWith('SELECT') || trimmed.startsWith('WITH')) {
        const rows = sqlite.prepare(sql).all(...cleanParams);
        return { rows, rowCount: rows.length };
      }
      const res = sqlite.prepare(sql).run(...cleanParams);
      return { rows: [], rowCount: Number(res.changes || 0) };
    },

    async get(sql, params = []) {
      return sqlite.prepare(sql).get(...sanitizeSqliteParams(params));
    },

    async all(sql, params = []) {
      return sqlite.prepare(sql).all(...sanitizeSqliteParams(params));
    },

    async run(sql, params = []) {
      const res = sqlite.prepare(sql).run(...sanitizeSqliteParams(params));
      return { changes: Number(res.changes || 0), lastInsertRowid: res.lastInsertRowid };
    },

    async transaction(fn) {
      const store = dbContextStorage.getStore() || {};
      if (store.inSqliteTx) {
        txDepth += 1;
        const sp = `sp_${txDepth}`;
        sqlite.exec(`SAVEPOINT ${sp}`);
        try {
          const out = await fn(adapter);
          sqlite.exec(`RELEASE SAVEPOINT ${sp}`);
          return out;
        } catch (err) {
          sqlite.exec(`ROLLBACK TO SAVEPOINT ${sp}`);
          sqlite.exec(`RELEASE SAVEPOINT ${sp}`);
          throw err;
        } finally {
          txDepth -= 1;
        }
      }

      const runExclusive = async () => {
        sqlite.exec('BEGIN IMMEDIATE TRANSACTION;');
        try {
          const out = await dbContextStorage.run({ ...store, inSqliteTx: true }, () => fn(adapter));
          sqlite.exec('COMMIT;');
          return out;
        } catch (err) {
          try {
            sqlite.exec('ROLLBACK;');
          } catch {
            // Ignorar si ya fue revertida
          }
          throw err;
        }
      };

      const next = txQueue.then(runExclusive, runExclusive);
      txQueue = next.catch(() => { });
      return next;
    },

    async ensureReady() {
      if (!adapter.initPromise) {
        adapter.initPromise = seedInitialSoporte(adapter).catch((err) => {
          adapter.initPromise = null;
          throw err;
        });
      }
      return adapter.initPromise;
    },

    close() {
      return sqlite.close();
    },
  };

  // Seed síncrono compat para callers que usan raw SQLite directamente tras createDatabase(':memory:')
  const existingSoporte = sqlite
    .prepare("SELECT id FROM usuarios WHERE rol = 'SOPORTE' AND proyecto IN (?, 'global') LIMIT 1")
    .get(PROYECTO);
  if (!existingSoporte) {
    const email = (process.env.INITIAL_SOPORTE_EMAIL || config.initialSoporteEmail || 'soporte@modular.local')
      .trim()
      .toLowerCase();
    const password = process.env.INITIAL_SOPORTE_PASSWORD || config.initialSoportePassword;
    if (email && password) {
      const now = new Date().toISOString();
      sqlite
        .prepare(
          `INSERT INTO usuarios (id, proyecto, empresa_id, nombre, username, email, password_hash, rol, activo, creado_en, actualizado_en)
           VALUES (?, 'global', NULL, 'Soporte Global', ?, ?, ?, 'SOPORTE', 1, ?, ?)`
        )
        .run(uuidv7(), email, email, hashPassword(password), now, now);
    }
  }

  return adapter;
}

function createDatabase(target) {
  if (target && typeof target === 'object' && target.customPool) {
    return createPostgresAdapter(target.connectionString || 'postgresql://localhost/mock', target.customPool);
  }

  if (typeof target === 'string') {
    const cleanTarget = sanitizeDatabaseUrl(target);
    if (isPostgresUrl(cleanTarget)) {
      return createPostgresAdapter(cleanTarget);
    }
    return createSqliteAdapter(target);
  }

  const envDatabaseUrl = sanitizeDatabaseUrl(process.env.DATABASE_URL);
  if (isPostgresUrl(envDatabaseUrl)) {
    return createPostgresAdapter(envDatabaseUrl);
  }

  if (isProductionEnv()) {
    throw new Error(
      'FATAL: DATABASE_URL PostgreSQL obligatoria en produccion (RENDER=true o NODE_ENV=production). Prohibido caer en silencio a SQLite.'
    );
  }

  return createSqliteAdapter(process.env.DB_PATH || config.dbPath);
}

function getDb() {
  if (!dbInstance) {
    dbInstance = createDatabase();
  }
  return dbInstance;
}

function setDb(customDb) {
  dbInstance = customDb;
}

async function runHotBackup(
  db = getDb(),
  customDir = path.join(__dirname, '..', '..', 'data', 'backups'),
  actorId = null,
  empresaId = null
) {
  if (!fs.existsSync(customDir)) {
    fs.mkdirSync(customDir, { recursive: true });
  }
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupId = uuidv7();
  let backupFile;
  let fileBytes;
  let tipoBackup = 'HOT_BACKUP_DB';

  if (db.isPostgres) {
    tipoBackup = 'PG_DUMP_FULL';
    backupFile = path.join(customDir, `recadito_pg_snapshot_${timestamp}.json`);
    const snapshot = {
      exported_at: new Date().toISOString(),
      proyecto: PROYECTO,
      db_host: db.dbHost,
      empresa_id: empresaId,
    };
    fs.writeFileSync(backupFile, JSON.stringify(snapshot, null, 2), 'utf8');
    fileBytes = fs.readFileSync(backupFile);
  } else {
    backupFile = path.join(customDir, `modular_backup_${timestamp}.sqlite`);
    const escaped = backupFile.replace(/'/g, "''");
    if (db.raw && typeof db.raw.exec === 'function') {
      db.raw.exec(`VACUUM INTO '${escaped}';`);
    } else {
      await db.exec(`VACUUM INTO '${escaped}';`);
    }
    fileBytes = fs.readFileSync(backupFile);
  }

  const checksum = crypto.createHash('sha256').update(fileBytes).digest('hex');

  await db.run(
    `INSERT INTO respaldos_sistema (id, proyecto, empresa_id, tipo, archivo, proveedor_destino, tamano_bytes, checksum_sha256, creado_por_id)
     VALUES (?, ?, ?, ?, ?, 'local', ?, ?, ?)`,
    [backupId, PROYECTO, empresaId, tipoBackup, backupFile, fileBytes.length, checksum, actorId]
  );

  return {
    id: backupId,
    archivo: backupFile,
    tamano_bytes: fileBytes.length,
    checksum_sha256: checksum,
    creado_en: new Date().toISOString(),
  };
}

module.exports = {
  PROYECTO,
  isValidUuid,
  sanitizeDatabaseUrl,
  isPostgresUrl,
  extractMaskedDbHost,
  runWithDbContext,
  convertPlaceholdersToPg,
  cleanPgConnectionString,
  createDatabase,
  createPostgresAdapter,
  createSqliteAdapter,
  getDb,
  setDb,
  applyMigrations,
  seedInitialSoporte,
  runHotBackup,
};
