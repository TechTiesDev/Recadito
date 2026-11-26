const { PrismaClient } = require('@prisma/client');
const dotenv = require('dotenv');

dotenv.config({ path: '.env.local' });
dotenv.config();

const prisma = new PrismaClient();

async function main() {
  console.log('Intentando confirmar email del admin en Supabase Auth via SQL...');
  try {
    const result = await prisma.$executeRawUnsafe(
      `UPDATE auth.users SET email_confirmed_at = NOW(), confirmed_at = NOW() WHERE email = 'admin@recadito.com'`
    );
    console.log('Resultado de la consulta SQL (filas afectadas):', result);
  } catch (err) {
    console.error('Error al ejecutar la consulta SQL:', err);
  }
}

main()
  .catch(e => {
    console.error('Fatal Error:', e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
