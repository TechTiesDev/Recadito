import { NextResponse } from 'next/server';
import { prisma } from '@/modules/core/lib/db';

/**
 * Webhook de MercadoPago (IPN)
 * Docs: https://www.mercadopago.com.ar/developers/es/docs/your-integrations/notifications/webhooks
 */
export async function POST(request: Request) {
  try {
    const body = await request.json() as {
      type?: string;
      action?: string;
      data?: { id?: string };
    };

    // Solo procesar notificaciones de pago
    if (body.type !== 'payment' || !body.data?.id) {
      return NextResponse.json({ received: true });
    }

    const mpPaymentId = String(body.data.id);

    // Consultar el pago a la API de MP para obtener el estado real
    const mpRes = await fetch(
      `https://api.mercadopago.com/v1/payments/${mpPaymentId}`,
      {
        headers: {
          Authorization: `Bearer ${process.env.MP_ACCESS_TOKEN}`,
        },
      }
    );

    if (!mpRes.ok) {
      console.error('[webhook] Error consultando pago MP:', mpPaymentId);
      return NextResponse.json({ error: 'Error MP' }, { status: 502 });
    }

    const mpPayment = await mpRes.json() as {
      status: string;
      external_reference?: string;
      transaction_amount?: number;
    };

    const orderId = mpPayment.external_reference;
    if (!orderId) {
      return NextResponse.json({ received: true });
    }

    // Mapear estado de MP a nuestro enum
    const statusMap: Record<string, 'PENDING' | 'APPROVED' | 'REJECTED' | 'REFUNDED'> = {
      pending:         'PENDING',
      approved:        'APPROVED',
      authorized:      'APPROVED',
      rejected:        'REJECTED',
      cancelled:       'REJECTED',
      refunded:        'REFUNDED',
      charged_back:    'REFUNDED',
      in_process:      'PENDING',
    };

    const status = statusMap[mpPayment.status] ?? 'PENDING';

    // Actualizar pago en DB
    await prisma.payment.upsert({
      where: { orderId },
      create: {
        orderId,
        mpPaymentId,
        status,
        amount: mpPayment.transaction_amount ?? 0,
        mpStatus: mpPayment.status,
      },
      update: {
        mpPaymentId,
        status,
        mpStatus: mpPayment.status,
      },
    });

    // Si el pago fue aprobado, actualizar estado de la orden
    if (status === 'APPROVED') {
      await prisma.order.update({
        where: { id: orderId },
        data: { status: 'CONFIRMED' },
      });
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error('[payments/webhook]', err);
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}
