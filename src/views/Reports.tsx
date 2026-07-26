import React, { useState } from 'react';
import { FileText, Table, X, Printer, Download } from 'lucide-react';
import { DatePicker } from '../components/DatePicker';
import { calculateHours, minutesToTimeStr } from '../utils/timeCalc';
import { useMessageBox } from '../contexts/MessageBoxContext';

interface Activity {
  id: number;
  date: string;
  description: string;
  startTime: string;
  endTime: string;
  observation: string;
}

export const Reports: React.FC = () => {
  const { showMessage } = useMessageBox();
  const [selectedMonth, setSelectedMonth] = useState('6'); // Default to June
  const [selectedYear, setSelectedYear] = useState('2026');
  const [isExporting, setIsExporting] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [filterType, setFilterType] = useState<'monthly' | 'custom'>('monthly');
  const [startDate, setStartDate] = useState(() => {
    const today = new Date();
    const formatNumber = (num: number) => num.toString().padStart(2, '0');
    return `${today.getFullYear()}-${formatNumber(today.getMonth() + 1)}-01`;
  });
  const [endDate, setEndDate] = useState(() => {
    const today = new Date();
    const formatNumber = (num: number) => num.toString().padStart(2, '0');
    return `${today.getFullYear()}-${formatNumber(today.getMonth() + 1)}-${formatNumber(today.getDate())}`;
  });

  const formatDateBR = (dateStr: string): string => {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return dateStr;
  };

  const formatDateWithWeekday = (dateStr: string): string => {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10) - 1;
      const d = parseInt(parts[2], 10);
      const date = new Date(y, m, d);
      
      const weekdays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
      const dayOfWeek = weekdays[date.getDay()];
      
      return `${dayOfWeek}, ${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return dateStr;
  };

  // Load collaborator identity details dynamically from localStorage
  const collaborator = localStorage.getItem('collaborator') || 'ETIENE MANTOVANELLI';
  const role = localStorage.getItem('role') || 'TÉCNICO DE MANUTENÇÃO';
  const client = localStorage.getItem('client') || 'NESTLE VILA VELHA 1';

  // Load activities from localStorage and enrich them dynamically
  const getFilteredActivities = () => {
    try {
      const saved = localStorage.getItem('activities');
      if (saved) {
        const list: Activity[] = JSON.parse(saved);
        return list
          .filter(act => {
            if (filterType === 'monthly') {
              const dateParts = act.date.split('-');
              if (dateParts.length === 3) {
                const y = dateParts[0];
                const m = parseInt(dateParts[1], 10).toString();
                return y === selectedYear && m === selectedMonth;
              }
              return false;
            } else {
              return act.date >= startDate && act.date <= endDate;
            }
          })
          .sort((a, b) => a.date.localeCompare(b.date))
          .map(act => {
            const { totalMinutes, he60Minutes, he100Minutes } = calculateHours(
              act.date,
              act.startTime,
              act.endTime
            );
            return {
              ...act,
              totalHours: minutesToTimeStr(totalMinutes),
              he60: minutesToTimeStr(he60Minutes) === '00:00' ? '' : minutesToTimeStr(he60Minutes),
              he100: minutesToTimeStr(he100Minutes) === '00:00' ? '' : minutesToTimeStr(he100Minutes)
            };
          });
      }
    } catch (e) {
      console.error(e);
    }
    return [];
  };

  const filtered = getFilteredActivities();

  // Helper to convert "HH:MM" to decimal hours
  const timeToHours = (tStr: string): number => {
    if (!tStr) return 0;
    const parts = tStr.split(':');
    if (parts.length === 2) {
      const h = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      return h + m / 60;
    }
    return 0;
  };

  // Compute sums
  const uniqueDays = new Set(filtered.map(a => a.date)).size;
  const sumTotalHours = filtered.reduce((sum, act) => sum + timeToHours(act.totalHours), 0);
  const sumHe60 = filtered.reduce((sum, act) => sum + timeToHours(act.he60), 0);
  const sumHe100 = filtered.reduce((sum, act) => sum + timeToHours(act.he100), 0);

  const handleExportCSV = () => {
    setIsExporting('csv');
    setTimeout(async () => {
      setIsExporting(null);
      // Generate CSV file content
      let csvContent = '\uFEFF'; // Add UTF-8 BOM
      csvContent += `COLABORADOR;${collaborator}\n`;
      csvContent += `FUNÇÃO;${role}\n`;
      csvContent += `CLIENTE;${client}\n`;
      const periodLabel = filterType === 'monthly' 
        ? `MÊS ${selectedMonth}/${selectedYear}` 
        : `${formatDateBR(startDate)} a ${formatDateBR(endDate)}`;
      csvContent += `PERÍODO;${periodLabel}\n\n`;
      csvContent += 'DIA;INICIO;TÉRMINO;TOTAL DE HORAS;HE 60%;HE 100%;DESCRIÇÃO;OBSERVAÇÃO\n';
      
      filtered.forEach(act => {
        csvContent += `${act.date};${act.startTime};${act.endTime};${act.totalHours};${act.he60 || '00:00'};${act.he100 || '00:00'};"${act.description.replace(/"/g, '""')}";"${act.observation.replace(/"/g, '""')}"\n`;
      });
      
      const fileSuffix = filterType === 'monthly' 
        ? `${selectedYear}_${selectedMonth.padStart(2, '0')}` 
        : `${startDate}_ate_${endDate}`;
      const fileName = `RELATORIO_ATIVIDADES_${fileSuffix}.csv`;

      // Check if inside Tauri
      if ((window as any).__TAURI_INTERNALS__) {
        try {
          const { invoke } = await import('@tauri-apps/api/core');
          const savedPath = await invoke<string>('save_file_dialog', {
            defaultName: fileName,
            content: csvContent
          });
          showMessage(`Planilha CSV exportada com sucesso!\nSalvo em: ${savedPath}`, 'info', 'Exportar CSV');
        } catch (err) {
          if (err !== 'CANCELLED') {
            showMessage(`Erro ao salvar arquivo: ${err}`, 'error', 'Exportar CSV');
          }
        }
      } else {
        // Trigger browser download fallback
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute('download', fileName);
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

  const getMonthName = (mStr: string): string => {
    const names = [
      'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
      'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
    ];
    const idx = parseInt(mStr, 10) - 1;
    return names[idx] || '';
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      <header>
        <h2 style={{ fontSize: '1.75rem', fontWeight: 800 }}>Relatórios</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '0.25rem' }}>
          Gere e exporte relatórios consolidados mensais no padrão da planilha Excel de controle de técnicos.
        </p>
      </header>

      {/* Filtros e Exportadores */}
      <div className="glass-panel" style={{ padding: '1.5rem', display: 'flex', flexWrap: 'wrap', gap: '1.5rem', alignItems: 'end', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'end' }}>
          <div className="form-group" style={{ marginBottom: 0, width: '130px' }}>
            <label className="form-label">TIPO DE FILTRO</label>
            <select className="form-input" value={filterType} onChange={e => setFilterType(e.target.value as 'monthly' | 'custom')}>
              <option value="monthly">Mensal</option>
              <option value="custom">Personalizado</option>
            </select>
          </div>
          
          {filterType === 'monthly' ? (
            <>
              <div className="form-group" style={{ marginBottom: 0, width: '130px' }}>
                <label className="form-label">MÊS</label>
                <select className="form-input" value={selectedMonth} onChange={e => setSelectedMonth(e.target.value)}>
                  <option value="1">Janeiro</option>
                  <option value="2">Fevereiro</option>
                  <option value="3">Março</option>
                  <option value="4">Abril</option>
                  <option value="5">Maio</option>
                  <option value="6">Junho</option>
                  <option value="7">Julho</option>
                  <option value="8">Agosto</option>
                  <option value="9">Setembro</option>
                  <option value="10">Outubro</option>
                  <option value="11">Novembro</option>
                  <option value="12">Dezembro</option>
                </select>
              </div>
              <div className="form-group" style={{ marginBottom: 0, width: '130px' }}>
                <label className="form-label">ANO</label>
                <select className="form-input" value={selectedYear} onChange={e => setSelectedYear(e.target.value)}>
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
                <DatePicker value={startDate} onChange={setStartDate} required />
              </div>
              <div className="form-group" style={{ marginBottom: 0, width: '130px' }}>
                <label className="form-label">ATÉ</label>
                <DatePicker value={endDate} onChange={setEndDate} required />
              </div>
            </>
          )}
        </div>

        <div style={{ display: 'flex', gap: '1rem' }}>
          <button 
            className="btn btn-secondary" 
            onClick={handleExportCSV} 
            disabled={isExporting !== null}
            style={{ minWidth: '150px' }}
          >
            <Table size={18} />
            {isExporting === 'csv' ? 'Exportando...' : 'Exportar CSV (Excel)'}
          </button>
          <button 
            className="btn" 
            onClick={() => setShowPreview(true)} 
            disabled={isExporting !== null}
            style={{ minWidth: '150px' }}
          >
            <FileText size={18} />
            Visualizar PDF
          </button>
        </div>
      </div>

      {/* Visualização de Resumo do Relatório */}
      <div className="glass-panel" style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '2rem' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', borderBottom: '1px solid var(--border-glass)', paddingBottom: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 700 }}>
              Resumo de Horas - {filterType === 'monthly' ? `${getMonthName(selectedMonth)} / ${selectedYear}` : `${formatDateBR(startDate)} a ${formatDateBR(endDate)}`}
            </h3>
            <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>CLIENTE: {client}</span>
          </div>
          <span style={{ fontSize: '10px', color: 'var(--text-secondary)' }}>TÉCNICO: {collaborator}</span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#000' }}>Dias Trabalhados</span>
            <div className="win-inset" style={{ padding: '8px 12px', display: 'flex', alignItems: 'center', height: '40px', background: '#fff' }}>
              <span style={{ fontSize: '1.35rem', fontWeight: 800, color: '#000' }}>{uniqueDays} dias</span>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#000' }}>Total Horas Realizadas</span>
            <div className="win-inset" style={{ padding: '8px 12px', display: 'flex', alignItems: 'center', height: '40px', background: '#fff' }}>
              <span style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--color-primary)' }}>{sumTotalHours.toFixed(1)}h</span>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#000' }}>HE 60% Acumuladas</span>
            <div className="win-inset" style={{ padding: '8px 12px', display: 'flex', alignItems: 'center', height: '40px', background: '#fff' }}>
              <span style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--color-warning)' }}>{sumHe60.toFixed(1)}h</span>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#000' }}>HE 100% Acumuladas</span>
            <div className="win-inset" style={{ padding: '8px 12px', display: 'flex', alignItems: 'center', height: '40px', background: '#fff' }}>
              <span style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--color-error)' }}>{sumHe100.toFixed(1)}h</span>
            </div>
          </div>
        </div>

        {/* Tabela de Amostra */}
        <div style={{ marginTop: '1rem' }}>
          <h4 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '1rem' }}>Lista de Atividades do Período ({filtered.length} registros)</h4>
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

      {/* Modal de Visualização de Impressão */}
      {showPreview && (
        <div className="print-modal-overlay" style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100vw',
          height: '100vh',
          backgroundColor: 'rgba(0,0,0,0.5)',
          zIndex: 99999,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          padding: '20px'
        }}>
          <div className="print-modal-window win-window" style={{ width: '850px', height: '90%', display: 'flex', flexDirection: 'column' }}>
            {/* Titlebar */}
            <div className="win-titlebar">
              <span className="win-titlebar-text">
                <Printer size={12} style={{ marginRight: '4px' }} />
                Visualização de Impressão - Relatório {filterType === 'monthly' ? `${getMonthName(selectedMonth)}/${selectedYear}` : `${formatDateBR(startDate)} a ${formatDateBR(endDate)}`}
              </span>
              <div className="win-titlebar-controls">
                <button className="win-titlebar-btn" style={{ fontWeight: 800 }} onClick={() => setShowPreview(false)}>X</button>
              </div>
            </div>

            {/* Toolbar */}
            <div className="print-modal-toolbar" style={{
              display: 'flex',
              gap: '8px',
              padding: '6px',
              borderBottom: '2px solid var(--win-shadow-light)',
              background: 'var(--win-face)'
            }}>
              <button className="btn" onClick={handleExportPDF} disabled={isExporting !== null}>
                <Download size={14} /> {isExporting === 'pdf' ? 'Gerando...' : 'Confirmar e Salvar PDF'}
              </button>
              <button className="btn" onClick={() => setShowPreview(false)}>
                <X size={14} /> Fechar
              </button>
            </div>

            {/* Viewport da Página de Impressão */}
            <div className="print-modal-viewport win-inset" style={{
              backgroundColor: '#525659', // Dark grey typical PDF viewer background
              display: 'flex',
              justifyContent: 'center',
              padding: '20px',
              overflowY: 'auto',
              flex: 1
            }}>
              {/* Folha A4 Simulada */}
              <div className="print-sheet" style={{
                backgroundColor: 'white',
                color: 'black',
                width: '100%',
                maxWidth: '750px',
                minHeight: '1050px',
                padding: filtered.length > 15 ? '15px' : '40px',
                display: 'flex',
                flexDirection: 'column',
                gap: filtered.length > 15 ? '8px' : '24px',
                fontFamily: 'Arial, sans-serif'
              }}>
                {/* Header da Empresa */}
                <div style={{ textAlign: 'center', borderBottom: '2px double #000', paddingBottom: filtered.length > 15 ? '4px' : '12px' }}>
                  <h1 style={{ fontSize: filtered.length > 15 ? '14px' : '18px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '1px', margin: '0 0 2px 0' }}>
                    Controle de Atividades - Técnicos
                  </h1>
                  <span style={{ fontSize: '9px', color: '#666' }}>Sistema TempoTrack • Relatório Oficial de Prestação de Serviços</span>
                </div>

                {/* Info Metadados */}
                <div style={{ 
                  display: 'grid', 
                  gridTemplateColumns: '1fr 1fr', 
                  gap: filtered.length > 15 ? '4px' : '12px', 
                  fontSize: filtered.length > 15 ? '9.5px' : '11px', 
                  border: '1px solid #000', 
                  padding: filtered.length > 15 ? '6px' : '12px', 
                  backgroundColor: '#f9f9f9' 
                }}>
                  <div>
                    <strong>COLABORADOR:</strong> {collaborator}<br />
                    <strong>FUNÇÃO:</strong> {role}<br />
                    <strong>CLIENTE:</strong> {client}
                  </div>
                  <div>
                    <strong>PERÍODO:</strong> {filterType === 'monthly' ? `${getMonthName(selectedMonth)} de ${selectedYear}` : `${formatDateBR(startDate)} a ${formatDateBR(endDate)}`}<br />
                    <strong>EMISSÃO:</strong> {new Date().toLocaleDateString('pt-BR')}<br />
                    <strong>STATUS DO RELATÓRIO:</strong> CONSOLIDADO
                  </div>
                </div>

                {/* Tabela de Dados Impressão */}
                <div style={{ flex: 1 }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #000', fontSize: filtered.length > 15 ? '8.5px' : '10px' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#eaeaea' }}>
                        <th style={{ border: '1px solid #000', padding: filtered.length > 15 ? '3px 2px' : '6px', fontWeight: 'bold', width: filtered.length > 15 ? '60px' : '70px', fontSize: filtered.length > 15 ? '8.5px' : '10px', textAlign: 'center' }}>Dia</th>
                        <th style={{ border: '1px solid #000', padding: filtered.length > 15 ? '3px 2px' : '6px', fontWeight: 'bold', width: filtered.length > 15 ? '40px' : '50px', fontSize: filtered.length > 15 ? '8.5px' : '10px', textAlign: 'center' }}>Início</th>
                        <th style={{ border: '1px solid #000', padding: filtered.length > 15 ? '3px 2px' : '6px', fontWeight: 'bold', width: filtered.length > 15 ? '40px' : '50px', fontSize: filtered.length > 15 ? '8.5px' : '10px', textAlign: 'center' }}>Término</th>
                        <th style={{ border: '1px solid #000', padding: filtered.length > 15 ? '3px 2px' : '6px', fontWeight: 'bold', width: filtered.length > 15 ? '50px' : '65px', fontSize: filtered.length > 15 ? '8.5px' : '10px', textAlign: 'center' }}>Tot. Hrs</th>
                        <th style={{ border: '1px solid #000', padding: filtered.length > 15 ? '3px 2px' : '6px', fontWeight: 'bold', width: filtered.length > 15 ? '45px' : '55px', fontSize: filtered.length > 15 ? '8.5px' : '10px', textAlign: 'center' }}>HE 60%</th>
                        <th style={{ border: '1px solid #000', padding: filtered.length > 15 ? '3px 2px' : '6px', fontWeight: 'bold', width: filtered.length > 15 ? '45px' : '55px', fontSize: filtered.length > 15 ? '8.5px' : '10px', textAlign: 'center' }}>HE 100%</th>
                        <th style={{ border: '1px solid #000', padding: filtered.length > 15 ? '3px 2px' : '6px', fontWeight: 'bold', fontSize: filtered.length > 15 ? '8.5px' : '10px' }}>Descrição das Atividades Realizadas</th>
                        <th style={{ border: '1px solid #000', padding: filtered.length > 15 ? '3px 2px' : '6px', fontWeight: 'bold', width: filtered.length > 15 ? '80px' : '100px', fontSize: filtered.length > 15 ? '8.5px' : '10px' }}>Observação</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map((act, i) => (
                        <tr key={i}>
                          <td style={{ border: '1px solid #000', padding: filtered.length > 15 ? '2px 3px' : '5px', fontSize: filtered.length > 15 ? '8px' : '9px', textAlign: 'center' }}>{formatDateWithWeekday(act.date)}</td>
                          <td style={{ border: '1px solid #000', padding: filtered.length > 15 ? '2px 3px' : '5px', fontSize: filtered.length > 15 ? '8px' : '9px', textAlign: 'center' }}>{act.startTime}</td>
                          <td style={{ border: '1px solid #000', padding: filtered.length > 15 ? '2px 3px' : '5px', fontSize: filtered.length > 15 ? '8px' : '9px', textAlign: 'center' }}>{act.endTime}</td>
                          <td style={{ border: '1px solid #000', padding: filtered.length > 15 ? '2px 3px' : '5px', fontSize: filtered.length > 15 ? '8px' : '9px', textAlign: 'center', fontWeight: 'bold' }}>{act.totalHours}</td>
                          <td style={{ border: '1px solid #000', padding: filtered.length > 15 ? '2px 3px' : '5px', fontSize: filtered.length > 15 ? '8px' : '9px', textAlign: 'center' }}>{act.he60 || '-'}</td>
                          <td style={{ border: '1px solid #000', padding: filtered.length > 15 ? '2px 3px' : '5px', fontSize: filtered.length > 15 ? '8px' : '9px', textAlign: 'center' }}>{act.he100 || '-'}</td>
                          <td style={{ border: '1px solid #000', padding: filtered.length > 15 ? '2px 3px' : '5px', fontSize: filtered.length > 15 ? '8px' : '9px', lineHeight: 1.1 }}>{act.description}</td>
                          <td style={{ border: '1px solid #000', padding: filtered.length > 15 ? '2px 3px' : '5px', fontSize: filtered.length > 15 ? '8px' : '9px', fontStyle: 'italic', lineHeight: 1.1 }}>{act.observation || '-'}</td>
                        </tr>
                      ))}
                      {filtered.length === 0 && (
                        <tr>
                          <td colSpan={8} style={{ border: '1px solid #000', padding: '20px', textAlign: 'center', color: '#666' }}>
                            Nenhuma atividade registrada para este período.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Resumo Consolidado Rodapé */}
                <div style={{
                  border: '1px solid #000',
                  padding: filtered.length > 15 ? '6px 10px' : '12px',
                  backgroundColor: '#f5f5f5',
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: filtered.length > 15 ? '9.5px' : '11px'
                }}>
                  <div>
                    <strong>Total de Dias Úteis:</strong> {uniqueDays} dias ativos
                  </div>
                  <div style={{ display: 'flex', gap: '20px' }}>
                    <span><strong>Total Horas:</strong> {sumTotalHours.toFixed(1)}h</span>
                    <span><strong>HE 60%:</strong> {sumHe60.toFixed(1)}h</span>
                    <span><strong>HE 100%:</strong> {sumHe100.toFixed(1)}h</span>
                  </div>
                </div>

                {/* Bloco de Assinaturas */}
                <div style={{
                  marginTop: filtered.length > 15 ? '30px' : '40px',
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: filtered.length > 15 ? '15px' : '40px',
                  textAlign: 'center',
                  fontSize: filtered.length > 15 ? '9.5px' : '11px'
                }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '220px' }}>
                      <div style={{ borderTop: '1px solid #000', width: '100%', marginTop: filtered.length > 15 ? '25px' : '40px', paddingTop: '6px' }}>
                        <strong>{collaborator}</strong>
                      </div>
                      <span>{role}</span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '220px' }}>
                      <div style={{ borderTop: '1px solid #000', width: '100%', marginTop: filtered.length > 15 ? '25px' : '40px', paddingTop: '6px' }}>
                        <strong>RESPONSÁVEL {client}</strong>
                      </div>
                      <span>Assinatura e Carimbo</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
