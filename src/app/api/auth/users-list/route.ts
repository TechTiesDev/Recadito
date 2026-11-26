import { NextResponse } from 'next/server';
import { prisma } from '@/modules/core/lib/db';
import { createClient } from '@supabase/supabase-js';

export async function GET() {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
    
    const supabase = createClient(supabaseUrl, supabaseAnonKey);

    const adminEmail = 'admin@recadito.com';
    const adminPass = 'Admin123';

    // Verificamos si ya existe el admin en Prisma
    let dbAdmin = await prisma.user.findFirst({
      where: { email: adminEmail }
    });

    if (!dbAdmin) {
      // Intentamos registrar en Supabase Auth
      const { data, error } = await supabase.auth.signUp({
        email: adminEmail,
        password: adminPass,
      });

      if (!error && data.user) {
        // Creado exitosamente en Auth, lo agregamos en Prisma como ADMIN
        dbAdmin = await prisma.user.create({
          data: {
            id: data.user.id,
            email: adminEmail,
            name: 'Admin',
            role: 'ADMIN',
            active: true
          }
        });
      } else {
        // Si ya existía en Auth pero no en Prisma (o hubo error de confirmación pendiente), intentamos sincronizar
        // buscando si hay un usuario en Auth
        console.warn('Supabase Auth signUp info:', error?.message);
        
        // En caso de que el signup devuelva que el usuario ya existe, intentamos iniciar sesión para obtener el ID,
        // o si es una base limpia, simplemente indicamos el error.
        const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
          email: adminEmail,
          password: adminPass,
        });

        if (!signInError && signInData.user) {
          dbAdmin = await prisma.user.create({
            data: {
              id: signInData.user.id,
              email: adminEmail,
              name: 'Admin',
              role: 'ADMIN',
              active: true
            }
          });
        }
      }
    } else {
      // Si ya existe en la DB pero no tiene rol ADMIN, lo actualizamos
      if (dbAdmin.role !== 'ADMIN') {
        dbAdmin = await prisma.user.update({
          where: { id: dbAdmin.id },
          data: { role: 'ADMIN' }
        });
      }
    }

    // Forzamos la confirmación del email en Supabase Auth usando SQL directo
    try {
      await prisma.$executeRawUnsafe(
        `UPDATE auth.users SET email_confirmed_at = NOW() WHERE email = 'admin@recadito.com'`
      );
    } catch (sqlErr) {
      console.warn('SQL email confirmation warning:', sqlErr);
    }

    const users = await prisma.user.findMany({
      orderBy: { createdAt: 'desc' }
    });

    return NextResponse.json({
      adminAccount: {
        email: adminEmail,
        password: adminPass,
        role: 'ADMIN',
        status: dbAdmin ? 'active' : 'not_created_in_prisma'
      },
      message: "Las contraseñas de otros usuarios están encriptadas por Supabase Auth y no se pueden recuperar, pero podés ver sus emails abajo.",
      databaseUsers: users.map(u => ({
        id: u.id,
        email: u.email,
        name: u.name,
        role: u.role,
        active: u.active,
        createdAt: u.createdAt
      }))
    });
  } catch (err: any) {
    console.error(err);
    return NextResponse.json({ error: err.message || 'Error' }, { status: 500 });
  }
}
