import React, { useState } from 'react';
import { Calendar, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { DatePicker } from '../DatePicker';
import { useMessageBox } from '../../contexts/MessageBoxContext';
import { addLog } from '../../utils/logger';
import { normalizeDateInput } from '../../utils/timeCalc';
import { getHolidays, setHolidays as persistHolidays } from '../../utils/database';

export interface Holiday {
  id: number;
  date: string;
  name: string;
  isCustom: boolean;
}

interface HolidaysModalProps {
  fetchHolidays: boolean;
  onLogsChanged: () => void;
  onClose: () => void;
}

export const HolidaysModal: React.FC<HolidaysModalProps> = ({ fetchHolidays, onLogsChanged, onClose }) => {
  const { showMessage } = useMessageBox();
  const [holidays, setHolidays] = useState<Holiday[]>(() => getHolidays());
  const [isSyncing, setIsSyncing] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [newDate, setNewDate] = useState('');
  const [newName, setNewName] = useState('');

  const handleSyncHolidays = async () => {
    setIsSyncing(true);
    try {
      const year = new Date().getFullYear();
      const response = await fetch(`https://brasilapi.com.br/api/feriados/v1/${year}`);
      if (!response.ok) throw new Error('Falha ao buscar feriados da API.');
      const data = await response.json();
      const fetchedHolidays: Holiday[] = data.map((h: any, index: number) => ({
        id: index + 1000,
        date: h.date,
        name: h.name,
        isCustom: false,
      }));
      const merged = [...holidays.filter(h => h.isCustom), ...fetchedHolidays].sort((a, b) => a.date.localeCompare(b.date));
      setHolidays(merged);
      persistHolidays(merged);
      addLog('holiday', `Feriados nacionais de ${year} sincronizados automaticamente via BrasilAPI (${fetchedHolidays.length} feriados).`);
      onLogsChanged();
      showMessage(`Sincronização concluída!\n${fetchedHolidays.length} feriados nacionais de ${year} foram carregados com sucesso.`, 'info', 'Sincronizador');
    } catch (error) {
      console.error(error);
      addLog('holiday', `Falha ao sincronizar feriados: ${error instanceof Error ? error.message : String(error)}`);
      onLogsChanged();
      showMessage('Erro ao buscar feriados da BrasilAPI.\nPor favor, verifique sua conexão com a internet.', 'error', 'Sincronizador');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleAddHoliday = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDate || !newName.trim()) return;
    const normalizedDate = normalizeDateInput(newDate);
    if (!normalizedDate) {
      showMessage('Data inválida. Use o formato AAAA-MM-DD ou DD/MM/AAAA.', 'warning', 'Cadastro de Feriado');
      return;
    }
    if (holidays.some(h => (normalizeDateInput(h.date) || h.date.trim()) === normalizedDate)) {
      showMessage('Já existe um feriado cadastrado para esta data.', 'warning', 'Cadastro de Feriado');
      return;
    }
    const holiday: Holiday = { id: Date.now(), date: normalizedDate, name: newName.trim(), isCustom: true };
    const updated = [...holidays, holiday].sort((a, b) => a.date.localeCompare(b.date));
    setHolidays(updated);
    persistHolidays(updated);
    addLog('holiday', `Feriado personalizado adicionado: "${holiday.name}" em ${normalizedDate}.`);
    onLogsChanged();
    setNewDate('');
    setNewName('');
    setIsAdding(false);
  };

  const handleDeleteHoliday = (id: number) => {
    const target = holidays.find(h => h.id === id);
    const updated = holidays.filter(h => h.id !== id);
    setHolidays(updated);
    persistHolidays(updated);
    if (target) {
      addLog('holiday', `Feriado removido: "${target.name}" (${target.date}).`);
      onLogsChanged();
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', flex: 1, minHeight: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
        <span className="form-label" style={{ fontWeight: 'bold' }}>REGISTROS ({holidays.length})</span>
        <div style={{ display: 'flex', gap: '6px' }}>
          {fetchHolidays && (
            <button onClick={handleSyncHolidays} disabled={isSyncing} className="btn btn-secondary" style={{ padding: '0 8px', display: 'inline-flex', alignItems: 'center', gap: '4px', height: '22px' }}>
              <RefreshCw size={10} className={isSyncing ? 'spin' : ''} style={{ animation: isSyncing ? 'spin 1s linear infinite' : 'none' }} />
              Sincronizar API
            </button>
          )}
          <button type="button" onClick={() => setIsAdding(true)} className="btn" style={{ height: '22px', padding: '0 8px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Plus size={12} /> Registrar
          </button>
        </div>
      </div>

      <div style={{ flex: 1, minHeight: '200px', overflowY: 'auto', background: 'white', border: '2px solid', borderColor: 'var(--win-shadow-light) var(--win-highlight) var(--win-highlight) var(--win-shadow-light)' }}>
        {holidays.map((hol) => (
          <div key={hol.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 12px', borderBottom: '1px solid var(--win-face)', background: 'white', color: 'black', fontSize: '11px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Calendar size={12} style={{ color: hol.isCustom ? 'var(--color-secondary)' : 'var(--color-primary)' }} />
              <span style={{ fontWeight: 'bold' }}>{hol.date}</span>
              <span style={{ color: '#222', marginLeft: '0.5rem' }}>{hol.name}</span>
            </div>
            <button onClick={() => handleDeleteHoliday(hol.id)} style={{ border: 'none', background: 'transparent', color: 'var(--color-error)', cursor: 'pointer', padding: '2px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Trash2 size={12} />
            </button>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onClose}>Fechar</button>
      </div>

      {isAdding && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.2)', zIndex: 10000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          <div className="win-window" style={{ width: '400px', padding: '3px', boxShadow: '2px 2px 10px rgba(0,0,0,0.35)' }}>
            <div className="win-titlebar">
              <span className="win-titlebar-text">Registrar Feriado</span>
              <div className="win-titlebar-controls">
                <button type="button" className="win-titlebar-btn" onClick={() => setIsAdding(false)}>X</button>
              </div>
            </div>
            <form onSubmit={handleAddHoliday} style={{ background: 'var(--win-face)', padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">DATA</label>
                <DatePicker value={newDate} onChange={setNewDate} required />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">NOME</label>
                <input type="text" className="form-input" placeholder="Ex: Feriado Local" value={newName} onChange={e => setNewName(e.target.value)} required />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="submit" className="btn" style={{ fontWeight: 'bold' }}><Plus size={12} style={{ marginRight: '4px' }} /> Salvar</button>
                <button type="button" className="btn" onClick={() => { setNewDate(''); setNewName(''); setIsAdding(false); }}>Cancelar</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
