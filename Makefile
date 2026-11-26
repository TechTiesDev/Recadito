# ─── RECADITO — Makefile ─────────────────────────────────────────────
.PHONY: dev build start migrate seed validate lint type-check

# Servidor de desarrollo
dev:
	npm run dev

# Build de producción
build:
	npm run build

# Servidor de producción
start:
	npm run start

# Validar schema Prisma
validate:
	npx prisma validate

# Crear y aplicar migración
migrate:
	npx prisma migrate dev

# Generar cliente Prisma sin migrar
generate:
	npx prisma generate

# Abrir Prisma Studio (visualizar DB)
studio:
	npx prisma studio

# Seed de datos de prueba
seed:
	npx prisma db seed

# Lint
lint:
	npm run lint

# TypeScript check
type-check:
	npx tsc --noEmit

# Reset completo de DB (¡CUIDADO!)
db-reset:
	npx prisma migrate reset --force

# Ver logs de Vercel (requiere Vercel CLI)
logs:
	vercel logs

# Instalar dependencias
install:
	npm install

# Actualizar dependencias
update:
	npm update
