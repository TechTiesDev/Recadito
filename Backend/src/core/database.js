const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { config } = require('./config');
const { hashPassword } = require('./crypto');
const { uuidv7 } = require('./uuidv7');

const SCHEMA_SQLITE_PATH = path.join(__dirname, '..', '..', '..', 'DB', 'schema.sqlite.sql');
const MIGRATIONS_DIR = path.join(__dirname, '..', '..', '..', 'DB', 'migrations');

let dbInstance = null;

function applyMigrations(db) {
  const schemaSql = fs.readFileSync(SCHEMA_SQLITE_PATH, 'utf8');
  db.exec(schemaSql);

  if (!fs.existsSync(MIGRATIONS_DIR)) return;
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  for (const file of files) {
    const fullPath = path.join(MIGRATIONS_DIR, file);
    const sql = fs.readFileSync(fullPath, 'utf8');
    const checksum = crypto.createHash('sha256').update(sql).digest('hex');

    const already = db
      .prepare('SELECT version FROM schema_migrations WHERE version = ?')
      .get(file);

    if (!already) {
      db.exec(sql);
      db.prepare('INSERT INTO schema_migrations (version, checksum) VALUES (?, ?)').run(file, checksum);
    }
  }
}

function seedInitialSoporte(db) {
  const existing = db.prepare("SELECT id FROM usuarios WHERE rol = 'SOPORTE' LIMIT 1").get();
  if (existing) return;

  if (config.initialSoporteEmail && config.initialSoportePassword) {
    const id = uuidv7();
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO usuarios (id, empresa_id, nombre, username, email, password_hash, rol, activo, creado_en, actualizado_en)
      VALUES (?, NULL, 'Soporte Global', ?, ?, ?, 'SOPORTE', 1, ?, ?)
    `).run(
      id,
      config.initialSoporteEmail,
      config.initialSoporteEmail,
      hashPassword(config.initialSoportePassword),
      now,
      now
    );
  }
}

function createDatabase(dbPath = config.dbPath) {
  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA synchronous = NORMAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  applyMigrations(db);
  seedInitialSoporte(db);
  return db;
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

function runHotBackup(db = getDb(), customDir = path.join(__dirname, '..', '..', 'data', 'backups'), actorId = null, empresaId = null) {
  if (!fs.existsSync(customDir)) {
    fs.mkdirSync(customDir, { recursive: true });
  }
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupFile = path.join(customDir, `modular_backup_${timestamp}.sqlite`);
  const escaped = backupFile.replace(/'/g, "''");

  db.exec(`VACUUM INTO '${escaped}';`);

  const fileBytes = fs.readFileSync(backupFile);
  const checksum = crypto.createHash('sha256').update(fileBytes).digest('hex');
  const backupId = uuidv7();

  db.prepare(`
    INSERT INTO respaldos_sistema (id, empresa_id, tipo, archivo, proveedor_destino, tamano_bytes, checksum_sha256, creado_por_id)
    VALUES (?, ?, 'HOT_BACKUP_DB', ?, 'local', ?, ?, ?)
  `).run(backupId, empresaId, backupFile, fileBytes.length, checksum, actorId);

  return {
    id: backupId,
    archivo: backupFile,
    tamano_bytes: fileBytes.length,
    checksum_sha256: checksum,
    creado_en: new Date().toISOString(),
  };
}

module.exports = {
  createDatabase,
  getDb,
  setDb,
  applyMigrations,
  runHotBackup,
};
