import { NextResponse } from 'next/server';
import { prisma } from '@/modules/core/lib/db';

export async function GET() {
  const checks: Record<string, 'ok' | 'error'> = {};

  // DB check
  try {
    await prisma.$queryRaw`SELECT 1`;
    checks.database = 'ok';
  } catch {
    checks.database = 'error';
  }

  // Evolution API check (optional)
  const evolutionUrl = process.env.EVOLUTION_API_URL;
  if (evolutionUrl) {
    try {
      const res = await fetch(`${evolutionUrl}/instance/fetchInstances`, {
        headers: { apikey: process.env.EVOLUTION_API_KEY ?? '' },
        signal: AbortSignal.timeout(3000),
      });
      checks.whatsapp = res.ok ? 'ok' : 'error';
    } catch {
      checks.whatsapp = 'error';
    }
  } else {
    checks.whatsapp = 'error'; // no configurado
  }

  const allOk = Object.values(checks).every((v) => v === 'ok');

  return NextResponse.json(
    {
      status: allOk ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      checks,
    },
    { status: allOk ? 200 : 503 }
  );
}
