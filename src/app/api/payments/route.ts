import { NextResponse } from 'next/server';
import { prisma } from '@/modules/core/lib/db';
import { MercadoPagoConfig, Preference } from 'mercadopago';

export async function POST(request: Request) {
  try {
    const body = await request.json() as {
      orderId: string;
      items: Array<{ title: string; quantity: number; unit_price: number }>;
    };

    const { orderId, items } = body;

    if (!orderId || !items?.length) {
      return NextResponse.json(
        { error: 'orderId e items son requeridos' },
        { status: 400 }
      );
    }

    const client = new MercadoPagoConfig({
      accessToken: process.env.MP_ACCESS_TOKEN ?? '',
    });

    const preference = new Preference(client);

    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

    const result = await preference.create({
      body: {
        items: items.map((item) => ({
          id: orderId,
          title: item.title,
          quantity: item.quantity,
          unit_price: item.unit_price,
          currency_id: 'ARS',
        })),
        external_reference: orderId,
        back_urls: {
          success: `${appUrl}/orders/${orderId}?payment=success`,
          failure: `${appUrl}/orders/${orderId}?payment=failure`,
          pending: `${appUrl}/orders/${orderId}?payment=pending`,
        },
        auto_return: 'approved',
        notification_url: `${appUrl}/api/payments/webhook`,
      },
    });

    // Crear registro de pago pendiente
    await prisma.payment.upsert({
      where: { orderId },
      create: {
        orderId,
        amount: items.reduce((sum, i) => sum + i.unit_price * i.quantity, 0),
        status: 'PENDING',
      },
      update: {},
    });

    return NextResponse.json({
      preferenceId: result.id,
      initPoint: result.init_point,
    });
  } catch (err) {
    console.error('[payments/route]', err);
    return NextResponse.json({ error: 'Error creando preferencia' }, { status: 500 });
  }
}
