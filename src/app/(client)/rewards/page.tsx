'use client';

import { useState, useEffect } from 'react';
import toast, { Toaster } from 'react-hot-toast';
import { Trophy, Award, Gift, Star, HelpCircle, CheckCircle, ExternalLink, ShoppingBag, ArrowRight, X, Sparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { TaskDefinition } from '@/modules/rewards/types';

export default function ClientRewardsPage() {
  const router = useRouter();
  const [status, setStatus] = useState<any>(null);
  const [config, setConfig] = useState<any>(null);
  const [leaderboard, setLeaderboard] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [verifyingTaskId, setVerifyingTaskId] = useState<string | null>(null);

  // Question Modal State
  const [activeQuestionTask, setActiveQuestionTask] = useState<TaskDefinition | null>(null);
  const [selectedOptionIndex, setSelectedOptionIndex] = useState<number | null>(null);
  const [submittingQuestion, setSubmittingQuestion] = useState(false);

  const fetchRewardsData = async () => {
    try {
      const [statusRes, configRes, leaderboardRes] = await Promise.all([
        fetch('/api/rewards/tasks'),
        fetch('/api/rewards/config'),
        fetch('/api/rewards/leaderboard'),
      ]);

      if (!statusRes.ok || !configRes.ok || !leaderboardRes.ok) {
        throw new Error('Failed to fetch rewards data');
      }

      const statusData = await statusRes.json();
      const configData = await configRes.json();
      const leaderboardData = await leaderboardRes.json();

      setStatus(statusData);
      setConfig(configData);
      setLeaderboard(leaderboardData);
    } catch (err) {
      console.error(err);
      toast.error('Error al cargar datos de recompensas');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRewardsData();
  }, []);

  // Action: Perform Task
  const handlePerformTask = (task: TaskDefinition) => {
    const isOrderOrPurchase = task.type === 'order_completed' || task.category === 'PURCHASE';
    if (isOrderOrPurchase) {
      toast.success('Redirigiendo al catálogo para realizar tu pedido...', { icon: '🛒' });
      router.push('/catalog');
      return;
    }

    if (task.category === 'QUESTION') {
      setActiveQuestionTask(task);
      setSelectedOptionIndex(null);
      return;
    }

    // Default social links
    if (task.type === 'instagram_follow' || task.type === 'instagram_like' || task.type === 'instagram_story') {
      window.open('https://instagram.com', '_blank');
      toast('Revisa la publicación/historia en Instagram y luego presiona "Verificar".', { icon: '📸' });
    }
  };

  // Action: Verify Task
  const handleVerifyTask = async (task: TaskDefinition, optionIdx?: number) => {
    const taskTypeKey = task.id || task.type;
    setVerifyingTaskId(taskTypeKey);
    try {
      const res = await fetch('/api/rewards/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          taskType: taskTypeKey,
          selectedOptionIndex: optionIdx !== undefined ? optionIdx : selectedOptionIndex,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        toast.error(data.error || 'No se pudo verificar la tarea', { duration: 4500 });
        return;
      }

      toast.success(`¡Desafío completado! Sumaste +${task.points} puntos. 🎉`, { duration: 4000 });
      setActiveQuestionTask(null);
      fetchRewardsData();
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Error al conectar con el servidor');
    } finally {
      setVerifyingTaskId(null);
    }
  };

  // Filter & limit up to 5 enabled challenges for today's board
  const getDailyChallenges = () => {
    if (!config || !config.taskList) return [];
    const enabled = config.taskList.filter((t: TaskDefinition) => t.enabled !== false);
    return enabled.slice(0, 5);
  };

  const dailyChallenges = getDailyChallenges();
  const completedTodayTypes = (status?.completedToday || []).map((c: any) => c.taskType);
  const historicalTaskTypes = status?.historicalTaskTypes || [];

  return (
    <div style={{ padding: '1rem 0', maxWidth: '950px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      <Toaster position="top-center" />

      <header style={{ marginBottom: '0.5rem' }}>
        <h1 style={{ fontSize: '2.5rem', color: 'var(--text-primary)', marginBottom: '0.5rem', fontFamily: 'var(--font-heading)' }}>
          Club de Recompensas
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '1.1rem' }}>
          ¡Cumple tus desafíos diarios, suma puntos en el ranking y gana premios exclusivos!
        </p>
      </header>

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '6rem' }}>
          <div style={{
            width: '40px',
            height: '40px',
            border: '4px solid var(--primary-light)',
            borderTop: '4px solid var(--primary)',
            borderRadius: '50%',
            animation: 'spin 1s linear infinite'
          }} />
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '2rem' }}>
          
          {/* Left Column: Progress & Challenges Board */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
            
            {/* Weekly Score Banner */}
            <div className="card" style={{ padding: '1.5rem', position: 'relative', overflow: 'hidden', background: 'linear-gradient(135deg, var(--surface) 0%, var(--surface-hover) 100%)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem' }}>
                <div>
                  <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase' }}>
                    Mis Puntos Acumulados (Semana #{status?.score?.weekNumber})
                  </span>
                  <h2 style={{ fontSize: '2.4rem', fontWeight: 700, color: 'var(--primary)', marginTop: '2px' }}>
                    {status?.score?.weeklyPoints || 0} pts
                  </h2>
                </div>
                <div style={{ padding: '0.6rem', borderRadius: 'var(--radius-md)', backgroundColor: 'var(--primary-light)', color: 'var(--primary)' }}>
                  <Award style={{ width: '32px', height: '32px' }} />
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                  <span>Puesto Actual: #{status?.rank || '-'} en el ranking</span>
                  <span>Objetivo Semanal</span>
                </div>
                <div style={{ width: '100%', height: '10px', backgroundColor: 'var(--surface-hover)', borderRadius: 'var(--radius-full)', overflow: 'hidden' }}>
                  <div style={{ 
                    width: `${Math.min(100, ((status?.score?.weeklyPoints || 0) / 150) * 100)}%`, 
                    height: '100%', 
                    backgroundColor: 'var(--success)',
                    borderRadius: 'var(--radius-full)',
                    transition: 'width 0.5s ease'
                  }} />
                </div>
              </div>
            </div>

            {/* Daily Challenges Board (Stacked Vertically, Max 5) */}
            {config?.active ? (
              <div className="card" style={{ padding: '1.75rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 style={{ fontSize: '1.25rem', fontFamily: 'var(--font-heading)', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Sparkles className="text-primary" style={{ fill: 'var(--primary)' }} />
                    Tablero de Desafíos Diarios
                  </h3>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Resetean diariamente</span>
                </div>

                {dailyChallenges.length === 0 ? (
                  <p style={{ color: 'var(--text-secondary)', fontStyle: 'italic', padding: '1rem 0' }}>
                    No hay desafíos activos disponibles para hoy.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {dailyChallenges.map((task: TaskDefinition) => {
                      const taskIdKey = task.id || task.type;
                      const isSingleUse = !!task.singleUse || task.type === 'instagram_follow';
                      const isCompletedSingleUse = isSingleUse && historicalTaskTypes.includes(taskIdKey);
                      const isCompletedToday = completedTodayTypes.includes(taskIdKey);
                      const isDone = isCompletedSingleUse || isCompletedToday;

                      return (
                        <div 
                          key={taskIdKey}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.75rem',
                            padding: '1.25rem',
                            borderRadius: 'var(--radius-md)',
                            backgroundColor: isDone ? 'var(--surface-hover)' : 'var(--surface)',
                            border: `1px solid ${isDone ? 'var(--success)' : 'var(--surface-hover)'}`,
                            opacity: isDone ? 0.8 : 1,
                            boxShadow: 'var(--shadow-sm)'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem' }}>
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <span style={{ fontWeight: 600, fontSize: '1rem', color: 'var(--text-primary)' }}>
                                  {task.label}
                                </span>
                                {isSingleUse && (
                                  <span className="badge" style={{ backgroundColor: 'var(--surface-hover)', fontSize: '0.7rem' }}>Única vez</span>
                                )}
                              </div>
                              {task.category === 'QUESTION' && task.question && (
                                <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                                  Responde la pregunta interactiva para sumar tus puntos.
                                </p>
                              )}
                            </div>

                            <span className="badge badge-primary" style={{ fontSize: '0.85rem', fontWeight: 700 }}>
                              +{task.points} pts
                            </span>
                          </div>

                          {/* Action Buttons */}
                          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.25rem' }}>
                            {isDone ? (
                              <span className="badge badge-success" style={{ gap: '0.25rem', padding: '0.4rem 0.8rem', fontSize: '0.85rem' }}>
                                <CheckCircle style={{ width: '14px', height: '14px' }} />
                                {isCompletedSingleUse ? 'Completado (Única vez)' : 'Completado Hoy ✓'}
                              </span>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handlePerformTask(task)}
                                  className="btn btn-outline"
                                  style={{ padding: '0.4rem 1rem', fontSize: '0.85rem', gap: '0.35rem' }}
                                >
                                  Realizar
                                  {task.type === 'order_completed' || task.category === 'PURCHASE' ? (
                                    <ShoppingBag style={{ width: '14px', height: '14px' }} />
                                  ) : task.category === 'QUESTION' ? (
                                    <HelpCircle style={{ width: '14px', height: '14px' }} />
                                  ) : (
                                    <ExternalLink style={{ width: '14px', height: '14px' }} />
                                  )}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleVerifyTask(task)}
                                  className="btn btn-primary"
                                  disabled={verifyingTaskId === taskIdKey}
                                  style={{ padding: '0.4rem 1.25rem', fontSize: '0.85rem', gap: '0.35rem' }}
                                >
                                  {verifyingTaskId === taskIdKey ? 'Verificando...' : 'Verificar'}
                                  <ArrowRight style={{ width: '14px', height: '14px' }} />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div className="card" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                <HelpCircle style={{ width: '48px', height: '48px', margin: '0 auto 0.75rem', opacity: 0.5 }} />
                <h4 style={{ color: 'var(--text-primary)', marginBottom: '0.25rem' }}>Recompensas pausadas</h4>
                <p style={{ fontSize: '0.9rem' }}>El administrador no tiene activado el tablero de recompensas semanal en este momento.</p>
              </div>
            )}
          </div>

          {/* Right Column: Leaderboard & Prizes */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
            
            {/* Prizes Card */}
            {config?.prizeProducts && config.prizeProducts.length > 0 && (
              <div className="card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <h3 style={{ fontSize: '1.2rem', fontFamily: 'var(--font-heading)', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Gift className="text-secondary" />
                  Premios del Ranking
                </h3>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {config.prizeProducts.map((prize: any, idx: number) => (
                    <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.6rem 0.8rem', backgroundColor: 'var(--surface-hover)', borderRadius: 'var(--radius-sm)' }}>
                      <span style={{ fontSize: '1.2rem' }}>
                        {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : '🎁'}
                      </span>
                      <div>
                        <p style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-primary)' }}>{prize.name}</p>
                        <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{idx + 1}° Puesto del Top</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Leaderboard Ranking */}
            <div className="card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <h3 style={{ fontSize: '1.2rem', fontFamily: 'var(--font-heading)', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Trophy style={{ color: '#f1c40f' }} />
                Top Clasificación Semanal
              </h3>

              {leaderboard.length === 0 ? (
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Aún no hay puntuaciones esta semana. ¡Sé el primero!</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {leaderboard.map((entry) => (
                    <div
                      key={entry.userId}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '0.6rem 0.8rem',
                        borderRadius: 'var(--radius-sm)',
                        backgroundColor: entry.rank <= 3 ? 'var(--primary-light)' : 'transparent',
                        borderBottom: '1px solid var(--surface-hover)'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                        <span style={{ fontWeight: 700, fontSize: '0.9rem', width: '20px', color: 'var(--text-secondary)' }}>
                          #{entry.rank}
                        </span>
                        <span style={{ fontSize: '0.9rem', fontWeight: 500, color: 'var(--text-primary)' }}>
                          {entry.userName}
                        </span>
                      </div>
                      <span style={{ fontWeight: 700, color: 'var(--primary)', fontSize: '0.9rem' }}>
                        {entry.weeklyPoints} pts
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Question Interactive Modal */}
      {activeQuestionTask && (
        <div 
          onClick={() => setActiveQuestionTask(null)}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.75)',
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
              maxWidth: '520px',
              width: '100%',
              display: 'flex',
              flexDirection: 'column',
              gap: '1.5rem'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <span className="badge badge-primary" style={{ marginBottom: '0.4rem' }}>
                  Desafío de Pregunta (+{activeQuestionTask.points} pts)
                </span>
                <h3 style={{ fontSize: '1.25rem', fontFamily: 'var(--font-heading)', color: 'var(--text-primary)' }}>
                  {activeQuestionTask.label}
                </h3>
              </div>
              <button 
                onClick={() => setActiveQuestionTask(null)}
                style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}
              >
                <X style={{ width: '20px', height: '20px' }} />
              </button>
            </div>

            {activeQuestionTask.question && (
              <p style={{ fontSize: '1rem', color: 'var(--text-primary)', fontWeight: 500, backgroundColor: 'var(--surface-hover)', padding: '1rem', borderRadius: 'var(--radius-md)' }}>
                ❓ &ldquo;{activeQuestionTask.question}&rdquo;
              </p>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                Selecciona la respuesta correcta:
              </label>
              {(activeQuestionTask.options || []).map((opt, idx) => {
                const isSelected = selectedOptionIndex === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedOptionIndex(idx)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.75rem',
                      padding: '0.75rem 1rem',
                      borderRadius: 'var(--radius-md)',
                      border: `2px solid ${isSelected ? 'var(--primary)' : 'var(--surface-hover)'}`,
                      backgroundColor: isSelected ? 'var(--primary-light)' : 'var(--surface)',
                      color: 'var(--text-primary)',
                      cursor: 'pointer',
                      textAlign: 'left',
                      fontWeight: isSelected ? 600 : 400
                    }}
                  >
                    <span style={{ width: '24px', height: '24px', borderRadius: '50%', border: '2px solid var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.8rem', fontWeight: 700 }}>
                      {String.fromCharCode(65 + idx)}
                    </span>
                    {opt}
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button 
                type="button" 
                onClick={() => setActiveQuestionTask(null)}
                className="btn btn-outline"
                style={{ padding: '0.5rem 1rem' }}
              >
                Cancelar
              </button>
              <button 
                type="button"
                onClick={() => {
                  if (selectedOptionIndex === null) {
                    toast.error('Selecciona una opción antes de responder');
                    return;
                  }
                  handleVerifyTask(activeQuestionTask, selectedOptionIndex);
                }}
                className="btn btn-primary"
                style={{ padding: '0.5rem 1.25rem' }}
              >
                Enviar Respuesta & Verificar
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
