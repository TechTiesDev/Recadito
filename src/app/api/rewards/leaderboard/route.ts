export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/modules/core/lib/db';

// ISO 8601 week number helper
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
    const { year, week } = getISOWeekAndYear(new Date());

    const leaderboard = await prisma.rewardScore.findMany({
      where: {
        weekNumber: week,
        year: year,
      },
      include: {
        user: {
          select: {
            name: true,
            email: true,
          },
        },
      },
      orderBy: {
        weeklyPoints: 'desc',
      },
    });

    return NextResponse.json(leaderboard);
  } catch (error) {
    console.error('Error fetching leaderboard:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
