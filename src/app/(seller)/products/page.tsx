'use client';

import { useState, useEffect } from 'react';
import { Plus, Edit, Trash2, Upload, FileText, Check, AlertCircle, X, Sparkles, Package, Search, RefreshCw, Minus, AlertTriangle, Layers } from 'lucide-react';
import toast, { Toaster } from 'react-hot-toast';
import { motion, AnimatePresence } from 'framer-motion';
import Papa from 'papaparse';

export default function SellerProductsPage() {
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<any>(null);

  // Search & Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [activeTab, setActiveTab] = useState<'all' | 'low_stock' | 'inactive'>('all');

  // Inline Stock Edit State: productId -> { currentStock, minStock }
  const [editedStock, setEditedStock] = useState<Record<string, { currentStock: string; minStock: string }>>({});
  const [updatingStockId, setUpdatingStockId] = useState<string | null>(null);

  // Form states for Product Modal
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [currentStock, setCurrentStock] = useState('');
  const [minStock, setMinStock] = useState('');

  // Fetch products including inactive ones
  const fetchProducts = async () => {
    try {
      const res = await fetch('/api/products?includeInactive=true');
      if (!res.ok) throw new Error('Failed to fetch products');
      const data = await res.json();
      setProducts(data);

      // Initialize inline edited stock values
      const initialStock: Record<string, { currentStock: string; minStock: string }> = {};
      data.forEach((p: any) => {
        initialStock[p.id] = {
          currentStock: p.stockConfig?.currentStock?.toString() ?? '0',
          minStock: p.stockConfig?.minStock?.toString() ?? '0',
        };
      });
      setEditedStock(initialStock);
    } catch (err) {
      console.error(err);
      toast.error('Error al cargar catálogo e inventario');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts();
  }, []);

  // Modal Handlers
  const openAddModal = () => {
    setEditingProduct(null);
    setName('');
    setPrice('');
    setCategory('');
    setImageUrl('');
    setCurrentStock('10');
    setMinStock('3');
    setShowModal(true);
  };

  const openEditModal = (product: any) => {
    setEditingProduct(product);
    setName(product.name);
    setPrice(product.price.toString());
    setCategory(product.category || '');
    setImageUrl(product.imageUrl || '');
    setCurrentStock(product.stockConfig?.currentStock?.toString() ?? '0');
    setMinStock(product.stockConfig?.minStock?.toString() ?? '0');
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || isNaN(Number(price))) {
      toast.error('Verifica los campos obligatorios');
      return;
    }

    const payload = {
      name,
      price: Number(price),
      category: category || undefined,
      imageUrl: imageUrl || undefined,
      currentStock: currentStock !== '' ? Number(currentStock) : 0,
      minStock: minStock !== '' ? Number(minStock) : 0,
    };

    try {
      const url = editingProduct ? `/api/products/${editingProduct.id}` : '/api/products';
      const method = editingProduct ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) throw new Error('Error al guardar producto');

      toast.success(editingProduct ? 'Producto e inventario actualizados' : 'Producto creado con stock');
      setShowModal(false);
      fetchProducts();
    } catch (err) {
      console.error(err);
      toast.error('No se pudo guardar el producto');
    }
  };

  const handleToggleActive = async (product: any) => {
    const newActiveState = !product.active;
    try {
      const res = await fetch(`/api/products/${product.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: newActiveState }),
      });
      if (!res.ok) throw new Error('Failed to update status');
      toast.success(newActiveState ? 'Producto activado' : 'Producto desactivado');
      fetchProducts();
    } catch (err) {
      console.error(err);
      toast.error('No se pudo cambiar el estado del producto');
    }
  };

  const handleDeleteProduct = async (product: any) => {
    if (!confirm(`¿Estás seguro de que deseas eliminar permanentemente "${product.name}"?`)) return;

    try {
      const res = await fetch(`/api/products/${product.id}?permanent=true`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Error al eliminar producto');
      const data = await res.json();
      toast.success(data.message || 'Producto eliminado');
      fetchProducts();
    } catch (err) {
      console.error(err);
      toast.error('No se pudo eliminar el producto');
    }
  };

  // Inline Stock Edit Handlers
  const handleStockInputChange = (productId: string, field: 'currentStock' | 'minStock', value: string) => {
    setEditedStock(prev => ({
      ...prev,
      [productId]: {
        ...prev[productId],
        [field]: value
      }
    }));
  };

  const handleQuickAdjustStock = (productId: string, delta: number) => {
    const currentVal = Number(editedStock[productId]?.currentStock || 0);
    const newVal = Math.max(0, currentVal + delta);
    handleStockInputChange(productId, 'currentStock', newVal.toString());
  };

  const handleSaveStock = async (productId: string) => {
    const edits = editedStock[productId];
    if (!edits) return;

    const currentStockNum = Number(edits.currentStock);
    const minStockNum = Number(edits.minStock);

    if (isNaN(currentStockNum) || isNaN(minStockNum) || currentStockNum < 0 || minStockNum < 0) {
      toast.error('Los valores de stock deben ser números mayores o iguales a 0');
      return;
    }

    setUpdatingStockId(productId);
    try {
      const res = await fetch('/api/stock', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId,
          currentStock: currentStockNum,
          minStock: minStockNum,
        }),
      });

      if (!res.ok) throw new Error('Failed to save stock');

      toast.success('Stock guardado');
      fetchProducts();
    } catch (err) {
      console.error(err);
      toast.error('Error al actualizar el stock');
    } finally {
      setUpdatingStockId(null);
    }
  };

  // CSV Import logic
  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        const parsed = results.data.map((row: any) => ({
          name: row.nombre || row.name || row.Nombre,
          price: Number(row.precio || row.price || row.Precio),
          category: row.categoria || row.category || row.Categoría || row.Categoria,
          imageUrl: row.imagen || row.imageUrl || row.image_url || row.Imagen,
          currentStock: row.stock || row.currentStock || row.Stock ? Number(row.stock || row.currentStock || row.Stock) : 10,
          minStock: row.stock_minimo || row.minStock || row.MinStock ? Number(row.stock_minimo || row.minStock || row.MinStock) : 3,
        }));

        const valid = parsed.filter(p => p.name && !isNaN(p.price));

        if (valid.length === 0) {
          toast.error('No se encontraron filas válidas. Columnas requeridas: nombre, precio.');
          return;
        }

        try {
          const res = await fetch('/api/products', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(valid),
          });

          if (!res.ok) throw new Error('Failed to import');
          const data = await res.json();
          toast.success(`Se importaron ${data.count || valid.length} productos con éxito.`);
          fetchProducts();
        } catch (err) {
          console.error(err);
          toast.error('Error al importar productos');
        }
      },
    });
  };

  // Categories list
  const categoriesList = Array.from(new Set(products.map(p => p.category).filter(Boolean)));

  // Filtered Products Calculation
  const filteredProducts = products.filter((product) => {
    // Tab Filter
    if (activeTab === 'inactive' && product.active) return false;
    if (activeTab !== 'inactive' && !product.active) return false;

    const currStock = product.stockConfig?.currentStock ?? 0;
    const mStock = product.stockConfig?.minStock ?? 0;

    if (activeTab === 'low_stock' && currStock > mStock && currStock > 0) return false;

    // Category Filter
    if (selectedCategory !== 'all' && product.category !== selectedCategory) return false;

    // Search term filter
    if (searchTerm && !product.name.toLowerCase().includes(searchTerm.toLowerCase())) return false;

    return true;
  });

  // Summary Metrics
  const activeProducts = products.filter(p => p.active);
  const outOfStockCount = activeProducts.filter(p => (p.stockConfig?.currentStock ?? 0) <= 0).length;
  const lowStockCount = activeProducts.filter(p => {
    const s = p.stockConfig?.currentStock ?? 0;
    const m = p.stockConfig?.minStock ?? 0;
    return s > 0 && s <= m;
  }).length;
  const normalStockCount = activeProducts.length - outOfStockCount - lowStockCount;

  const getStockBadge = (product: any) => {
    const config = product.stockConfig;
    if (!config) return null;
    if (config.currentStock <= 0) {
      return { color: 'var(--error)', label: '🔴 Agotado (0)', bg: 'rgba(231, 76, 60, 0.12)' };
    }
    if (config.currentStock <= config.minStock) {
      return { color: '#d35400', label: `🟡 Stock Bajo (${config.currentStock})`, bg: 'rgba(241, 196, 15, 0.15)' };
    }
    return null; // Remove badge for normal stock
  };

  return (
    <div style={{ padding: '1rem 0', display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      <Toaster position="top-center" />

      {/* Page Header */}
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '2.5rem', color: 'var(--text-primary)', marginBottom: '0.5rem', fontFamily: 'var(--font-heading)' }}>
            Productos e Inventario
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '1.1rem' }}>
            Administra tu catálogo de productos y controla las existencias de stock en un solo lugar.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <label className="btn btn-outline" style={{ cursor: 'pointer', gap: '0.5rem', fontSize: '0.9rem' }}>
            <Upload style={{ width: '16px', height: '16px' }} />
            Importar CSV
            <input 
              type="file" 
              accept=".csv" 
              onChange={handleCsvUpload} 
              style={{ display: 'none' }} 
            />
          </label>

          <button onClick={openAddModal} className="btn btn-primary" style={{ gap: '0.5rem', fontSize: '0.9rem' }}>
            <Plus style={{ width: '18px', height: '18px' }} />
            Nuevo Producto
          </button>
        </div>
      </header>

      {/* Summary Metrics Bar */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
        <div className="card" style={{ padding: '1.25rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div style={{ padding: '0.75rem', borderRadius: 'var(--radius-md)', backgroundColor: 'var(--primary-light)', color: 'var(--primary)' }}>
            <Package style={{ width: '24px', height: '24px' }} />
          </div>
          <div>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Total Productos</span>
            <h3 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)' }}>{activeProducts.length}</h3>
          </div>
        </div>

        <div className="card" style={{ padding: '1.25rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div style={{ padding: '0.75rem', borderRadius: 'var(--radius-md)', backgroundColor: 'rgba(46, 204, 113, 0.15)', color: '#27ae60' }}>
            <Check style={{ width: '24px', height: '24px' }} />
          </div>
          <div>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Stock Normal</span>
            <h3 style={{ fontSize: '1.5rem', fontWeight: 700, color: '#27ae60' }}>{normalStockCount}</h3>
          </div>
        </div>

        <div className="card" style={{ padding: '1.25rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div style={{ padding: '0.75rem', borderRadius: 'var(--radius-md)', backgroundColor: 'rgba(241, 196, 15, 0.15)', color: '#d35400' }}>
            <AlertTriangle style={{ width: '24px', height: '24px' }} />
          </div>
          <div>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Stock Bajo</span>
            <h3 style={{ fontSize: '1.5rem', fontWeight: 700, color: '#d35400' }}>{lowStockCount}</h3>
          </div>
        </div>

        <div className="card" style={{ padding: '1.25rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div style={{ padding: '0.75rem', borderRadius: 'var(--radius-md)', backgroundColor: 'rgba(231, 76, 60, 0.15)', color: 'var(--error)' }}>
            <X style={{ width: '24px', height: '24px' }} />
          </div>
          <div>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Agotados</span>
            <h3 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--error)' }}>{outOfStockCount}</h3>
          </div>
        </div>
      </div>

      {/* Navigation Tabs & Search Controls */}
      <div className="card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          {/* Tab Selector */}
          <div style={{ display: 'flex', gap: '0.5rem', backgroundColor: 'var(--surface-hover)', padding: '0.25rem', borderRadius: 'var(--radius-md)' }}>
            <button
              onClick={() => setActiveTab('all')}
              className="btn"
              style={{
                padding: '0.4rem 1rem',
                fontSize: '0.85rem',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: activeTab === 'all' ? 'var(--primary)' : 'transparent',
                color: activeTab === 'all' ? 'var(--text-inverse)' : 'var(--text-secondary)',
                fontWeight: activeTab === 'all' ? 600 : 500,
              }}
            >
              📦 Todos los Productos ({activeProducts.length})
            </button>
            <button
              onClick={() => setActiveTab('low_stock')}
              className="btn"
              style={{
                padding: '0.4rem 1rem',
                fontSize: '0.85rem',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: activeTab === 'low_stock' ? 'var(--primary)' : 'transparent',
                color: activeTab === 'low_stock' ? 'var(--text-inverse)' : 'var(--text-secondary)',
                fontWeight: activeTab === 'low_stock' ? 600 : 500,
              }}
            >
              ⚠️ Stock Bajo / Agotado ({lowStockCount + outOfStockCount})
            </button>
            <button
              onClick={() => setActiveTab('inactive')}
              className="btn"
              style={{
                padding: '0.4rem 1rem',
                fontSize: '0.85rem',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: activeTab === 'inactive' ? 'var(--primary)' : 'transparent',
                color: activeTab === 'inactive' ? 'var(--text-inverse)' : 'var(--text-secondary)',
                fontWeight: activeTab === 'inactive' ? 600 : 500,
              }}
            >
              ⚙️ Inactivos ({products.length - activeProducts.length})
            </button>
          </div>

          {/* Category Filter */}
          {categoriesList.length > 0 && (
            <select
              className="input-base"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              style={{ width: 'auto', padding: '0.4rem 0.8rem', fontSize: '0.85rem' }}
            >
              <option value="all">Todas las Categorías</option>
              {categoriesList.map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          )}
        </div>

        {/* Search Bar */}
        <div style={{ position: 'relative', width: '100%' }}>
          <Search style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)', width: '18px', height: '18px' }} />
          <input
            type="text"
            className="input-base"
            placeholder="Buscar por nombre de producto..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{ paddingLeft: '2.75rem' }}
          />
        </div>
      </div>

      {/* CSV Template Info Note */}
      <div className="glass" style={{ padding: '1rem 1.25rem', borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', gap: '0.75rem', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
        <AlertCircle style={{ color: 'var(--primary)', flexShrink: 0, width: '18px', height: '18px' }} />
        <span>
          <strong>Importación CSV:</strong> Puedes importar productos masivamente usando las columnas <code>nombre</code>, <code>precio</code>, <code>categoria</code>, <code>stock</code> y <code>stock_minimo</code>.
        </span>
      </div>

      {/* Unified Product & Inventory Grid */}
      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '5rem' }}>
          <div style={{
            width: '40px',
            height: '40px',
            border: '4px solid var(--primary-light)',
            borderTop: '4px solid var(--primary)',
            borderRadius: '50%',
            animation: 'spin 1s linear infinite'
          }} />
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '5rem 2rem', boxShadow: 'var(--shadow-sm)' }}>
          <FileText style={{ width: '64px', height: '64px', color: 'var(--text-secondary)', marginBottom: '1rem', opacity: 0.5 }} />
          <h2 style={{ color: 'var(--text-primary)', marginBottom: '0.5rem' }}>Sin productos en este filtro</h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem' }}>No se encontraron productos que coincidan con la búsqueda o categoría elegida.</p>
          <button onClick={openAddModal} className="btn btn-primary">Crear nuevo producto</button>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '1.5rem' }}>
          {filteredProducts.map((product) => {
            const badge = getStockBadge(product);
            const edits = editedStock[product.id] || { currentStock: '0', minStock: '0' };
            const isStockChanged = edits.currentStock !== (product.stockConfig?.currentStock?.toString() ?? '0') ||
                                   edits.minStock !== (product.stockConfig?.minStock?.toString() ?? '0');
            const isSavingStock = updatingStockId === product.id;

            return (
              <div 
                key={product.id}
                className="card"
                style={{
                  padding: 0,
                  overflow: 'hidden',
                  display: 'flex',
                  flexDirection: 'column',
                  height: '100%',
                  opacity: product.active ? 1 : 0.65,
                  position: 'relative',
                  borderTop: badge ? `4px solid ${badge.color}` : 'none'
                }}
              >
                {/* Thumbnail & Badges Header */}
                <div style={{
                  height: '150px',
                  width: '100%',
                  position: 'relative',
                  background: 'linear-gradient(135deg, var(--secondary-light) 0%, var(--primary-light) 100%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  {product.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={product.imageUrl} alt={product.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <Package style={{ width: '36px', height: '36px', color: 'white', opacity: 0.8 }} />
                  )}

                  {product.category && (
                    <span className="badge badge-warning" style={{ position: 'absolute', top: '0.75rem', left: '0.75rem', fontSize: '0.75rem' }}>
                      {product.category}
                    </span>
                  )}

                  {badge && (
                    <span className="badge" style={{ position: 'absolute', top: '0.75rem', right: '0.75rem', fontSize: '0.75rem', backgroundColor: badge.bg, color: badge.color, border: `1px solid ${badge.color}44`, fontWeight: 600 }}>
                      {badge.label}
                    </span>
                  )}
                </div>

                {/* Product Info */}
                <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', flex: 1, gap: '0.75rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <h3 style={{ fontSize: '1.15rem', color: 'var(--text-primary)', fontWeight: 600 }}>{product.name}</h3>
                    <span style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--primary)' }}>
                      ${product.price.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                    </span>
                  </div>

                  {/* Stock Management Box */}
                  <div style={{ backgroundColor: 'var(--surface-hover)', padding: '0.75rem 1rem', borderRadius: 'var(--radius-md)', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      Control de Stock en Tiempo Real
                    </span>

                    {/* Stock Quick Adjust Buttons & Inputs */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-primary)', fontWeight: 500 }}>Actual:</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                          <button
                            type="button"
                            onClick={() => handleQuickAdjustStock(product.id, -1)}
                            className="btn btn-outline btn-sm"
                            style={{ minHeight: 'auto', padding: '0.2rem 0.4rem' }}
                          >
                            <Minus style={{ width: '12px', height: '12px' }} />
                          </button>
                          <input 
                            type="number"
                            className="input-base"
                            value={edits.currentStock}
                            onChange={(e) => handleStockInputChange(product.id, 'currentStock', e.target.value)}
                            style={{ width: '60px', padding: '0.2rem 0.4rem', textAlign: 'center', fontSize: '0.9rem', fontWeight: 700 }}
                            min={0}
                          />
                          <button
                            type="button"
                            onClick={() => handleQuickAdjustStock(product.id, 1)}
                            className="btn btn-outline btn-sm"
                            style={{ minHeight: 'auto', padding: '0.2rem 0.4rem' }}
                          >
                            <Plus style={{ width: '12px', height: '12px' }} />
                          </button>
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-primary)', fontWeight: 500 }}>Mínimo Alerta:</span>
                        <input 
                          type="number"
                          className="input-base"
                          value={edits.minStock}
                          onChange={(e) => handleStockInputChange(product.id, 'minStock', e.target.value)}
                          style={{ width: '60px', padding: '0.2rem 0.4rem', textAlign: 'center', fontSize: '0.9rem' }}
                          min={0}
                        />
                      </div>

                      {isStockChanged && (
                        <button
                          type="button"
                          onClick={() => handleSaveStock(product.id)}
                          className="btn btn-primary btn-sm"
                          disabled={isSavingStock}
                          style={{ padding: '0.35rem 0.6rem', fontSize: '0.75rem', gap: '0.2rem', marginTop: 'auto' }}
                        >
                          <Check style={{ width: '12px', height: '12px' }} />
                          {isSavingStock ? 'Guardando' : 'Guardar'}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Actions Footer */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--surface-hover)', paddingTop: '0.75rem', marginTop: 'auto', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <button 
                      onClick={() => handleToggleActive(product)}
                      className="btn btn-outline"
                      style={{ padding: '0.35rem 0.6rem', fontSize: '0.8rem', borderColor: product.active ? 'var(--text-secondary)' : 'var(--success)', color: product.active ? 'var(--text-secondary)' : 'var(--success)' }}
                    >
                      {product.active ? 'Desactivar' : 'Activar'}
                    </button>

                    <div style={{ display: 'flex', gap: '0.4rem' }}>
                      <button 
                        onClick={() => openEditModal(product)} 
                        className="btn btn-primary" 
                        style={{ padding: '0.35rem 0.65rem', fontSize: '0.8rem', gap: '0.2rem' }}
                      >
                        <Edit style={{ width: '13px', height: '13px' }} />
                        Editar
                      </button>

                      <button 
                        onClick={() => handleDeleteProduct(product)} 
                        className="btn btn-outline" 
                        style={{ padding: '0.35rem 0.65rem', fontSize: '0.8rem', borderColor: 'var(--error)', color: 'var(--error)', gap: '0.2rem' }}
                        title="Eliminar producto"
                      >
                        <Trash2 style={{ width: '13px', height: '13px' }} />
                        Eliminar
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Product Modal */}
      <AnimatePresence>
        {showModal && (
          <div style={{
            position: 'fixed',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            backgroundColor: 'rgba(0,0,0,0.5)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1100,
            padding: '1rem'
          }}>
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="card"
              style={{
                width: '100%',
                maxWidth: '480px',
                padding: '2rem',
                boxShadow: 'var(--shadow-lg)',
                backgroundColor: 'var(--surface)',
                position: 'relative',
                maxHeight: '90vh',
                overflowY: 'auto'
              }}
            >
              <button 
                onClick={() => setShowModal(false)}
                style={{ position: 'absolute', top: '1.25rem', right: '1.25rem', background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}
              >
                <X style={{ width: '20px', height: '20px' }} />
              </button>

              <h2 style={{ fontFamily: 'var(--font-heading)', color: 'var(--text-primary)', marginBottom: '1.5rem', fontSize: '1.3rem' }}>
                {editingProduct ? 'Editar Producto e Inventario' : 'Crear Nuevo Producto e Inventario'}
              </h2>

              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>Nombre del Producto *</label>
                  <input 
                    type="text" 
                    className="input-base" 
                    placeholder="Ej. Hamburguesa Doble con Queso"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>

                <div style={{ display: 'flex', gap: '1rem' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', flex: 1 }}>
                    <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>Precio ($ ARS) *</label>
                    <input 
                      type="number" 
                      step="0.01"
                      className="input-base" 
                      placeholder="Ej. 2500.00"
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      required
                    />
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', flex: 1 }}>
                    <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>Categoría</label>
                    <input 
                      type="text" 
                      className="input-base" 
                      placeholder="Ej. Comida, Bebidas"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>URL de Imagen</label>
                  <input 
                    type="url" 
                    className="input-base" 
                    placeholder="Ej. https://mis-imagenes.com/foto.jpg"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                  />
                </div>

                {/* Stock Controls in Form */}
                <div style={{ backgroundColor: 'var(--surface-hover)', padding: '1rem', borderRadius: 'var(--radius-md)', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                    📦 Configuración de Stock Inicial
                  </span>
                  
                  <div style={{ display: 'flex', gap: '1rem' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', flex: 1 }}>
                      <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Stock Actual Disponible</label>
                      <input 
                        type="number" 
                        className="input-base" 
                        placeholder="Ej. 15"
                        value={currentStock}
                        onChange={(e) => setCurrentStock(e.target.value)}
                        min={0}
                      />
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', flex: 1 }}>
                      <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Stock Mínimo (Alerta)</label>
                      <input 
                        type="number" 
                        className="input-base" 
                        placeholder="Ej. 3"
                        value={minStock}
                        onChange={(e) => setMinStock(e.target.value)}
                        min={0}
                      />
                    </div>
                  </div>
                </div>

                <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: '0.5rem' }}>
                  {editingProduct ? 'Guardar Cambios' : 'Crear Producto e Inventario'}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <style>{`
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
