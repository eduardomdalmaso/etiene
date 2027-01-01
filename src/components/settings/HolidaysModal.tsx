import React, { useEffect, useState } from 'react';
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
  const [repeatYearly, setRepeatYearly] = useState(false);
  const [syncYear, setSyncYear] = useState<number>(() => new Date().getFullYear());
  const [originFilter, setOriginFilter] = useState<'all' | 'api' | 'custom'>('all');

  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from({ length: 16 }, (_, i) => currentYear - 6 + i);

  const handleSyncHolidays = async (targetYear = syncYear, silent = false) => {
    setIsSyncing(true);
    try {
      const response = await fetch(`https://brasilapi.com.br/api/feriados/v1/${targetYear}`);
      if (!response.ok) throw new Error('Falha ao buscar feriados da API.');
      const data = await response.json();
      const fetchedHolidays: Holiday[] = data.map((h: any, index: number) => ({
        id: targetYear * 100 + index + 1,
        date: h.date,
        name: h.name,
        isCustom: false,
      }));
      setHolidays(prev => {
        const kept = prev.filter(h => h.isCustom || !h.date.startsWith(`${targetYear}-`));
        const merged = [...kept, ...fetchedHolidays].sort((a, b) => a.date.localeCompare(b.date));
        persistHolidays(merged);
        return merged;
      });
      addLog('holiday', `Feriados nacionais de ${targetYear} sincronizados automaticamente via BrasilAPI (${fetchedHolidays.length} feriados).`);
      onLogsChanged();
      if (!silent) {
        showMessage(`Sincronização concluída!\n${fetchedHolidays.length} feriados nacionais de ${targetYear} foram carregados com sucesso.`, 'info', 'Sincronizador');
      }
    } catch (error) {
      if (!silent) {
        console.error(error);
        addLog('holiday', `Falha ao sincronizar feriados: ${error instanceof Error ? error.message : String(error)}`);
        onLogsChanged();
        showMessage('Erro ao buscar feriados da BrasilAPI.\nPor favor, verifique sua conexão com a internet.', 'error', 'Sincronizador');
      }
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    if (!fetchHolidays) return;
    const hasCurrentYear = holidays.some(h => !h.isCustom && h.date.startsWith(`${currentYear}-`));
    if (!hasCurrentYear) {
      handleSyncHolidays(currentYear, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAddHoliday = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDate || !newName.trim()) return;
    const normalizedDate = normalizeDateInput(newDate);
    if (!normalizedDate) {
      showMessage('Data inválida. Use o formato AAAA-MM-DD ou DD/MM/AAAA.', 'warning', 'Cadastro de Feriado');
      return;
    }
    const [baseYearStr, mm, dd] = normalizedDate.split('-');
    const baseYear = parseInt(baseYearStr, 10);
    const totalYears = repeatYearly ? 20 : 0;
    const existingDates = new Set(holidays.map(h => normalizeDateInput(h.date) || h.date.trim()));
    const created: Holiday[] = [];
    for (let offset = 0; offset <= totalYears; offset += 1) {
      const targetDate = `${baseYear + offset}-${mm}-${dd}`;
      if (existingDates.has(targetDate)) continue;
      created.push({ id: Date.now() + offset, date: targetDate, name: newName.trim(), isCustom: true });
    }
    if (created.length === 0) {
      showMessage('Já existe um feriado cadastrado para esta(s) data(s).', 'warning', 'Cadastro de Feriado');
      return;
    }
    const updated = [...holidays, ...created].sort((a, b) => a.date.localeCompare(b.date));
    setHolidays(updated);
    persistHolidays(updated);
    addLog('holiday', created.length > 1
      ? `Feriado recorrente adicionado: "${newName.trim()}" (${created.length} anos a partir de ${normalizedDate}).`
      : `Feriado personalizado adicionado: "${newName.trim()}" em ${normalizedDate}.`);
    onLogsChanged();
    setNewDate('');
    setNewName('');
    setRepeatYearly(false);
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

  const apiCount = holidays.filter(h => !h.isCustom).length;
  const customCount = holidays.filter(h => h.isCustom).length;
  const visibleHolidays = holidays.filter(h =>
    originFilter === 'all' ? true : originFilter === 'api' ? !h.isCustom : h.isCustom
  );

  const filterBtnStyle = (active: boolean): React.CSSProperties => ({
    height: '22px', padding: '0 8px', fontSize: '10px',
    fontWeight: active ? 'bold' : 'normal',
    background: active ? 'var(--win-select-bg)' : undefined,
    color: active ? 'var(--win-select-fg)' : undefined,
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', flex: 1, minHeight: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: '4px' }}>
          <button type="button" className="btn" style={filterBtnStyle(originFilter === 'all')} onClick={() => setOriginFilter('all')}>Todos ({holidays.length})</button>
          <button type="button" className="btn" style={filterBtnStyle(originFilter === 'api')} onClick={() => setOriginFilter('api')}>API ({apiCount})</button>
          <button type="button" className="btn" style={filterBtnStyle(originFilter === 'custom')} onClick={() => setOriginFilter('custom')}>Criados ({customCount})</button>
        </div>
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          {fetchHolidays && (
            <>
              <select
                className="form-input"
                value={syncYear}
                onChange={e => setSyncYear(Number(e.target.value))}
                style={{ width: '64px', height: '22px', padding: '0 4px', fontSize: '10.5px' }}
                title="Ano para sincronizar feriados"
              >
                {yearOptions.map(y => <option key={y} value={y}>{y}</option>)}
              </select>
              <button onClick={() => handleSyncHolidays(syncYear, false)} disabled={isSyncing} className="btn btn-secondary" style={{ padding: '0 8px', display: 'inline-flex', alignItems: 'center', gap: '4px', height: '22px' }}>
                <RefreshCw size={10} className={isSyncing ? 'spin' : ''} style={{ animation: isSyncing ? 'spin 1s linear infinite' : 'none' }} />
                Sincronizar API
              </button>
            </>
          )}
          <button type="button" onClick={() => setIsAdding(true)} className="btn" style={{ height: '22px', padding: '0 8px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Plus size={12} /> Registrar
          </button>
        </div>
      </div>

      <div style={{ flex: 1, minHeight: '200px', overflowY: 'auto', background: 'white', border: '2px solid', borderColor: 'var(--win-shadow-light) var(--win-highlight) var(--win-highlight) var(--win-shadow-light)' }}>
        {visibleHolidays.map((hol) => (
          <div key={hol.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 12px', borderBottom: '1px solid var(--win-face)', background: 'white', color: 'black', fontSize: '11px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Calendar size={12} style={{ color: hol.isCustom ? 'var(--color-secondary)' : 'var(--color-primary)' }} />
              <span style={{ fontWeight: 'bold' }}>{hol.date.split('-').length === 3 ? `${hol.date.split('-')[2]}/${hol.date.split('-')[1]}/${hol.date.split('-')[0]}` : hol.date}</span>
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
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '11px' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                  <input type="radio" name="holidayRecurrence" checked={!repeatYearly} onChange={() => setRepeatYearly(false)} />
                  Apenas este ano (pontual)
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                  <input type="radio" name="holidayRecurrence" checked={repeatYearly} onChange={() => setRepeatYearly(true)} />
                  Repetir nos próximos anos
                </label>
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
