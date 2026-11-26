export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/modules/core/lib/db';
import { getOrCreateUser } from '@/modules/core/lib/auth';
import { OrderStatus, PaymentStatus, Role } from '@prisma/client';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const user = await getOrCreateUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const order = await prisma.order.findUnique({
      where: { id },
      include: {
        orderItems: {
          include: {
            product: true,
          },
        },
        client: true,
        payment: true,
      },
    });

    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    // Permission check: Admin, Seller of the order, or Client owner
    const isSellerOrAdmin = order.sellerId === user.id || user.role === Role.ADMIN;
    const isClientOwner = order.clientId === user.id;

    if (!isSellerOrAdmin && !isClientOwner) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    return NextResponse.json(order);
  } catch (error) {
    console.error('Error fetching order by id:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const user = await getOrCreateUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { status, paymentStatus, receiptUrl } = body;

    const existingOrder = await prisma.order.findUnique({
      where: { id },
      include: {
        orderItems: true,
        payment: true,
      },
    });

    if (!existingOrder) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    // Check permissions: Admin, Seller of the order, or Client of the order (for uploading receipt)
    const isSellerOrAdmin = existingOrder.sellerId === user.id || user.role === Role.ADMIN;
    const isClientOwner = existingOrder.clientId === user.id;

    if (!isSellerOrAdmin && !isClientOwner) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Client can only upload/update receiptUrl
    if (!isSellerOrAdmin && (status || paymentStatus)) {
      return NextResponse.json({ error: 'Solo el vendedor o admin puede cambiar estados de pedido o pago' }, { status: 403 });
    }

    let newStatus = status as OrderStatus | undefined;
    
    // Auto-promote PENDING -> CONFIRMED when payment is APPROVED
    if (paymentStatus === PaymentStatus.APPROVED && existingOrder.status === OrderStatus.PENDING) {
      newStatus = OrderStatus.CONFIRMED;
    }

    const oldStatus = existingOrder.status;

    // Run status update, payment update and stock adjust in a transaction
    const updatedOrder = await prisma.$transaction(async (tx) => {
      // 1. Update Order status if changed
      const updated = await tx.order.update({
        where: { id },
        data: {
          status: newStatus || undefined,
        },
        include: {
          payment: true,
          orderItems: { include: { product: true } },
          client: true,
        },
      });

      // 2. Update Payment record if paymentStatus or receiptUrl provided
      if (paymentStatus || receiptUrl !== undefined) {
        await tx.payment.upsert({
          where: { orderId: id },
          update: {
            status: (paymentStatus as PaymentStatus) || undefined,
            receiptUrl: receiptUrl !== undefined ? receiptUrl : undefined,
          },
          create: {
            orderId: id,
            amount: existingOrder.total,
            status: (paymentStatus as PaymentStatus) || PaymentStatus.PENDING,
            receiptUrl: receiptUrl || null,
          },
        });
      }

      // Deduct stock when moving from PENDING to CONFIRMED
      if (newStatus && oldStatus === OrderStatus.PENDING && newStatus === OrderStatus.CONFIRMED) {
        for (const item of existingOrder.orderItems) {
          const stock = await tx.stockConfig.findUnique({
            where: { productId: item.productId },
          });
          if (stock) {
            await tx.stockConfig.update({
              where: { productId: item.productId },
              data: {
                currentStock: {
                  decrement: item.quantity,
                },
              },
            });
          }
        }
      }

      // Restore stock when canceling an order that had its stock deducted
      const wasDeducted = (
        [
          OrderStatus.CONFIRMED,
          OrderStatus.PREPARING,
          OrderStatus.DELIVERING,
          OrderStatus.DELIVERED,
        ] as OrderStatus[]
      ).includes(oldStatus);

      if (wasDeducted && newStatus === OrderStatus.CANCELLED) {
        for (const item of existingOrder.orderItems) {
          const stock = await tx.stockConfig.findUnique({
            where: { productId: item.productId },
          });
          if (stock) {
            await tx.stockConfig.update({
              where: { productId: item.productId },
              data: {
                currentStock: {
                  increment: item.quantity,
                },
              },
            });
          }
        }
      }

      return updated;
    });

    return NextResponse.json(updatedOrder);
  } catch (error) {
    console.error('Error updating order:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
