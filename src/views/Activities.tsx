import React, { useState } from 'react';
import { Plus, Trash2, Edit2, Check, X } from 'lucide-react';
import { NewActivityInput, NewActivityModal } from '../components/NewActivityModal';
import { addLog } from '../utils/logger';
import { formatTimeInput } from '../utils/timeCalc';
import { getActivities, getCategories, setActivities as persistActivities } from '../utils/database';
import { readUiState, UI_KEYS, writeUiState } from '../utils/uiState';

interface Activity {
  id: number;
  date: string;
  description: string;
  startTime: string;
  endTime: string;
  observation: string;
}

export const Activities: React.FC = () => {
  const [activities, setActivities] = useState<Activity[]>(() => getActivities());

  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(() => readUiState<number>(UI_KEYS.activitiesPage, 1));
  const pageSize = 50;

  const [categories] = useState<string[]>(() => getCategories());

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDesc, setEditDesc] = useState('');
  const [editStart, setEditStart] = useState('');
  const [editEnd, setEditEnd] = useState('');
  const [editObs, setEditObs] = useState('');

  const updatePage = (nextPage: number | ((prev: number) => number)) => {
    setCurrentPage(prev => {
      const resolved = typeof nextPage === 'function' ? nextPage(prev) : nextPage;
      writeUiState(UI_KEYS.activitiesPage, resolved);
      return resolved;
    });
  };

  const handleAdd = (input: NewActivityInput) => {
    const newActivity: Activity = {
      id: Date.now(),
      ...input,
    };
    const updated = [newActivity, ...activities];
    setActivities(updated);
    persistActivities(updated);
    addLog('activity', `Atividade registrada: "${input.description}" para o dia ${input.date} (${input.startTime} - ${input.endTime}).`);
    updatePage(1);
  };

  const handleDelete = (id: number) => {
    const target = activities.find(a => a.id === id);
    const updated = activities.filter(a => a.id !== id);
    setActivities(updated);
    persistActivities(updated);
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
      a.id === id ? { ...a, description: editDesc, startTime: formattedStart, endTime: formattedEnd, observation: editObs } : a
    );
    setActivities(updated);
    persistActivities(updated);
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
      <header style={{ flexShrink: 0, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '1rem', flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ fontSize: '1.75rem', fontWeight: 800 }}>Atividades</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '0.25rem' }}>
            Registre, edite e acompanhe suas atividades diárias. O cálculo de horas normais e extras é realizado automaticamente no Dashboard e nos Relatórios.
          </p>
        </div>
        <button
          type="button"
          className="btn"
          onClick={() => setIsNewModalOpen(true)}
          style={{ height: '28px', padding: '0 12px', fontWeight: 'bold', display: 'inline-flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}
        >
          <Plus size={14} /> Nova Atividade
        </button>
      </header>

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
                  <td style={{ padding: '6px 8px', fontSize: '11px', textAlign: 'center' }}>{act.date}</td>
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
                    ) : act.startTime}
                  </td>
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
                    ) : act.endTime}
                  </td>
                  <td style={{ padding: '6px 8px', fontSize: '11px' }}>
                    {editingId === act.id ? (
                      <input type="text" className="form-input" value={editDesc} onChange={e => setEditDesc(e.target.value)} style={{ padding: '2px' }} />
                    ) : act.description}
                  </td>
                  <td style={{ padding: '6px 8px', fontSize: '11px', fontStyle: 'italic' }}>
                    {editingId === act.id ? (
                      <select className="form-input" value={editObs} onChange={e => setEditObs(e.target.value)} style={{ padding: '2px', width: '100%' }}>
                        <option value="">(Sem Projeto)</option>
                        {categories.map((cat, idx) => <option key={idx} value={cat}>{cat}</option>)}
                      </select>
                    ) : act.observation}
                  </td>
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
          userSelect: 'none',
        }}>
          <div>
            Exibindo <span style={{ fontWeight: 'bold' }}>{activities.length > 0 ? startIndex + 1 : 0}</span>-
            <span style={{ fontWeight: 'bold' }}>{Math.min(startIndex + pageSize, activities.length)}</span> de{' '}
            <span style={{ fontWeight: 'bold' }}>{activities.length}</span> registros
          </div>
          <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
            <button type="button" className="btn" onClick={() => updatePage(1)} disabled={safeCurrentPage === 1} style={{ padding: '2px 6px', fontSize: '10px', minWidth: '30px' }}>&lt;&lt;</button>
            <button type="button" className="btn" onClick={() => updatePage(prev => Math.max(1, prev - 1))} disabled={safeCurrentPage === 1} style={{ padding: '2px 6px', fontSize: '10px', minWidth: '24px' }}>&lt;</button>
            <span style={{ padding: '0 8px', fontSize: '11px' }}>
              Página <span style={{ fontWeight: 'bold' }}>{safeCurrentPage}</span> de <span style={{ fontWeight: 'bold' }}>{totalPages}</span>
            </span>
            <button type="button" className="btn" onClick={() => updatePage(prev => Math.min(totalPages, prev + 1))} disabled={safeCurrentPage === totalPages} style={{ padding: '2px 6px', fontSize: '10px', minWidth: '24px' }}>&gt;</button>
            <button type="button" className="btn" onClick={() => updatePage(totalPages)} disabled={safeCurrentPage === totalPages} style={{ padding: '2px 6px', fontSize: '10px', minWidth: '30px' }}>&gt;&gt;</button>
          </div>
        </div>
      </div>

      {isNewModalOpen && (
        <NewActivityModal
          categories={categories}
          onAdd={handleAdd}
          onClose={() => setIsNewModalOpen(false)}
        />
      )}
    </div>
  );
};
