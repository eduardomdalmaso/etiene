import React, { useState } from 'react';
import { Plus, Trash2, Edit2, Check, X } from 'lucide-react';
import { DatePicker } from '../components/DatePicker';
import initialActivities from '../data/initial_activities.json';
import { addLog } from '../utils/logger';
import { formatTimeInput } from '../utils/timeCalc';

interface Activity {
  id: number;
  date: string;
  description: string;
  startTime: string;
  endTime: string;
  observation: string;
}

export const Activities: React.FC = () => {
  const [activities, setActivities] = useState<Activity[]>(() => {
    const saved = localStorage.getItem('activities');
    if (saved) return JSON.parse(saved);
    
    // Parse and load initial activities from JSON (excluding computed columns)
    const formatted = initialActivities.map((act: any) => ({
      id: act.id,
      date: act.date,
      description: act.description || '',
      startTime: act.startTime,
      endTime: act.endTime,
      observation: act.observation || ''
    }));
    
    localStorage.setItem('activities', JSON.stringify(formatted));
    return formatted;
  });

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 50;

  // Categories/Projects dynamically loaded from settings
  const [categories] = useState<string[]>(() => {
    const saved = localStorage.getItem('categories');
    return saved ? JSON.parse(saved) : ['Páscoa', 'Projeto CD2', 'Projeto CD3', 'Roosevelt'];
  });

  // Form states
  const [date, setDate] = useState(() => {
    const today = new Date();
    const formatNumber = (num: number) => num.toString().padStart(2, '0');
    return `${today.getFullYear()}-${formatNumber(today.getMonth() + 1)}-${formatNumber(today.getDate())}`;
  });
  const [description, setDescription] = useState('');
  const [startTime, setStartTime] = useState('07:00');
  const [endTime, setEndTime] = useState('17:00');
  const [observation, setObservation] = useState('');
  
  // Editing states
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDesc, setEditDesc] = useState('');
  const [editStart, setEditStart] = useState('');
  const [editEnd, setEditEnd] = useState('');
  const [editObs, setEditObs] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();

    const formattedStart = formatTimeInput(startTime);
    const formattedEnd = formatTimeInput(endTime);

    const newActivity: Activity = {
      id: Date.now(),
      date,
      description,
      startTime: formattedStart,
      endTime: formattedEnd,
      observation
    };

    const updated = [newActivity, ...activities];
    setActivities(updated);
    localStorage.setItem('activities', JSON.stringify(updated));
    addLog('activity', `Atividade registrada: "${description}" para o dia ${date} (${formattedStart} - ${formattedEnd}).`);
    setDescription('');
    setObservation('');
    setStartTime('07:00');
    setEndTime('17:00');
    setCurrentPage(1); // Reset to first page
  };

  const handleDelete = (id: number) => {
    const target = activities.find(a => a.id === id);
    const updated = activities.filter(a => a.id !== id);
    setActivities(updated);
    localStorage.setItem('activities', JSON.stringify(updated));
    if (target) {
      addLog('activity', `Atividade deletada: "${target.description}" de ${target.date} (${target.startTime} - ${target.endTime}).`);
    }
  };

  const startEdit = (act: Activity) => {
    setEditingId(act.id);
    setEditDesc(act.description);
    setEditStart(act.startTime);
    setEditEnd(act.endTime);
    setEditObs(act.observation);
  };

  const saveEdit = (id: number) => {
    const old = activities.find(a => a.id === id);
    const formattedStart = formatTimeInput(editStart);
    const formattedEnd = formatTimeInput(editEnd);
    const updated = activities.map(a => 
      a.id === id ? { 
        ...a, 
        description: editDesc, 
        startTime: formattedStart, 
        endTime: formattedEnd, 
        observation: editObs 
      } : a
    );
    setActivities(updated);
    localStorage.setItem('activities', JSON.stringify(updated));
    setEditingId(null);
    if (old) {
      addLog('activity', `Atividade editada: "${old.description}" -> "${editDesc}" em ${old.date} (${old.startTime} - ${old.endTime} -> ${formattedStart} - ${formattedEnd}).`);
    }
  };

  const totalPages = Math.ceil(activities.length / pageSize) || 1;
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (safeCurrentPage - 1) * pageSize;
  const paginatedActivities = activities.slice(startIndex, startIndex + pageSize);

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', gap: '1rem', overflow: 'hidden' }}>
      <header style={{ flexShrink: 0 }}>
        <h2 style={{ fontSize: '1.75rem', fontWeight: 800 }}>Atividades</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '0.25rem' }}>
          Registre, edite e acompanhe suas atividades diárias. O cálculo de horas normais e extras é realizado automaticamente no Dashboard e nos Relatórios.
        </p>
      </header>

      {/* Adicionar Atividade */}
      <form onSubmit={handleAdd} className="glass-panel" style={{ flexShrink: 0, padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: 0 }}>
        <h3 style={{ fontSize: '1.1rem', fontWeight: 700, borderBottom: '1px solid var(--border-glass)', paddingBottom: '0.25rem', marginBottom: '0.25rem' }}>
          Novo Registro de Atividade
        </h3>
        
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">DATA</label>
            <DatePicker value={date} onChange={setDate} required />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">HORÁRIO INÍCIO</label>
            <input 
              type="text" 
              className="form-input" 
              placeholder="HH:MM" 
              value={startTime} 
              onChange={e => setStartTime(e.target.value)} 
              onBlur={e => setStartTime(formatTimeInput(e.target.value))}
              onKeyDown={e => { if (e.key === 'Enter') setStartTime(formatTimeInput(startTime)); }}
              required 
            />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">HORÁRIO TÉRMINO</label>
            <input 
              type="text" 
              className="form-input" 
              placeholder="HH:MM" 
              value={endTime} 
              onChange={e => setEndTime(e.target.value)} 
              onBlur={e => setEndTime(formatTimeInput(e.target.value))}
              onKeyDown={e => { if (e.key === 'Enter') setEndTime(formatTimeInput(endTime)); }}
              required 
            />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">PROJETO / OBSERVAÇÃO</label>
            <select 
              className="form-input" 
              value={observation} 
              onChange={e => setObservation(e.target.value)}
            >
              <option value="">(Sem Projeto)</option>
              {categories.map((cat, idx) => (
                <option key={idx} value={cat}>{cat}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-group" style={{ marginTop: '0.25rem', marginBottom: 0 }}>
          <label className="form-label">DESCRIÇÃO DA ATIVIDADE</label>
          <input type="text" className="form-input" placeholder="O que você fez?" value={description} onChange={e => setDescription(e.target.value)} required />
        </div>

        <button type="submit" className="btn" style={{ height: '24px', alignSelf: 'flex-start', minWidth: '100px', marginTop: '0.5rem' }}>
          <Plus size={12} style={{ marginRight: '4px' }} /> Adicionar
        </button>
      </form>

      {/* Tabela de Atividades com rolagem e paginação */}
      <div className="glass-panel" style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: 0, marginBottom: 0 }}>
        <div style={{ flex: 1, overflowY: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr>
                <th style={{ padding: '6px 8px', fontSize: '11px', width: '90px', textAlign: 'center' }}>Dia</th>
                <th style={{ padding: '6px 8px', fontSize: '11px', width: '70px', textAlign: 'center' }}>Início</th>
                <th style={{ padding: '6px 8px', fontSize: '11px', width: '70px', textAlign: 'center' }}>Término</th>
                <th style={{ padding: '6px 8px', fontSize: '11px' }}>Descrição</th>
                <th style={{ padding: '6px 8px', fontSize: '11px', width: '150px' }}>Observação</th>
                <th style={{ padding: '6px 8px', fontSize: '11px', width: '70px', textAlign: 'right' }}>Ações</th>
              </tr>
            </thead>
            <tbody>
              {paginatedActivities.map(act => (
                <tr key={act.id} style={{ borderBottom: '1px solid var(--win-face)' }}>
                  {/* DATA */}
                  <td style={{ padding: '6px 8px', fontSize: '11px', textAlign: 'center' }}>
                    {act.date}
                  </td>
                  
                  {/* START TIME */}
                  <td style={{ padding: '6px 8px', fontSize: '11px', textAlign: 'center' }}>
                    {editingId === act.id ? (
                      <input 
                        type="text" 
                        className="form-input" 
                        value={editStart} 
                        onChange={e => setEditStart(e.target.value)} 
                        onBlur={e => setEditStart(formatTimeInput(e.target.value))}
                        onKeyDown={e => { if (e.key === 'Enter') setEditStart(formatTimeInput(editStart)); }}
                        style={{ padding: '2px', width: '55px', textAlign: 'center' }} 
                      />
                    ) : (
                      act.startTime
                    )}
                  </td>

                  {/* END TIME */}
                  <td style={{ padding: '6px 8px', fontSize: '11px', textAlign: 'center' }}>
                    {editingId === act.id ? (
                      <input 
                        type="text" 
                        className="form-input" 
                        value={editEnd} 
                        onChange={e => setEditEnd(e.target.value)} 
                        onBlur={e => setEditEnd(formatTimeInput(e.target.value))}
                        onKeyDown={e => { if (e.key === 'Enter') setEditEnd(formatTimeInput(editEnd)); }}
                        style={{ padding: '2px', width: '55px', textAlign: 'center' }} 
                      />
                    ) : (
                      act.endTime
                    )}
                  </td>

                  {/* DESCRIPTION */}
                  <td style={{ padding: '6px 8px', fontSize: '11px' }}>
                    {editingId === act.id ? (
                      <input type="text" className="form-input" value={editDesc} onChange={e => setEditDesc(e.target.value)} style={{ padding: '2px' }} />
                    ) : (
                      act.description
                    )}
                  </td>

                  {/* OBSERVATION */}
                  <td style={{ padding: '6px 8px', fontSize: '11px', fontStyle: 'italic' }}>
                    {editingId === act.id ? (
                      <select 
                        className="form-input" 
                        value={editObs} 
                        onChange={e => setEditObs(e.target.value)}
                        style={{ padding: '2px', width: '100%' }}
                      >
                        <option value="">(Sem Projeto)</option>
                        {categories.map((cat, idx) => (
                          <option key={idx} value={cat}>{cat}</option>
                        ))}
                      </select>
                    ) : (
                      act.observation
                    )}
                  </td>

                  {/* ACTIONS */}
                  <td style={{ padding: '4px 6px', textAlign: 'right' }}>
                    <div style={{ display: 'inline-flex', gap: '0.25rem' }}>
                      {editingId === act.id ? (
                        <>
                          <button onClick={() => saveEdit(act.id)} className="win-titlebar-btn" style={{ width: '18px', height: '18px' }}>
                            <Check size={12} style={{ color: 'var(--color-success)' }} />
                          </button>
                          <button onClick={() => setEditingId(null)} className="win-titlebar-btn" style={{ width: '18px', height: '18px' }}>
                            <X size={12} style={{ color: 'var(--color-error)' }} />
                          </button>
                        </>
                      ) : (
                        <>
                          <button onClick={() => startEdit(act)} className="win-titlebar-btn" style={{ width: '18px', height: '18px' }}>
                            <Edit2 size={10} />
                          </button>
                          <button onClick={() => handleDelete(act.id)} className="win-titlebar-btn" style={{ width: '18px', height: '18px' }}>
                            <Trash2 size={10} style={{ color: 'var(--color-error)' }} />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {paginatedActivities.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                    Nenhuma atividade registrada no momento.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Barra de Paginação Estilo Windows 98 */}
        <div style={{
          flexShrink: 0,
          background: 'var(--win-face)',
          padding: '6px 12px',
          borderTop: '2px solid var(--win-shadow-light)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: '11px',
          color: '#000',
          userSelect: 'none'
        }}>
          <div>
            Exibindo <span style={{ fontWeight: 'bold' }}>{activities.length > 0 ? startIndex + 1 : 0}</span>-
            <span style={{ fontWeight: 'bold' }}>{Math.min(startIndex + pageSize, activities.length)}</span> de{' '}
            <span style={{ fontWeight: 'bold' }}>{activities.length}</span> registros
          </div>
          
          <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
            <button
              type="button"
              className="btn"
              onClick={() => setCurrentPage(1)}
              disabled={safeCurrentPage === 1}
              style={{ padding: '2px 6px', fontSize: '10px', minWidth: '30px' }}
            >
              &lt;&lt;
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
              disabled={safeCurrentPage === 1}
              style={{ padding: '2px 6px', fontSize: '10px', minWidth: '24px' }}
            >
              &lt;
            </button>
            
            <span style={{ padding: '0 8px', fontSize: '11px' }}>
              Página <span style={{ fontWeight: 'bold' }}>{safeCurrentPage}</span> de <span style={{ fontWeight: 'bold' }}>{totalPages}</span>
            </span>

            <button
              type="button"
              className="btn"
              onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
              disabled={safeCurrentPage === totalPages}
              style={{ padding: '2px 6px', fontSize: '10px', minWidth: '24px' }}
            >
              &gt;
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => setCurrentPage(totalPages)}
              disabled={safeCurrentPage === totalPages}
              style={{ padding: '2px 6px', fontSize: '10px', minWidth: '30px' }}
            >
              &gt;&gt;
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
