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
    const email = 'delivery@recadito.com';
    let targetUser = await prisma.user.findUnique({ where: { email } });
    if (!targetUser) throw new Error("No user found in Prisma");

    console.log(`Setting role to DELIVERY for ${email}...`);
    const updated = await prisma.user.update({
      where: { id: targetUser.id },
      data: { role: 'DELIVERY' },
    });
    console.log("Prisma updated:", updated);

    const roleJson = JSON.stringify('DELIVERY');
    await prisma.$executeRawUnsafe(
      `UPDATE auth.users SET 
        raw_user_meta_data = jsonb_set(COALESCE(raw_user_meta_data, '{}'::jsonb), '{role}', $1::jsonb),
        raw_app_meta_data = jsonb_set(COALESCE(raw_app_meta_data, '{}'::jsonb), '{role}', $1::jsonb)
       WHERE id = $2::uuid`,
      roleJson,
      targetUser.id
    );
    console.log("auth.users updated via SQL!");

    const check = await prisma.$queryRawUnsafe(`SELECT raw_user_meta_data FROM auth.users WHERE id = $1::uuid`, targetUser.id);
    console.log("auth.users after update:", JSON.stringify(check, null, 2));

  } catch (err) {
    console.error("Error:", err);
  }
}

main().finally(async () => {
  await prisma.$disconnect();
  await pool.end();
});
