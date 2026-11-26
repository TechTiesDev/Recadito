'use client';

import { CatalogComponent } from '@/modules/orders/components/CatalogComponent';

export default function CatalogPage() {
  return (
    <div style={{ padding: '1rem 0' }}>
      <header style={{ marginBottom: '2rem' }}>
        <h1 style={{ fontSize: '2.5rem', color: 'var(--text-primary)', marginBottom: '0.5rem', fontFamily: 'var(--font-heading)' }}>
          Catálogo del Día
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '1.1rem' }}>
          Elige tus productos favoritos y haz tu pedido en segundos.
        </p>
      </header>

      <CatalogComponent />
    </div>
  );
}
