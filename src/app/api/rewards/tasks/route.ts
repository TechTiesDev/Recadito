export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/modules/core/lib/db';
import { getOrCreateUser } from '@/modules/core/lib/auth';
import { TaskStatus } from '@prisma/client';

function getISOWeekAndYear(date: Date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return { year: d.getUTCFullYear(), week: weekNo };
}

export async function GET() {
  try {
    const user = await getOrCreateUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { year, week } = getISOWeekAndYear(new Date());

    // 1. Get or create current week score for user
    let score = await prisma.rewardScore.findUnique({
      where: {
        userId_weekNumber_year: {
          userId: user.id,
          weekNumber: week,
          year,
        },
      },
    });

    if (!score) {
      score = await prisma.rewardScore.create({
        data: {
          userId: user.id,
          weekNumber: week,
          year,
          weeklyPoints: 0,
        },
      });
    }

    // 2. Compute client rank
    const rank = await prisma.rewardScore.count({
      where: {
        weekNumber: week,
        year,
        weeklyPoints: {
          gt: score.weeklyPoints,
        },
      },
    }) + 1;

    // 3. Check today's completions
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const completedToday = await prisma.taskCompletion.findMany({
      where: {
        rewardScoreId: score.id,
        completedAt: {
          gte: startOfToday,
        },
        status: TaskStatus.APPROVED,
      },
    });

    // 4. Check all historical completions for single-use tasks (e.g. instagram_follow)
    const allUserScores = await prisma.rewardScore.findMany({
      where: { userId: user.id },
      select: { id: true },
    });

    const userScoreIds = allUserScores.map(s => s.id);

    const allApprovedCompletions = await prisma.taskCompletion.findMany({
      where: {
        rewardScoreId: { in: userScoreIds },
        status: TaskStatus.APPROVED,
      },
      select: { taskType: true },
    });

    const historicalTaskTypes = Array.from(new Set(allApprovedCompletions.map(c => c.taskType)));

    return NextResponse.json({
      score,
      rank,
      completedToday,
      historicalTaskTypes,
    });
  } catch (error) {
    console.error('Error fetching user rewards status:', error);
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
    const { taskType, evidence, selectedOptionIndex } = body;

    if (!taskType) {
      return NextResponse.json({ error: 'Missing taskType' }, { status: 400 });
    }

    const { year, week } = getISOWeekAndYear(new Date());

    // Get client current week score
    let score = await prisma.rewardScore.findUnique({
      where: {
        userId_weekNumber_year: {
          userId: user.id,
          weekNumber: week,
          year,
        },
      },
    });

    if (!score) {
      score = await prisma.rewardScore.create({
        data: {
          userId: user.id,
          weekNumber: week,
          year,
          weeklyPoints: 0,
        },
      });
    }

    // Lookup task definition in config
    let pointsEarned = 10;
    let taskDef: any = null;
    const config = await prisma.rewardConfig.findFirst();
    if (config && Array.isArray(config.taskList)) {
      taskDef = (config.taskList as any[]).find((t) => t.type === taskType || t.id === taskType);
      if (taskDef && typeof taskDef.points === 'number') {
        pointsEarned = taskDef.points;
      }
    }

    // 1. Single-use check (e.g. instagram_follow)
    if (taskDef?.singleUse || taskType === 'instagram_follow') {
      const allUserScores = await prisma.rewardScore.findMany({
        where: { userId: user.id },
        select: { id: true },
      });
      const previousSingleUse = await prisma.taskCompletion.findFirst({
        where: {
          rewardScoreId: { in: allUserScores.map(s => s.id) },
          taskType,
          status: TaskStatus.APPROVED,
        },
      });
      if (previousSingleUse) {
        return NextResponse.json({ error: 'Esta tarea solo se puede realizar una única vez.' }, { status: 400 });
      }
    }

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    // 2. Verification logic according to task type/category
    const isOrderTask = taskType === 'order_completed' || taskDef?.type === 'order_completed';
    const isPurchaseTask = taskDef?.category === 'PURCHASE' || (taskDef?.productIds && taskDef.productIds.length > 0);
    const isQuestionTask = taskDef?.category === 'QUESTION';

    if (isOrderTask) {
      // Verify if client has an approved/confirmed order created today
      const todayOrder = await prisma.order.findFirst({
        where: {
          clientId: user.id,
          createdAt: { gte: startOfToday },
          OR: [
            { status: { in: ['CONFIRMED', 'PREPARING', 'DELIVERING', 'DELIVERED'] } },
            { payment: { status: 'APPROVED' } },
          ],
        },
      });

      if (!todayOrder) {
        return NextResponse.json({ error: 'Debes realizar un pedido hoy y tener el pago confirmado para verificar esta tarea.' }, { status: 400 });
      }
    } else if (isPurchaseTask) {
      // Verify if client purchased any of the target products today
      const reqProductIds: string[] = taskDef.productIds || [];
      const todayPurchase = await prisma.order.findFirst({
        where: {
          clientId: user.id,
          createdAt: { gte: startOfToday },
          OR: [
            { status: { in: ['CONFIRMED', 'PREPARING', 'DELIVERING', 'DELIVERED'] } },
            { payment: { status: 'APPROVED' } },
          ],
          orderItems: {
            some: {
              productId: { in: reqProductIds },
            },
          },
        },
      });

      if (!todayPurchase) {
        return NextResponse.json({ error: 'Aún no has comprado los productos requeridos en un pedido confirmado hoy.' }, { status: 400 });
      }
    } else if (isQuestionTask) {
      if (selectedOptionIndex === undefined || selectedOptionIndex === null) {
        return NextResponse.json({ error: 'Debes seleccionar una respuesta' }, { status: 400 });
      }
      if (Number(selectedOptionIndex) !== Number(taskDef.correctOptionIndex ?? 0)) {
        return NextResponse.json({ error: 'Respuesta incorrecta. ¡Inténtalo de nuevo!' }, { status: 400 });
      }
    }

    // Auto-approve verified tasks
    const nextStatus = TaskStatus.APPROVED;

    // Create completion record & increment points in a transaction
    const completion = await prisma.$transaction(async (tx) => {
      const newCompletion = await tx.taskCompletion.create({
        data: {
          rewardScoreId: score.id,
          taskType,
          pointsEarned,
          evidenceUrl: evidence || 'Verificación automática',
          status: nextStatus,
        },
      });

      await tx.rewardScore.update({
        where: { id: score.id },
        data: {
          weeklyPoints: {
            increment: pointsEarned,
          },
        },
      });

      return newCompletion;
    });

    return NextResponse.json(completion, { status: 201 });
  } catch (error: any) {
    console.error('Error submitting reward task:', error);
    return NextResponse.json({ error: error?.message || 'Internal Server Error' }, { status: 500 });
  }
}
