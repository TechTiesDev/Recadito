export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/modules/core/lib/db';
import { getOrCreateUser } from '@/modules/core/lib/auth';
import { Role } from '@prisma/client';

export const DEFAULT_BASE_TASKS = [
  { id: 'base_ig_follow', type: 'instagram_follow', label: 'Seguir en Instagram', points: 20, isBase: true, enabled: true, category: 'BASE', singleUse: true },
  { id: 'base_ig_like', type: 'instagram_like', label: 'Darle Me Gusta a una publicación', points: 10, isBase: true, enabled: true, category: 'BASE' },
  { id: 'base_ig_story', type: 'instagram_story', label: 'Ver una historia', points: 10, isBase: true, enabled: true, category: 'BASE' },
  { id: 'base_order_completed', type: 'order_completed', label: 'Realizar un pedido', points: 50, isBase: true, enabled: true, category: 'BASE' }
];

export async function GET() {
  try {
    let config = await prisma.rewardConfig.findFirst();
    
    if (!config) {
      return NextResponse.json({
        topWinners: 3,
        taskList: DEFAULT_BASE_TASKS,
        prizeProducts: [
          { name: 'Combo Especial Gratis', winners: 1 },
          { name: '15% de Descuento', winners: 2 }
        ],
        active: true
      });
    }

    // Merge missing base tasks if any
    const currentTasks = (config.taskList as any[]) || [];
    const missingBase = DEFAULT_BASE_TASKS.filter(b => !currentTasks.some(t => t.id === b.id || t.type === b.type));
    
    if (missingBase.length > 0) {
      config.taskList = [...missingBase, ...currentTasks] as any;
    }

    return NextResponse.json(config);
  } catch (error) {
    console.error('Error fetching rewards config:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const user = await getOrCreateUser();
    if (!user || (user.role !== Role.SELLER && user.role !== Role.ADMIN)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { topWinners, taskList, prizeProducts, active } = body;

    const config = await prisma.rewardConfig.upsert({
      where: { sellerId: user.id },
      update: {
        topWinners: typeof topWinners === 'number' ? topWinners : 3,
        taskList: taskList || [],
        prizeProducts: prizeProducts || [],
        active: active !== undefined ? !!active : false,
      },
      create: {
        sellerId: user.id,
        topWinners: typeof topWinners === 'number' ? topWinners : 3,
        taskList: taskList || [],
        prizeProducts: prizeProducts || [],
        active: active !== undefined ? !!active : false,
      },
    });

    return NextResponse.json(config);
  } catch (error) {
    console.error('Error saving rewards config:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
