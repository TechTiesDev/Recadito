import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  const updated = await prisma.order.update({
    where: { id: 'cmsrkd93c0000bwuf76x9piph' },
    data: {
      lat: -31.0125,
      lng: -62.6700,
      address: '156, Mitre, Balnearia, Córdoba, Argentina',
    },
  });
  console.log("Updated order coordinates:", updated.id, updated.lat, updated.lng);
}

main().finally(async () => {
  await prisma.$disconnect();
  await pool.end();
});
