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
  const orders = await prisma.order.findMany({
    select: {
      id: true,
      address: true,
      lat: true,
      lng: true,
      status: true,
      client: { select: { email: true, name: true } }
    }
  });
  console.log("ALL ORDERS IN DB:");
  console.log(JSON.stringify(orders, null, 2));
}

main().finally(async () => {
  await prisma.$disconnect();
  await pool.end();
});
