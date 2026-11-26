# Compacto de Etapa 0 — Setup del Proyecto

## 1. Hitos Alcanzados

*   **Inicialización del Proyecto**:
    *   Next.js 16 (App Router) + TypeScript configurados correctamente en [recadito](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito).
    *   Instalación de todas las dependencias necesarias: Prisma ORM, Supabase SSR, Leaflet, Recharts, MercadoPago, Zustand, Zod, Framer Motion, y Lucide React.
*   **Base de Datos (Prisma v7 + Supabase)**:
    *   Diseño del esquema de base de datos relacional ([schema.prisma](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/prisma/schema.prisma)) que incluye soporte para usuarios (roles CLIENT/SELLER), productos, inventario, pedidos, transacciones de MercadoPago, y sistema de recompensas con leaderboard semanal.
    *   Migración a la arquitectura de **Prisma v7**: Configuración de [prisma.config.ts](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/prisma.config.ts) para cargar dinámicamente variables desde `.env.local` y eliminación de URLs directas en el esquema.
    *   Tablas creadas y sincronizadas con éxito mediante `npx prisma db push`.
*   **Autenticación**:
    *   Setup de Supabase Auth usando el nuevo paquete `@supabase/ssr` (cliente de navegador, servidor y middleware de sesión configurados en `src/modules/core/lib/supabase/`).
    *   Creación de la ruta de callback de redirección ([route.ts](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/app/auth/callback/route.ts)) para OAuth y magic links.
    *   Implementación en la landing page ([page.tsx](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/app/page.tsx)) de un portal de login interactivo con soporte para Email/Password, Registro y Google OAuth, con alertas toast de `react-hot-toast`.
*   **Diseño y UI Base**:
    *   Definición de tokens de diseño, colores institucionales (Naranja `#FF6B35`, Turquesa `#2EC4B6`, Amarillo `#FFBE0B`, Crema `#FFF8F0`) y utilidades premium (glassmorphic cards, badges, botones estilizados) en [globals.css](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/app/globals.css).
    *   Creación de la estructura de layouts de rutas diferenciadas para el portal del cliente ([Navbar](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/modules/core/components/Navbar.tsx)) y la consola de administración ([Sidebar](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/modules/core/components/Sidebar.tsx)).
    *   Configuración básica de i18n para soporte multilenguaje (español por defecto + inglés).

## 2. Decisiones Clave & Ajustes de Arquitectura

1.  **Migración de Supabase Auth**: Uso de `@supabase/ssr` en reemplazo del paquete deprecado `@supabase/auth-helpers-nextjs`.
2.  **Modificaciones de Prisma v7**: Traslado de la conexión de la base de datos a `prisma.config.ts`, manteniendo el soporte de carga de variables tanto de `.env` como de `.env.local` para compatibilidad local con Next.js.
3.  **Connection Pooling**: Se recomendó utilizar el pooler de Supabase en modo **Session** para evitar cuelgues de red IPv4 durante migraciones directas locales.

## 3. Estado Final
*   **Fase 0**: Completada al 100%. La base del proyecto compila sin errores y está lista para el desarrollo de módulos específicos.
