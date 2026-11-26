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
    const res: any = await prisma.$queryRawUnsafe(`SELECT id, email, raw_user_meta_data FROM auth.users`);
    console.log("AUTH.USERS data:", JSON.stringify(res, null, 2));

    // Try to update one user to see if it fails
    if (res.length > 0) {
      const u = res[0];
      const roleStr = JSON.stringify('TEST_ROLE');
      console.log(`Attempting to update ${u.email}...`);
      await prisma.$executeRawUnsafe(
        `UPDATE auth.users SET raw_user_meta_data = jsonb_set(COALESCE(raw_user_meta_data, '{}'::jsonb), '{role}', $1::jsonb) WHERE id = $2::uuid`,
        roleStr,
        u.id
      );
      console.log('Update successful!');
      const resAfter: any = await prisma.$queryRawUnsafe(`SELECT raw_user_meta_data FROM auth.users WHERE id = $1::uuid`, u.id);
      console.log('After update:', JSON.stringify(resAfter, null, 2));
    }
  } catch (err) {
    console.error("SQL Error:", err);
  }
}

main().finally(async () => {
  await prisma.$disconnect();
  await pool.end();
});
