export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/modules/core/lib/db';
import { getOrCreateUser } from '@/modules/core/lib/auth';
import { Role, OrderStatus } from '@prisma/client';

export async function GET(request: Request) {
  try {
    const user = await getOrCreateUser();
    if (!user || (user.role !== Role.SELLER && user.role !== Role.ADMIN)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const startDateParam = searchParams.get('startDate');
    const endDateParam = searchParams.get('endDate');

    // Parse start and end dates with full day coverage
    let start: Date;
    let end: Date;

    if (startDateParam) {
      start = new Date(startDateParam);
      start.setHours(0, 0, 0, 0);
    } else {
      start = new Date();
      start.setDate(start.getDate() - 30);
      start.setHours(0, 0, 0, 0);
    }

    if (endDateParam) {
      end = new Date(endDateParam);
      end.setHours(23, 59, 59, 999);
    } else {
      end = new Date();
      end.setHours(23, 59, 59, 999);
    }

    // Previous period boundaries for comparison
    const durationMs = end.getTime() - start.getTime();
    const prevStart = new Date(start.getTime() - durationMs);
    const prevEnd = new Date(start.getTime() - 1);

    const validStatuses = [
      OrderStatus.CONFIRMED,
      OrderStatus.PREPARING,
      OrderStatus.DELIVERING,
      OrderStatus.DELIVERED,
    ];

    const sellerWhere = user.role === Role.ADMIN ? {} : { sellerId: user.id };

    // 1. Fetch current period orders
    const currentOrders = await prisma.order.findMany({
      where: {
        ...sellerWhere,
        status: { in: validStatuses },
        createdAt: {
          gte: start,
          lte: end,
        },
      },
      include: {
        orderItems: {
          include: {
            product: true,
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    // 2. Fetch previous period orders
    const prevOrders = await prisma.order.findMany({
      where: {
        ...sellerWhere,
        status: { in: validStatuses },
        createdAt: {
          gte: prevStart,
          lte: prevEnd,
        },
      },
    });

    // Helper for formatting local YYYY-MM-DD
    const formatLocalDate = (d: Date) => {
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    // 3. Compute Metrics
    const currentRevenue = currentOrders.reduce((acc, o) => acc + o.total, 0);
    const currentCount = currentOrders.length;
    const currentAverage = currentCount > 0 ? currentRevenue / currentCount : 0;

    const prevRevenue = prevOrders.reduce((acc, o) => acc + o.total, 0);
    const revenueDelta = prevRevenue > 0 ? ((currentRevenue - prevRevenue) / prevRevenue) * 100 : 0;

    // 4. Daily Sales Chart Data
    const dailyDataMap = new Map<string, { date: string; ventas: number; pedidos: number }>();
    
    // Initialize all dates in range with zero
    const tempDate = new Date(start.getTime());
    while (tempDate <= end) {
      const dateStr = formatLocalDate(tempDate);
      dailyDataMap.set(dateStr, { date: dateStr, ventas: 0, pedidos: 0 });
      tempDate.setDate(tempDate.getDate() + 1);
    }

    // Populate actual order data
    currentOrders.forEach((order) => {
      const dateStr = formatLocalDate(order.createdAt);
      if (dailyDataMap.has(dateStr)) {
        const val = dailyDataMap.get(dateStr)!;
        val.ventas += order.total;
        val.pedidos += 1;
      }
    });

    const dailyChartData = Array.from(dailyDataMap.values());

    // 5. Monthly Sales Chart Data (Current Year)
    const currentYear = new Date().getFullYear();
    const yearlyOrders = await prisma.order.findMany({
      where: {
        ...sellerWhere,
        status: { in: validStatuses },
        createdAt: {
          gte: new Date(`${currentYear}-01-01T00:00:00.000Z`),
          lte: new Date(`${currentYear}-12-31T23:59:59.999Z`),
        },
      },
    });

    const monthNames = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    const monthlySales = monthNames.map((name, idx) => ({
      name,
      ventas: 0,
    }));

    yearlyOrders.forEach((order) => {
      const monthIdx = order.createdAt.getMonth();
      monthlySales[monthIdx].ventas += order.total;
    });

    // 6. Top Products (Donut Chart)
    const productSalesMap = new Map<string, { name: string; value: number }>();

    currentOrders.forEach((order) => {
      order.orderItems.forEach((item) => {
        const pId = item.productId;
        const pName = item.product?.name || 'Producto';
        const qty = item.quantity;

        if (productSalesMap.has(pId)) {
          productSalesMap.get(pId)!.value += qty;
        } else {
          productSalesMap.set(pId, { name: pName, value: qty });
        }
      });
    });

    const topProducts = Array.from(productSalesMap.values())
      .sort((a, b) => b.value - a.value)
      .slice(0, 5);

    // 7. Underperforming Products Table
    // Get all active products of this seller
    const allProducts = await prisma.product.findMany({
      where: {
        ...sellerWhere,
        active: true,
      },
    });

    const underperformingProducts = allProducts.map((prod) => {
      // Find total quantities sold in selected period
      let soldCount = 0;
      currentOrders.forEach((order) => {
        order.orderItems.forEach((item) => {
          if (item.productId === prod.id) {
            soldCount += item.quantity;
          }
        });
      });

      return {
        id: prod.id,
        name: prod.name,
        category: prod.category || 'Sin categoría',
        price: prod.price,
        vendidos: soldCount,
      };
    })
    .sort((a, b) => a.vendidos - b.vendidos)
    .slice(0, 5);

    return NextResponse.json({
      metrics: {
        totalRevenue: currentRevenue,
        totalOrders: currentCount,
        ticketAverage: currentAverage,
        revenueDelta,
        prevRevenue,
      },
      dailyChartData,
      monthlyChartData: monthlySales,
      topProducts,
      underperformingProducts,
    });
  } catch (error) {
    console.error('Error computing analytics:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
