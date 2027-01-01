import React, { useState } from 'react';
import { Edit2, Save } from 'lucide-react';

interface WorkdayModalProps {
  workdayHoursMonThu: number;
  workdayHoursFri: number;
  weeklyHours: number;
  weekendHours: number;
  fetchHolidays: boolean;
  setWorkdayHoursMonThu: (val: number) => void;
  setWorkdayHoursFri: (val: number) => void;
  setWeeklyHours: (val: number) => void;
  setWeekendHours: (val: number) => void;
  setFetchHolidays: (val: boolean) => void;
  onSaveSettings: (e: React.FormEvent) => void;
  onClose: () => void;
}

export const WorkdayModal: React.FC<WorkdayModalProps> = ({
  workdayHoursMonThu,
  workdayHoursFri,
  weeklyHours,
  weekendHours,
  fetchHolidays,
  setWorkdayHoursMonThu,
  setWorkdayHoursFri,
  setWeeklyHours,
  setWeekendHours,
  setFetchHolidays,
  onSaveSettings,
  onClose,
}) => {
  const [isEditing, setIsEditing] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    onSaveSettings(e);
    setIsEditing(false);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="form-label" style={{ fontWeight: 'bold' }}>REGISTRO ATUAL</span>
        <button type="button" onClick={() => setIsEditing(true)} className="btn" style={{ height: '22px', padding: '0 8px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          <Edit2 size={11} /> Registrar
        </button>
      </div>

      <div className="win-inset" style={{ background: '#fff', padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '11px', color: '#000' }}>
        <div><strong style={{ color: '#555' }}>SEGUNDA A QUINTA:</strong> {workdayHoursMonThu}h</div>
        <div><strong style={{ color: '#555' }}>SEXTA-FEIRA:</strong> {workdayHoursFri}h</div>
        <div><strong style={{ color: '#555' }}>LIMITE/META SEMANAL:</strong> {weeklyHours}h</div>
        <div><strong style={{ color: '#555' }}>META FINAL DE SEMANA:</strong> {weekendHours}h</div>
        <div><strong style={{ color: '#555' }}>FERIADOS NACIONAIS AUTO:</strong> {fetchHolidays ? 'Sim' : 'Não'}</div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button type="button" className="btn" onClick={onClose}>Fechar</button>
      </div>

      {isEditing && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.2)', zIndex: 10000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          <div className="win-window" style={{ width: '400px', padding: '3px', boxShadow: '2px 2px 10px rgba(0,0,0,0.35)' }}>
            <div className="win-titlebar">
              <span className="win-titlebar-text">Registrar Parâmetros de Jornada</span>
              <div className="win-titlebar-controls">
                <button type="button" className="win-titlebar-btn" onClick={() => setIsEditing(false)}>X</button>
              </div>
            </div>
            <form onSubmit={handleSubmit} style={{ background: 'var(--win-face)', padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="form-group">
                <label className="form-label">JORNADA DE SEGUNDA A QUINTA (HORAS)</label>
                <input type="number" step="0.5" className="form-input" value={workdayHoursMonThu} onChange={e => setWorkdayHoursMonThu(Number(e.target.value))} required autoFocus />
              </div>
              <div className="form-group">
                <label className="form-label">JORNADA DE SEXTA-FEIRA (HORAS)</label>
                <input type="number" step="0.5" className="form-input" value={workdayHoursFri} onChange={e => setWorkdayHoursFri(Number(e.target.value))} required />
              </div>
              <div className="form-group">
                <label className="form-label">LIMITE/META SEMANAL (HORAS)</label>
                <input type="number" step="0.5" className="form-input" value={weeklyHours} onChange={e => setWeeklyHours(Number(e.target.value))} required />
              </div>
              <div className="form-group">
                <label className="form-label">META JORNADA FINAL DE SEMANA (HORAS)</label>
                <input type="number" step="0.5" className="form-input" value={weekendHours} onChange={e => setWeekendHours(Number(e.target.value))} required />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', margin: '4px 0' }}>
                <input type="checkbox" id="fetchHolidaysModal" checked={fetchHolidays} onChange={e => setFetchHolidays(e.target.checked)} style={{ cursor: 'pointer' }} />
                <label htmlFor="fetchHolidaysModal" style={{ fontSize: '11px', color: '#000', cursor: 'pointer' }}>Buscar feriados nacionais do Brasil automaticamente</label>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
                <button type="submit" className="btn" style={{ fontWeight: 'bold' }}><Save size={12} style={{ marginRight: '4px' }} /> Salvar</button>
                <button type="button" className="btn" onClick={() => setIsEditing(false)}>Cancelar</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
