'use client';

import { useState, useEffect } from 'react';
import toast, { Toaster } from 'react-hot-toast';
import { Trophy, Settings, ShieldAlert, Check, X, Plus, Trash2, Calendar, Edit, ToggleLeft, ToggleRight, HelpCircle, ShoppingBag, Eye } from 'lucide-react';
import { TaskDefinition } from '@/modules/rewards/types';

export default function SellerRewardsConfigPage() {
  const [activeTab, setActiveTab] = useState<'config' | 'verify'>('verify');
  const [loading, setLoading] = useState(true);
  const [pendingTasks, setPendingTasks] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);

  // Config States
  const [active, setActive] = useState(true);
  const [topWinners, setTopWinners] = useState(3);
  const [taskList, setTaskList] = useState<TaskDefinition[]>([]);
  const [prizeProducts, setPrizeProducts] = useState<any[]>([]);

  // Creator Modal & Form States for Custom Tasks
  const [category, setCategory] = useState<'PURCHASE' | 'QUESTION'>('PURCHASE');
  const [newTaskLabel, setNewTaskLabel] = useState('');
  const [newTaskPoints, setNewTaskPoints] = useState(25);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [questionText, setQuestionText] = useState('');
  const [optionsText, setOptionsText] = useState<string[]>(['', '', '', '']);
  const [correctOptionIdx, setCorrectOptionIdx] = useState(0);

  // Edit Modal State
  const [editingTask, setEditingTask] = useState<TaskDefinition | null>(null);
  const [newPrizeName, setNewPrizeName] = useState('');

  // Fetch config, pending tasks, and catalog products
  const fetchData = async () => {
    setLoading(true);
    try {
      const [configRes, verifyRes, prodRes] = await Promise.all([
        fetch('/api/rewards/config'),
        fetch('/api/rewards/verify'),
        fetch('/api/products')
      ]);

      if (!configRes.ok || !verifyRes.ok) throw new Error('Failed to fetch data');

      const configData = await configRes.json();
      const verifyData = await verifyRes.json();
      if (prodRes.ok) {
        const prodData = await prodRes.json();
        setProducts(prodData || []);
      }

      setActive(configData.active !== undefined ? configData.active : true);
      setTopWinners(configData.topWinners || 3);
      setTaskList(configData.taskList || []);
      setPrizeProducts(configData.prizeProducts || []);
      setPendingTasks(verifyData || []);
    } catch (err) {
      console.error(err);
      toast.error('Error al cargar datos del panel de recompensas');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/rewards/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          active,
          topWinners,
          taskList,
          prizeProducts
        }),
      });

      if (!res.ok) throw new Error('Failed to save config');
      toast.success('Configuración guardada correctamente');
      fetchData();
    } catch (err) {
      console.error(err);
      toast.error('Error al guardar configuración');
    }
  };

  const handleVerifyTask = async (taskCompletionId: string, approve: boolean) => {
    try {
      const res = await fetch('/api/rewards/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          taskCompletionId,
          approve
        }),
      });

      if (!res.ok) throw new Error('Verification failed');

      toast.success(approve ? 'Tarea aprobada y puntos sumados' : 'Tarea rechazada');
      fetchData();
    } catch (err) {
      console.error(err);
      toast.error('Error al verificar la tarea');
    }
  };

  // Toggle enable/disable task
  const handleToggleTaskEnabled = (taskId: string) => {
    setTaskList(taskList.map(t => {
      if (t.id === taskId || t.type === taskId) {
        return { ...t, enabled: t.enabled === false ? true : false };
      }
      return t;
    }));
  };

  // Add Custom Task
  const handleAddCustomTask = () => {
    if (!newTaskLabel.trim()) {
      toast.error('Ingresa una descripción o nombre para el desafío');
      return;
    }

    if (category === 'PURCHASE' && selectedProductIds.length === 0) {
      toast.error('Selecciona al menos 1 producto del catálogo');
      return;
    }

    if (category === 'QUESTION') {
      if (!questionText.trim()) {
        toast.error('Ingresa el texto de la pregunta');
        return;
      }
      const validOptions = optionsText.filter(o => o.trim() !== '');
      if (validOptions.length < 2) {
        toast.error('Ingresa al menos 2 opciones de respuesta posibles');
        return;
      }
    }

    const newTask: TaskDefinition = {
      id: 'custom_' + Date.now(),
      type: 'custom_' + Date.now(),
      label: newTaskLabel,
      points: Number(newTaskPoints) || 25,
      isBase: false,
      enabled: true,
      category,
      productIds: category === 'PURCHASE' ? selectedProductIds.slice(0, 3) : undefined,
      question: category === 'QUESTION' ? questionText : undefined,
      options: category === 'QUESTION' ? optionsText.filter(o => o.trim() !== '') : undefined,
      correctOptionIndex: category === 'QUESTION' ? correctOptionIdx : undefined,
    };

    setTaskList([...taskList, newTask]);
    toast.success('Desafío creado en la lista');

    // Reset creation fields
    setNewTaskLabel('');
    setNewTaskPoints(25);
    setSelectedProductIds([]);
    setQuestionText('');
    setOptionsText(['', '', '', '']);
    setCorrectOptionIdx(0);
  };

  // Remove Custom Task
  const handleRemoveTask = (taskId: string) => {
    const task = taskList.find(t => t.id === taskId || t.type === taskId);
    if (task?.isBase) {
      toast.error('Las tareas base no se pueden eliminar, sólo deshabilitar');
      return;
    }
    setTaskList(taskList.filter(t => t.id !== taskId && t.type !== taskId));
    toast.success('Tarea eliminada');
  };

  // Save Editing Task Modal
  const handleSaveEditTask = () => {
    if (!editingTask) return;
    setTaskList(taskList.map(t => (t.id === editingTask.id || t.type === editingTask.type ? editingTask : t)));
    setEditingTask(null);
    toast.success('Tarea actualizada');
  };

  // Add Prize Preset helper
  const handleAddPrize = () => {
    if (!newPrizeName.trim()) return;
    setPrizeProducts([...prizeProducts, { name: newPrizeName }]);
    setNewPrizeName('');
  };

  const handleRemovePrize = (index: number) => {
    setPrizeProducts(prizeProducts.filter((_, idx) => idx !== index));
  };

  const handleProductCheckbox = (prodId: string) => {
    if (selectedProductIds.includes(prodId)) {
      setSelectedProductIds(selectedProductIds.filter(id => id !== prodId));
    } else {
      if (selectedProductIds.length >= 3) {
        toast.error('Máximo 3 productos permitidos por desafío');
        return;
      }
      setSelectedProductIds([...selectedProductIds, prodId]);
    }
  };

  return (
    <div style={{ padding: '1rem 0', display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      <Toaster position="top-center" />

      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '2.5rem', color: 'var(--text-primary)', marginBottom: '0.5rem', fontFamily: 'var(--font-heading)' }}>
            Control de Recompensas
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '1.1rem' }}>
            Configura los desafíos para tus clientes y audita sus tareas completadas.
          </p>
        </div>

        {/* Tab Controls */}
        <div style={{ display: 'flex', gap: '0.5rem', backgroundColor: 'var(--surface)', padding: '0.25rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--surface-hover)' }}>
          <button
            onClick={() => setActiveTab('verify')}
            className="btn"
            style={{
              padding: '0.5rem 1.25rem',
              fontSize: '0.9rem',
              borderRadius: 'var(--radius-sm)',
              backgroundColor: activeTab === 'verify' ? 'var(--primary)' : 'transparent',
              color: activeTab === 'verify' ? 'var(--text-inverse)' : 'var(--text-secondary)',
              fontWeight: activeTab === 'verify' ? 600 : 500,
              gap: '0.25rem'
            }}
          >
            Verificación
            {pendingTasks.length > 0 && (
              <span className="badge badge-error" style={{ padding: '0.1rem 0.4rem', fontSize: '0.75rem', borderRadius: '50%' }}>
                {pendingTasks.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('config')}
            className="btn"
            style={{
              padding: '0.5rem 1.25rem',
              fontSize: '0.9rem',
              borderRadius: 'var(--radius-sm)',
              backgroundColor: activeTab === 'config' ? 'var(--primary)' : 'transparent',
              color: activeTab === 'config' ? 'var(--text-inverse)' : 'var(--text-secondary)',
              fontWeight: activeTab === 'config' ? 600 : 500
            }}
          >
            Configuración
          </button>
        </div>
      </header>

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
        </div>
      ) : activeTab === 'verify' ? (
        
        /* ------------------ VERIFICATION TAB ------------------ */
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <h3 style={{ fontSize: '1.25rem', fontFamily: 'var(--font-heading)', color: 'var(--text-primary)' }}>
            Tareas Pendientes de Aprobación Manual
          </h3>

          {pendingTasks.length === 0 ? (
            <div className="card" style={{ textAlign: 'center', padding: '5rem 2rem', boxShadow: 'var(--shadow-sm)' }}>
              <ShieldAlert style={{ width: '56px', height: '56px', color: 'var(--success)', marginBottom: '1rem', opacity: 0.8 }} />
              <h3 style={{ color: 'var(--text-primary)', marginBottom: '0.25rem' }}>¡Todo al día!</h3>
              <p style={{ color: 'var(--text-secondary)' }}>No hay tareas reportadas esperando verificación manual.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              {pendingTasks.map((task) => {
                const submitDate = new Date(task.completedAt);
                return (
                  <div 
                    key={task.id} 
                    className="card"
                    style={{ 
                      padding: '1.5rem', 
                      display: 'flex', 
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '1rem'
                    }}
                  >
                    <div>
                      <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                        Cliente: {task.rewardScore?.user?.name || task.rewardScore?.user?.email || 'Usuario'}
                      </span>
                      <h4 style={{ fontSize: '1.1rem', color: 'var(--text-primary)', marginTop: '2px' }}>
                        Desafío: {task.taskType}
                      </h4>
                      <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                        Evidencia / Detalle: {task.evidenceUrl || 'Sin evidencia'}
                      </p>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                        Fecha: {submitDate.toLocaleString('es-AR')}
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      <span style={{ fontWeight: 700, color: 'var(--primary)', fontSize: '1.1rem' }}>
                        +{task.pointsEarned} pts
                      </span>
                      <button
                        onClick={() => handleVerifyTask(task.id, false)}
                        className="btn btn-outline"
                        style={{ padding: '0.4rem 0.8rem', color: 'var(--error)', borderColor: 'var(--error)', gap: '0.25rem', fontSize: '0.85rem' }}
                      >
                        <X style={{ width: '14px', height: '14px' }} />
                        Rechazar
                      </button>
                      <button
                        onClick={() => handleVerifyTask(task.id, true)}
                        className="btn btn-primary"
                        style={{ padding: '0.4rem 1rem', backgroundColor: 'var(--success)', borderColor: 'var(--success)', gap: '0.25rem', fontSize: '0.85rem' }}
                      >
                        <Check style={{ width: '14px', height: '14px' }} />
                        Aprobar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        
        /* ------------------ CONFIGURATION TAB ------------------ */
        <form onSubmit={handleSaveConfig} style={{ display: 'flex', flexDirection: 'column', gap: '2rem', maxWidth: '780px' }}>
          {/* Module Settings */}
          <div className="card" style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            <h3 style={{ fontSize: '1.3rem', fontFamily: 'var(--font-heading)', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Settings className="text-primary" />
              Parámetros Generales
            </h3>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--surface-hover)', paddingBottom: '1rem' }}>
              <div>
                <label style={{ fontWeight: 600, color: 'var(--text-primary)' }}>Activar Módulo de Recompensas</label>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Habilita el tablero de desafíos y ranking para los clientes.</p>
              </div>
              <input 
                type="checkbox" 
                checked={active} 
                onChange={(e) => setActive(e.target.checked)}
                style={{ width: '22px', height: '22px', accentColor: 'var(--primary)', cursor: 'pointer' }}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>Ganadores del Ranking Semanal</label>
              <input 
                type="number" 
                className="input-base" 
                value={topWinners}
                onChange={(e) => setTopWinners(Number(e.target.value))}
                min={1}
                required
              />
            </div>
          </div>

          {/* Manage Tasks Section */}
          <div className="card" style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            <div>
              <h3 style={{ fontSize: '1.3rem', fontFamily: 'var(--font-heading)', color: 'var(--text-primary)' }}>
                Lista de Desafíos Existentes
              </h3>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                Las tareas base no se pueden eliminar, solo deshabilitar con el botón. Se eligen hasta 5 tareas para el tablero diario.
              </p>
            </div>

            {/* List of Tasks */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {taskList.map((task) => {
                const isEnabled = task.enabled !== false;
                const isBase = !!task.isBase;

                return (
                  <div 
                    key={task.id || task.type} 
                    style={{ 
                      display: 'flex', 
                      justifyContent: 'space-between', 
                      alignItems: 'center', 
                      padding: '1rem', 
                      backgroundColor: 'var(--surface-hover)', 
                      borderRadius: 'var(--radius-md)', 
                      opacity: isEnabled ? 1 : 0.6,
                      borderLeft: `4px solid ${isBase ? 'var(--primary)' : 'var(--secondary)'}`
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <span style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.95rem' }}>{task.label}</span>
                        {isBase ? (
                          <span className="badge" style={{ backgroundColor: 'var(--primary-light)', color: 'var(--primary)', fontSize: '0.7rem' }}>Tarea Base</span>
                        ) : (
                          <span className="badge" style={{ backgroundColor: 'var(--surface)', color: 'var(--text-secondary)', fontSize: '0.7rem' }}>
                            {task.category === 'QUESTION' ? '❓ Pregunta' : '🛒 Compra'}
                          </span>
                        )}
                        {!isEnabled && <span className="badge badge-warning" style={{ fontSize: '0.7rem' }}>Deshabilitada</span>}
                      </div>

                      {task.category === 'QUESTION' && task.question && (
                        <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                          Pregunta: &ldquo;{task.question}&rdquo;
                        </p>
                      )}

                      {task.category === 'PURCHASE' && task.productIds && task.productIds.length > 0 && (
                        <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                          {task.productIds.length} producto(s) requerido(s) del catálogo
                        </p>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      <span style={{ fontWeight: 700, color: 'var(--primary)', fontSize: '0.95rem' }}>+{task.points} pts</span>
                      
                      {/* Enable/Disable Toggle Button */}
                      <button
                        type="button"
                        onClick={() => handleToggleTaskEnabled(task.id || task.type)}
                        className="btn btn-outline btn-sm"
                        style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem', gap: '0.25rem' }}
                        title={isEnabled ? 'Deshabilitar tarea' : 'Habilitar tarea'}
                      >
                        {isEnabled ? <ToggleRight style={{ color: 'var(--success)' }} /> : <ToggleLeft style={{ color: 'var(--text-secondary)' }} />}
                        {isEnabled ? 'Habilitada' : 'Deshabilitada'}
                      </button>

                      {/* Edit Button */}
                      <button
                        type="button"
                        onClick={() => setEditingTask({ ...task })}
                        className="btn btn-outline btn-sm"
                        style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }}
                        title="Editar tarea"
                      >
                        <Edit style={{ width: '14px', height: '14px' }} />
                      </button>

                      {/* Delete Button (Only for Custom Tasks) */}
                      {!isBase && (
                        <button 
                          type="button" 
                          onClick={() => handleRemoveTask(task.id || task.type)}
                          style={{ background: 'none', border: 'none', color: 'var(--error)', cursor: 'pointer', padding: '0.25rem' }}
                          title="Eliminar tarea personalizada"
                        >
                          <Trash2 style={{ width: '16px', height: '16px' }} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Create Custom Task Section */}
            <div style={{ borderTop: '1px solid var(--surface-hover)', paddingTop: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <h4 style={{ fontSize: '1rem', color: 'var(--text-primary)', fontFamily: 'var(--font-heading)' }}>
                Crear Nuevo Desafío Personalizado
              </h4>

              {/* Category Selector */}
              <div style={{ display: 'flex', gap: '1rem' }}>
                <button
                  type="button"
                  onClick={() => setCategory('PURCHASE')}
                  className={`btn ${category === 'PURCHASE' ? 'btn-primary' : 'btn-outline'}`}
                  style={{ flex: 1, padding: '0.5rem', fontSize: '0.85rem', gap: '0.35rem' }}
                >
                  <ShoppingBag style={{ width: '16px', height: '16px' }} />
                  Compra de Producto
                </button>
                <button
                  type="button"
                  onClick={() => setCategory('QUESTION')}
                  className={`btn ${category === 'QUESTION' ? 'btn-primary' : 'btn-outline'}`}
                  style={{ flex: 1, padding: '0.5rem', fontSize: '0.85rem', gap: '0.35rem' }}
                >
                  <HelpCircle style={{ width: '16px', height: '16px' }} />
                  Pregunta y Respuesta
                </button>
              </div>

              {/* Title & Points Inputs */}
              <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                <input 
                  type="text" 
                  className="input-base" 
                  placeholder="Título del desafío (Ej. Probar la hamburguesa especial)"
                  value={newTaskLabel}
                  onChange={(e) => setNewTaskLabel(e.target.value)}
                  style={{ flex: 2, minWidth: '220px' }}
                />
                <input 
                  type="number" 
                  className="input-base" 
                  placeholder="Puntos"
                  value={newTaskPoints}
                  onChange={(e) => setNewTaskPoints(Number(e.target.value))}
                  style={{ flex: 1, minWidth: '90px' }}
                />
              </div>

              {/* Purchase Task: Product Picker (Max 3) */}
              {category === 'PURCHASE' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', backgroundColor: 'var(--surface-hover)', padding: '1rem', borderRadius: 'var(--radius-md)' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                    Seleccionar Producto(s) del Catálogo (Máximo 3):
                  </label>
                  {products.length === 0 ? (
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Cargando catálogo de productos...</span>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '0.5rem', maxHeight: '180px', overflowY: 'auto' }}>
                      {products.map((p) => {
                        const isSelected = selectedProductIds.includes(p.id);
                        return (
                          <label key={p.id} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem', color: 'var(--text-primary)', cursor: 'pointer', background: 'var(--surface)', padding: '0.4rem 0.6rem', borderRadius: 'var(--radius-sm)' }}>
                            <input 
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleProductCheckbox(p.id)}
                              style={{ accentColor: 'var(--primary)' }}
                            />
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Question Task: Question & Options Inputs */}
              {category === 'QUESTION' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', backgroundColor: 'var(--surface-hover)', padding: '1rem', borderRadius: 'var(--radius-md)' }}>
                  <input 
                    type="text" 
                    className="input-base" 
                    placeholder="Ingresa la pregunta (Ej: ¿De qué país es origen la receta?)"
                    value={questionText}
                    onChange={(e) => setQuestionText(e.target.value)}
                  />

                  <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)', marginTop: '4px' }}>
                    Opciones de respuesta (Marca el botón de la opción correcta):
                  </label>
                  
                  {optionsText.map((opt, idx) => (
                    <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <input 
                        type="radio" 
                        name="correctOption" 
                        checked={correctOptionIdx === idx}
                        onChange={() => setCorrectOptionIdx(idx)}
                        style={{ accentColor: 'var(--primary)', cursor: 'pointer' }}
                        title="Marcar como respuesta correcta"
                      />
                      <input 
                        type="text" 
                        className="input-base" 
                        placeholder={`Opción ${idx + 1}`}
                        value={opt}
                        onChange={(e) => {
                          const updated = [...optionsText];
                          updated[idx] = e.target.value;
                          setOptionsText(updated);
                        }}
                      />
                      {correctOptionIdx === idx && (
                        <span style={{ fontSize: '0.75rem', color: 'var(--success)', fontWeight: 600 }}>✓ Correcta</span>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <button 
                type="button" 
                onClick={handleAddCustomTask}
                className="btn btn-outline"
                style={{ alignSelf: 'flex-end', gap: '0.25rem', padding: '0.50rem 1.25rem' }}
              >
                <Plus style={{ width: '16px', height: '16px' }} />
                Añadir Tarea
              </button>
            </div>
          </div>

          {/* Manage Prizes Section */}
          <div className="card" style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            <h3 style={{ fontSize: '1.3rem', fontFamily: 'var(--font-heading)', color: 'var(--text-primary)' }}>
              Premios de la Semana
            </h3>

            <div style={{ display: 'flex', gap: '1rem' }}>
              <input 
                type="text" 
                className="input-base" 
                placeholder="Nombre del premio (Ej. Combo Burguer Doble gratis)"
                value={newPrizeName}
                onChange={(e) => setNewPrizeName(e.target.value)}
              />
              <button 
                type="button" 
                onClick={handleAddPrize}
                className="btn btn-outline"
                style={{ gap: '0.25rem', padding: '0.6rem 1rem' }}
              >
                <Plus style={{ width: '16px', height: '16px' }} />
                Añadir
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {prizeProducts.map((prize, idx) => (
                <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 1rem', backgroundColor: 'var(--surface-hover)', borderRadius: 'var(--radius-md)', fontSize: '0.9rem' }}>
                  <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>
                    🏆 {idx + 1}° Puesto: {prize.name}
                  </span>
                  <button 
                    type="button" 
                    onClick={() => handleRemovePrize(idx)}
                    style={{ background: 'none', border: 'none', color: 'var(--error)', cursor: 'pointer' }}
                  >
                    <Trash2 style={{ width: '16px', height: '16px' }} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <button 
            type="submit" 
            className="btn btn-primary"
            style={{ width: '100%', borderRadius: 'var(--radius-md)', fontSize: '1rem', padding: '0.85rem' }}
          >
            Guardar Configuración de Recompensas
          </button>
        </form>
      )}

      {/* Edit Task Modal */}
      {editingTask && (
        <div 
          onClick={() => setEditingTask(null)}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.7)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1.5rem'
          }}
        >
          <div 
            onClick={(e) => e.stopPropagation()} 
            style={{ 
              backgroundColor: 'var(--surface)', 
              borderRadius: 'var(--radius-lg)', 
              padding: '2rem', 
              maxWidth: '500px', 
              width: '100%',
              display: 'flex',
              flexDirection: 'column',
              gap: '1.25rem'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '1.2rem', fontFamily: 'var(--font-heading)', color: 'var(--text-primary)' }}>
                Editar Desafío
              </h3>
              <button 
                onClick={() => setEditingTask(null)}
                style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}
              >
                <X style={{ width: '20px', height: '20px' }} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>Nombre / Descripción</label>
              <input 
                type="text" 
                className="input-base" 
                value={editingTask.label}
                onChange={(e) => setEditingTask({ ...editingTask, label: e.target.value })}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>Puntos que otorga</label>
              <input 
                type="number" 
                className="input-base" 
                value={editingTask.points}
                onChange={(e) => setEditingTask({ ...editingTask, points: Number(e.target.value) })}
                min={1}
              />
            </div>

            {editingTask.category === 'QUESTION' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>Texto de la pregunta</label>
                <input 
                  type="text" 
                  className="input-base" 
                  value={editingTask.question || ''}
                  onChange={(e) => setEditingTask({ ...editingTask, question: e.target.value })}
                />
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
              <button 
                type="button" 
                onClick={() => setEditingTask(null)}
                className="btn btn-outline"
                style={{ padding: '0.5rem 1rem' }}
              >
                Cancelar
              </button>
              <button 
                type="button" 
                onClick={handleSaveEditTask}
                className="btn btn-primary"
                style={{ padding: '0.5rem 1.25rem' }}
              >
                Guardar Cambios
              </button>
            </div>
          </div>
        </div>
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
