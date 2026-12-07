const fs = require('node:fs');
const path = require('node:path');

const envPath = path.join(__dirname, '..', '..', '.env');
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx > 0) {
      const key = trimmed.slice(0, eqIdx).trim();
      const val = trimmed.slice(eqIdx + 1).trim();
      if (!process.env[key]) process.env[key] = val;
    }
  }
}

const config = {
  port: Number(process.env.PORT || 4100),
  jwtSecret: process.env.JWT_SECRET_KEY || process.env.JWT_SECRET || 'modular-core-secret-key-2026',
  dbPath: process.env.DB_PATH || path.join(__dirname, '..', '..', 'data', 'modular_core.sqlite'),
  storageQuotaMb: Number(process.env.STORAGE_QUOTA_MB || 1024),
  initialSoporteEmail: (process.env.INITIAL_SOPORTE_EMAIL || 'soporte@modular.local').trim().toLowerCase(),
  initialSoportePassword: process.env.INITIAL_SOPORTE_PASSWORD || 'SoporteSeguridad2026!',
  analyticsAnonSalt: process.env.ANALYTICS_ANON_SALT || 'modular-analytics-anon-salt-2026-change-in-prod',
};

module.exports = { config };
