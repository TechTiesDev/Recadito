export const dynamic = 'force-dynamic';
export const revalidate = 0;

import { NextResponse } from 'next/server';
import { prisma } from '@/modules/core/lib/db';
import { getOrCreateUser, setUserRole } from '@/modules/core/lib/auth';
import { Role } from '@prisma/client';

// GET /api/staff - List all delivery staff members
export async function GET() {
  try {
    const user = await getOrCreateUser();
    if (!user || (user.role !== Role.SELLER && user.role !== Role.ADMIN)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const staffMembers = await prisma.user.findMany({
      where: {
        role: Role.DELIVERY,
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        name: true,
        phone: true,
        role: true,
        active: true,
        createdAt: true,
      },
    });

    return NextResponse.json(staffMembers);
  } catch (error) {
    console.error('Error fetching staff list:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

// POST /api/staff - Assign DELIVERY role to a user by email
export async function POST(request: Request) {
  try {
    const user = await getOrCreateUser();
    if (!user || (user.role !== Role.SELLER && user.role !== Role.ADMIN)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { email } = body;

    if (!email || typeof email !== 'string') {
      return NextResponse.json({ error: 'Email es requerido' }, { status: 400 });
    }

    const cleanEmail = email.trim().toLowerCase();

    let targetUser = await prisma.user.findUnique({
      where: { email: cleanEmail },
    });

    // If user is in Supabase Auth but not yet in Prisma User table, sync them
    if (!targetUser) {
      try {
        const authUsers: any[] = await prisma.$queryRawUnsafe(
          `SELECT id, email, raw_user_meta_data FROM auth.users WHERE LOWER(email) = LOWER($1)`,
          cleanEmail
        );
        if (authUsers && authUsers.length > 0) {
          const raw = authUsers[0].raw_user_meta_data || {};
          targetUser = await prisma.user.create({
            data: {
              id: authUsers[0].id,
              email: authUsers[0].email,
              name: raw.name || raw.full_name || authUsers[0].email.split('@')[0],
              role: Role.CLIENT,
            },
          });
        }
      } catch (sqlErr) {
        console.warn('Error querying auth.users:', sqlErr);
      }
    }

    if (!targetUser) {
      return NextResponse.json({ error: 'No se encontró ningún usuario registrado con ese email.' }, { status: 404 });
    }

    if (targetUser.role === Role.ADMIN || targetUser.role === Role.SELLER || cleanEmail === 'admin@recadito.com') {
      return NextResponse.json({ error: 'No se puede cambiar el rol del Administrador o Vendedor.' }, { status: 400 });
    }

    const updatedUser = await setUserRole(targetUser.id, Role.DELIVERY);

    return NextResponse.json({
      id: updatedUser.id,
      email: updatedUser.email,
      name: updatedUser.name,
      phone: updatedUser.phone,
      role: updatedUser.role,
      active: updatedUser.active,
    });
  } catch (error) {
    console.error('Error promoting user to DELIVERY:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

// DELETE /api/staff - Revert DELIVERY role back to CLIENT
export async function DELETE(request: Request) {
  try {
    const user = await getOrCreateUser();
    if (!user || (user.role !== Role.SELLER && user.role !== Role.ADMIN)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');

    if (!userId) {
      return NextResponse.json({ error: 'userId es requerido' }, { status: 400 });
    }

    const updatedUser = await setUserRole(userId, Role.CLIENT);

    return NextResponse.json({
      id: updatedUser.id,
      email: updatedUser.email,
      role: updatedUser.role,
    });
  } catch (error) {
    console.error('Error removing staff role:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
