import { NextResponse } from 'next/server';
import { prisma } from '@/modules/core/lib/db';
import { getOrCreateUser } from '@/modules/core/lib/auth';

export async function GET() {
  try {
    const user = await getOrCreateUser();
    if (!user) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    if (user.role === 'SELLER' || user.role === 'ADMIN') {
      return NextResponse.json(user);
    }

    // For DELIVERY or CLIENT role, return the main store profile (SELLER/ADMIN)
    const storeUser = await prisma.user.findFirst({
      where: {
        role: { in: ['SELLER', 'ADMIN'] },
        lat: { not: null },
      },
    }) || await prisma.user.findFirst({
      where: {
        role: { in: ['SELLER', 'ADMIN'] },
      },
    });

    return NextResponse.json(storeUser || user);
  } catch (err) {
    console.error('[seller/profile/GET]', err);
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const user = await getOrCreateUser();
    if (!user || (user.role !== 'SELLER' && user.role !== 'ADMIN')) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const body = await request.json() as {
      name?: string;
      phone?: string;
      address?: string;
      lat?: number;
      lng?: number;
    };

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        name: body.name || undefined,
        phone: body.phone || undefined,
        address: body.address || undefined,
        lat: body.lat !== undefined ? Number(body.lat) : undefined,
        lng: body.lng !== undefined ? Number(body.lng) : undefined,
      },
    });

    return NextResponse.json(updated);
  } catch (err) {
    console.error('[seller/profile/PUT]', err);
    return NextResponse.json({ error: 'Error al actualizar perfil' }, { status: 500 });
  }
}
