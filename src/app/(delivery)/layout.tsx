import { redirect } from 'next/navigation';
import { getOrCreateUser } from '@/modules/core/lib/auth';
import { DeliveryHeader } from './DeliveryHeader';

export default async function DeliveryLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getOrCreateUser();

  if (!user) {
    redirect('/');
  }

  if (user.role !== 'DELIVERY' && user.role !== 'SELLER' && user.role !== 'ADMIN') {
    redirect('/catalog');
  }

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--bg-color)' }}>
      <DeliveryHeader />
      <main className="flex-1 container mx-auto px-4 py-6" style={{ maxWidth: '1200px' }}>
        {children}
      </main>
    </div>
  );
}
