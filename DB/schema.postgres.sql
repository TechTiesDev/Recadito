-- ============================================================================
-- CORE BLUEPRINT (RECADITO): ESQUEMA BASE MODULAR Y MULTI-TENANT (POSTGRESQL 17+)
-- Convenciones:
--   1. Tablas en snake_case plural; columnas en snake_case singular.
--   2. PKs en UUID (generadas con UUIDv7 RFC 9562 ordenable cronológicamente).
--   3. Aislamiento Multi-Tenant estricto por columna discriminadora `empresa_id`.
--   4. Timestamps en TIMESTAMPTZ (`creado_en`, `actualizado_en`).
--   5. Importes monetarios en NUMERIC(14, 2) / centavos INTEGER.
-- ============================================================================

-- 0. CONTROL DE MIGRACIONES (Transversal Intocable)
CREATE TABLE IF NOT EXISTS schema_migrations (
    version VARCHAR(100) PRIMARY KEY,
    checksum VARCHAR(64) NOT NULL,
    aplicado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1. MÓDULO TENANCY: EMPRESAS / INQUILINOS (Transversal Intocable)
CREATE TABLE IF NOT EXISTS empresas (
    id UUID PRIMARY KEY,
    nombre VARCHAR(150) NOT NULL,
    slug VARCHAR(100) UNIQUE,
    identificador_fiscal VARCHAR(30),
    telefono VARCHAR(50),
    email VARCHAR(255),
    direccion VARCHAR(255),
    config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. MÓDULO AUTH & RBAC: USUARIOS Y ACCESOS DE SOPORTE (Transversal Intocable)
CREATE TABLE IF NOT EXISTS usuarios (
    id UUID PRIMARY KEY,
    empresa_id UUID REFERENCES empresas(id) ON DELETE RESTRICT,
    nombre VARCHAR(120) NOT NULL,
    username VARCHAR(100) NOT NULL UNIQUE,
    email VARCHAR(255) UNIQUE,
    telefono VARCHAR(50),
    dni_cuit VARCHAR(30),
    direccion VARCHAR(255),
    password_hash VARCHAR(255) NOT NULL,
    rol VARCHAR(40) NOT NULL DEFAULT 'OPERADOR',
    metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS soporte_accesos_log (
    id UUID PRIMARY KEY,
    soporte_user_id UUID NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
    empresa_id UUID NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
    accion VARCHAR(20) NOT NULL CHECK (accion IN ('INGRESO', 'SALIDA')),
    ip_origen VARCHAR(64),
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. MÓDULO AUDITORÍA INMUTABLE (APPEND-ONLY) (Transversal Intocable)
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY,
    empresa_id UUID REFERENCES empresas(id) ON DELETE RESTRICT,
    usuario_id UUID NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
    rol_usuario VARCHAR(40) NOT NULL,
    terminal VARCHAR(60) NOT NULL DEFAULT 'WEB-01',
    modulo VARCHAR(60) NOT NULL DEFAULT 'CORE',
    accion VARCHAR(80) NOT NULL,
    entidad_afectada VARCHAR(80),
    entidad_id VARCHAR(100),
    detalle_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'VIOLACION_SEGURIDAD_RNF04: Los registros de auditoria son inalterables y no permiten %.', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
BEFORE UPDATE OR DELETE ON audit_logs
FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();

-- 4. MÓDULO STORAGE & BACKUPS: ARCHIVOS Y RESPALDOS (Transversal Intocable)
CREATE TABLE IF NOT EXISTS archivos_storage (
    id UUID PRIMARY KEY,
    empresa_id UUID NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
    subido_por_id UUID REFERENCES usuarios(id) ON DELETE SET NULL,
    modulo VARCHAR(60) NOT NULL,
    entidad_id VARCHAR(100) NOT NULL,
    proveedor VARCHAR(20) NOT NULL DEFAULT 'local' CHECK (proveedor IN ('local', 'supabase', 's3')),
    bucket VARCHAR(100) NOT NULL DEFAULT 'uploads',
    ruta_objeto VARCHAR(500) NOT NULL,
    url_publica VARCHAR(500) NOT NULL,
    mime_type VARCHAR(100) NOT NULL DEFAULT 'application/octet-stream',
    tamano_bytes BIGINT NOT NULL DEFAULT 0 CHECK (tamano_bytes >= 0),
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS respaldos_sistema (
    id UUID PRIMARY KEY,
    empresa_id UUID REFERENCES empresas(id) ON DELETE SET NULL,
    tipo VARCHAR(30) NOT NULL CHECK (tipo IN ('HOT_BACKUP_DB', 'STORAGE_ZIP', 'JSON_SNAPSHOT')),
    archivo VARCHAR(500) NOT NULL,
    proveedor_destino VARCHAR(40) NOT NULL DEFAULT 'local',
    tamano_bytes BIGINT NOT NULL DEFAULT 0,
    checksum_sha256 VARCHAR(64),
    creado_por_id UUID REFERENCES usuarios(id) ON DELETE SET NULL,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. DOMINIO RECADITO: PRODUCTOS E INVENTARIO, PEDIDOS Y RECOMPENSAS
CREATE TABLE IF NOT EXISTS productos (
    id UUID PRIMARY KEY,
    empresa_id UUID NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
    codigo VARCHAR(60) NOT NULL,
    nombre VARCHAR(160) NOT NULL,
    categoria VARCHAR(80),
    precio_unitario NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (precio_unitario >= 0),
    precio_centavos BIGINT NOT NULL DEFAULT 0 CHECK (precio_centavos >= 0),
    imagen_url VARCHAR(500),
    stock_actual INTEGER NOT NULL DEFAULT 0 CHECK (stock_actual >= 0),
    stock_minimo INTEGER NOT NULL DEFAULT 0 CHECK (stock_minimo >= 0),
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(empresa_id, codigo)
);

CREATE TABLE IF NOT EXISTS movimientos_stock (
    id UUID PRIMARY KEY,
    empresa_id UUID NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
    producto_id UUID NOT NULL REFERENCES productos(id) ON DELETE RESTRICT,
    usuario_id UUID REFERENCES usuarios(id) ON DELETE SET NULL,
    tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('IN', 'OUT', 'ADJUSTMENT')),
    cantidad INTEGER NOT NULL,
    motivo VARCHAR(255),
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pedidos (
    id UUID PRIMARY KEY,
    empresa_id UUID NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
    numero_pedido VARCHAR(40) NOT NULL,
    cliente_id UUID REFERENCES usuarios(id) ON DELETE SET NULL,
    cliente_nombre VARCHAR(150) NOT NULL,
    cliente_telefono VARCHAR(50) NOT NULL,
    direccion VARCHAR(255) NOT NULL,
    lat NUMERIC(10, 6),
    lng NUMERIC(10, 6),
    notas TEXT,
    estado VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (estado IN ('PENDING', 'CONFIRMED', 'PREPARING', 'DELIVERING', 'DELIVERED', 'CANCELLED')),
    estado_pago VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (estado_pago IN ('PENDING', 'APPROVED', 'REJECTED', 'REFUNDED')),
    comprobante_url VARCHAR(500),
    total NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (total >= 0),
    total_centavos BIGINT NOT NULL DEFAULT 0 CHECK (total_centavos >= 0),
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(empresa_id, numero_pedido)
);

CREATE TABLE IF NOT EXISTS pedidos_items (
    id UUID PRIMARY KEY,
    empresa_id UUID NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
    pedido_id UUID NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
    producto_id UUID NOT NULL REFERENCES productos(id) ON DELETE RESTRICT,
    producto_nombre VARCHAR(160) NOT NULL,
    cantidad INTEGER NOT NULL CHECK (cantidad > 0),
    precio_unitario_centavos BIGINT NOT NULL CHECK (precio_unitario_centavos >= 0),
    subtotal_centavos BIGINT NOT NULL CHECK (subtotal_centavos >= 0),
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS recompensas_tareas (
    id UUID PRIMARY KEY,
    empresa_id UUID NOT NULL REFERENCES empresas(id) ON DELETE RESTRICT,
    codigo VARCHAR(80) NOT NULL,
    titulo VARCHAR(200) NOT NULL,
    categoria VARCHAR(30) NOT NULL DEFAULT 'BASE' CHECK (categoria IN ('BASE', 'PURCHASE', 'QUESTION')),
    puntos INTEGER NOT NULL DEFAULT 10 CHECK (puntos >= 0),
    es_base BOOLEAN NOT NULL DEFAULT FALSE,
    uso_unico BOOLEAN NOT NULL DEFAULT FALSE,
    habilitada BOOLEAN NOT NULL DEFAULT TRUE,
    config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(empresa_id, codigo)
);

-- ÍNDICES COMPUESTOS MULTI-TENANT
CREATE INDEX IF NOT EXISTS idx_usuarios_empresa_rol ON usuarios(empresa_id, rol, activo);
CREATE INDEX IF NOT EXISTS idx_soporte_log_user_empresa ON soporte_accesos_log(soporte_user_id, empresa_id, creado_en DESC);
CREATE INDEX IF NOT EXISTS idx_audit_empresa_fecha ON audit_logs(empresa_id, creado_en DESC);
CREATE INDEX IF NOT EXISTS idx_audit_empresa_accion ON audit_logs(empresa_id, modulo, accion);
CREATE INDEX IF NOT EXISTS idx_archivos_empresa_entidad ON archivos_storage(empresa_id, modulo, entidad_id);
CREATE INDEX IF NOT EXISTS idx_productos_empresa_activo ON productos(empresa_id, activo, categoria);
CREATE INDEX IF NOT EXISTS idx_pedidos_empresa_estado ON pedidos(empresa_id, estado, creado_en DESC);
CREATE INDEX IF NOT EXISTS idx_recompensas_empresa_hab ON recompensas_tareas(empresa_id, habilitada);
