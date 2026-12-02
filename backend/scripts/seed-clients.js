const { getDb } = require('../src/core/database');
const { hashPassword } = require('../src/core/crypto');
const { uuidv7 } = require('../src/core/uuidv7');

const FAKE_CLIENTS = [
  {
    nombre: 'Camila Pérez',
    email: 'camila.perez@prueba.com',
    telefono: '+54 9 3563 410001',
    direccion: 'Av. San Martín 320, Balnearia',
  },
  {
    nombre: 'Lucas Fernández',
    email: 'lucas.fernandez@prueba.com',
    telefono: '+54 9 3563 410002',
    direccion: 'Belgrano 540, Balnearia',
  },
  {
    nombre: 'Sofía Gómez',
    email: 'sofia.gomez@prueba.com',
    telefono: '+54 9 3563 410003',
    direccion: 'Sarmiento 180, Balnearia',
  },
  {
    nombre: 'Martín López',
    email: 'martin.lopez@prueba.com',
    telefono: '+54 9 3563 410004',
    direccion: 'Mitre 710, Balnearia',
  },
  {
    nombre: 'Valentina Díaz',
    email: 'valentina.diaz@prueba.com',
    telefono: '+54 9 3563 410005',
    direccion: 'Rivadavia 290, Balnearia',
  },
];

function seedFakeClients() {
  const db = getDb();
  const empresas = db.prepare('SELECT id, nombre FROM empresas WHERE activo = 1').all();
  if (empresas.length === 0) {
    console.log('No hay empresas activas para asociar clientes ficticios.');
    return;
  }

  const targetEmpresa = empresas[0];
  const now = new Date().toISOString();
  const passHash = hashPassword('cliente123');
  const results = [];

  for (const c of FAKE_CLIENTS) {
    const existing = db
      .prepare('SELECT id FROM usuarios WHERE LOWER(email) = ?')
      .get(c.email.toLowerCase());

    if (existing) {
      db.prepare(`
        UPDATE usuarios
        SET empresa_id = ?, nombre = ?, telefono = ?, direccion = ?, password_hash = ?, rol = 'CLIENTE', activo = 1, actualizado_en = ?
        WHERE id = ?
      `).run(targetEmpresa.id, c.nombre, c.telefono, c.direccion, passHash, now, existing.id);
      results.push({ ...c, status: 'updated' });
    } else {
      db.prepare(`
        INSERT INTO usuarios
          (id, empresa_id, nombre, username, email, telefono, direccion, password_hash, rol, activo, creado_en, actualizado_en)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'CLIENTE', 1, ?, ?)
      `).run(
        uuidv7(),
        targetEmpresa.id,
        c.nombre,
        c.email,
        c.email,
        c.telefono,
        c.direccion,
        passHash,
        now,
        now
      );
      results.push({ ...c, status: 'created' });
    }
  }

  console.log(`Clientes listos para "${targetEmpresa.nombre}" (clave: cliente123):`, results.length);
}

seedFakeClients();
