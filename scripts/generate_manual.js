const fs = require('fs');
const { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, ImageRun, TableOfContents } = require('docx');

async function createManual() {
    const artifactPath = "C:/Users/Agustin/.gemini/antigravity-ide/brain/7b2b2264-04c0-41e3-b634-ea2bb9fe821c";
    
    // Paths to screenshots
    const images = {
        // V2 Cliente & Registro
        homeTop: `${artifactPath}/v2_1_home_top_1786736300284.png`,
        registroForm: `${artifactPath}/v2_2_registro_top_1786736358247.png`,
        registroFilled: `${artifactPath}/v2_3_registro_filled_1786736395602.png`,
        registroSuccess: `${artifactPath}/v2_4_registro_success_1786736448252.png`,
        clienteCatalogo: `${artifactPath}/v2_5_product_added_1786736491367.png`,
        clienteCart: `${artifactPath}/v2_6_cart_opened_1786736537267.png`,
        clientePedidos: `${artifactPath}/v2_9_checkout_complete_1786736929787.png`,
        
        // V2 Admin
        adminDashboardTop: `${artifactPath}/v2_admin_dashboard_top_1786737197540.png`,
        adminDashboardBottom: `${artifactPath}/v2_admin_dashboard_bottom_1786737212568.png`,
        adminSidebar: `${artifactPath}/v2_admin_sidebar_1786737245405.png`,
        adminPersonalTop: `${artifactPath}/v2_admin_personal_top_1786737282562.png`,
        adminPersonalBottom: `${artifactPath}/v2_admin_personal_bottom_1786737307506.png`,
        adminAnalisisTop: `${artifactPath}/v2_admin_analisis_top_1786737373857.png`,
        adminAnalisisBottom: `${artifactPath}/v2_admin_analisis_bottom_1786737405187.png`,
        adminRecompensaTop: `${artifactPath}/v2_admin_recompensa_top_1786737485385.png`,
        adminRecompensaBottom: `${artifactPath}/v2_admin_recompensa_bottom_1786737551641.png`,
        adminCobrosTop: `${artifactPath}/v2_admin_cobros_top_1786737650207.png`,
        adminCobrosBottom: `${artifactPath}/v2_admin_cobros_bottom_1786737692379.png`,
        adminProductosTop: `${artifactPath}/v2_admin_productos_top_1786737788239.png`,
        adminProductosBottom: `${artifactPath}/v2_admin_productos_bottom_1786737827676.png`,
        
        // V1 Fallbacks where needed
        adminPedidos: `${artifactPath}/8_admin_pedidos_1786731997800.png`
    };

    const createImageParagraph = (imagePath) => {
        try {
            return new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 200, after: 200 },
                children: [
                    new ImageRun({
                        data: fs.readFileSync(imagePath),
                        transformation: {
                            width: 280,
                            height: 606, // aspect ratio for 390x844
                        },
                    }),
                ],
            });
        } catch (e) {
            console.error(`Error loading image ${imagePath}:`, e);
            return new Paragraph({ text: `[Error cargando imagen: ${imagePath}]` });
        }
    };

    const doc = new Document({
        features: {
            updateFields: true,
        },
        styles: {
            default: {
                document: {
                    run: {
                        font: "Inter",
                        size: 22,
                        color: "333333"
                    },
                },
                heading1: {
                    run: { font: "Inter", size: 32, bold: true, color: "000000" },
                    paragraph: { spacing: { before: 300, after: 150 } }
                },
                heading2: {
                    run: { font: "Inter", size: 28, bold: true, color: "1a1a1a" },
                    paragraph: { spacing: { before: 200, after: 100 } }
                },
                heading3: {
                    run: { font: "Inter", size: 24, bold: true, color: "333333" },
                    paragraph: { spacing: { before: 150, after: 80 } }
                }
            }
        },
        sections: [{
            properties: {},
            children: [
                new Paragraph({
                    text: "Manual de Usuario - Recadito (V2)",
                    heading: HeadingLevel.TITLE,
                    alignment: AlignmentType.CENTER,
                }),
                new Paragraph({
                    text: "Guía completa y detallada de uso para la plataforma Recadito. Optimizada con tipografía profesional y capturas extensas de vista móvil.",
                    alignment: AlignmentType.CENTER,
                    spacing: { after: 400 },
                }),
                
                new Paragraph({
                    text: "Índice",
                    heading: HeadingLevel.HEADING_1,
                }),
                new TableOfContents("Tabla de Contenidos", {
                    hyperlink: true,
                    headingStyleRange: "1-3",
                }),
                new Paragraph({ text: "", pageBreakBefore: true }),

                // --- 1. Registro de Nuevo Usuario ---
                new Paragraph({ text: "1. Registro de Nuevo Usuario", heading: HeadingLevel.HEADING_1 }),
                new Paragraph({ text: "El proceso de registro está diseñado para ser rápido y amigable. Al crear una cuenta, los clientes pueden acceder a sus compras recientes, administrar su carrito y realizar el seguimiento de pedidos en tiempo real. Esta sección explica paso a paso cómo darse de alta en el sistema." }),
                
                new Paragraph({ text: "Paso 1.1: Inicio y Bienvenida", heading: HeadingLevel.HEADING_2 }),
                new Paragraph({ text: "Diríjase a la página principal de Recadito. Aquí encontrará promociones, los productos destacados y el acceso rápido a su cuenta. En la parte superior o en el menú principal, seleccione 'Registrarse' para comenzar." }),
                createImageParagraph(images.homeTop),

                new Paragraph({ text: "Paso 1.2: Llenado del Formulario", heading: HeadingLevel.HEADING_2 }),
                new Paragraph({ text: "Se le solicitará información básica. Es fundamental colocar un correo electrónico válido y una contraseña segura, ya que estos serán sus credenciales para futuras compras." }),
                createImageParagraph(images.registroForm),
                createImageParagraph(images.registroFilled),

                new Paragraph({ text: "Paso 1.3: Confirmación de Registro", heading: HeadingLevel.HEADING_2 }),
                new Paragraph({ text: "Una vez que haga clic en enviar, el sistema creará su perfil en la base de datos de manera segura y lo redirigirá de forma automática a la pantalla de éxito o a su panel principal, indicando que ya está listo para comprar." }),
                createImageParagraph(images.registroSuccess),
                
                new Paragraph({ text: "", pageBreakBefore: true }),

                // --- 2. Rol Cliente ---
                new Paragraph({ text: "2. Herramientas del Rol Cliente", heading: HeadingLevel.HEADING_1 }),
                new Paragraph({ text: "El rol Cliente está pensado para brindar la mejor experiencia de e-commerce. Los usuarios pueden navegar fluidamente, buscar sus productos preferidos y gestionar su carrito de forma intuitiva." }),
                
                new Paragraph({ text: "2.1 Exploración del Catálogo y Carrito", heading: HeadingLevel.HEADING_2 }),
                new Paragraph({ text: "Dentro del Catálogo, usted puede ver las diferentes categorías de artículos. Al hacer clic en 'Agregar', los productos se suman a su carrito de compras flotante. Puede revisar el resumen de su pedido, editar las cantidades o eliminar productos antes de proceder al pago (Checkout)." }),
                createImageParagraph(images.clienteCatalogo),
                createImageParagraph(images.clienteCart),

                new Paragraph({ text: "2.2 Gestión y Seguimiento de Pedidos", heading: HeadingLevel.HEADING_2 }),
                new Paragraph({ text: "Desde la pestaña 'Mis Pedidos', tendrá acceso al historial completo de sus transacciones. Podrá visualizar el estado actual de cada compra (por ejemplo: Preparando, En Camino, Entregado) y consultar los detalles exactos de qué adquirió." }),
                createImageParagraph(images.clientePedidos),
                
                new Paragraph({ text: "", pageBreakBefore: true }),

                // --- 3. Rol Admin / Vendedor ---
                new Paragraph({ text: "3. Herramientas del Rol Administrador", heading: HeadingLevel.HEADING_1 }),
                new Paragraph({ text: "El Administrador dispone de un ecosistema completo para gerenciar el negocio. Desde análisis de rentabilidad hasta el manejo del equipo de repartidores. Esta sección cubre exhaustivamente todos los módulos del panel de control." }),
                
                new Paragraph({ text: "3.1 Opciones del Menú Lateral (Sidebar)", heading: HeadingLevel.HEADING_2 }),
                new Paragraph({ text: "El Sidebar es el centro de navegación. Desplegando el icono de hamburguesa, el administrador puede saltar rápidamente a métricas, gestión de productos, caja y más." }),
                createImageParagraph(images.adminSidebar),

                new Paragraph({ text: "3.2 Panel de Control (Dashboard Principal)", heading: HeadingLevel.HEADING_2 }),
                new Paragraph({ text: "El Dashboard ofrece un resumen rápido del estado del local: ventas del día, métricas de retención, tickets promedio y acceso directo a las acciones más urgentes. Haciendo scroll hacia abajo, se aprecian más gráficos de actividad." }),
                createImageParagraph(images.adminDashboardTop),
                createImageParagraph(images.adminDashboardBottom),
                
                new Paragraph({ text: "3.3 Módulo 'Personal'", heading: HeadingLevel.HEADING_2 }),
                new Paragraph({ text: "La sección de Personal permite administrar a los empleados (por ejemplo: repartidores). Aquí se gestionan sus perfiles, zonas de cobertura y comisiones. Se puede dar de alta nuevos integrantes o suspender cuentas temporalmente." }),
                createImageParagraph(images.adminPersonalTop),
                createImageParagraph(images.adminPersonalBottom),

                new Paragraph({ text: "3.4 Módulo 'Análisis'", heading: HeadingLevel.HEADING_2 }),
                new Paragraph({ text: "El motor de inteligencia de negocios. Muestra reportes avanzados, productos más vendidos, horas pico y la evolución de ingresos. Estas vistas son esenciales para tomar decisiones estratégicas de mercadeo." }),
                createImageParagraph(images.adminAnalisisTop),
                createImageParagraph(images.adminAnalisisBottom),

                new Paragraph({ text: "3.5 Módulo 'Recompensa'", heading: HeadingLevel.HEADING_2 }),
                new Paragraph({ text: "Este módulo sirve para configurar el sistema de fidelización de la tienda. El administrador puede definir cuántos puntos se otorgan por peso gastado, y las reglas para canjear recompensas o descuentos exclusivos para usuarios recurrentes." }),
                createImageParagraph(images.adminRecompensaTop),
                createImageParagraph(images.adminRecompensaBottom),

                new Paragraph({ text: "3.6 Módulo 'Cobros'", heading: HeadingLevel.HEADING_2 }),
                new Paragraph({ text: "Desde 'Cobros' se visualizan las pasarelas de pago y el balance de tesorería. Permite seguir el flujo de dinero, verificar conciliaciones de MercadoPago o Stripe, y auditar los pagos recibidos con su respectivo identificador de transacción." }),
                createImageParagraph(images.adminCobrosTop),
                createImageParagraph(images.adminCobrosBottom),

                new Paragraph({ text: "3.7 Gestión del Inventario (Actualizado)", heading: HeadingLevel.HEADING_2 }),
                new Paragraph({ text: "La sección de Inventario (o Productos) muestra el catálogo vivo de la tienda. Refleja las últimas actualizaciones en stock y variaciones de precio. Desplazándose hacia abajo, se ve la tabla completa para facilitar la búsqueda o carga de nuevos ítems." }),
                createImageParagraph(images.adminProductosTop),
                createImageParagraph(images.adminProductosBottom),

                new Paragraph({ text: "3.8 Gestión de Pedidos (Orders)", heading: HeadingLevel.HEADING_2 }),
                new Paragraph({ text: "El corazón operativo de la tienda. Aquí entran los pedidos en tiempo real. El administrador puede asignar un repartidor, cambiar el estado a 'Enviado' o cancelar órdenes. Toda la logística de entrega se opera desde esta pantalla." }),
                createImageParagraph(images.adminPedidos),
            ],
        }],
    });

    try {
        const buffer = await Packer.toBuffer(doc);
        fs.writeFileSync('d:/Mis Documentos/Escritorio/Programacion/Proyectos/recadito/Manual_Usuario_Recadito.docx', buffer);
        console.log("Manual V2 generado exitosamente.");
    } catch (error) {
        console.error("Error al generar el manual V2:", error);
    }
}

createManual();
