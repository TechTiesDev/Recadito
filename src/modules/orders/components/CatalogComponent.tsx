import { useState, useEffect } from 'react';
import { useCart } from '../lib/cartStore';
import { Product } from '@prisma/client';
import { Search, ShoppingBag, Plus, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';

export function CatalogComponent() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [categories, setCategories] = useState<string[]>([]);
  const { addItem } = useCart();

  useEffect(() => {
    async function fetchProducts() {
      setLoading(true);
      try {
        const query = new URLSearchParams();
        if (search) query.append('search', search);
        if (selectedCategory && selectedCategory !== 'all') {
          query.append('category', selectedCategory);
        }

        const res = await fetch(`/api/products?${query.toString()}`);
        if (!res.ok) throw new Error('Failed to fetch products');
        const data = await res.json();
        setProducts(data);

        // Extract unique categories for filter tabs (only on initial run or from unfiltered list)
        if (selectedCategory === 'all' && !search) {
          const uniqueCats = Array.from(
            new Set(data.map((p: Product) => p.category).filter(Boolean))
          ) as string[];
          setCategories(uniqueCats);
        }
      } catch (err) {
        console.error(err);
        toast.error('Error al cargar productos');
      } finally {
        setLoading(false);
      }
    }

    const delayDebounce = setTimeout(() => {
      fetchProducts();
    }, 300);

    return () => clearTimeout(delayDebounce);
  }, [search, selectedCategory]);

  const handleAddToCart = (product: Product) => {
    addItem(product);
    toast.success(`Agregado: ${product.name}`, {
      icon: '🛍️',
      style: {
        borderRadius: 'var(--radius-md)',
        background: 'var(--surface)',
        color: 'var(--text-primary)',
      },
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      {/* Search & Category Filter Section */}
      <div 
        className="glass" 
        style={{ 
          padding: '1.5rem', 
          borderRadius: 'var(--radius-lg)', 
          display: 'flex', 
          flexDirection: 'column', 
          gap: '1rem',
          boxShadow: 'var(--shadow-md)' 
        }}
      >
        <div style={{ position: 'relative', width: '100%' }}>
          <Search 
            style={{ 
              position: 'absolute', 
              left: '1rem', 
              top: '50%', 
              transform: 'translateY(-50%)', 
              color: 'var(--text-secondary)',
              width: '18px',
              height: '18px'
            }} 
          />
          <input
            type="text"
            className="input-base"
            placeholder="Buscar delicias, antojos, recaditos..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ paddingLeft: '2.75rem' }}
          />
        </div>

        {/* Category Filter Pills */}
        <div style={{ display: 'flex', gap: '0.5rem', overflowX: 'auto', paddingBottom: '0.25rem' }}>
          <button
            onClick={() => setSelectedCategory('all')}
            className={`btn ${selectedCategory === 'all' ? 'btn-primary' : 'btn-outline'}`}
            style={{ 
              padding: '0.5rem 1.25rem', 
              fontSize: '0.9rem',
              borderRadius: 'var(--radius-full)',
              borderWidth: '1px'
            }}
          >
            Todos
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`btn ${selectedCategory === cat ? 'btn-primary' : 'btn-outline'}`}
              style={{ 
                padding: '0.5rem 1.25rem', 
                fontSize: '0.9rem',
                borderRadius: 'var(--radius-full)',
                borderWidth: '1px'
              }}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Products Grid */}
      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '4rem' }}>
          <div style={{
            width: '40px',
            height: '40px',
            border: '4px solid var(--primary-light)',
            borderTop: '4px solid var(--primary)',
            borderRadius: '50%',
            animation: 'spin 1s linear infinite'
          }} />
          <style>{`
            @keyframes spin {
              0% { transform: rotate(0deg); }
              100% { transform: rotate(360deg); }
            }
          `}</style>
        </div>
      ) : products.length === 0 ? (
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          style={{ 
            textAlign: 'center', 
            padding: '4rem 2rem', 
            backgroundColor: 'var(--surface)', 
            borderRadius: 'var(--radius-lg)' 
          }}
        >
          <ShoppingBag style={{ width: '48px', height: '48px', color: 'var(--text-secondary)', marginBottom: '1rem' }} />
          <h3 style={{ color: 'var(--text-primary)', marginBottom: '0.5rem' }}>No encontramos productos</h3>
          <p style={{ color: 'var(--text-secondary)' }}>Intenta cambiar los filtros o el término de búsqueda.</p>
        </motion.div>
      ) : (
        <motion.div 
          layout
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
            gap: '2rem'
          }}
        >
          <AnimatePresence mode="popLayout">
            {products.map((product) => (
              <motion.div
                layout
                key={product.id}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                whileHover={{ y: -6 }}
                transition={{ duration: 0.2 }}
                className="card"
                style={{ 
                  display: 'flex', 
                  flexDirection: 'column', 
                  height: '100%', 
                  padding: 0,
                  overflow: 'hidden',
                  position: 'relative'
                }}
              >
                {/* Product Image or Fallback Gradient */}
                <div style={{ 
                  height: '180px', 
                  width: '100%', 
                  position: 'relative',
                  background: 'linear-gradient(135deg, var(--primary-light) 0%, var(--secondary-light) 100%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  {product.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img 
                      src={product.imageUrl} 
                      alt={product.name} 
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <Sparkles style={{ width: '36px', height: '36px', color: 'white', opacity: 0.8 }} />
                  )}
                  {product.category && (
                    <span 
                      className="badge badge-warning" 
                      style={{ 
                        position: 'absolute', 
                        top: '1rem', 
                        left: '1rem', 
                        fontSize: '0.75rem',
                        boxShadow: 'var(--shadow-sm)'
                      }}
                    >
                      {product.category}
                    </span>
                  )}
                  {/* Stock Alert Badges */}
                  {(product as any).stockConfig && (product as any).stockConfig.currentStock <= 0 && (
                    <span 
                      className="badge badge-error" 
                      style={{ 
                        position: 'absolute', 
                        top: '1rem', 
                        right: '1rem', 
                        fontSize: '0.75rem',
                        boxShadow: 'var(--shadow-sm)',
                        backgroundColor: 'var(--error)',
                        color: 'white'
                      }}
                    >
                      Agotado
                    </span>
                  )}
                  {(product as any).stockConfig && (product as any).stockConfig.currentStock > 0 && (product as any).stockConfig.currentStock <= (product as any).stockConfig.minStock && (
                    <span 
                      className="badge badge-warning" 
                      style={{ 
                        position: 'absolute', 
                        top: '1rem', 
                        right: '1rem', 
                        fontSize: '0.75rem',
                        boxShadow: 'var(--shadow-sm)',
                        backgroundColor: 'var(--accent)',
                        color: 'var(--text-primary)'
                      }}
                    >
                      ¡Últimas {(product as any).stockConfig.currentStock}!
                    </span>
                  )}
                </div>

                {/* Card Body */}
                <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', flex: 1, gap: '0.5rem' }}>
                  <h3 style={{ fontSize: '1.2rem', color: 'var(--text-primary)', fontWeight: 600 }}>
                    {product.name}
                  </h3>
                  
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', paddingTop: '0.5rem' }}>
                    <span style={{ fontSize: '1.3rem', fontWeight: 700, color: 'var(--primary)' }}>
                      ${product.price.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                    </span>
                    
                    {(product as any).stockConfig && (product as any).stockConfig.currentStock <= 0 ? (
                      <button
                        className="btn"
                        disabled
                        style={{ 
                          padding: '0.5rem 1rem', 
                          borderRadius: 'var(--radius-md)', 
                          fontSize: '0.85rem',
                          backgroundColor: 'var(--text-secondary)',
                          color: 'white',
                          cursor: 'not-allowed',
                          opacity: 0.6
                        }}
                      >
                        Agotado
                      </button>
                    ) : (
                      <button
                        onClick={() => handleAddToCart(product)}
                        className="btn btn-primary"
                        style={{ 
                          padding: '0.5rem 1rem', 
                          borderRadius: 'var(--radius-md)', 
                          gap: '0.25rem',
                          fontSize: '0.85rem'
                        }}
                      >
                        <Plus style={{ width: '16px', height: '16px' }} />
                        Agregar
                      </button>
                    )}
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </motion.div>
      )}
    </div>
  );
}
