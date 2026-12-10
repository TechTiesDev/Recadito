-- ============================================================================
-- CORE BLUEPRINT (RECADITO): ESQUEMA BASE MODULAR Y MULTI-TENANT (SQLITE 3 / WAL)
-- Compatible 1:1 a nivel lógico con schema.postgres.sql para ejecución local,
-- pruebas automatizadas sin servidor externo y terminales POS Offline-First.
-- ============================================================================

PRAGMA foreign_keys = ON;

-- 0. CONTROL DE MIGRACIONES
CREATE TABLE IF NOT EXISTS schema_migrations (
    version TEXT PRIMARY KEY,
    proyecto TEXT NOT NULL DEFAULT 'core',
    checksum TEXT NOT NULL,
    aplicado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- 1. MÓDULO TENANCY: EMPRESAS / INQUILINOS
CREATE TABLE IF NOT EXISTS empresas (
    id TEXT PRIMARY KEY,
    proyecto TEXT NOT NULL DEFAULT 'recadito',
    nombre TEXT NOT NULL,
    slug TEXT UNIQUE,
    identificador_fiscal TEXT,
    telefono TEXT,
    email TEXT,
    direccion TEXT,
    config_json TEXT NOT NULL DEFAULT '{}',
    activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
    creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    actualizado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- 2. MÓDULO AUTH & RBAC: USUARIOS Y ACCESOS DE SOPORTE
CREATE TABLE IF NOT EXISTS usuarios (
    id TEXT PRIMARY KEY,
    proyecto TEXT NOT NULL DEFAULT 'recadito',
    empresa_id TEXT REFERENCES empresas(id) ON DELETE RESTRICT,
    nombre TEXT NOT NULL,
    username TEXT NOT NULL,
    email TEXT,
    telefono TEXT,
    dni_cuit TEXT,
    direccion TEXT,
    password_hash TEXT NOT NULL,
    rol TEXT NOT NULL DEFAULT 'OPERADOR',
    metadata_json TEXT NOT NULL DEFAULT '{}',
    activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
    creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    actualizado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (proyecto, username),
    UNIQUE (proyecto, email)
);

CREATE TABLE IF NOT EXISTS soporte_accesos_log (
    id TEXT PRIMARY KEY,
    proyecto TEXT NOT NULL DEFAULT 'recadito',
    soporte_user_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
    empresa_id TEXT NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
    accion TEXT NOT NULL CHECK (accion IN ('INGRESO', 'SALIDA')),
    ip_origen TEXT,
    creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- 3. MÓDULO AUDITORÍA INMUTABLE (APPEND-ONLY)
CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    proyecto TEXT NOT NULL DEFAULT 'recadito',
    empresa_id TEXT REFERENCES empresas(id) ON DELETE RESTRICT,
    usuario_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
    rol_usuario TEXT NOT NULL,
    terminal TEXT NOT NULL DEFAULT 'WEB-01',
    modulo TEXT NOT NULL DEFAULT 'CORE',
    accion TEXT NOT NULL,
    entidad_afectada TEXT,
    entidad_id TEXT,
    detalle_json TEXT NOT NULL DEFAULT '{}',
    creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TRIGGER IF NOT EXISTS trg_audit_logs_no_update
BEFORE UPDATE ON audit_logs
BEGIN
    SELECT RAISE(ABORT, 'VIOLACION_SEGURIDAD_RNF04: Los registros de auditoria son inalterables y no pueden modificarse.');
END;

CREATE TRIGGER IF NOT EXISTS trg_audit_logs_no_delete
BEFORE DELETE ON audit_logs
BEGIN
    SELECT RAISE(ABORT, 'VIOLACION_SEGURIDAD_RNF04: Los registros de auditoria son inalterables y no pueden eliminarse.');
END;

-- 4. MÓDULO STORAGE & BACKUPS: ARCHIVOS Y RESPALDOS
CREATE TABLE IF NOT EXISTS archivos_storage (
    id TEXT PRIMARY KEY,
    proyecto TEXT NOT NULL DEFAULT 'recadito',
    empresa_id TEXT NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
    subido_por_id TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
    modulo TEXT NOT NULL,
    entidad_id TEXT NOT NULL,
    proveedor TEXT NOT NULL DEFAULT 'local' CHECK (proveedor IN ('local', 'supabase', 's3')),
    bucket TEXT NOT NULL DEFAULT 'uploads',
    ruta_objeto TEXT NOT NULL,
    url_publica TEXT NOT NULL,
    mime_type TEXT NOT NULL DEFAULT 'application/octet-stream',
    tamano_bytes INTEGER NOT NULL DEFAULT 0 CHECK (tamano_bytes >= 0),
    creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS respaldos_sistema (
    id TEXT PRIMARY KEY,
    proyecto TEXT NOT NULL DEFAULT 'recadito',
    empresa_id TEXT REFERENCES empresas(id) ON DELETE SET NULL,
    tipo TEXT NOT NULL CHECK (tipo IN ('PG_DUMP_FULL', 'HOT_BACKUP_DB', 'STORAGE_ZIP', 'JSON_SNAPSHOT', 'OUTBOX_SYNC')),
    archivo TEXT NOT NULL,
    proveedor_destino TEXT NOT NULL DEFAULT 'local',
    tamano_bytes INTEGER NOT NULL DEFAULT 0,
    checksum_sha256 TEXT,
    creado_por_id TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
    creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- ÍNDICES COMPUESTOS MULTI-TENANT
CREATE INDEX IF NOT EXISTS idx_empresas_proyecto_activo ON empresas(proyecto, activo);
CREATE INDEX IF NOT EXISTS idx_usuarios_empresa_rol ON usuarios(proyecto, empresa_id, rol, activo);
CREATE INDEX IF NOT EXISTS idx_soporte_log_user_empresa ON soporte_accesos_log(soporte_user_id, empresa_id, creado_en);
CREATE INDEX IF NOT EXISTS idx_audit_empresa_fecha ON audit_logs(proyecto, empresa_id, creado_en);
CREATE INDEX IF NOT EXISTS idx_audit_empresa_accion ON audit_logs(empresa_id, modulo, accion);
CREATE INDEX IF NOT EXISTS idx_archivos_empresa_entidad ON archivos_storage(proyecto, empresa_id, modulo, entidad_id);
