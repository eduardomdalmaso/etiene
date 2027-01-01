import React, { useEffect, useState } from 'react';
import { Maximize2, Minimize2, Plus } from 'lucide-react';
import { DatePicker } from './DatePicker';
import { formatTimeInput, normalizeDateInput } from '../utils/timeCalc';
import { readUiState, UI_KEYS, writeUiState } from '../utils/uiState';

export interface NewActivityInput {
  date: string;
  description: string;
  startTime: string;
  endTime: string;
  observation: string;
}

interface NewActivityModalProps {
  categories: string[];
  onAdd: (activity: NewActivityInput) => void;
  onClose: () => void;
}

const getTodayISO = (): string => {
  const today = new Date();
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
};

export const NewActivityModal: React.FC<NewActivityModalProps> = ({ categories, onAdd, onClose }) => {
  const [date, setDate] = useState(getTodayISO);
  const [description, setDescription] = useState('');
  const [startTime, setStartTime] = useState('07:00');
  const [endTime, setEndTime] = useState('17:00');
  const [observation, setObservation] = useState(() =>
    readUiState<string>(UI_KEYS.activitiesLastObservation, '')
  );
  const [isExpanded, setIsExpanded] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedDate = normalizeDateInput(date) || date.trim();
    const formattedStart = formatTimeInput(startTime);
    const formattedEnd = formatTimeInput(endTime);

    writeUiState(UI_KEYS.activitiesLastObservation, observation);
    onAdd({
      date: normalizedDate,
      description,
      startTime: formattedStart,
      endTime: formattedEnd,
      observation,
    });
    onClose();
  };

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      width: '100vw',
      height: '100vh',
      backgroundColor: 'rgba(0, 0, 0, 0.2)',
      zIndex: 9999,
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      padding: '16px',
    }}>
      <div className="win-window" style={{ width: isExpanded ? '94vw' : '520px', height: isExpanded ? '90vh' : undefined, maxWidth: '100%', maxHeight: '92vh', display: 'flex', flexDirection: 'column', boxShadow: '2px 2px 10px rgba(0,0,0,0.3)', padding: '3px' }}>
        <div className="win-titlebar">
          <span className="win-titlebar-text" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Plus size={12} />
            Novo Registro de Atividade
          </span>
          <div className="win-titlebar-controls">
            <button type="button" className="win-titlebar-btn" onClick={() => setIsExpanded(prev => !prev)} title={isExpanded ? 'Restaurar' : 'Maximizar'}>
              {isExpanded ? <Minimize2 size={10} /> : <Maximize2 size={10} />}
            </button>
            <button type="button" className="win-titlebar-btn" onClick={onClose}>X</button>
          </div>
        </div>

        <form onSubmit={handleSubmit} style={{ background: 'var(--win-face)', padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px', flex: 1, overflowY: 'auto' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">DATA</label>
              <DatePicker value={date} onChange={setDate} required />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">PROJETO / OBSERVAÇÃO</label>
              <select className="form-input" value={observation} onChange={e => setObservation(e.target.value)}>
                <option value="">(Sem Projeto)</option>
                {categories.map((cat, idx) => (
                  <option key={idx} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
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
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">DESCRIÇÃO DA ATIVIDADE</label>
            <input
              type="text"
              className="form-input"
              placeholder="O que você fez?"
              value={description}
              onChange={e => setDescription(e.target.value)}
              required
              autoFocus
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
            <button type="submit" className="btn" style={{ fontWeight: 'bold', minWidth: '100px' }}>
              <Plus size={12} style={{ marginRight: '4px' }} /> Adicionar
            </button>
            <button type="button" className="btn" onClick={onClose} style={{ minWidth: '80px' }}>
              Cancelar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
