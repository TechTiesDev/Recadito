import { redirect } from 'next/navigation';
import { getOrCreateUser } from '@/modules/core/lib/auth';
import { Navbar } from '@/modules/core/components/Navbar';
import { CartDrawer } from '@/modules/orders/components/CartDrawer';

export default async function ClientLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getOrCreateUser();

  if (!user) {
    redirect('/');
  }

  if (user.role === 'SELLER' || user.role === 'ADMIN') {
    redirect('/dashboard');
  }

  if (user.role === 'DELIVERY') {
    redirect('/delivery');
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <CartDrawer />
      <main className="flex-1 container mx-auto px-4 py-8">
        {children}
      </main>
    </div>
  );
}
