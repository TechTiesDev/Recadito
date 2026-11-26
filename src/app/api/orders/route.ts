export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/modules/core/lib/db';
import { getOrCreateUser } from '@/modules/core/lib/auth';
import { Role, OrderStatus, PaymentStatus } from '@prisma/client';

export async function GET(request: Request) {
  try {
    const user = await getOrCreateUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    let orders;

    if (user.role === Role.SELLER || user.role === Role.ADMIN) {
      // Seller and Admin see orders
      orders = await prisma.order.findMany({
        where: user.role === Role.ADMIN ? {} : { sellerId: user.id },
        include: {
          orderItems: {
            include: {
              product: true,
            },
          },
          client: true,
          payment: true,
        },
        orderBy: { createdAt: 'desc' },
      });
    } else {
      // Client sees their own orders
      orders = await prisma.order.findMany({
        where: { clientId: user.id },
        include: {
          orderItems: {
            include: {
              product: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });
    }

    return NextResponse.json(orders);
  } catch (error) {
    console.error('Error fetching orders:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getOrCreateUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { items, address, lat, lng, notes, receiptUrl, name, phone } = body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: 'Missing items or items empty' }, { status: 400 });
    }

    // Resolve products from DB to compute actual prices and find sellerId
    const productIds = items.map((item: any) => item.productId);
    const dbProducts = await prisma.product.findMany({
      where: { id: { in: productIds } },
    });

    if (dbProducts.length === 0) {
      return NextResponse.json({ error: 'Products not found' }, { status: 400 });
    }

    // Assume all products belong to the same seller (from first product)
    const sellerId = dbProducts[0].sellerId;

    let total = 0;
    const orderItemsData = items.map((item: any) => {
      const prod = dbProducts.find((p) => p.id === item.productId);
      if (!prod) {
        throw new Error(`Product ${item.productId} not found`);
      }
      const unitPrice = prod.price;
      const quantity = item.quantity;
      total += unitPrice * quantity;

      return {
        productId: prod.id,
        quantity,
        unitPrice,
        subtotal: unitPrice * quantity,
      };
    });

    // Create Order and OrderItems in a transaction
    const order = await prisma.$transaction(async (tx) => {
      // 1. Update user profile details (name, phone, address) if provided
      const userUpdateData: any = {};
      if (name && typeof name === 'string' && name.trim()) userUpdateData.name = name.trim();
      if (phone && typeof phone === 'string' && phone.trim()) userUpdateData.phone = phone.trim();
      if (address && typeof address === 'string' && address.trim()) userUpdateData.address = address.trim();
      if (lat !== undefined && lat !== null) userUpdateData.lat = Number(lat);
      if (lng !== undefined && lng !== null) userUpdateData.lng = Number(lng);

      if (Object.keys(userUpdateData).length > 0) {
        await tx.user.update({
          where: { id: user.id },
          data: userUpdateData,
        });
      }

      // 2. Create the order
      const newOrder = await tx.order.create({
        data: {
          clientId: user.id,
          sellerId,
          total,
          lat: lat !== undefined && lat !== null ? Number(lat) : null,
          lng: lng !== undefined && lng !== null ? Number(lng) : null,
          address: address || null,
          notes: notes || null,
          status: OrderStatus.PENDING,
          orderItems: {
            create: orderItemsData,
          },
        },
        include: {
          orderItems: true,
        },
      });

      // 3. Also create an associated pending Payment record
      await tx.payment.create({
        data: {
          orderId: newOrder.id,
          amount: total,
          status: PaymentStatus.PENDING,
          receiptUrl: receiptUrl || null,
        },
      });

      return newOrder;
    });

    return NextResponse.json(order, { status: 201 });
  } catch (error: any) {
    console.error('Error creating order:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
