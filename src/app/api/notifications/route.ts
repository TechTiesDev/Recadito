import { NextResponse } from 'next/server';
import { prisma } from '@/modules/core/lib/db';
import { sendWhatsApp, NotificationType } from '@/modules/core/lib/whatsapp';

export async function POST(request: Request) {
  try {
    const body = await request.json() as {
      clientId: string;
      phone: string;
      type: NotificationType;
      data: Record<string, string>;
    };

    const { clientId, phone, type, data } = body;

    if (!phone || !type) {
      return NextResponse.json(
        { error: 'phone y type son requeridos' },
        { status: 400 }
      );
    }

    const result = await sendWhatsApp(phone, type, data);

    // Guardar log independientemente del resultado
    await prisma.notificationLog.create({
      data: {
        clientId: clientId ?? null,
        channel: 'WHATSAPP',
        type,
        destination: phone,
        message: data.message ?? '',
        status: result.success ? 'SENT' : 'ERROR',
      },
    });

    if (!result.success) {
      return NextResponse.json(
        { error: result.error },
        { status: 502 }
      );
    }

    return NextResponse.json({ success: true, messageId: result.messageId });
  } catch (err) {
    console.error('[notifications/route]', err);
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}

// Listar logs de notificaciones (seller only — proteger con auth en middleware)
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const clientId = searchParams.get('clientId');
  const limit = parseInt(searchParams.get('limit') ?? '50', 10);

  const logs = await prisma.notificationLog.findMany({
    where: clientId ? { clientId } : undefined,
    orderBy: { createdAt: 'desc' },
    take: limit,
  });

  return NextResponse.json(logs);
}
