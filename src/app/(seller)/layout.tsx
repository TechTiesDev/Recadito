import { redirect } from 'next/navigation';
import { getOrCreateUser } from '@/modules/core/lib/auth';
import { Sidebar } from '@/modules/core/components/Sidebar';

export default async function SellerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getOrCreateUser();

  if (!user) {
    redirect('/');
  }

  if (user.role !== 'SELLER' && user.role !== 'ADMIN') {
    redirect('/catalog');
  }

  return (
    <div className="flex min-h-screen bg-gray-50 respons-layout">
      <Sidebar />
      <main className="flex-1 p-8 mobile-main overflow-y-auto">
        <div className="max-w-7xl mx-auto">
          {children}
        </div>
      </main>

      <style>{`
        @media (max-width: 768px) {
          .respons-layout {
            flex-direction: column;
          }
          .mobile-main {
            padding: 1.5rem !important;
            margin-top: 3.5rem; /* Margen para no solaparse con el botón hamburguesa */
          }
        }
      `}</style>
    </div>
  );
}
