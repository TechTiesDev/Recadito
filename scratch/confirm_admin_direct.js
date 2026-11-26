const { Client } = require('pg');
const dotenv = require('dotenv');

dotenv.config({ path: '.env.local' });
dotenv.config();

const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;

async function main() {
  console.log('Conectando a PostgreSQL usando:', connectionString.replace(/:[^:@]+@/, ':****@')); // Hide password in logs
  
  const client = new Client({
    connectionString: connectionString,
    ssl: { rejectUnauthorized: false } // Required for Supabase connections from Node
  });

  try {
    await client.connect();
    console.log('Conectado con éxito.');

    // 1. Verificar si el usuario existe en auth.users
    const checkRes = await client.query("SELECT id, email, email_confirmed_at, confirmed_at FROM auth.users WHERE email = 'admin@recadito.com'");
    if (checkRes.rows.length === 0) {
      console.log('El usuario admin@recadito.com NO existe todavía en auth.users de Supabase Auth.');
      return;
    }

    console.log('Usuario encontrado en auth.users:', checkRes.rows[0]);

    // 2. Ejecutar la confirmación (solo email_confirmed_at ya que confirmed_at es generada automáticamente)
    const updateRes = await client.query("UPDATE auth.users SET email_confirmed_at = NOW() WHERE email = 'admin@recadito.com'");
    console.log('UPDATE ejecutado. Filas afectadas:', updateRes.rowCount);

    // 3. Volver a verificar
    const checkResAfter = await client.query("SELECT id, email, email_confirmed_at, confirmed_at FROM auth.users WHERE email = 'admin@recadito.com'");
    console.log('Estado actual tras el UPDATE:', checkResAfter.rows[0]);

  } catch (err) {
    console.error('Error durante la ejecución:', err);
  } finally {
    await client.end();
  }
}

main();
