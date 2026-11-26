import { createClient } from './supabase/server';
import { prisma } from './db';
import { Role } from '@prisma/client';

export async function getSessionUser() {
  try {
    const supabase = await createClient();
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) return null;
    return user;
  } catch (err) {
    return null;
  }
}

export async function getOrCreateUser() {
  const sUser = await getSessionUser();
  if (!sUser) return null;

  try {
    let dbUser = await prisma.user.findUnique({
      where: { id: sUser.id },
    });

    if (!dbUser) {
      const initialRole = sUser.email === 'admin@recadito.com' ? Role.ADMIN : Role.CLIENT;
      dbUser = await prisma.user.create({
        data: {
          id: sUser.id,
          email: sUser.email!,
          name: sUser.user_metadata?.name || sUser.user_metadata?.full_name || sUser.email?.split('@')[0],
          role: initialRole,
        },
      });
      await syncSupabaseAuthRole(sUser.id, initialRole);
    } else if (sUser.email === 'admin@recadito.com' && dbUser.role !== Role.ADMIN) {
      dbUser = await setUserRole(sUser.id, Role.ADMIN);
    }
    return dbUser;
  } catch (error) {
    console.error('Error synchronizing user with Prisma:', error);
    return null;
  }
}

async function syncSupabaseAuthRole(userId: string, role: Role) {
  try {
    const roleJson = JSON.stringify(role);
    await prisma.$executeRawUnsafe(
      `UPDATE auth.users SET 
        raw_user_meta_data = jsonb_set(COALESCE(raw_user_meta_data, '{}'::jsonb), '{role}', $1::jsonb),
        raw_app_meta_data = jsonb_set(COALESCE(raw_app_meta_data, '{}'::jsonb), '{role}', $1::jsonb)
       WHERE id = $2::uuid`,
      roleJson,
      userId
    );
  } catch (err) {
    console.warn('Warning syncing role to auth.users:', err);
  }
}

export async function setUserRole(userId: string, role: Role) {
  const updated = await prisma.user.update({
    where: { id: userId },
    data: { role },
  });
  await syncSupabaseAuthRole(userId, role);
  return updated;
}
