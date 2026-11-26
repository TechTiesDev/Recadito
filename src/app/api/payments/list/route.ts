import { NextResponse } from 'next/server';
import { prisma } from '@/modules/core/lib/db';

// GET /api/payments/list — lista todos los pagos del vendedor con info de orden y cliente
export async function GET() {
  try {
    const payments = await prisma.payment.findMany({
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: {
        order: {
          select: {
            id: true,
            total: true,
            createdAt: true,
            client: {
              select: {
                name: true,
                email: true,
              },
            },
          },
        },
      },
    });

    return NextResponse.json(payments);
  } catch (err) {
    console.error('[payments/list]', err);
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}
