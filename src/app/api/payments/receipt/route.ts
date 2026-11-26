import { NextResponse } from 'next/server';
import { renderToBuffer } from '@react-pdf/renderer';
import { prisma } from '@/modules/core/lib/db';
import { ReceiptPDF } from '@/modules/payments/components/ReceiptPDF';
import React from 'react';

// GET /api/payments/receipt?paymentId=xxx — genera PDF comprobante
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const paymentId = searchParams.get('paymentId');

  if (!paymentId) {
    return NextResponse.json({ error: 'paymentId requerido' }, { status: 400 });
  }

  try {
    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        order: {
          include: {
            client: { select: { name: true, email: true } },
            orderItems: {
              include: {
                product: { select: { name: true } },
              },
            },
          },
        },
      },
    });

    if (!payment || !payment.order) {
      return NextResponse.json({ error: 'Pago no encontrado' }, { status: 404 });
    }

    if (payment.status !== 'APPROVED') {
      return NextResponse.json({ error: 'Solo se generan comprobantes de pagos aprobados' }, { status: 400 });
    }

    const data = {
      orderId: payment.orderId,
      paymentId: payment.id,
      createdAt: payment.createdAt.toISOString(),
      clientName: payment.order.client?.name ?? '—',
      clientEmail: payment.order.client?.email ?? '—',
      sellerName: 'Recadito', // TODO: resolver nombre del vendedor desde User
      address: payment.order.address ?? undefined,
      items: payment.order.orderItems.map((item) => ({
        name: item.product?.name ?? '—',
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        subtotal: item.subtotal,
      })),
      total: payment.amount,
      paymentStatus: 'Aprobado',
      mpPaymentId: payment.mpPaymentId,
    };

    const buffer = await renderToBuffer(React.createElement(ReceiptPDF, { data }) as any);

    return new Response(buffer as any, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="comprobante-${payment.orderId.slice(-8).toUpperCase()}.pdf"`,
        'Content-Length': buffer.length.toString(),
      },
    });
  } catch (err) {
    console.error('[payments/receipt]', err);
    return NextResponse.json({ error: 'Error generando comprobante' }, { status: 500 });
  }
}
