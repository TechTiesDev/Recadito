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
  try {
    const users = await prisma.user.findMany({
      select: { id: true, email: true, role: true }
    });
    console.log("PRISMA USERS:", JSON.stringify(users, null, 2));

    const authUsers: any = await prisma.$queryRawUnsafe(`SELECT id, email, raw_user_meta_data FROM auth.users`);
    console.log("AUTH.USERS:", JSON.stringify(authUsers, null, 2));
  } catch (err) {
    console.error("SQL Error:", err);
  }
}

main().finally(async () => {
  await prisma.$disconnect();
  await pool.end();
});
