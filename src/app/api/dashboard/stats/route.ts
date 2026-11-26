import { NextResponse } from 'next/server';
import { prisma } from '@/modules/core/lib/db';

export async function GET() {
  try {
    // 1. Pedidos activos (no entregados ni cancelados)
    const activeOrdersCount = await prisma.order.count({
      where: {
        status: {
          in: ['PENDING', 'CONFIRMED', 'PREPARING', 'DELIVERING'],
        },
      },
    });

    // 2. Ingresos aprobados
    const paymentsSum = await prisma.payment.aggregate({
      where: {
        status: 'APPROVED',
      },
      _sum: {
        amount: true,
      },
    });
    const totalRevenue = paymentsSum._sum.amount ?? 0;

    // 3. Productos con bajo stock (stock actual <= stock mínimo)
    const stockConfigs = await prisma.stockConfig.findMany({
      select: {
        currentStock: true,
        minStock: true,
      },
    });
    const lowStockCount = stockConfigs.filter(
      (s) => s.currentStock <= s.minStock
    ).length;

    // 4. Verificaciones de recompensas pendientes
    const pendingTasksCount = await prisma.taskCompletion.count({
      where: {
        status: 'PENDING',
      },
    });

    // 5. Total de productos activos
    const activeProductsCount = await prisma.product.count({
      where: {
        active: true,
      },
    });

    return NextResponse.json({
      activeOrdersCount,
      totalRevenue,
      lowStockCount,
      pendingTasksCount,
      activeProductsCount,
    });
  } catch (err) {
    console.error('[dashboard/stats]', err);
    return NextResponse.json({ error: 'Error al obtener estadísticas' }, { status: 500 });
  }
}
