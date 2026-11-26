# Compacto de Etapa 1 — Módulo Base: Pedidos

## 1. Hitos Alcanzados

*   **Autenticación y Base de Datos**:
    *   Sincronización del usuario de Supabase Auth con la tabla `User` de Prisma mediante helpers de servidor ([auth.ts](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/modules/core/lib/auth.ts)) para persistir los perfiles sin usar triggers complejos.
*   **API Routes**:
    *   Rutas dinámicas y seguras para productos ([route.ts](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/app/api/products/route.ts)) y pedidos ([route.ts](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/app/api/orders/route.ts)), con soporte para transacciones y creación de registros de pago pendientes.
*   **Módulo del Cliente**:
    *   Catálogo interactivo con buscador y filtros por categorías ([CatalogComponent.tsx](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/modules/orders/components/CatalogComponent.tsx)).
    *   Tienda de carrito Zustand con persistencia local ([cartStore.ts](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/modules/orders/lib/cartStore.ts)) y panel deslizable ([CartDrawer.tsx](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/modules/orders/components/CartDrawer.tsx)).
    *   Selector de ubicación interactivo mediante mapa Leaflet con marcador arrastrable y geocoding inverso usando la API Nominatim ([CheckoutMap.tsx](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/modules/orders/components/CheckoutMap.tsx)).
    *   Historial detallado de pedidos para clientes con acordeones de productos y badges dinámicos ([history/page.tsx](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/app/(client)/orders/history/page.tsx)).
*   **Módulo del Vendedor**:
    *   **Panel del Vendedor (Dashboard)**: Consola centralizada en [/dashboard](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/app/(seller)/dashboard/page.tsx) con KPIs en tiempo real de ingresos, pedidos activos, alertas de stock bajo y verificaciones pendientes conectadas al endpoint `/api/dashboard/stats`.
    *   Panel de productos CRUD completo con importación masiva por archivo CSV usando PapaParse ([products/page.tsx](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/app/(seller)/products/page.tsx)).
    *   Consola de pedidos con controles para actualizar estados ([orders/page.tsx](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/app/(seller)/orders/page.tsx)).
    *   Mapa de reparto interactivo ([RouteOptimizer.tsx](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/modules/orders/components/RouteOptimizer.tsx)) que ordena las entregas locales resolviendo el problema del viajante (TSP) en el cliente y dibuja el recorrido usando Leaflet Routing Machine.

## 2. Decisiones Clave & Ajustes de Arquitectura

1.  **Conexión en Prisma 7**: Debido a la eliminación del soporte de `url` en el bloque datasource de `schema.prisma`, se configuró a nivel de runtime el driver adapter `@prisma/adapter-pg` y el módulo `pg` en [db.ts](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/modules/core/lib/db.ts).
2.  **Resolución de Colisión de Rutas**: Para evitar el conflicto de rutas en Next.js, se trasladó el historial de clientes a `/orders/history`, manteniendo `/orders` exclusivo para el vendedor.
3.  **Renderizado SSR vs Leaflet/Zustand**: Se incorporaron directivas `'use client'` y cargas dinámicas con `ssr: false` para evitar fallas del lado del servidor relativas al objeto `window` e hidratación local.

## 3. Estado Final
*   **Fase 1**: Completada al 100%. La compilación (`npm run build`) y la validación del esquema de la base de datos finalizan sin advertencias ni errores.
