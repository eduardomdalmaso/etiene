import React, { useState } from 'react';
import { FileText, Table } from 'lucide-react';
import { DatePicker } from '../components/DatePicker';
import { EnrichedReportActivity, ReportPrintPreviewModal } from '../components/ReportPrintPreviewModal';
import { calculateHours, minutesToTimeStr } from '../utils/timeCalc';
import { useMessageBox } from '../contexts/MessageBoxContext';
import { getActivities, getSetting } from '../utils/database';
import { getClients } from '../utils/invoicesDb';
import { readUiState, UI_KEYS, writeUiState } from '../utils/uiState';

interface Activity {
  id: number;
  date: string;
  description: string;
  startTime: string;
  endTime: string;
  observation: string;
}

const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

const formatDateBR = (dateStr: string): string => {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : dateStr;
};

const formatDateWithWeekday = (dateStr: string): string => {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const date = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
  const weekdays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  return `${weekdays[date.getDay()]}, ${parts[2]}/${parts[1]}/${parts[0]}`;
};

const timeToHours = (tStr: string): number => {
  if (!tStr) return 0;
  const parts = tStr.split(':');
  return parts.length === 2 ? parseInt(parts[0], 10) + parseInt(parts[1], 10) / 60 : 0;
};

const getMonthName = (mStr: string): string => MONTH_NAMES[parseInt(mStr, 10) - 1] || '';

export const Reports: React.FC = () => {
  const { showMessage } = useMessageBox();
  const [selectedMonth, setSelectedMonth] = useState(() => readUiState<string>(UI_KEYS.reportsSelectedMonth, String(new Date().getMonth() + 1)));
  const [selectedYear, setSelectedYear] = useState(() => readUiState<string>(UI_KEYS.reportsSelectedYear, String(new Date().getFullYear())));
  const [isExporting, setIsExporting] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [filterType, setFilterType] = useState<'monthly' | 'custom'>(() => readUiState<'monthly' | 'custom'>(UI_KEYS.reportsFilterType, 'monthly'));
  const [startDate, setStartDate] = useState(() => {
    const today = new Date();
    const fallback = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`;
    return readUiState<string>(UI_KEYS.reportsStartDate, fallback);
  });
  const [endDate, setEndDate] = useState(() => {
    const today = new Date();
    const fallback = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    return readUiState<string>(UI_KEYS.reportsEndDate, fallback);
  });

  const clients = getClients();
  const [selectedClientId, setSelectedClientId] = useState<string>(() =>
    clients.length === 1 ? String(clients[0].id) : ''
  );
  const selectedClient = selectedClientId ? clients.find(c => String(c.id) === selectedClientId) : undefined;
  const collaborator = getSetting('collaborator', 'TRACKTEMPO');
  const role = getSetting('role', 'TÉCNICO DE MANUTENÇÃO');
  const client = selectedClient?.shortName || selectedClient?.name || getSetting('client', '-');

  const getFilteredActivities = (): EnrichedReportActivity[] => {
    try {
      const list: Activity[] = getActivities();
      return list
        .filter(act => {
          if (filterType === 'monthly') {
            const parts = act.date.split('-');
            return parts.length === 3 && parts[0] === selectedYear && parseInt(parts[1], 10).toString() === selectedMonth;
          }
          return act.date >= startDate && act.date <= endDate;
        })
        .sort((a, b) => a.date.localeCompare(b.date))
        .map(act => {
          const { totalMinutes, he60Minutes, he100Minutes } = calculateHours(act.date, act.startTime, act.endTime);
          const he60 = minutesToTimeStr(he60Minutes);
          const he100 = minutesToTimeStr(he100Minutes);
          return {
            ...act,
            totalHours: minutesToTimeStr(totalMinutes),
            he60: he60 === '00:00' ? '' : he60,
            he100: he100 === '00:00' ? '' : he100,
          };
        });
    } catch (e) {
      console.error(e);
      return [];
    }
  };

  const filtered = getFilteredActivities();
  const uniqueDays = new Set(filtered.map(a => a.date)).size;
  const sumTotalHours = filtered.reduce((sum, act) => sum + timeToHours(act.totalHours), 0);
  const sumHe60 = filtered.reduce((sum, act) => sum + timeToHours(act.he60), 0);
  const sumHe100 = filtered.reduce((sum, act) => sum + timeToHours(act.he100), 0);

  const handleExportCSV = () => {
    setIsExporting('csv');
    setTimeout(async () => {
      setIsExporting(null);
      const periodLabel = filterType === 'monthly' ? `MÊS ${selectedMonth}/${selectedYear}` : `${formatDateBR(startDate)} a ${formatDateBR(endDate)}`;
      let csvContent = `\uFEFFCOLABORADOR;${collaborator}\nFUNÇÃO;${role}\nCLIENTE;${client}\nPERÍODO;${periodLabel}\n\n`;
      csvContent += 'DIA;INICIO;TÉRMINO;TOTAL DE HORAS;HE 60%;HE 100%;DESCRIÇÃO;OBSERVAÇÃO\n';
      filtered.forEach(act => {
        csvContent += `${act.date};${act.startTime};${act.endTime};${act.totalHours};${act.he60 || '00:00'};${act.he100 || '00:00'};"${act.description.replace(/"/g, '""')}";"${act.observation.replace(/"/g, '""')}"\n`;
      });

      const fileSuffix = filterType === 'monthly' ? `${selectedYear}_${selectedMonth.padStart(2, '0')}` : `${startDate}_ate_${endDate}`;
      const fileName = `RELATORIO_ATIVIDADES_${fileSuffix}.csv`;

      if ((window as any).__TAURI_INTERNALS__) {
        try {
          const { invoke } = await import('@tauri-apps/api/core');
          const savedPath = await invoke<string>('save_file_dialog', { defaultName: fileName, content: csvContent });
          showMessage(`Planilha CSV exportada com sucesso!\nSalvo em: ${savedPath}`, 'info', 'Exportar CSV');
        } catch (err) {
          if (err !== 'CANCELLED') showMessage(`Erro ao salvar arquivo: ${err}`, 'error', 'Exportar CSV');
        }
      } else {
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        showMessage(`Planilha CSV exportada com sucesso!\nSalvo como: ${fileName}`, 'info', 'Exportar CSV');
      }
    }, 1000);
  };

  const handleExportPDF = () => {
    setIsExporting('pdf');
    setTimeout(() => {
      setIsExporting(null);
      window.print();
    }, 500);
  };

  const periodTitle = filterType === 'monthly' ? `${getMonthName(selectedMonth)}/${selectedYear}` : `${formatDateBR(startDate)} a ${formatDateBR(endDate)}`;
  const periodMetadataLabel = filterType === 'monthly' ? `${getMonthName(selectedMonth)} de ${selectedYear}` : `${formatDateBR(startDate)} a ${formatDateBR(endDate)}`;

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      <header>
        <h2 style={{ fontSize: '1.75rem', fontWeight: 800 }}>Relatórios</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '0.25rem' }}>
          Gere e exporte relatórios consolidados mensais no padrão da planilha Excel de controle de técnicos.
        </p>
      </header>

      <div className="glass-panel" style={{ padding: '0.75rem', display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'end', justifyContent: 'space-between', marginBottom: 0 }}>
        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'end' }}>
          <div className="form-group" style={{ marginBottom: 0, width: '130px' }}>
            <label className="form-label">TIPO DE FILTRO</label>
            <select className="form-input" value={filterType} onChange={e => { const v = e.target.value as 'monthly' | 'custom'; setFilterType(v); writeUiState(UI_KEYS.reportsFilterType, v); }}>
              <option value="monthly">Mensal</option>
              <option value="custom">Personalizado</option>
            </select>
          </div>
          {clients.length > 0 && (
            <div className="form-group" style={{ marginBottom: 0, width: '150px' }}>
              <label className="form-label">CLIENTE</label>
              <select className="form-input" value={selectedClientId} onChange={e => setSelectedClientId(e.target.value)}>
                <option value="">(Todos)</option>
                {clients.map(c => <option key={c.id} value={String(c.id)}>{c.shortName || c.name}</option>)}
              </select>
            </div>
          )}
          {filterType === 'monthly' ? (
            <>
              <div className="form-group" style={{ marginBottom: 0, width: '130px' }}>
                <label className="form-label">MÊS</label>
                <select className="form-input" value={selectedMonth} onChange={e => { setSelectedMonth(e.target.value); writeUiState(UI_KEYS.reportsSelectedMonth, e.target.value); }}>
                  {MONTH_NAMES.map((name, idx) => <option key={name} value={String(idx + 1)}>{name}</option>)}
                </select>
              </div>
              <div className="form-group" style={{ marginBottom: 0, width: '130px' }}>
                <label className="form-label">ANO</label>
                <select className="form-input" value={selectedYear} onChange={e => { setSelectedYear(e.target.value); writeUiState(UI_KEYS.reportsSelectedYear, e.target.value); }}>
                  <option value="2025">2025</option>
                  <option value="2026">2026</option>
                  <option value="2027">2027</option>
                </select>
              </div>
            </>
          ) : (
            <>
              <div className="form-group" style={{ marginBottom: 0, width: '130px' }}>
                <label className="form-label">DE</label>
                <DatePicker value={startDate} onChange={v => { setStartDate(v); writeUiState(UI_KEYS.reportsStartDate, v); }} required />
              </div>
              <div className="form-group" style={{ marginBottom: 0, width: '130px' }}>
                <label className="form-label">ATÉ</label>
                <DatePicker value={endDate} onChange={v => { setEndDate(v); writeUiState(UI_KEYS.reportsEndDate, v); }} required />
              </div>
            </>
          )}
        </div>

        <div style={{ display: 'flex', gap: '1rem' }}>
          <button className="btn btn-secondary" onClick={handleExportCSV} disabled={isExporting !== null} style={{ minWidth: '150px' }}>
            <Table size={18} />
            {isExporting === 'csv' ? 'Exportando...' : 'Exportar CSV (Excel)'}
          </button>
          <button className="btn" onClick={() => setShowPreview(true)} disabled={isExporting !== null} style={{ minWidth: '150px' }}>
            <FileText size={18} />
            Visualizar PDF
          </button>
        </div>
      </div>

      <div className="glass-panel" style={{ padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: 0 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', borderBottom: '1px solid var(--border-glass)', paddingBottom: '0.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 700 }}>Resumo de Horas - {periodTitle}</h3>
            <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>CLIENTE: {client}</span>
          </div>
          <span style={{ fontSize: '10px', color: 'var(--text-secondary)' }}>TÉCNICO: {collaborator}</span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.5rem' }}>
          {[
            { label: 'Dias Trabalhados', value: `${uniqueDays} dias`, color: '#000' },
            { label: 'Total Horas Realizadas', value: `${sumTotalHours.toFixed(1)}h`, color: 'var(--color-primary)' },
            { label: 'HE 60% Acumuladas', value: `${sumHe60.toFixed(1)}h`, color: 'var(--color-warning)' },
            { label: 'HE 100% Acumuladas', value: `${sumHe100.toFixed(1)}h`, color: 'var(--color-error)' },
          ].map(card => (
            <div key={card.label} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#000' }}>{card.label}</span>
              <div className="win-inset" style={{ padding: '8px 12px', display: 'flex', alignItems: 'center', height: '40px', background: '#fff' }}>
                <span style={{ fontSize: '1.35rem', fontWeight: 800, color: card.color }}>{card.value}</span>
              </div>
            </div>
          ))}
        </div>

        <div style={{ marginTop: '0.25rem' }}>
          <h4 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '0.5rem' }}>Lista de Atividades do Período ({filtered.length} registros)</h4>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr>
                <th style={{ padding: '6px 8px', fontSize: '11px', width: '90px', textAlign: 'center' }}>Dia</th>
                <th style={{ padding: '6px 8px', fontSize: '11px', width: '60px', textAlign: 'center' }}>Início</th>
                <th style={{ padding: '6px 8px', fontSize: '11px', width: '60px', textAlign: 'center' }}>Término</th>
                <th style={{ padding: '6px 8px', fontSize: '11px', width: '70px', textAlign: 'center' }}>Tot. Hrs</th>
                <th style={{ padding: '6px 8px', fontSize: '11px', width: '70px', textAlign: 'center' }}>HE 60%</th>
                <th style={{ padding: '6px 8px', fontSize: '11px', width: '70px', textAlign: 'center' }}>HE 100%</th>
                <th style={{ padding: '6px 8px', fontSize: '11px' }}>Descrição</th>
                <th style={{ padding: '6px 8px', fontSize: '11px', width: '130px' }}>Observação</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((row, i) => (
                <tr key={i} style={{ borderBottom: '1px solid var(--win-face)' }}>
                  <td style={{ padding: '6px 8px', fontSize: '11px', textAlign: 'center' }}>{formatDateWithWeekday(row.date)}</td>
                  <td style={{ padding: '6px 8px', fontSize: '11px', textAlign: 'center' }}>{row.startTime}</td>
                  <td style={{ padding: '6px 8px', fontSize: '11px', textAlign: 'center' }}>{row.endTime}</td>
                  <td style={{ padding: '6px 8px', fontSize: '11px', fontWeight: 'bold', textAlign: 'center' }}>{row.totalHours}</td>
                  <td style={{ padding: '6px 8px', fontSize: '11px', color: 'var(--color-warning)', textAlign: 'center' }}>{row.he60}</td>
                  <td style={{ padding: '6px 8px', fontSize: '11px', color: 'var(--color-error)', fontWeight: 'bold', textAlign: 'center' }}>{row.he100}</td>
                  <td style={{ padding: '6px 8px', fontSize: '11px' }}>{row.description}</td>
                  <td style={{ padding: '6px 8px', fontSize: '11px', fontStyle: 'italic' }}>{row.observation}</td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                    Nenhuma atividade registrada para este período.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showPreview && (
        <ReportPrintPreviewModal
          periodTitle={periodTitle}
          periodMetadataLabel={periodMetadataLabel}
          collaborator={collaborator}
          role={role}
          client={client}
          filtered={filtered}
          uniqueDays={uniqueDays}
          sumTotalHours={sumTotalHours}
          sumHe60={sumHe60}
          sumHe100={sumHe100}
          isExporting={isExporting !== null}
          formatDateWithWeekday={formatDateWithWeekday}
          onExportPDF={handleExportPDF}
          onClose={() => setShowPreview(false)}
        />
      )}
    </div>
  );
};
