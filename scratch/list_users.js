const { PrismaClient } = require('@prisma/client');
const dotenv = require('dotenv');

dotenv.config({ path: '.env.local' });
dotenv.config();

const prisma = new PrismaClient();

async function main() {
  const users = await prisma.user.findMany();
  console.log('--- LISTA DE USUARIOS EN BASE DE DATOS (PRISMA) ---');
  if (users.length === 0) {
    console.log('No hay usuarios registrados en la base de datos.');
  } else {
    users.forEach(u => {
      console.log(`ID: ${u.id} | Email: ${u.email} | Nombre: ${u.name || '—'} | Rol: ${u.role} | Activo: ${u.active}`);
    });
  }
}

main()
  .catch(e => {
    console.error('Error:', e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
