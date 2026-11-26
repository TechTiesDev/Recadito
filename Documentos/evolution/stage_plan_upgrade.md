# Compacto de Etapa — Mejoras del Plan de Implementación

**Fecha**: 2026-07-01  
**Tipo**: Transversal (mejoras de arquitectura y tooling, no módulo funcional)

---

## 1. Hitos Alcanzados

### Plan de Implementación
*   **Análisis comparativo TallerApp ↔ Recadito**: Se revisaron ambos `implementation_plan` como desarrollador Senior orientado al mercado argentino con visión de crecimiento regional (Córdoba y provincias).
*   **Actualización del [`implementation_plan_Recadito.md`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/Documentos/implementation_plan_Recadito.md)** con las mejores prácticas del plan de TallerApp:
    *   Incorporación de **Evolution API (WhatsApp)** como servicio oficial del stack con tabla de costos y limitaciones
    *   Librería **`@react-pdf/renderer`** para comprobantes PDF
    *   **`NotificationLog`** en el schema (trazabilidad de mensajes enviados)
    *   **`StockMovement`** en el schema (historial de entradas/salidas/ajustes)
    *   Design System estructurado en 4 archivos: `variables.css`, `reset.css`, `components.css`, `utilities.css`
    *   Touch targets mínimos de **48px** en botones para mobile
    *   **Badge system** completo por estado de pedido (Pendiente, Confirmado, Preparando, En camino, Entregado, Cancelado)
    *   **Makefile** con shortcuts de desarrollo
    *   **PWA** explícita (`manifest.json` + `sw.js`) desde Fase 0
    *   Estimación de tiempos por fase (7-13 semanas)
    *   Testing de WhatsApp en el Verification Plan
    *   Dashboard de analytics ampliado con rentabilidad neta y gastos fijos
*   **ANEXO** con 10 mejoras futuras no presentes en ninguno de los dos planes: multi-tenancy, Redis/caché, testing automatizado (Vitest + Playwright), observabilidad (Sentry), i18n, optimización de imágenes, PWA avanzada (Workbox), seguridad/Ley 25.326, roles granulares, backup/DR.

### Cambios Técnicos Aplicados al Proyecto

*   **Paquetes instalados**: `@react-pdf/renderer`, `axios`
*   **Schema Prisma actualizado** ([`schema.prisma`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/prisma/schema.prisma)):
    *   Nuevo modelo `StockMovement` (IN/OUT/ADJUSTMENT con razón y usuario)
    *   Nuevo modelo `NotificationLog` (canal, tipo, destino, mensaje, estado SENT/ERROR/PENDING)
    *   `User.active` (boolean) + rol `ADMIN` al enum `Role`
    *   `Product.updatedAt` (`@updatedAt`)
    *   `StockConfig.lastMovement` (timestamp)
    *   `OrderItem.subtotal` (campo calculado)
    *   `Payment.receiptUrl` (URL del comprobante PDF)
    *   `TaskCompletion.evidenceUrl` (renombrado desde `evidence`)
*   **Design System CSS estructurado** (en [`src/modules/core/styles/`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/modules/core/styles/)):
    *   [`variables.css`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/modules/core/styles/variables.css) — colores, tipografía, espaciado, z-index, badge system
    *   [`reset.css`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/modules/core/styles/reset.css) — touch targets 48px, accesibilidad, scrollbar
    *   [`components.css`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/modules/core/styles/components.css) — btn, input, card, badge, modal, table, spinner
    *   [`utilities.css`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/modules/core/styles/utilities.css) — flex, grid, spacing, gradientes, responsive
*   **Nuevas API Routes**:
    *   [`/api/notifications`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/app/api/notifications/route.ts) — Evolution API + NotificationLog en DB
    *   [`/api/payments`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/app/api/payments/route.ts) — preferencia MercadoPago
    *   [`/api/payments/webhook`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/app/api/payments/webhook/route.ts) — IPN MP → confirma orden automáticamente
    *   [`/api/health`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/app/api/health/route.ts) — verifica DB y Evolution API
*   **WhatsApp client** ([`src/modules/core/lib/whatsapp.ts`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/modules/core/lib/whatsapp.ts)) con plantillas ORDER_CONFIRMED, ORDER_READY, REWARD_WON, STOCK_ALERT y normalización de teléfonos argentinos (+549)
*   **PWA**: [`public/manifest.json`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/public/manifest.json) + [`public/sw.js`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/public/sw.js) (Cache-First para assets, Network-First para páginas)
*   **[`Makefile`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/Makefile)** con shortcuts: `dev`, `migrate`, `generate`, `studio`, `seed`, `validate`, `type-check`
*   **Types e index barrel** en todos los módulos: `orders`, `stock`, `analytics`, `rewards`, `payments`
*   **Variables de entorno**: agregado `EVOLUTION_API_URL`, `EVOLUTION_API_KEY`, `EVOLUTION_INSTANCE` a `.env.local`

### Correcciones de Bugs & Mejoras de UX (Auth / Layout)
*   **Logout funcional**: Se implementó el llamado a `supabase.auth.signOut()` en [`Sidebar.tsx`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/modules/core/components/Sidebar.tsx) redirigiendo a la raíz `/` para limpiar las cookies de sesión del navegador.
*   **Sección de Admin & Listado de Usuarios**: Nuevo endpoint en [`/api/auth/users-list`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/app/api/auth/users-list/route.ts) para consultar las cuentas registradas y sembrar automáticamente el usuario `admin@recadito.com` con password `Admin123` y rol `ADMIN` en Supabase Auth y Prisma.
*   **Sidebar Desplegable y Responsivo**: Menú colapsable integrado en el componente [`Sidebar.tsx`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/modules/core/components/Sidebar.tsx). Oculto off-screen en pantallas móviles con un botón hamburguesa flotante fijo y backdrop táctil interactivo.
*   **Limpieza de Dashboard**: Simplificación de [`/dashboard`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/app/%28seller%29/dashboard/page.tsx) eliminando las tarjetas de navegación redundantes y dejando solo los contadores estadísticos de base de datos.
*   **Mejora de Layout Responsivo**: Ajustes de espaciados y paddings en [`layout.tsx`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/app/%28seller%29/layout.tsx) para móviles para prevenir solapamientos con la barra flotante.
*   **Buscador Asistido de Dirección**: Añadido botón "Buscar" junto al input de dirección en [`CheckoutForm.tsx`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/modules/orders/components/CheckoutForm.tsx) que geocodifica con la API de Nominatim y mueve el pin en el mapa automáticamente.
*   **Dirección del Vendedor configurable**: Campos de dirección y coordenadas mapeados en `User` y editables desde la nueva sección [`/settings`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/app/%28seller%29/settings/page.tsx). El mapa se actualiza automáticamente al presionar **Enter** sobre el campo de texto o al hacer clic en el botón **Guardar** (geocodificación transparente previa a la persistencia). Estos valores configuran dinámicamente el punto de origen del [`RouteOptimizer.tsx`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/modules/orders/components/RouteOptimizer.tsx).
*   **Seguridad de Cancelaciones**: Remoción del botón de cancelación de pedidos para el vendedor en [`orders/page.tsx`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/app/%28seller%29/orders/page.tsx), aplicando la regla de negocio que restringe esta acción.
*   **Cerrado de Sesión y Navegación Móvil del Cliente**: Integrada la opción de cerrar sesión en el [`Navbar.tsx`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/modules/core/components/Navbar.tsx) para clientes, con menú móvil responsive desplegable para celulares.
*   **Togle de Contraseña**: Incorporación de un checkbox de visibilidad ("Mostrar") en el login de la página de inicio [`page.tsx`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/app/page.tsx).

---

## 2. Decisiones Clave & Ajustes de Arquitectura

1.  **Prisma 7 sin URLs en schema**: La versión 7 requiere que `url` y `directUrl` vivan en `prisma.config.ts`, no en el bloque `datasource` del schema. El `generate` y `validate` funcionan offline; `migrate dev` requiere conexión directa a Supabase.
2.  **globals.css como entry point**: En lugar de duplicar todo el CSS en un solo archivo, `globals.css` ahora actúa como punto de entrada que importa los 4 archivos del design system modular. Esto permite que cada archivo sea mantenible y reemplazable independientemente.
3.  **WhatsApp con graceful degradation**: El cliente de Evolution API retorna `{success: false}` si las variables de entorno no están configuradas, sin lanzar excepciones. Permite desarrollar sin Evolution API instalado.
4.  **Webhook MP con upsert**: El handler de IPN usa `upsert` en `Payment` para ser idempotente — MercadoPago puede enviar el mismo webhook más de una vez.

---

## 3. Pendiente para Próxima Sesión

*   [ ] Configurar y testear la integración del sandbox de MercadoPago y Evolution API.

---

## 4. Estado Final

*   **Build**: ✅ `npm run build` — 23 páginas compiladas sin errores TypeScript ni de Turbopack.
*   **TypeScript**: ✅ `npx tsc --noEmit` — sin errores.
*   **Schema**: ✅ `npx prisma validate` — schema válido.
*   **Base de datos**: ✅ `npx prisma db push` — base de datos Supabase sincronizada con éxito.
*   **Servidor local**: ✅ `npm run dev` — corriendo saludablemente en http://localhost:3000.

