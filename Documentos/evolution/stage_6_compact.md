# Compacto de Etapa 6 — Gestión de Personal y Portal del Repartidor

## 1. Hitos Alcanzados

Se ha completado la implementación de la sección de **Gestión de Personal** para el Dueño/Administrador y el nuevo **Portal del Repartidor** con trazado de ruta óptima.

### 1. Esquema de Base de Datos y Roles
- **[schema.prisma](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/prisma/schema.prisma)**: Se agregó el rol `DELIVERY` al `enum Role`. La base de datos fue actualizada y resincronizada exitosamente.

### 2. Endpoints Backend (APIs)
- **[`/api/staff`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/app/api/staff/route.ts)**: 
  - `GET`: Lista todo el personal de reparto activo.
  - `POST`: Busca a un cliente por su correo electrónico y actualiza su rol a `DELIVERY`.
  - `DELETE`: Revierte el rol de repartidor a `CLIENT`.
- **[`/api/delivery/orders`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/app/api/delivery/orders/route.ts)**:
  - `GET`: Consulta los pedidos activos (`CONFIRMED`, `PREPARING`, `DELIVERING`) con datos de cliente, teléfono, dirección y productos.
  - `PATCH`: Permite al repartidor actualizar el estado del pedido (`DELIVERING` / `DELIVERED`).
- **[`/api/auth/me`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/app/api/auth/me/route.ts)**:
  - Endpoint liviano para consultar el rol y perfil del usuario autenticado en la sesión.

### 3. Panel del Dueño / Vendedor
- **[`Sidebar.tsx`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/modules/core/components/Sidebar.tsx)**: Se integró la nueva pestaña **Personal** en el menú de navegación del vendedor.
- **[Pantalla `/staff`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/app/%28seller%29/staff/page.tsx)**:
  - Permite ingresar el correo de cualquier cliente registrado para transformarlo en Repartidor.
  - Tabla de repartidores activos con datos de contacto y opción para quitar el rol.

### 4. Portal del Repartidor (`/delivery`)
- **[Layout & Template](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/app/%28delivery%29/layout.tsx)**: Encabezado exclusivo para repartidores con distintivo de rol y transiciones suaves entre vistas.
- **[Pantalla `/delivery`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/app/%28delivery%29/delivery/page.tsx)**:
  - **Pestaña "Pedidos"**: Tarjetas de pedidos asignados con dirección, productos, total a cobrar, acceso directo a WhatsApp del cliente y botones para marcar *"En Camino 🛵"* o *"Entregado 🎉"*.
  - **Pestaña "Ruta Óptima"**: Integración completa con el mapa interactivo y el optimizador de rutas (algoritmo Nearest Neighbor + Leaflet Routing).

### 5. Redirección de Sesión por Rol y Seguridad (Bugfixes)
- **[`src/app/page.tsx`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/app/page.tsx)**: Al iniciar sesión o refrescar la pantalla inicial:
  - `DELIVERY` -> Redirige a `/delivery`
  - `ADMIN` / `SELLER` -> Redirige a `/dashboard`
  - `CLIENT` -> Redirige a `/catalog`
- **Route Guards con Server Components**: Se implementaron validaciones estrictas de sesión y rol del lado del servidor en:
  - **[`src/app/(delivery)/layout.tsx`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/app/%28delivery%29/layout.tsx)**
  - **[`src/app/(seller)/layout.tsx`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/app/%28seller%29/layout.tsx)**
  - **[`src/app/(client)/layout.tsx`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/src/app/%28client%29/layout.tsx)**
  Esto previene que usuarios no autorizados (o clientes) puedan ingresar ingresando la URL manualmente, forzando la redirección al portal que les corresponde.
- **Sincronización Supabase y Prisma**: Implementado `syncSupabaseAuthRole` en `auth.ts` para sincronizar `raw_user_meta_data` en `auth.users` cada vez que se cambia un rol en Prisma.
- **Resolución Bug Bucle de Roles**: Se regeneró el cliente de Prisma (`npx prisma generate`) y se reinició el servidor de desarrollo en frío para asegurar que Next.js cargue en memoria el nuevo valor `DELIVERY` del enum de roles, eliminando los errores 500 y 401 que causaban bucles infinitos en el frontend.
