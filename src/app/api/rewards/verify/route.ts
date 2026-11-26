export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/modules/core/lib/db';
import { getOrCreateUser } from '@/modules/core/lib/auth';
import { Role, TaskStatus } from '@prisma/client';

export async function GET() {
  try {
    const user = await getOrCreateUser();
    if (!user || (user.role !== Role.SELLER && user.role !== Role.ADMIN)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const pendingTasks = await prisma.taskCompletion.findMany({
      where: {
        status: TaskStatus.PENDING,
      },
      include: {
        rewardScore: {
          include: {
            user: {
              select: {
                name: true,
                email: true,
              },
            },
          },
        },
      },
      orderBy: { completedAt: 'desc' },
    });

    return NextResponse.json(pendingTasks);
  } catch (error) {
    console.error('Error fetching pending verifications:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getOrCreateUser();
    if (!user || (user.role !== Role.SELLER && user.role !== Role.ADMIN)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { taskCompletionId, approve } = body;

    if (!taskCompletionId) {
      return NextResponse.json({ error: 'Missing taskCompletionId' }, { status: 400 });
    }

    const existingCompletion = await prisma.taskCompletion.findUnique({
      where: { id: taskCompletionId },
      include: { rewardScore: true },
    });

    if (!existingCompletion) {
      return NextResponse.json({ error: 'Task completion record not found' }, { status: 404 });
    }

    if (existingCompletion.status !== TaskStatus.PENDING) {
      return NextResponse.json({ error: 'Task is already verified' }, { status: 400 });
    }

    const nextStatus = approve ? TaskStatus.APPROVED : TaskStatus.REJECTED;

    const result = await prisma.$transaction(async (tx) => {
      // 1. Update task completion status
      const updated = await tx.taskCompletion.update({
        where: { id: taskCompletionId },
        data: {
          status: nextStatus,
        },
      });

      // 2. If approved, add points to the user's weekly reward score
      if (approve) {
        await tx.rewardScore.update({
          where: { id: existingCompletion.rewardScoreId },
          data: {
            weeklyPoints: {
              increment: existingCompletion.pointsEarned,
            },
          },
        });
      }

      return updated;
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error('Error verifying task completion:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
