# Recadito — Plan de Implementación

App web modular de pedidos para negocios/emprendimientos. Diseño distintivo, no minimalista. Arquitectura preparada para conectar módulos a futuras apps y escalar regionalmente (Córdoba y provincias vecinas).

---

## User Review Required

> [!IMPORTANT]
> **Hosting comercial**: Vercel Hobby es solo para uso no-comercial. Si Recadito va a generar ingresos, necesitarás Vercel Pro ($20/mes) o un VPS con Coolify (desde ~$4/mes en Hetzner). ¿Cuál preferís?

> [!IMPORTANT]
> **Dominio**: ¿Tenés un dominio ya? El deploy necesita uno para los webhooks de MercadoPago y las URLs de retorno.

> [!WARNING]
> **Instagram API**: El módulo de Recompensa menciona verificar interacciones de Instagram (likes, comentarios, reposteos). La API de Instagram/Meta **no permite verificar likes de terceros ni comentarios específicos de un usuario** en posts ajenos sin permisos avanzados de Business. La alternativa viable es un sistema de "honor" donde el usuario reporta la tarea + el vendedor la verifica manualmente, o un screenshot como evidencia. ¿Te parece bien ese approach?

## Open Questions

> [!IMPORTANT]
> 1. **Multi-negocio o single-tenant?** ¿Cada instancia de Recadito es para UN solo negocio, o querés que varios negocios se registren en la misma plataforma?
> 2. **Autenticación**: ¿Login con email/password, o preferís login social (Google)? ¿O ambos?
> 3. **Tema de colores**: ¿Tenés una paleta de marca en mente, o diseño libre con estética vibrante/premium?
> 4. **Idioma de la UI**: ¿Todo en español?

---

## Stack Tecnológico

| Capa | Tecnología | Justificación |
|:---|:---|:---|
| **Framework** | Next.js 15 (App Router) | SSR, API Routes, file-based routing, ideal para modular |
| **Lenguaje** | TypeScript | Type safety, autocompletado, refactoring seguro |
| **Base de Datos** | Supabase (PostgreSQL) | Auth integrado, Realtime, Storage, free tier generoso |
| **ORM** | Prisma | Type-safe queries, migraciones, schema visual |
| **Estilos** | Vanilla CSS + CSS Modules | Control total, sin dependencias, tematizable |
| **Gráficos** | Recharts | Nativo React, SVG, composable, ideal para dashboards |
| **Mapas** | Leaflet + Leaflet Routing Machine | Open source, gratuito, mapas OSM |
| **Optimización rutas** | Openrouteservice API | Free tier: 500 req/día, optimización de rutas |
| **Geocoding** | Nominatim (OSM) | Gratuito, reverse geocoding para direcciones |
| **Pagos** | MercadoPago Checkout Pro | SDK React oficial, webhooks, sandbox para testing |
| **Notificaciones** | WhatsApp vía Evolution API | Self-hosted, open source, notificaciones de pedidos |
| **PDF** | @react-pdf/renderer | Generación de comprobantes/facturas en PDF |
| **Tareas async** | Vercel Cron Jobs / node-cron | Reset semanal de recompensas, alertas programadas |
| **Deploy** | Vercel / VPS + Docker Compose | SSR nativo para Next.js, escalable |
| **Fuentes** | Google Fonts (Outfit + Inter) | Premium, moderna, gratuita |
| **Iconos** | Lucide React | Modernos, ligeros, MIT |
| **Animaciones** | Framer Motion | Animaciones premium y micro-interacciones |
| **State** | Zustand | State management ligero, sin boilerplate |

---

## APIs y Servicios Necesarios — Costos

### 1. Supabase (Backend + Auth + Storage)
| Detalle | Valor |
|:---|:---|
| **Cómo obtener** | Crear cuenta en [supabase.com](https://supabase.com) → New Project |
| **Free Tier** | 500 MB DB, 1 GB storage, 50K MAU, 5 GB bandwidth |
| **Costo escala** | Pro: $25/mes (8 GB DB, 100 GB storage) |
| **API Key necesaria** | SUPABASE_URL + SUPABASE_ANON_KEY + SUPABASE_SERVICE_ROLE_KEY |

### 2. MercadoPago (Pagos)
| Detalle | Valor |
|:---|:---|
| **Cómo obtener** | [mercadopago.com.ar/developers](https://www.mercadopago.com.ar/developers) → Crear app → Obtener credenciales |
| **Costo** | Sin costo fijo. Comisión por transacción: **4.99–6.60% + IVA** (varía por provincia y plazo) |
| **Sandbox** | Credenciales de test gratuitas para desarrollo |
| **API Keys necesarias** | MP_PUBLIC_KEY + MP_ACCESS_TOKEN |
| **SDKs** | mercadopago (server) + @mercadopago/sdk-react (client) |

### 3. Openrouteservice (Rutas optimizadas)
| Detalle | Valor |
|:---|:---|
| **Cómo obtener** | [openrouteservice.org/dev](https://openrouteservice.org/dev/#/signup) → Registrarse → API Key |
| **Free Tier** | 500 req/día, 40 req/min, máx 50 paradas, 3 vehículos |
| **Costo escala** | Self-hosted (gratis, sin límites) o Collaborative Plan para ONGs |
| **API Key necesaria** | ORS_API_KEY |

### 4. Nominatim / OpenStreetMap (Geocoding)
| Detalle | Valor |
|:---|:---|
| **Cómo obtener** | Sin API key. Uso directo con User-Agent identificatorio |
| **Free Tier** | 1 req/segundo, sin bulk, cachear resultados |
| **Costo** | **$0** — Totalmente gratuito |
| **Alternativa robusta** | Geoapify (free tier: 3K req/día) si necesitamos más volumen |

### 5. Leaflet + OpenStreetMap (Mapas)
| Detalle | Valor |
|:---|:---|
| **Cómo obtener** | npm install leaflet react-leaflet — Sin API key |
| **Costo** | **$0** — Open source, tiles OSM gratuitos |

### 6. Evolution API (Notificaciones WhatsApp)
| Detalle | Valor |
|:---|:---|
| **Cómo obtener** | Self-hosted via Docker — [github.com/EvolutionAPI](https://github.com/EvolutionAPI/evolution-api) |
| **Costo** | **$0** — Open source |
| **Cómo funciona** | Escaneo QR desde dashboard web → API REST para enviar mensajes |
| **Uso** | Confirmación de pedidos, alertas de stock, notificaciones al cliente |
| **Limitación** | Usar con moderación (no spam), riesgo de ban en uso excesivo |
| **Alternativa** | API oficial Meta via BSP cuando el negocio lo justifique |

### Resumen de Costos

| Servicio | Costo Inicial | Costo en Producción |
|:---|:---|:---|
| Supabase | $0 | $0 (free tier) → $25/mes si escala |
| MercadoPago | $0 | ~5-7% por transacción |
| Openrouteservice | $0 | $0 (free tier cubre uso normal) |
| Nominatim/OSM | $0 | $0 |
| Leaflet | $0 | $0 |
| Evolution API (WhatsApp) | $0 | $0 |
| Vercel (Hobby) | $0 | $0 (no-comercial) / $20/mes (Pro) |
| **TOTAL ARRANQUE** | **$0** | **$0 + comisión MP por venta** |

---

## Skills / Librerías Gratuitas Necesarias

### Frontend / Full-stack (Next.js + TypeScript)

| Librería | Propósito | Licencia |
|:---|:---|:---|
| next | Framework principal | MIT |
| react / react-dom | UI | MIT |
| typescript | Tipado estático | Apache 2.0 |
| prisma + @prisma/client | ORM + migraciones | Apache 2.0 |
| @supabase/supabase-js | Cliente Supabase | MIT |
| @supabase/auth-helpers-nextjs | Auth SSR | MIT |
| leaflet + react-leaflet | Mapas interactivos | BSD-2 |
| leaflet-routing-machine | Rutas en mapa | ISC |
| recharts | Gráficos dashboard | MIT |
| mercadopago | SDK servidor MP | MIT |
| @mercadopago/sdk-react | SDK cliente MP | MIT |
| papaparse | Parseo CSV (carga productos) | MIT |
| zustand | State management ligero | MIT |
| zod | Validación schemas | MIT |
| date-fns | Manejo de fechas | MIT |
| react-hot-toast | Notificaciones toast | MIT |
| framer-motion | Animaciones premium | MIT |
| lucide-react | Iconos modernos | ISC |
| @react-pdf/renderer | Generación de PDFs (comprobantes, recibos) | MIT |
| node-fetch / axios | Cliente HTTP para Evolution API | MIT |

> [!TIP]
> Mantener las librerías al mínimo necesario. Priorizar las que ya forman parte del stack (ej: no agregar una librería de animaciones si Framer Motion ya está incluida).

### Capacidades / Roles a aplicar
- **Diseño Web**: Priorizar la estética, usabilidad y look & feel premium, enfocándose en micro-animaciones (Framer Motion) y CSS personalizado.
- **Producción de Backend**: Creación eficiente de rutas API, webhooks (MercadoPago/WhatsApp), esquemas robustos en Prisma y manejo óptimo del Auth/Storage de Supabase.

---

## Arquitectura Modular

```mermaid
graph TB
    subgraph "Core (Siempre activo)"
        AUTH[Auth Module]
        DB[Database Layer - Prisma]
        API[API Routes]
        UI[Design System]
    end

    subgraph "Módulo Base — Pedidos"
        CAT[Catálogo]
        CART[Carrito]
        ORD[Gestión Pedidos]
        LOC[Ubicación/Envío]
        ROUTE[Ruta Optimizada]
        NOTIF[Notificaciones WhatsApp]
    end

    subgraph "Módulo Stock"
        INV[Inventario]
        ALERT[Alertas Stock Mínimo]
        MOV[Movimientos Stock]
    end

    subgraph "Módulo Análisis"
        DASH[Dashboard KPIs]
        CHARTS[Gráficos Recharts]
        METRICS[Métricas por período]
        RENT[Rentabilidad neta]
    end

    subgraph "Módulo Recompensa"
        LEADER[Leaderboard]
        TASKS[Tareas Diarias]
        PRIZES[Premios]
        VERIFY[Verificación manual]
    end

    subgraph "Módulo Cobro"
        PAY[MercadoPago]
        PAYVERIFY[Verificación Pago]
        WEBHOOK[Webhooks]
        PDF_COMP[Comprobante PDF]
    end

    AUTH --> DB
    DB --> API
    API --> UI

    CAT --> DB
    CART --> DB
    ORD --> DB
    LOC --> API
    ROUTE --> API
    NOTIF --> ORD

    INV --> DB
    ALERT --> ORD
    MOV --> INV

    DASH --> DB
    CHARTS --> DASH
    METRICS --> ORD
    RENT --> METRICS

    LEADER --> DB
    TASKS --> AUTH
    PRIZES --> LEADER
    VERIFY --> TASKS

    PAY --> ORD
    PAYVERIFY --> PAY
    WEBHOOK --> PAYVERIFY
    PDF_COMP --> PAY
```

### Principio modular
Cada módulo es un directorio autocontenido dentro de src/modules/:
```
src/modules/
├── core/           # Auth, DB, Design System
├── orders/         # Módulo Base (catálogo, carrito, pedidos, rutas)
├── stock/          # Módulo Stock
├── analytics/      # Módulo Análisis
├── rewards/        # Módulo Recompensa
└── payments/       # Módulo Cobro
```

Cada módulo expone:
- components/ — Componentes React
- api/ — API Route handlers
- hooks/ — Custom hooks
- lib/ — Lógica de negocio
- types.ts — Tipos TypeScript
- index.ts — Barrel export

Esto permite importar un módulo completo en otro proyecto con copy + configure. Activar/desactivar un módulo = comentar su importación en el layout y su API route.

---

## Diseño de Base de Datos (Schema Prisma)

```mermaid
erDiagram
    User ||--o{ Order : places
    User ||--o{ RewardScore : earns
    User {
        string id PK
        string email
        string name
        string phone
        enum role "CLIENT | SELLER | ADMIN"
        boolean active
        datetime createdAt
    }

    Product ||--o{ OrderItem : contains
    Product ||--o{ StockConfig : has
    Product {
        string id PK
        string name
        float price
        string imageUrl
        string category
        boolean active
        string sellerId FK
        datetime updatedAt
        datetime createdAt
    }

    StockConfig {
        string id PK
        string productId FK
        int currentStock
        int minStock
        boolean alertSent
        datetime lastMovement
    }

    StockMovement {
        string id PK
        string productId FK
        enum type "IN | OUT | ADJUSTMENT"
        int quantity
        string reason
        string userId FK
        datetime createdAt
    }

    Order ||--|{ OrderItem : contains
    Order ||--o| Payment : has
    Order {
        string id PK
        string clientId FK
        string sellerId FK
        enum status "PENDING | CONFIRMED | PREPARING | DELIVERING | DELIVERED | CANCELLED"
        float total
        float lat
        float lng
        string address
        string notes
        datetime createdAt
    }

    OrderItem {
        string id PK
        string orderId FK
        string productId FK
        int quantity
        float unitPrice
        float subtotal
    }

    Payment {
        string id PK
        string orderId FK
        string mpPaymentId
        enum status "PENDING | APPROVED | REJECTED | REFUNDED"
        float amount
        string mpStatus
        string receiptUrl
        datetime createdAt
    }

    NotificationLog {
        string id PK
        string clientId FK
        enum channel "WHATSAPP | EMAIL"
        enum type "ORDER_CONFIRMED | ORDER_READY | REWARD_WON | STOCK_ALERT"
        string destination
        string message
        enum status "SENT | ERROR | PENDING"
        datetime createdAt
    }

    RewardScore ||--o{ TaskCompletion : tracks
    RewardScore {
        string id PK
        string userId FK
        int weeklyPoints
        int weekNumber
        int year
    }

    TaskCompletion {
        string id PK
        string rewardScoreId FK
        string taskType
        int pointsEarned
        string evidenceUrl
        enum verificationStatus "PENDING | APPROVED | REJECTED"
        datetime completedAt
    }

    RewardConfig {
        string id PK
        string sellerId FK
        int topWinners
        json taskList
        json prizeProducts
        boolean active
    }
```

---

## Diseño Visual — Identidad Recadito

**Concepto**: Vibrante, cálido, con personalidad. Inspirado en apps de delivery premium pero con identidad propia latinoamericana. **Mobile-first** con touch targets amplios (mínimo 48px de alto).

### Paleta de colores (propuesta)
| Uso | Color | Hex |
|:---|:---|:---|
| Primary | Naranja cálido | #FF6B35 |
| Primary Dark | Naranja profundo | #E55A2B |
| Secondary | Turquesa | #2EC4B6 |
| Accent | Amarillo sol | #FFBE0B |
| Background | Crema suave | #FFF8F0 |
| Surface | Blanco | #FFFFFF |
| Text Primary | Gris carbón | #2D3436 |
| Text Secondary | Gris medio | #636E72 |
| Success | Verde menta | #00B894 |
| Error | Rojo coral | #FF6B6B |
| Dark BG | Azul noche | #1A1A2E |

### Elementos de diseño distintivos
- **Botones mínimo 48px de alto** (touch target para mobile, más grande en acciones primarias)
- **Tipografía mínimo 16px** body, **20px** labels, **28px+** headings
- **Modo oscuro** disponible (fondo azul noche + acentos neón suaves)
- **Esquinas redondeadas generosas** (16-24px border-radius)
- **Sombras con color** (box-shadow con tinte naranja/turquesa sutil)
- **Glassmorphism** en cards destacadas (backdrop-filter blur)
- **Gradientes vivos** en headers y CTAs
- **Micro-animaciones** en hover, transiciones de página, loading states (Framer Motion)
- **Ilustraciones/iconos animados** para estados vacíos
- **Tipografía Outfit** para headings (bold, redondeada) + **Inter** para body text
- **Pattern de ondas** sutil en backgrounds
- **Badge system** con colores vibrantes para estados de pedido:
  - Pendiente — amarillo
  - Confirmado — azul
  - Preparando — naranja
  - En camino — verde
  - Entregado — verde brillante
  - Cancelado — rojo
- **Alto contraste** en todos los estados para legibilidad en exteriores
- **Touch-friendly**: sin hover-only interactions, todo funciona con tap

---

## Proposed Changes — Plan de Ejecución por Fases

### Fase 0 — Setup del Proyecto
#### [NEW] Proyecto Next.js + Configuración base

- Inicializar Next.js 15 con TypeScript en Proyectos/Recadito/
- Configurar Prisma + Supabase
- Crear Design System (CSS custom properties, tipografía, componentes base: Button, Card, Input, Modal, Badge, Toast, Table, Sidebar)
- Layout principal con sidebar vendedor / nav cliente
- Estructura de carpetas modular
- Configurar PWA básica (manifest.json, service worker) para instalación mobile sin store
- Pantalla de login/landing con branding

**Entregable**: App que carga, login funcional, layout responsive, design system visible.

---

### Fase 1 — Módulo Base: Pedidos

#### [NEW] src/modules/orders/

**Vista Cliente:**
- Catálogo con grid de productos (cards con imagen, precio, botón agregar)
- Barra de búsqueda + filtros por categoría
- Carrito lateral (slide-in) con cantidades editables, total en tiempo real
- Selector de ubicación con mapa Leaflet + pin draggable + geocoding inverso
- Confirmación de pedido con resumen

**Vista Vendedor:**
- CRUD de productos (nombre, precio, imagen, categoría)
- Importación masiva por CSV (papaparse)
- Lista de pedidos con estados (badges de color)
- Mapa con pedidos pendientes + botón "Generar ruta óptima"
- Visualización de ruta optimizada en mapa (Openrouteservice → Leaflet Routing Machine)

**Notificaciones WhatsApp (Evolution API):**
- "Pedido confirmado" → al cliente al confirmar el pedido
- "Tu pedido está en camino" → al cambiar estado a DELIVERING
- Log de todas las notificaciones enviadas (NotificationLog)
- Botón "Reenviar notificación" en panel vendedor

---

### Fase 2 — Módulo Stock

#### [NEW] src/modules/stock/

- Campo de stock por producto (editable en la vista de producto)
- Configuración de stock mínimo por producto
- Alerta visual cuando stock <= mínimo (badge rojo en producto)
- Auto-descuento de stock al confirmar pedido
- Vista de inventario con filtro "stock bajo"
- Notificación toast al vendedor cuando un producto llega al mínimo
- **Historial de movimientos de stock** (entradas, salidas, ajustes) — tabla con razón y usuario
- **Carga masiva de stock** desde CSV o manual por lote

---

### Fase 3 — Módulo Análisis

#### [NEW] src/modules/analytics/

- **Dashboard con cards de KPIs:**
  - Ingresos totales (mes actual)
  - Comparación vs mes anterior (% delta con flecha arriba/abajo)
  - Total de pedidos del mes
  - Ticket promedio
- **Gráficos Recharts:**
  - Barras: ventas mensuales (últimos 12 meses)
  - Línea: volumen de compra por día/semana
  - Dona: productos más vendidos (top 5)
  - Área: pedidos por día del mes
  - Barras horizontales: productos con menor venta
- **Rentabilidad neta**: ingresos - (costo productos + gastos fijos)
  - Configuración de gastos fijos mensuales (alquiler, servicios, etc.)
  - Selector interactivo de rango de fechas para cálculo dinámico
- Filtro de rango de fechas y exportación CSV

---

### Fase 4 — Módulo Recompensa

#### [NEW] src/modules/rewards/

- **Tablero/Leaderboard**: ranking de clientes por puntaje semanal
- **Configuración vendedor**:
  - Lista de tareas posibles (interacciones IG + compras)
  - Puntos por tipo de tarea
  - Cantidad de ganadores del top
  - Productos/premios asignados a ganadores
- **Vista cliente**:
  - Tarea diaria asignada aleatoriamente
  - Botón "Completé la tarea" + campo para evidencia (screenshot/link)
  - Progreso semanal (barra de puntos)
  - Posición en ranking
- **Sistema de verificación**: el vendedor aprueba/rechaza tareas reportadas
- **Reset semanal automático** (Vercel Cron Jobs o node-cron)

---

### Fase 5 — Módulo Cobro (MercadoPago)

#### [NEW] src/modules/payments/

- Integración MercadoPago Checkout Pro
- API Route para crear preferencia de pago con items del carrito
- Componente WalletButton en el checkout
- Webhook endpoint para recibir notificaciones IPN
- Actualización automática del estado del pedido al recibir pago
- Vista de pagos para el vendedor (estado, monto, fecha)
- **Generación de comprobante PDF** al confirmar el pago (@react-pdf/renderer)
- Manejo de sandbox/producción con env vars

---

## Estructura de Archivos Final

```
Recadito/
├── prisma/
│   └── schema.prisma
├── public/
│   ├── fonts/
│   ├── manifest.json          # PWA
│   └── sw.js                  # Service Worker básico
├── src/
│   ├── app/
│   │   ├── (client)/           # Rutas del cliente
│   │   │   ├── catalog/
│   │   │   ├── cart/
│   │   │   ├── orders/
│   │   │   └── rewards/
│   │   ├── (seller)/           # Rutas del vendedor
│   │   │   ├── dashboard/
│   │   │   ├── products/
│   │   │   ├── orders/
│   │   │   ├── stock/
│   │   │   ├── analytics/
│   │   │   ├── rewards-config/
│   │   │   └── payments/
│   │   ├── api/
│   │   │   ├── auth/
│   │   │   ├── products/
│   │   │   ├── orders/
│   │   │   ├── payments/
│   │   │   ├── routes/
│   │   │   ├── notifications/  # Evolution API client
│   │   │   └── webhooks/
│   │   ├── layout.tsx
│   │   └── page.tsx            # Landing / Login
│   ├── modules/
│   │   ├── core/
│   │   │   ├── components/     # Button, Card, Input, Modal, Badge, Toast, Table, Sidebar
│   │   │   ├── hooks/          # useAuth, useApi, useToast
│   │   │   ├── lib/
│   │   │   └── styles/         # Design system CSS
│   │   │       ├── variables.css   # Custom properties (colores, tipografía, espaciado)
│   │   │       ├── reset.css
│   │   │       ├── components.css
│   │   │       └── utilities.css
│   │   ├── orders/
│   │   │   ├── components/
│   │   │   ├── api/
│   │   │   ├── hooks/
│   │   │   ├── lib/
│   │   │   └── types.ts
│   │   ├── stock/
│   │   ├── analytics/
│   │   ├── rewards/
│   │   └── payments/
│   └── styles/
│       └── globals.css
├── .env.local
├── next.config.ts
├── package.json
├── tsconfig.json
└── Makefile                    # Shortcuts: make dev, make migrate, make seed
```

---

## Verification Plan

### Automated Tests (por fase)

```bash
# Fase 0
npx prisma validate              # Schema válido
npx prisma migrate dev           # Migraciones exitosas
npm run build                    # Build sin errores TypeScript
npm run dev                      # Servidor local funcional

# Fase 1+
npm run build                    # Frontend compila sin errores TypeScript
curl http://localhost:3000/api/health   # Backend responde
```

### Manual Verification (por fase)
1. **Fase 0**: App carga, design system visible, layout responsive, PWA instalable en celular
2. **Fase 1**: Crear producto → aparece en catálogo → agregar al carrito → enviar pedido con ubicación → vendedor ve pedido → genera ruta → cliente recibe WhatsApp
3. **Fase 2**: Asignar stock → hacer pedido → stock se descuenta → alerta al llegar al mínimo → historial de movimientos visible
4. **Fase 3**: Dashboard muestra datos reales de pedidos → gráficos renderizan correctamente → rentabilidad calculada
5. **Fase 4**: Tarea asignada → cliente reporta → vendedor verifica → puntos se acumulan → leaderboard actualiza → reset semanal funciona
6. **Fase 5**: Checkout → redirect a MercadoPago sandbox → pago simulado → webhook actualiza estado → comprobante PDF generado

### Testing MercadoPago
- Usar credenciales de sandbox
- Tarjetas de prueba de MP (Visa: 4509 9535 6623 3704, CVV: 123)
- Verificar webhook con ngrok o Vercel preview URLs

### Testing WhatsApp (Evolution API)
- Instalar Evolution API local via Docker
- Conectar número de prueba escaneando QR
- Verificar envío de mensajes de texto y links al confirmar pedido

---

## Estimación de Tiempos (Referencia)

| Fase | Alcance | Estimación |
|:---|:---|:---|
| Fase 0 | Setup + Design System + Auth + PWA | 1-2 semanas |
| Fase 1 (MVP) | Pedidos + WhatsApp básico | 2-3 semanas |
| Fase 2 | Stock + Historial movimientos | 1-2 semanas |
| Fase 3 | Analytics + Rentabilidad | 1-2 semanas |
| Fase 4 | Recompensas | 1-2 semanas |
| Fase 5 | MercadoPago + PDF | 1-2 semanas |
| **Total estimado** | | **7-13 semanas** |

> [!NOTE]
> Estas estimaciones son para un desarrollador trabajando a tiempo completo. Ajustar según disponibilidad real.

---

---

# ANEXO — Mejoras Futuras para Evaluar

> [!NOTE]
> Las siguientes mejoras no están presentes en ninguno de los dos planes actuales. Son recomendaciones orientadas al mercado argentino con visión de crecimiento regional desde Córdoba. Estudiar e incorporar en el momento adecuado.

---

## A1. Multi-tenancy Real con Aislamiento por Tenant

**Problema actual**: El plan asume single-tenant o separación básica por sellerId. Para escalar a múltiples negocios en Córdoba y otras provincias, se necesita aislamiento real.

**Propuesta técnica:**
- Agregar tabla Tenant (negocio/empresa) en el schema Prisma
- Todos los modelos llevan tenantId FK con índice compuesto
- Row-Level Security (RLS) en Supabase para aislar datos por tenant sin lógica extra en la app
- Subdominio por tenant: negocio1.recadito.ar, negocio2.recadito.ar (Next.js middleware)
- Plan de pricing: free tier (hasta X pedidos/mes) → plan pago

**Cuándo incorporar**: Antes de abrir el registro público a nuevos negocios.

---

## A2. Caché y Performance con Redis

**Problema actual**: Ningún plan menciona caché. Con múltiples negocios usando la misma instancia, las queries al catálogo y dashboard se repetirán constantemente.

**Propuesta técnica:**
- Upstash Redis (free tier: 10K comandos/día) integrado con Next.js via @upstash/redis
- Caché de catálogo por negocio con TTL de 5 minutos (invalidar al editar producto)
- Caché de métricas del dashboard con TTL de 1 hora
- Rate limiting por IP en endpoints de pago y autenticación

**Costo**: $0 en free tier de Upstash, ~$10/mes en producción con carga real.

---

## A3. Testing Automatizado con Vitest + Playwright

**Problema actual**: El plan de Recadito solo tiene verificación manual. El plan de Taller tiene pytest pero no especifica estrategia de cobertura.

**Propuesta técnica:**
```
tests/
├── unit/          # Vitest: lógica de negocio, utils, hooks
├── integration/   # Vitest: API Routes con DB de test
└── e2e/           # Playwright: flujo completo cliente→vendedor
```
- CI/CD: GitHub Actions corre tests en cada PR
- Umbral de cobertura: >70% en lógica de negocio (lib/)
- E2E mínimo: flujo de pedido completo + webhook de pago

**Cuándo incorporar**: Desde Fase 1. Agregar tests mientras se construye, no después.

---

## A4. Observabilidad y Monitoreo

**Problema actual**: Ningún plan menciona qué pasa cuando algo falla en producción.

**Propuesta técnica:**
- **Sentry** (free tier: 5K errores/mes) para captura de errores frontend y backend
- **Axiom** o **Vercel Analytics** para logs estructurados de API Routes
- Health check endpoint (/api/health) que verifica DB, Evolution API, MercadoPago
- Alertas por WhatsApp al developer cuando hay errores críticos

**Costo**: $0 en free tiers suficientes para MVP y primeros meses.

---

## A5. Internacionalización (i18n) Preparada desde el Inicio

**Problema actual**: Ningún plan menciona i18n. Para expansión regional incluso dentro de Argentina (ej: distintas terminologías, posible portugués para mercado limítrofe), conviene preparar la estructura.

**Propuesta técnica:**
- next-intl con locales: es-AR (default), es-CO, pt-BR (futuro)
- Todos los strings en archivos de mensajes JSON separados, nunca hardcodeados
- Fechas y monedas usando Intl.DateTimeFormat / Intl.NumberFormat con locale dinámico

**Cuándo incorporar**: En Fase 0, aunque solo se use es-AR inicialmente. El costo de refactorizar i18n después es muy alto.

---

## A6. Optimización de Imágenes de Productos

**Problema actual**: Ningún plan detalla cómo se manejan las imágenes (tamaño, formato, CDN). En conexiones móviles argentinas (4G variable), esto es crítico.

**Propuesta técnica:**
- Usar next/image con sizes y priority correctamente configurados
- Al subir imagen al storage de Supabase: generar automáticamente thumbnail (400px) y versión full (1200px)
- Servir imágenes en WebP via Supabase Transform o un worker de Cloudflare
- Lazy loading para imágenes del catálogo

**Herramientas**: sharp (Node.js) para resize server-side antes de upload, o Supabase Image Transform (incluido en plan Pro).

---

## A7. Modo Offline / PWA Avanzada

**Problema actual**: El plan de Taller menciona service worker básico. El plan de Recadito agrega manifest.json y sw.js pero sin estrategia de caché.

**Propuesta técnica para Recadito:**
- Service Worker con estrategia Cache-First para catálogo de productos (funciona sin internet)
- Background Sync para pedidos creados sin conexión → se sincronizan al recuperar red
- Push Notifications nativas del navegador como complemento a WhatsApp
- Workbox (de Google) simplifica la implementación de estas estrategias

**Cuándo incorporar**: Fase 1 con lo básico (catálogo offline), expandir en Fase 3+.

---

## A8. Seguridad y Compliance Argentino

**Problema actual**: Ningún plan menciona seguridad más allá de JWT/auth básica.

**Checklist de seguridad mínima:**
- [ ] Rate limiting en endpoints críticos (login, pagos, webhooks)
- [ ] Validación de webhooks de MercadoPago con firma HMAC
- [ ] CORS configurado estrictamente (no wildcard en producción)
- [ ] Sanitización de inputs (XSS) — Zod ya ayuda, pero revisar campos libres
- [ ] Variables de entorno nunca expuestas al cliente (NEXT_PUBLIC_ solo para lo realmente público)
- [ ] Auditoría de dependencias: npm audit en CI
- [ ] Ley 25.326 de Protección de Datos Personales (Argentina): política de privacidad, consentimiento explícito para WhatsApp

---

## A9. Sistema de Roles Granular

**Problema actual**: Ambos planes tienen roles simples (CLIENT | SELLER / ADMIN | RECEPCION | MECANICO). Para escalar a múltiples empleados por negocio, se necesita más granularidad.

**Propuesta técnica:**
```
Roles Recadito:
- OWNER        → Acceso total, configuración del negocio
- MANAGER      → Analytics, stock, productos (sin billing)
- OPERATOR     → Gestión de pedidos, confirmaciones
- DELIVERY     → Solo vista de ruta del día
- CLIENT       → Vista propia del cliente
```
- Implementar con un sistema de permisos basado en bitflags o tabla Permission
- Middleware de Next.js valida rol antes de renderizar la página (no solo en API)

**Cuándo incorporar**: Antes de tener más de 1 empleado por negocio.

---

## A10. Estrategia de Backup y Disaster Recovery

**Problema actual**: Ningún plan menciona backups. Supabase free tier tiene backups limitados.

**Propuesta técnica:**
- **Supabase**: activar Point-in-Time Recovery (plan Pro, $25/mes)
- **Alternativa free**: script pg_dump diario via GitHub Actions → guardar en Supabase Storage o Google Drive
- Documentar procedimiento de restore y testearlo antes de tener usuarios reales
- RTO objetivo: menos de 4 horas (tiempo de recuperación ante falla total)

**Cuándo incorporar**: Antes de tener datos de clientes reales en producción.
