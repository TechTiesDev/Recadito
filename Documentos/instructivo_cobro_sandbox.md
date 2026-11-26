# Instructivo de Pruebas de Cobro en Sandbox (MercadoPago)

Este documento detalla el paso a paso para configurar y probar el flujo de pagos con **MercadoPago Checkout Pro** en el entorno local de desarrollo de Recadito.

---

## Paso 1: Configurar las Credenciales de Sandbox

1. Iniciá sesión en el [Panel de MercadoPago Developers](https://www.mercadopago.com.ar/developers/es) con tu cuenta principal.
2. Dirigite a **Tus integraciones**, seleccioná la aplicación del proyecto y accedé a la sección de **Credenciales de prueba**.
3. Copiá las siguientes claves:
   * **Public Key** (debe comenzar con `TEST-...`)
   * **Access Token** (debe comenzar con `TEST-...`)
4. Reemplazalas en tu archivo local [`.env.local`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/.env.local):
   ```env
   MP_ACCESS_TOKEN="TEST-TU-ACCESS-TOKEN-SANDBOX"
   NEXT_PUBLIC_MP_PUBLIC_KEY="TEST-TU-PUBLIC-KEY-SANDBOX"
   ```

---

## Paso 2: Crear Cuentas de Prueba (Test Users)

Para simular compras realistas sin usar dinero real, debés crear cuentas ficticias de compradores y vendedores dentro del mismo panel de MercadoPago:
1. En el panel lateral, hacé clic en **Cuentas de prueba**.
2. Hacé clic en **Crear cuenta de prueba** y generá:
   * **Cuenta Compradora**: Utilizá este email y contraseña para simular el inicio de sesión del cliente al momento de pagar.
3. El sistema te asignará saldos ficticios para operar.

---

## Paso 3: Configurar el Túnel de Webhooks (Localhost)

Dado que MercadoPago necesita notificar a tu servidor sobre el éxito del pago usando una llamada HTTP POST, y tu servidor corre en `localhost:3000` (inaccesible desde internet), debés crear un túnel público:

1. **Instalar Ngrok** (o un servicio similar como LocalTunnel).
2. **Ejecutar el túnel**:
   ```bash
   ngrok http 3000
   ```
3. Copiá la URL segura generada (ej. `https://a1b2-34-56.ngrok-free.app`).
4. Actualizá el archivo [`.env.local`](file:///d:/Mis%20Documentos/Escritorio/Programacion/Proyectos/recadito/.env.local) con esta nueva dirección:
   ```env
   NEXT_PUBLIC_APP_URL="https://a1b2-34-56.ngrok-free.app"
   ```
5. **Reiniciá tu servidor Next.js** para aplicar el cambio.

---

## Paso 4: Realizar la Simulación de Compra

1. Entrá al catálogo, agregá productos al carrito y procedé al checkout.
2. Ingresá la dirección de entrega en el mapa y confirmá el pedido.
3. Hacé clic en **"Pagar con MercadoPago"**. Serás redirigido a la pasarela Checkout Pro de prueba.
4. **Pagar con Tarjeta de Crédito de Prueba**:
   * Podés iniciar sesión con tu cuenta de prueba compradora creada en el **Paso 2**.
   * O podés seleccionar "Nueva Tarjeta" e ingresar el número de prueba oficial para aprobación directa:
     * **Número**: `5010 0000 0000 0000`
     * **Vencimiento**: Cualquier fecha futura (ej. `12/30`)
     * **Código de seguridad (CVV)**: `123`
     * **Nombre del titular**: `APROBADO`
5. Completá el pago. Al finalizar, MercadoPago te redirigirá automáticamente a la URL de éxito en Recadito.

---

## Paso 5: Verificación del Estado del Pedido

1. MercadoPago enviará una notificación POST a tu servidor mediante el túnel de Ngrok (`/api/payments/webhook`).
2. El webhook procesará el estado `approved` del pago.
3. Comprobá en tu panel de vendedor o en la base de datos que:
   * El pago del pedido cambió a estado `APPROVED`.
   * El estado del pedido cambió automáticamente a `CONFIRMED`.
