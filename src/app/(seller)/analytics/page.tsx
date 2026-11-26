'use client';

import { useState, useEffect } from 'react';
import toast, { Toaster } from 'react-hot-toast';
import { 
  TrendingUp, 
  TrendingDown, 
  DollarSign, 
  ShoppingBag, 
  Tag, 
  Calendar, 
  AlertCircle,
  ArrowUpRight,
  ArrowDownRight
} from 'lucide-react';
import { 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  Legend
} from 'recharts';

const COLORS = ['#FF6B35', '#2EC4B6', '#FFBE0B', '#FF9A76', '#6EDFD6'];

export default function SellerAnalyticsPage() {
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  
  // Date filter state
  const [rangeType, setRangeType] = useState('30d'); // '7d', '30d', 'thisMonth', 'thisYear'
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Handle mounting for Recharts SSR safety
  useEffect(() => {
    setMounted(true);
  }, []);

  // Compute dates based on rangeType selection
  useEffect(() => {
    const end = new Date();
    let start = new Date();

    if (rangeType === '7d') {
      start.setDate(end.getDate() - 7);
    } else if (rangeType === '30d') {
      start.setDate(end.getDate() - 30);
    } else if (rangeType === 'thisMonth') {
      start = new Date(end.getFullYear(), end.getMonth(), 1);
    } else if (rangeType === 'thisYear') {
      start = new Date(end.getFullYear(), 0, 1);
    }

    setStartDate(start.toISOString().split('T')[0]);
    setEndDate(end.toISOString().split('T')[0]);
  }, [rangeType]);

  // Fetch analytics data when dates change
  const fetchAnalytics = async () => {
    if (!startDate || !endDate) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/analytics?startDate=${startDate}&endDate=${endDate}`);
      if (!res.ok) throw new Error('Failed to fetch analytics');
      const json = await res.json();
      setData(json);
    } catch (err) {
      console.error(err);
      toast.error('Error al cargar analíticas');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalytics();
  }, [startDate, endDate]);

  if (!mounted) return null;

  return (
    <div style={{ padding: '1rem 0', display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      <Toaster position="top-center" />

      {/* Header & Date Filters */}
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1.5rem' }}>
        <div>
          <h1 style={{ fontSize: '2.5rem', color: 'var(--text-primary)', marginBottom: '0.5rem', fontFamily: 'var(--font-heading)' }}>
            Análisis de Ventas
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '1.1rem' }}>
            Monitorea el crecimiento de tu negocio y la rotación de tus productos.
          </p>
        </div>

        {/* Date Filters Grid */}
        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
          {/* Quick presets */}
          <div style={{ display: 'flex', gap: '0.5rem', backgroundColor: 'var(--surface)', padding: '0.25rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--surface-hover)' }}>
            {[
              { id: '7d', label: '7 Días' },
              { id: '30d', label: '30 Días' },
              { id: 'thisMonth', label: 'Mes Actual' },
              { id: 'thisYear', label: 'Año' },
            ].map(preset => (
              <button
                key={preset.id}
                onClick={() => setRangeType(preset.id)}
                className="btn"
                style={{
                  padding: '0.4rem 0.85rem',
                  fontSize: '0.85rem',
                  borderRadius: 'var(--radius-sm)',
                  backgroundColor: rangeType === preset.id ? 'var(--primary)' : 'transparent',
                  color: rangeType === preset.id ? 'var(--text-inverse)' : 'var(--text-secondary)',
                  fontWeight: rangeType === preset.id ? 600 : 500
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {/* Custom Date Pickers */}
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <input
              type="date"
              className="input-base"
              value={startDate}
              onChange={(e) => {
                setRangeType('custom');
                setStartDate(e.target.value);
              }}
              style={{ padding: '0.4rem 0.75rem', fontSize: '0.85rem', width: '135px' }}
            />
            <span style={{ color: 'var(--text-secondary)' }}>al</span>
            <input
              type="date"
              className="input-base"
              value={endDate}
              onChange={(e) => {
                setRangeType('custom');
                setEndDate(e.target.value);
              }}
              style={{ padding: '0.4rem 0.75rem', fontSize: '0.85rem', width: '135px' }}
            />
          </div>
        </div>
      </header>

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '8rem' }}>
          <div style={{
            width: '40px',
            height: '40px',
            border: '4px solid var(--primary-light)',
            borderTop: '4px solid var(--primary)',
            borderRadius: '50%',
            animation: 'spin 1s linear infinite'
          }} />
        </div>
      ) : !data ? (
        <div className="card" style={{ textAlign: 'center', padding: '4rem 2rem' }}>
          <AlertCircle style={{ width: '48px', height: '48px', color: 'var(--error)', marginBottom: '1rem' }} />
          <p style={{ color: 'var(--text-secondary)' }}>No se pudieron cargar los datos analíticos.</p>
        </div>
      ) : (
        <>
          {/* Metrics Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.5rem' }}>
            {/* Revenue card */}
            <div className="card" style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '1.5rem', position: 'relative', overflow: 'hidden' }}>
              <div style={{ padding: '0.75rem', borderRadius: 'var(--radius-md)', backgroundColor: 'rgba(255, 107, 53, 0.1)', color: 'var(--primary)' }}>
                <DollarSign style={{ width: '28px', height: '28px' }} />
              </div>
              <div>
                <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 500 }}>Ingresos del Periodo</span>
                <h2 style={{ fontSize: '1.8rem', color: 'var(--text-primary)', fontWeight: 700, marginTop: '2px' }}>
                  ${data.metrics.totalRevenue.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                </h2>
              </div>
            </div>

            {/* Growth card */}
            <div className="card" style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '1.5rem' }}>
              <div style={{ 
                padding: '0.75rem', 
                borderRadius: 'var(--radius-md)', 
                backgroundColor: data.metrics.revenueDelta >= 0 ? 'rgba(0, 184, 148, 0.1)' : 'rgba(255, 107, 107, 0.1)', 
                color: data.metrics.revenueDelta >= 0 ? 'var(--success)' : 'var(--error)' 
              }}>
                {data.metrics.revenueDelta >= 0 ? <TrendingUp style={{ width: '28px', height: '28px' }} /> : <TrendingDown style={{ width: '28px', height: '28px' }} />}
              </div>
              <div>
                <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 500 }}>Variación de Ingresos</span>
                <h2 style={{ 
                  fontSize: '1.8rem', 
                  color: data.metrics.revenueDelta >= 0 ? 'var(--success)' : 'var(--error)', 
                  fontWeight: 700, 
                  marginTop: '2px',
                  display: 'flex',
                  alignItems: 'center'
                }}>
                  {data.metrics.revenueDelta >= 0 ? '+' : ''}
                  {data.metrics.revenueDelta.toFixed(1)}%
                  {data.metrics.revenueDelta >= 0 ? <ArrowUpRight style={{ width: '18px', height: '18px' }} /> : <ArrowDownRight style={{ width: '18px', height: '18px' }} />}
                </h2>
              </div>
            </div>

            {/* Orders count card */}
            <div className="card" style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '1.5rem' }}>
              <div style={{ padding: '0.75rem', borderRadius: 'var(--radius-md)', backgroundColor: 'rgba(46, 196, 182, 0.1)', color: 'var(--secondary)' }}>
                <ShoppingBag style={{ width: '28px', height: '28px' }} />
              </div>
              <div>
                <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 500 }}>Pedidos Confirmados</span>
                <h2 style={{ fontSize: '1.8rem', color: 'var(--text-primary)', fontWeight: 700, marginTop: '2px' }}>
                  {data.metrics.totalOrders}
                </h2>
              </div>
            </div>

            {/* Average ticket card */}
            <div className="card" style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '1.5rem' }}>
              <div style={{ padding: '0.75rem', borderRadius: 'var(--radius-md)', backgroundColor: 'rgba(255, 190, 11, 0.1)', color: 'var(--accent-dark)' }}>
                <Tag style={{ width: '28px', height: '28px' }} />
              </div>
              <div>
                <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 500 }}>Ticket Promedio</span>
                <h2 style={{ fontSize: '1.8rem', color: 'var(--text-primary)', fontWeight: 700, marginTop: '2px' }}>
                  ${data.metrics.ticketAverage.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                </h2>
              </div>
            </div>
          </div>

          {/* Row 1 Graphs: Daily Sales (Area) & Top Products (Pie) */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 2fr))', gap: '2rem' }}>
            {/* Daily sales AreaChart */}
            <div className="card" style={{ flex: 2, minHeight: '340px', padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <h3 style={{ fontSize: '1.25rem', fontFamily: 'var(--font-heading)', color: 'var(--text-primary)' }}>
                Evolución de Ventas Diarias
              </h3>
              <div style={{ flex: 1, width: '100%', height: '260px' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.dailyChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.4}/>
                        <stop offset="95%" stopColor="var(--primary)" stopOpacity={0.0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--surface-hover)" />
                    <XAxis 
                      dataKey="date" 
                      tickFormatter={(tick) => tick.slice(-5)} 
                      tick={{ fill: 'var(--text-secondary)', fontSize: '0.8rem' }}
                      stroke="var(--surface-hover)"
                    />
                    <YAxis 
                      tickFormatter={(tick) => `$${tick}`}
                      tick={{ fill: 'var(--text-secondary)', fontSize: '0.8rem' }}
                      stroke="var(--surface-hover)"
                    />
                    <Tooltip 
                      contentStyle={{ 
                        backgroundColor: 'var(--surface)', 
                        borderColor: 'var(--surface-hover)', 
                        borderRadius: 'var(--radius-sm)',
                        color: 'var(--text-primary)',
                        fontFamily: 'var(--font-body)',
                        fontSize: '0.9rem'
                      }}
                      formatter={(val) => [`$${Number(val).toLocaleString()}`, 'Ventas']}
                    />
                    <Area type="monotone" dataKey="ventas" stroke="var(--primary)" strokeWidth={3} fillOpacity={1} fill="url(#colorSales)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Top products PieChart */}
            <div className="card" style={{ flex: 1, minHeight: '340px', padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <h3 style={{ fontSize: '1.25rem', fontFamily: 'var(--font-heading)', color: 'var(--text-primary)' }}>
                Top 5 Más Vendidos
              </h3>
              <div style={{ flex: 1, width: '100%', height: '260px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                {data.topProducts.length === 0 ? (
                  <div style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: '2rem' }}>Sin ventas registradas.</div>
                ) : (
                  <>
                    <ResponsiveContainer width="100%" height="70%">
                      <PieChart>
                        <Pie
                          data={data.topProducts}
                          cx="50%"
                          cy="50%"
                          innerRadius={50}
                          outerRadius={75}
                          paddingAngle={5}
                          dataKey="value"
                        >
                          {data.topProducts.map((entry: any, index: number) => (
                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(val) => [`${val} u.`, 'Vendidos']} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', justifyContent: 'center', marginTop: '0.5rem' }}>
                      {data.topProducts.map((entry: any, index: number) => (
                        <div key={entry.name} style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.8rem' }}>
                          <div style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: COLORS[index % COLORS.length] }} />
                          <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{entry.name}</span>
                          <span style={{ color: 'var(--text-secondary)' }}>({entry.value})</span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Row 2 Graphs: Monthly Sales (BarChart) & Low-performing Products (Table) */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '2rem' }}>
            {/* Monthly sales BarChart */}
            <div className="card" style={{ minHeight: '340px', padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <h3 style={{ fontSize: '1.25rem', fontFamily: 'var(--font-heading)', color: 'var(--text-primary)' }}>
                Ingresos Mensuales ({new Date().getFullYear()})
              </h3>
              <div style={{ flex: 1, width: '100%', height: '240px' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.monthlyChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--surface-hover)" />
                    <XAxis dataKey="name" tick={{ fill: 'var(--text-secondary)', fontSize: '0.8rem' }} stroke="var(--surface-hover)" />
                    <YAxis 
                      tickFormatter={(tick) => `$${tick}`}
                      tick={{ fill: 'var(--text-secondary)', fontSize: '0.8rem' }}
                      stroke="var(--surface-hover)"
                    />
                    <Tooltip 
                      contentStyle={{ backgroundColor: 'var(--surface)', borderColor: 'var(--surface-hover)', borderRadius: 'var(--radius-sm)' }}
                      formatter={(val) => [`$${Number(val).toLocaleString()}`, 'Ingresos']}
                    />
                    <Bar dataKey="ventas" fill="var(--secondary)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Underperforming products Table */}
            <div className="card" style={{ minHeight: '340px', padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <h3 style={{ fontSize: '1.25rem', fontFamily: 'var(--font-heading)', color: 'var(--text-primary)' }}>
                Productos con Menores Ventas
              </h3>
              <div style={{ flex: 1, overflowX: 'auto' }}>
                {data.underperformingProducts.length === 0 ? (
                  <div style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: '4rem' }}>Sin catálogo cargado.</div>
                ) : (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem', textAlign: 'left' }}>
                    <thead>
                      <tr style={{ borderBottom: '2px solid var(--surface-hover)', color: 'var(--text-secondary)' }}>
                        <th style={{ padding: '0.75rem 0.5rem' }}>Producto</th>
                        <th style={{ padding: '0.75rem 0.5rem' }}>Categoría</th>
                        <th style={{ padding: '0.75rem 0.5rem' }}>Precio</th>
                        <th style={{ padding: '0.75rem 0.5rem', textAlign: 'right' }}>Ventas (u.)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.underperformingProducts.map((prod: any) => (
                        <tr key={prod.id} style={{ borderBottom: '1px solid var(--surface-hover)', color: 'var(--text-primary)' }}>
                          <td style={{ padding: '0.85rem 0.5rem', fontWeight: 500 }}>{prod.name}</td>
                          <td style={{ padding: '0.85rem 0.5rem', color: 'var(--text-secondary)' }}>{prod.category}</td>
                          <td style={{ padding: '0.85rem 0.5rem', fontWeight: 600 }}>${prod.price.toLocaleString('es-AR')}</td>
                          <td style={{ padding: '0.85rem 0.5rem', textAlign: 'right', fontWeight: 700, color: prod.vendidos === 0 ? 'var(--error)' : 'var(--text-primary)' }}>
                            {prod.vendidos}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      <style>{`
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
