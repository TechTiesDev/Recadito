const { Client } = require('pg');
const dotenv = require('dotenv');

dotenv.config({ path: '.env.local' });
dotenv.config();

const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;

async function main() {
  const client = new Client({
    connectionString: connectionString,
    ssl: { rejectUnauthorized: false }
  });

  try {
    await client.connect();
    console.log('Conectado a PostgreSQL.');

    // Cambiar rol de probandordeplataformas25@gmail.com a ADMIN o SELLER
    const emailToUpdate = 'probandordeplataformas25@gmail.com';
    
    const res = await client.query(
      `UPDATE "User" SET role = 'SELLER' WHERE email = $1 RETURNING id, email, role`,
      [emailToUpdate]
    );

    if (res.rows.length > 0) {
      console.log('Usuario actualizado con éxito:', res.rows[0]);
    } else {
      console.log(`No se encontró ningún usuario en la tabla "User" con el email: ${emailToUpdate}`);
    }
  } catch (err) {
    console.error('Error:', err);
  } finally {
    await client.end();
  }
}

main();
