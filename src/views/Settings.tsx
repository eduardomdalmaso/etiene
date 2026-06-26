import React, { useState, useEffect, useRef } from 'react';
import { Save, RefreshCw, Calendar, Trash2, Plus, User, Sliders, Briefcase, Terminal, Database, Send, Upload, Download, FileSpreadsheet } from 'lucide-react';
import { DatePicker } from '../components/DatePicker';
import { useMessageBox } from '../contexts/MessageBoxContext';
import { addLog, getLogs, clearLogs, LogEntry } from '../utils/logger';
import { sendTelegramBackup, restoreActivitiesFromCSV, fetchTelegramUpdates, TelegramChatInfo } from '../utils/telegramBackup';
import { importActivitiesFromExcel, parseXlsxWorkbook } from '../utils/excelImport';
import * as XLSX from 'xlsx';

interface Holiday {
  id: number;
  date: string;
  name: string;
  isCustom: boolean;
}

export const Settings: React.FC = () => {
  const { showMessage } = useMessageBox();

  // Identificação (backed by localStorage)
  const [collaborator, setCollaborator] = useState(() => {
    return localStorage.getItem('collaborator') || 'ETIENE MANTOVANELLI';
  });
  const [role, setRole] = useState(() => {
    return localStorage.getItem('role') || 'TÉCNICO DE MANUTENÇÃO';
  });
  const [client, setClient] = useState(() => {
    return localStorage.getItem('client') || 'NESTLE VILA VELHA 1';
  });

  // Parâmetros (backed by localStorage)
  const [workdayHours] = useState(() => {
    return Number(localStorage.getItem('workdayHours') || '8');
  });
  const [workdayHoursMonThu, setWorkdayHoursMonThu] = useState(() => {
    return Number(localStorage.getItem('workdayHoursMonThu') || '9');
  });
  const [workdayHoursFri, setWorkdayHoursFri] = useState(() => {
    return Number(localStorage.getItem('workdayHoursFri') || '8');
  });
  const [weeklyHours, setWeeklyHours] = useState(() => {
    return Number(localStorage.getItem('weeklyHours') || '44');
  });
  const [weekendHours, setWeekendHours] = useState(() => {
    return Number(localStorage.getItem('weekendHours') || '0');
  });
  const [fetchHolidays, setFetchHolidays] = useState(() => {
    return localStorage.getItem('fetchHolidays') !== 'false';
  });
  
  const [isSyncing, setIsSyncing] = useState(false);

  // Holidays state backed by localStorage
  const [holidays, setHolidays] = useState<Holiday[]>(() => {
    const saved = localStorage.getItem('holidays');
    return saved ? JSON.parse(saved) : [
      { id: 1, date: '2026-01-01', name: 'Confraternização Universal', isCustom: false },
      { id: 2, date: '2026-04-21', name: 'Tiradentes', isCustom: false },
      { id: 3, date: '2026-05-01', name: 'Dia do Trabalhador', isCustom: false },
      { id: 4, date: '2026-09-07', name: 'Independência do Brasil', isCustom: false },
      { id: 5, date: '2026-10-12', name: 'Nossa Senhora Aparecida', isCustom: false },
    ];
  });

  // Categories/Observations state backed by localStorage
  const [categories, setCategories] = useState<string[]>(() => {
    const saved = localStorage.getItem('categories');
    return saved ? JSON.parse(saved) : ['Páscoa', 'Projeto CD2', 'Projeto CD3', 'Roosevelt'];
  });

  // Telegram Backup States
  const [activeModal, setActiveModal] = useState<'id' | 'jornada' | 'projetos' | 'feriados' | 'backup' | 'logs' | 'importXlsx' | null>(null);
  const [telegramBackupEnabled, setTelegramBackupEnabled] = useState(() => {
    return localStorage.getItem('telegramBackupEnabled') === 'true';
  });
  const [telegramBotToken, setTelegramBotToken] = useState(() => {
    return localStorage.getItem('telegramBotToken') || '';
  });
  const [telegramChatId, setTelegramChatId] = useState(() => {
    return localStorage.getItem('telegramChatId') || '';
  });
  const [isTestingTelegram, setIsTestingTelegram] = useState(false);
  const [detectedChats, setDetectedChats] = useState<TelegramChatInfo[]>([]);
  const [isSearchingChatId, setIsSearchingChatId] = useState(false);
  const [searchMessage, setSearchMessage] = useState<{ text: string; type: 'info' | 'error' | 'success' } | null>(null);

  // System Logs State
  const [logs, setLogs] = useState<LogEntry[]>([]);

  // Ref for file import input
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Excel spreadsheet import states
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [excelImportMode, setExcelImportMode] = useState<'merge' | 'overwrite'>('merge');
  const [excelLoading, setExcelLoading] = useState(false);
  const [excelSummary, setExcelSummary] = useState<string>('');
  const [parsedExcelActivities, setParsedExcelActivities] = useState<any[] | null>(null);
  const xlsxInputRef = useRef<HTMLInputElement>(null);
  
  // Ref for logs scroll area
  const logsContainerRef = useRef<HTMLDivElement>(null);

  // Load logs on mount
  useEffect(() => {
    setLogs(getLogs());
  }, []);

  // Auto-scroll logs to bottom whenever they change
  useEffect(() => {
    if (logsContainerRef.current) {
      logsContainerRef.current.scrollTop = logsContainerRef.current.scrollHeight;
    }
  }, [logs]);

  // Form states
  const [newDate, setNewDate] = useState('');
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('');

  const handleExcelFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    setExcelFile(file);
    setExcelLoading(true);
    setExcelSummary('Carregando e analisando planilha...');
    setParsedExcelActivities(null);
    
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const buffer = evt.target?.result as ArrayBuffer;
        const workbook = XLSX.read(buffer, { type: 'array' });
        const activities = parseXlsxWorkbook(workbook);
        
        setParsedExcelActivities(activities);
        setExcelSummary(`Planilha analisada com sucesso!\nTotal de registros válidos encontrados: ${activities.length}.`);
      } catch (err: any) {
        const errMsg = err.message || String(err);
        setExcelSummary(`Erro ao processar planilha: ${errMsg}`);
        addLog('backup', `Erro ao analisar Excel: ${errMsg}`);
      } finally {
        setExcelLoading(false);
      }
    };
    reader.onerror = () => {
      setExcelSummary('Erro de leitura do arquivo.');
      setExcelLoading(false);
    };
    reader.readAsArrayBuffer(file);
  };

  const handleConfirmExcelImport = () => {
    if (!excelFile || !parsedExcelActivities || parsedExcelActivities.length === 0) {
      showMessage('Nenhum dado válido para importar.', 'error', 'Importar Planilha');
      return;
    }
    
    setExcelLoading(true);
    
    const reader = new FileReader();
    reader.onload = () => {
      const buffer = reader.result as ArrayBuffer;
      const result = importActivitiesFromExcel(buffer, excelImportMode);
      
      setExcelLoading(false);
      
      if (result.success) {
        showMessage(
          `Importação concluída com sucesso!\n\nRegistros importados: ${result.importedCount}\nDuplicados ignorados: ${result.duplicateCount}`,
          'info',
          'Importar Planilha'
        );
        // Reset states
        setExcelFile(null);
        setExcelSummary('');
        setParsedExcelActivities(null);
        if (xlsxInputRef.current) xlsxInputRef.current.value = '';
        setActiveModal(null);
        // Refresh logs
        setLogs(getLogs());
      } else {
        showMessage(`Erro na importação: ${result.error}`, 'error', 'Importar Planilha');
      }
    };
    reader.onerror = () => {
      setExcelLoading(false);
      showMessage('Erro de leitura do arquivo no momento de importar.', 'error', 'Importar Planilha');
    };
    reader.readAsArrayBuffer(excelFile);
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    localStorage.setItem('collaborator', collaborator.trim().toUpperCase());
    localStorage.setItem('role', role.trim().toUpperCase());
    localStorage.setItem('client', client.trim().toUpperCase());
    localStorage.setItem('workdayHours', workdayHours.toString());
    localStorage.setItem('workdayHoursMonThu', workdayHoursMonThu.toString());
    localStorage.setItem('workdayHoursFri', workdayHoursFri.toString());
    localStorage.setItem('weeklyHours', weeklyHours.toString());
    localStorage.setItem('weekendHours', weekendHours.toString());
    localStorage.setItem('fetchHolidays', fetchHolidays ? 'true' : 'false');
    
    // Salvar configurações do Telegram
    localStorage.setItem('telegramBackupEnabled', telegramBackupEnabled ? 'true' : 'false');
    localStorage.setItem('telegramBotToken', telegramBotToken.trim());
    localStorage.setItem('telegramChatId', telegramChatId.trim());

    addLog('settings', 'Configurações do sistema e integrações salvas com sucesso.');
    setLogs(getLogs());
    showMessage('Configurações salvas com sucesso!', 'info', 'Configurações');
  };

  const handleSyncHolidays = async () => {
    setIsSyncing(true);
    try {
      const year = new Date().getFullYear();
      const response = await fetch(`https://brasilapi.com.br/api/feriados/v1/${year}`);
      if (!response.ok) {
        throw new Error('Falha ao buscar feriados da API.');
      }
      
      const data = await response.json();
      
      const fetchedHolidays: Holiday[] = data.map((h: any, index: number) => ({
        id: index + 1000,
        date: h.date,
        name: h.name,
        isCustom: false
      }));

      // Mantém apenas os personalizados criados pelo usuário
      const customHolidays = holidays.filter(h => h.isCustom);
      
      const merged = [...customHolidays, ...fetchedHolidays].sort((a, b) => a.date.localeCompare(b.date));
      setHolidays(merged);
      localStorage.setItem('holidays', JSON.stringify(merged));
      addLog('holiday', `Feriados nacionais de ${year} sincronizados automaticamente via BrasilAPI (${fetchedHolidays.length} feriados).`);
      setLogs(getLogs());
      showMessage(`Sincronização concluída!\n${fetchedHolidays.length} feriados nacionais de ${year} foram carregados com sucesso.`, 'info', 'Sincronizador');
    } catch (error) {
      console.error(error);
      addLog('holiday', `Falha ao sincronizar feriados: ${error instanceof Error ? error.message : String(error)}`);
      setLogs(getLogs());
      showMessage('Erro ao buscar feriados da BrasilAPI.\nPor favor, verifique sua conexão com a internet.', 'error', 'Sincronizador');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleAddHoliday = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDate || !newName.trim()) return;

    if (holidays.some(h => h.date === newDate)) {
      showMessage('Já existe um feriado cadastrado para esta data.', 'warning', 'Cadastro de Feriado');
      return;
    }

    const holiday: Holiday = {
      id: Date.now(),
      date: newDate,
      name: newName,
      isCustom: true
    };

    const updated = [...holidays, holiday].sort((a, b) => a.date.localeCompare(b.date));
    setHolidays(updated);
    localStorage.setItem('holidays', JSON.stringify(updated));
    addLog('holiday', `Feriado personalizado adicionado: "${newName}" em ${newDate}.`);
    setLogs(getLogs());
    setNewDate('');
    setNewName('');
  };

  const handleDeleteHoliday = (id: number) => {
    const target = holidays.find(h => h.id === id);
    const updated = holidays.filter(h => h.id !== id);
    setHolidays(updated);
    localStorage.setItem('holidays', JSON.stringify(updated));
    if (target) {
      addLog('holiday', `Feriado removido: "${target.name}" (${target.date}).`);
      setLogs(getLogs());
    }
  };

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCat = newCategory.trim();
    if (!cleanCat) return;

    if (categories.includes(cleanCat)) {
      showMessage('Esta observação/projeto já está cadastrado.', 'warning', 'Cadastro de Projeto');
      return;
    }

    const updated = [...categories, cleanCat];
    setCategories(updated);
    localStorage.setItem('categories', JSON.stringify(updated));
    addLog('project', `Novo projeto/observação cadastrado: "${cleanCat}".`);
    setLogs(getLogs());
    setNewCategory('');
  };

  const handleDeleteCategory = (catToDelete: string) => {
    if (categories.length <= 1) {
      showMessage('Você deve manter pelo menos uma observação frequente.', 'warning', 'Exclusão de Projeto');
      return;
    }
    const updated = categories.filter(c => c !== catToDelete);
    setCategories(updated);
    localStorage.setItem('categories', JSON.stringify(updated));
    addLog('project', `Projeto/observação excluído: "${catToDelete}".`);
    setLogs(getLogs());
  };

  const handleExportBackup = async () => {
    try {
      const activities = JSON.parse(localStorage.getItem('activities') || '[]');
      let csvContent = '\uFEFF'; // Add UTF-8 BOM
      csvContent += 'id;date;description;startTime;endTime;observation\n';
      
      activities.forEach((act: any) => {
        const descEscaped = (act.description || '').replace(/"/g, '""');
        const obsEscaped = (act.observation || '').replace(/"/g, '""');
        csvContent += `${act.id};${act.date};"${descEscaped}";${act.startTime};${act.endTime};"${obsEscaped}"\n`;
      });

      const fileName = `backup_atividades_${new Date().toISOString().split('T')[0]}.csv`;

      // Check if inside Tauri
      if ((window as any).__TAURI_INTERNALS__) {
        try {
          const { invoke } = await import('@tauri-apps/api/core');
          const savedPath = await invoke<string>('save_file_dialog', {
            defaultName: fileName,
            content: csvContent
          });
          addLog('backup', `Exportação de backup de atividades concluída. Salvo em: ${savedPath}`);
          setLogs(getLogs());
          showMessage(`Backup exportado com sucesso!\nSalvo em: ${savedPath}`, 'info', 'Exportar Backup');
        } catch (err) {
          if (err !== 'CANCELLED') {
            showMessage(`Erro ao salvar backup: ${err}`, 'error', 'Exportar Backup');
          }
        }
      } else {
        // Trigger browser download fallback
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        addLog('backup', `Exportação de backup de atividades (CSV) concluída: ${fileName}`);
        setLogs(getLogs());
        showMessage(`Backup exportado com sucesso!\nSalvo como: ${fileName}`, 'info', 'Exportar Backup');
      }
    } catch (err: any) {
      const errMsg = err.message || String(err);
      showMessage(`Erro ao exportar backup: ${errMsg}`, 'error', 'Exportar Backup');
    }
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        restoreActivitiesFromCSV(text);
        
        setLogs(getLogs());
        showMessage('Atividades importadas com sucesso do arquivo CSV!', 'info', 'Importar Backup');
      } catch (error: any) {
        showMessage(`Erro ao importar backup CSV: arquivo inválido.\nDetalhamento: ${error.message}`, 'error', 'Importar Backup');
      }
    };
    reader.readAsText(file);
    
    // Limpar o input para permitir selecionar o mesmo arquivo novamente
    if (e.target) {
      e.target.value = '';
    }
  };

  const handleClearAllActivities = () => {
    const confirmed = window.confirm("Tem certeza que deseja apagar todas as atividades? Esta ação não pode ser desfeita e irá zerar todo o seu histórico local.");
    if (confirmed) {
      localStorage.setItem('activities', '[]');
      addLog('backup', 'Todas as atividades locais foram excluídas manualmente pelo usuário.');
      setLogs(getLogs());
      showMessage('Banco de dados de atividades zerado com sucesso!', 'info', 'Limpar Banco');
    }
  };

  const handleTestTelegram = async () => {
    if (!telegramBotToken.trim() || !telegramChatId.trim()) {
      showMessage('Por favor, preencha o Token do Bot e o Chat ID para testar.', 'warning', 'Integração Telegram');
      return;
    }

    setIsTestingTelegram(true);
    const result = await sendTelegramBackup(telegramBotToken.trim(), telegramChatId.trim());
    setIsTestingTelegram(false);
    
    setLogs(getLogs());
    if (result.success) {
      showMessage('Backup de teste enviado com sucesso para o Telegram!', 'info', 'Integração Telegram');
    } else {
      showMessage(`Falha ao enviar backup de teste para o Telegram:\n${result.error}`, 'error', 'Integração Telegram');
    }
  };

  const handleSearchChatId = async () => {
    if (!telegramBotToken.trim()) {
      showMessage('Por favor, preencha o Token do Bot antes de buscar.', 'warning', 'Buscar Chat ID');
      return;
    }

    setIsSearchingChatId(true);
    setSearchMessage(null);
    setDetectedChats([]);

    try {
      const result = await fetchTelegramUpdates(telegramBotToken.trim());
      if (result.success && result.chats) {
        if (result.chats.length === 0) {
          setSearchMessage({
            text: 'Nenhuma conversa recente encontrada. Para que o bot responda, você deve iniciar uma conversa com ele primeiro (busque pelo nome do seu bot no Telegram e clique em "Começar" ou envie qualquer mensagem).',
            type: 'info'
          });
        } else {
          setDetectedChats(result.chats);
          setSearchMessage({
            text: `Encontrado(s) ${result.chats.length} chat(s). Clique no chat desejado para preencher o Chat ID.`,
            type: 'success'
          });
        }
      } else {
        setSearchMessage({
          text: result.error || 'Erro desconhecido ao buscar conversas.',
          type: 'error'
        });
      }
    } catch (err: any) {
      setSearchMessage({
        text: err.message || String(err),
        type: 'error'
      });
    } finally {
      setIsSearchingChatId(false);
    }
  };

  const handleClearLogs = () => {
    clearLogs();
    setLogs(getLogs());
  };

  const shortcuts = [
    { id: 'id', label: 'Identificação', description: 'Nome, Cargo e Cliente', icon: User, color: '#000080' },
    { id: 'jornada', label: 'Jornada', description: 'Metas e limites de jornada', icon: Sliders, color: '#800080' },
    { id: 'projetos', label: 'Projetos / Obs', description: 'Gerenciar categorias frequentes', icon: Briefcase, color: '#008080' },
    { id: 'feriados', label: 'Feriados', description: 'Adicionar e remover feriados', icon: Calendar, color: '#808000' },
    { id: 'backup', label: 'Backup / Telegram', description: 'Exportar CSV e bot Telegram', icon: Database, color: '#800000' },
    { id: 'importXlsx', label: 'Importar Planilha', description: 'Importar dados de arquivo Excel (.xlsx)', icon: FileSpreadsheet, color: '#107c41' },
    { id: 'logs', label: 'Logs do Sistema', description: 'Visualizar console de logs', icon: Terminal, color: '#008000' },
  ] as const;

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <header>
        <h2 style={{ fontSize: '1.75rem', fontWeight: 800 }}>Configurações</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '0.25rem' }}>
          Painel de Controle. Clique em um ícone para abrir as opções de cadastro e backup do sistema.
        </p>
      </header>

      {/* Control Panel Shortcuts Desktop */}
      <div className="glass-panel" style={{
        padding: '24px',
        display: 'flex',
        flexWrap: 'wrap',
        gap: '24px',
        backgroundColor: '#ffffff',
        border: '2px solid',
        borderColor: 'var(--win-shadow-light) var(--win-highlight) var(--win-highlight) var(--win-shadow-light)',
        boxShadow: 'inset 1px 1px 0px 0px var(--win-shadow-dark)',
        minHeight: '260px',
        alignContent: 'flex-start'
      }}>
        {shortcuts.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setActiveModal(item.id)}
              className="control-panel-item"
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                width: '120px',
                padding: '12px 8px',
                background: 'transparent',
                border: '1px solid transparent',
                cursor: 'pointer',
                textAlign: 'center',
                outline: 'none',
                gap: '8px'
              }}
            >
              <div className="icon-wrapper" style={{
                width: '48px',
                height: '48px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: 'var(--win-face)',
                border: '1px solid',
                borderColor: 'var(--win-highlight) var(--win-shadow-light) var(--win-shadow-light) var(--win-highlight)',
                boxShadow: '1px 1px 0 0 var(--win-shadow-dark)',
              }}>
                <Icon size={28} style={{ color: item.color }} />
              </div>
              <span style={{ fontWeight: 'bold', fontSize: '11px', color: '#000', lineHeight: '12px' }}>
                {item.label}
              </span>
              <span style={{ fontSize: '9px', color: '#555', lineHeight: '10px' }}>
                {item.description}
              </span>
            </button>
          );
        })}
      </div>

      {/* Modal Dialog Windows */}
      {activeModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100vw',
          height: '100vh',
          backgroundColor: 'rgba(0, 0, 0, 0.15)', // light gray overlay
          zIndex: 9999,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          userSelect: 'none'
        }}>
          {/* Windows 98 window frame */}
          <div className="win-window" style={{
            width: activeModal === 'logs' ? '600px' : activeModal === 'importXlsx' ? '460px' : '440px',
            boxShadow: '2px 2px 10px rgba(0,0,0,0.3)',
            padding: '3px'
          }}>
            {/* Titlebar */}
            <div className="win-titlebar">
              <span className="win-titlebar-text" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                {activeModal === 'id' && <User size={12} />}
                {activeModal === 'jornada' && <Sliders size={12} />}
                {activeModal === 'projetos' && <Briefcase size={12} />}
                {activeModal === 'feriados' && <Calendar size={12} />}
                {activeModal === 'backup' && <Database size={12} />}
                {activeModal === 'logs' && <Terminal size={12} />}
                {activeModal === 'importXlsx' && <FileSpreadsheet size={12} />}
                {activeModal === 'id' && 'Identificação do Técnico'}
                {activeModal === 'jornada' && 'Parâmetros de Jornada'}
                {activeModal === 'projetos' && 'Projetos / Observações Frequentes'}
                {activeModal === 'feriados' && 'Feriados Registrados'}
                {activeModal === 'backup' && 'Configurações de Backup & Telegram'}
                {activeModal === 'logs' && 'Logs do Sistema'}
                {activeModal === 'importXlsx' && 'Importar Planilha Excel'}
              </span>
              <div className="win-titlebar-controls">
                <button className="win-titlebar-btn" onClick={() => setActiveModal(null)}>X</button>
              </div>
            </div>

            {/* Dialog Content */}
            <div style={{
              background: 'var(--win-face)',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px'
            }}>
              {activeModal === 'id' && (
                <form onSubmit={(e) => { handleSaveSettings(e); setActiveModal(null); }} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div className="form-group">
                    <label className="form-label">COLABORADOR</label>
                    <input type="text" className="form-input" value={collaborator} onChange={e => setCollaborator(e.target.value)} required />
                  </div>
                  <div className="form-group">
                    <label className="form-label">FUNÇÃO / CARGO</label>
                    <input type="text" className="form-input" value={role} onChange={e => setRole(e.target.value)} required />
                  </div>
                  <div className="form-group">
                    <label className="form-label">CLIENTE ATENDIDO</label>
                    <input type="text" className="form-input" value={client} onChange={e => setClient(e.target.value)} required />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
                    <button type="submit" className="btn" style={{ fontWeight: 'bold' }}>
                      <Save size={12} style={{ marginRight: '4px' }} /> Salvar
                    </button>
                    <button type="button" className="btn" onClick={() => setActiveModal(null)}>Cancelar</button>
                  </div>
                </form>
              )}

              {activeModal === 'jornada' && (
                <form onSubmit={(e) => { handleSaveSettings(e); setActiveModal(null); }} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div className="form-group">
                    <label className="form-label">JORNADA DE SEGUNDA A QUINTA (HORAS)</label>
                    <input type="number" step="0.5" className="form-input" value={workdayHoursMonThu} onChange={e => setWorkdayHoursMonThu(Number(e.target.value))} required />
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
                    <input 
                      type="checkbox" 
                      id="fetchHolidays" 
                      checked={fetchHolidays} 
                      onChange={e => setFetchHolidays(e.target.checked)}
                      style={{ cursor: 'pointer' }}
                    />
                    <label htmlFor="fetchHolidays" style={{ fontSize: '11px', color: '#000', cursor: 'pointer' }}>
                      Buscar feriados nacionais do Brasil automaticamente
                    </label>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
                    <button type="submit" className="btn" style={{ fontWeight: 'bold' }}>
                      <Save size={12} style={{ marginRight: '4px' }} /> Salvar
                    </button>
                    <button type="button" className="btn" onClick={() => setActiveModal(null)}>Cancelar</button>
                  </div>
                </form>
              )}

              {activeModal === 'projetos' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <form onSubmit={handleAddCategory} style={{ display: 'flex', gap: '0.75rem', alignItems: 'end' }}>
                    <div className="form-group" style={{ marginBottom: 0, flex: 1 }}>
                      <label className="form-label">NOVO PROJETO / OBSERVAÇÃO</label>
                      <input 
                        type="text" 
                        className="form-input" 
                        placeholder="Ex: Projeto CD2" 
                        value={newCategory} 
                        onChange={e => setNewCategory(e.target.value)} 
                        required 
                      />
                    </div>
                    <button type="submit" className="btn" style={{ height: '24px', padding: '0 8px' }}>
                      <Plus size={12} style={{ marginRight: '4px' }} /> Adicionar
                    </button>
                  </form>

                  <div style={{ display: 'flex', flexDirection: 'column', maxHeight: '180px', overflowY: 'auto', background: 'white', border: '2px solid', borderColor: 'var(--win-shadow-light) var(--win-highlight) var(--win-highlight) var(--win-shadow-light)' }}>
                    {categories.map((cat, idx) => (
                      <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 12px', borderBottom: '1px solid var(--win-face)', background: 'white', color: 'black', fontSize: '11px' }}>
                        <span>{cat}</span>
                        <button 
                          onClick={() => handleDeleteCategory(cat)} 
                          style={{ border: 'none', background: 'transparent', color: 'var(--color-error)', cursor: 'pointer', padding: '2px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '8px' }}>
                    <button className="btn" onClick={() => setActiveModal(null)}>Fechar</button>
                  </div>
                </div>
              )}

              {activeModal === 'feriados' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="form-label" style={{ fontWeight: 'bold' }}>LISTA DE FERIADOS</span>
                    {fetchHolidays && (
                      <button 
                        onClick={handleSyncHolidays} 
                        disabled={isSyncing}
                        className="btn btn-secondary" 
                        style={{ padding: '2px 8px', display: 'inline-flex', gap: '0.25rem', height: '22px' }}
                      >
                        <RefreshCw size={10} className={isSyncing ? 'spin' : ''} style={{ animation: isSyncing ? 'spin 1s linear infinite' : 'none' }} />
                        Sincronizar API
                      </button>
                    )}
                  </div>

                  <form onSubmit={handleAddHoliday} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: '0.75rem', alignItems: 'end' }}>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">DATA</label>
                      <DatePicker value={newDate} onChange={setNewDate} required />
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">NOME</label>
                      <input type="text" className="form-input" placeholder="Ex: Feriado Local" value={newName} onChange={e => setNewName(e.target.value)} required />
                    </div>
                    <button type="submit" className="btn" style={{ height: '24px', padding: '0 8px' }}>
                      <Plus size={12} style={{ marginRight: '4px' }} /> Add
                    </button>
                  </form>

                  <div style={{ maxHeight: '180px', overflowY: 'auto', background: 'white', border: '2px solid', borderColor: 'var(--win-shadow-light) var(--win-highlight) var(--win-highlight) var(--win-shadow-light)' }}>
                    {holidays.map((hol) => (
                      <div key={hol.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 12px', borderBottom: '1px solid var(--win-face)', background: 'white', color: 'black', fontSize: '11px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <Calendar size={12} style={{ color: hol.isCustom ? 'var(--color-secondary)' : 'var(--color-primary)' }} />
                          <span style={{ fontWeight: 'bold' }}>{hol.date}</span>
                          <span style={{ color: '#222', marginLeft: '0.5rem' }}>{hol.name}</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <button 
                            onClick={() => handleDeleteHoliday(hol.id)} 
                            style={{ border: 'none', background: 'transparent', color: 'var(--color-error)', cursor: 'pointer', padding: '2px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '8px' }}>
                    <button className="btn" onClick={() => setActiveModal(null)}>Fechar</button>
                  </div>
                </div>
              )}

              {activeModal === 'backup' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {/* Backup Manual */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <span className="form-label" style={{ fontWeight: 'bold' }}>BACKUP MANUAL (ARQUIVO .CSV)</span>
                    <div style={{ display: 'flex', gap: '0.75rem' }}>
                      <button onClick={handleExportBackup} className="btn" style={{ flex: 1, display: 'inline-flex', gap: '0.25rem' }}>
                        <Download size={14} style={{ marginRight: '4px' }} /> Exportar CSV
                      </button>
                      <button onClick={() => fileInputRef.current?.click()} className="btn" style={{ flex: 1, display: 'inline-flex', gap: '0.25rem' }}>
                        <Upload size={14} style={{ marginRight: '4px' }} /> Importar CSV
                      </button>
                      <input 
                        type="file" 
                        ref={fileInputRef} 
                        onChange={handleImportBackup} 
                        accept=".csv" 
                        style={{ display: 'none' }} 
                      />
                    </div>
                  </div>

                  {/* Limpar Atividades */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', borderTop: '1px solid var(--border-glass)', paddingTop: '10px' }}>
                    <span className="form-label" style={{ fontWeight: 'bold', color: 'var(--color-error)' }}>LIMPAR DADOS</span>
                    <button 
                      onClick={handleClearAllActivities} 
                      className="btn" 
                      style={{ 
                        backgroundColor: 'var(--color-error)', 
                        color: 'white', 
                        fontWeight: 'bold',
                        display: 'inline-flex', 
                        gap: '0.25rem',
                        justifyContent: 'center',
                        borderColor: 'var(--color-error)'
                      }}
                    >
                      <Trash2 size={14} /> Limpar Banco de Dados (Zerar Atividades)
                    </button>
                  </div>

                  {/* Telegram Configs */}
                  <form onSubmit={(e) => { handleSaveSettings(e); setActiveModal(null); }} style={{ display: 'flex', flexDirection: 'column', gap: '10px', borderTop: '1px solid var(--border-glass)', paddingTop: '10px' }}>
                    <span className="form-label" style={{ fontWeight: 'bold' }}>BACKUP VIA TELEGRAM</span>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      <input 
                        type="checkbox" 
                        id="telegramBackupEnabled" 
                        checked={telegramBackupEnabled} 
                        onChange={e => setTelegramBackupEnabled(e.target.checked)}
                        style={{ cursor: 'pointer' }}
                      />
                      <label htmlFor="telegramBackupEnabled" style={{ fontSize: '11px', color: '#000', cursor: 'pointer' }}>
                        Enviar backup automático ao abrir o programa
                      </label>
                    </div>

                    <div className="form-group">
                      <label className="form-label">TOKEN DO BOT DO TELEGRAM</label>
                      <input 
                        type="password" 
                        className="form-input" 
                        placeholder="Ex: 123456:ABC-DEF..." 
                        value={telegramBotToken} 
                        onChange={e => setTelegramBotToken(e.target.value)} 
                      />
                    </div>

                    <div className="form-group">
                      <label className="form-label">CHAT ID DO TELEGRAM</label>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <input 
                          type="text" 
                          className="form-input" 
                          placeholder="Ex: -100123456789" 
                          value={telegramChatId} 
                          onChange={e => setTelegramChatId(e.target.value)} 
                          style={{ flex: 1 }}
                        />
                        <button
                          type="button"
                          onClick={handleSearchChatId}
                          disabled={isSearchingChatId}
                          className="btn"
                          style={{ height: '24px', padding: '0 8px', fontSize: '11px', whiteSpace: 'nowrap' }}
                        >
                          {isSearchingChatId ? 'Buscando...' : 'Buscar Chat ID'}
                        </button>
                      </div>
                    </div>

                    {searchMessage && (
                      <div style={{
                        padding: '8px',
                        border: '1px solid',
                        borderColor: searchMessage.type === 'error' ? 'var(--color-error)' : searchMessage.type === 'success' ? '#008000' : 'var(--color-secondary)',
                        backgroundColor: '#ffffe0',
                        color: '#000',
                        fontSize: '10px',
                        lineHeight: '12px',
                        marginTop: '2px',
                        marginBottom: '6px'
                      }}>
                        <strong>{searchMessage.type === 'error' ? 'Erro: ' : searchMessage.type === 'success' ? 'Sucesso! ' : 'Instrução: '}</strong>
                        {searchMessage.text}
                      </div>
                    )}

                    {detectedChats.length > 0 && (
                      <div style={{
                        maxHeight: '120px',
                        overflowY: 'auto',
                        border: '2px solid',
                        borderColor: 'var(--win-shadow-light) var(--win-highlight) var(--win-highlight) var(--win-shadow-light)',
                        background: '#fff',
                        marginBottom: '8px'
                      }}>
                        {detectedChats.map((chat) => (
                          <button
                            key={chat.id}
                            type="button"
                            onClick={() => {
                              setTelegramChatId(chat.id.toString());
                              setDetectedChats([]);
                              setSearchMessage(null);
                            }}
                            className="chat-list-item"
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              width: '100%',
                              border: 'none',
                              borderBottom: '1px solid var(--win-face)',
                              background: '#fff',
                              color: '#000',
                              padding: '6px 8px',
                              textAlign: 'left',
                              cursor: 'pointer',
                              fontSize: '11px',
                              alignItems: 'center'
                            }}
                          >
                            <span style={{ fontWeight: 'bold' }}>{chat.name} {chat.username ? `(@${chat.username})` : ''}</span>
                            <span style={{ color: '#666', fontSize: '9px' }}>[{chat.type.toUpperCase()}] ID: {chat.id}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', marginTop: '8px' }}>
                      <button 
                        type="button" 
                        onClick={handleTestTelegram} 
                        disabled={isTestingTelegram}
                        className="btn btn-secondary"
                        style={{ display: 'inline-flex', gap: '0.25rem' }}
                      >
                        <Send size={12} style={{ marginRight: '4px' }} /> {isTestingTelegram ? 'Enviando...' : 'Testar Envio'}
                      </button>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button type="submit" className="btn" style={{ fontWeight: 'bold' }}>
                          <Save size={12} style={{ marginRight: '4px' }} /> Salvar
                        </button>
                        <button type="button" className="btn" onClick={() => setActiveModal(null)}>Cancelar</button>
                      </div>
                    </div>
                  </form>
                </div>
              )}

              {activeModal === 'logs' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="form-label" style={{ fontWeight: 'bold' }}>CONSOLE DE LOGS</span>
                    <button onClick={handleClearLogs} className="btn btn-secondary" style={{ height: '22px', padding: '0 8px' }}>
                      Limpar Logs
                    </button>
                  </div>

                  <div ref={logsContainerRef} style={{
                    backgroundColor: '#000000',
                    color: '#00ff00',
                    fontFamily: 'Courier New, monospace',
                    fontSize: '10px',
                    padding: '10px',
                    height: '240px',
                    overflowY: 'auto',
                    border: '2px solid',
                    borderColor: 'var(--win-shadow-light) var(--win-highlight) var(--win-highlight) var(--win-shadow-light)'
                  }}>
                    {logs.length === 0 ? (
                      <div style={{ color: '#888' }}>Nenhum log registrado.</div>
                    ) : (
                      logs.map((log) => {
                        let typeColor = '#00ff00';
                        if (log.type === 'telegram') typeColor = '#00bcff';
                        if (log.type === 'backup') typeColor = '#ffb300';
                        if (log.type === 'holiday') typeColor = '#ff00c8';
                        if (log.type === 'settings') typeColor = '#e1a6ff';
                        if (log.type === 'activity') typeColor = '#32cd32';

                        return (
                          <div key={log.id} style={{ marginBottom: '4px', lineHeight: '12px', whiteSpace: 'pre-wrap' }}>
                            <span style={{ color: '#888' }}>[{log.timestamp}]</span>{' '}
                            <span style={{ color: typeColor, fontWeight: 'bold' }}>[{log.type.toUpperCase()}]</span>{' '}
                            <span>{log.description}</span>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '4px' }}>
                    <button className="btn" onClick={() => setActiveModal(null)}>Fechar</button>
                  </div>
                </div>
              )}

              {activeModal === 'importXlsx' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <span className="form-label" style={{ fontWeight: 'bold' }}>IMPORTAR ATIVIDADES DO EXCEL (.XLSX)</span>
                    <p style={{ fontSize: '11px', color: '#555', lineHeight: '14px', margin: 0 }}>
                      Escolha uma planilha contendo a aba <strong>BaseDados</strong> para popular seu histórico de atividades e atualizar o painel estatístico.
                    </p>
                  </div>

                  {/* Instructions Frame */}
                  <div className="win-inset" style={{
                    backgroundColor: '#fff',
                    padding: '8px 12px',
                    fontSize: '10px',
                    lineHeight: '14px',
                    maxHeight: '110px',
                    overflowY: 'auto'
                  }}>
                    <strong style={{ display: 'block', marginBottom: '2px' }}>Colunas esperadas no cabeçalho:</strong>
                    <ul style={{ margin: 0, paddingLeft: '16px', listStyleType: 'square' }}>
                      <li><strong>DIA</strong>: Data da atividade (Ex: 26/12/2025 ou 2025-12-26)</li>
                      <li><strong>INICIO</strong>: Hora de início (Ex: 07:00)</li>
                      <li><strong>TÉRMINO</strong>: Hora de término (Ex: 17:00)</li>
                      <li><strong>DESCRIÇÃO</strong>: Atividade realizada</li>
                      <li><strong>OBSERVAÇÃO</strong>: Projeto ou observação associada</li>
                    </ul>
                  </div>

                  {/* Mode Selector */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <span className="form-label" style={{ fontWeight: 'bold' }}>AÇÃO DE IMPORTAÇÃO:</span>
                    <div style={{ display: 'flex', gap: '20px', alignItems: 'center', paddingLeft: '4px' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', cursor: 'pointer' }}>
                        <input
                          type="radio"
                          name="importMode"
                          value="merge"
                          checked={excelImportMode === 'merge'}
                          onChange={() => setExcelImportMode('merge')}
                          style={{ margin: 0, cursor: 'pointer' }}
                        />
                        Mesclar (pula duplicados exatos)
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', cursor: 'pointer' }}>
                        <input
                          type="radio"
                          name="importMode"
                          value="overwrite"
                          checked={excelImportMode === 'overwrite'}
                          onChange={() => setExcelImportMode('overwrite')}
                          style={{ margin: 0, cursor: 'pointer' }}
                        />
                        Sobrescrever todas existentes
                      </label>
                    </div>
                  </div>

                  {/* File Upload Selector */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <span className="form-label" style={{ fontWeight: 'bold' }}>SELECIONAR PLANILHA:</span>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                      <button
                        type="button"
                        onClick={() => xlsxInputRef.current?.click()}
                        disabled={excelLoading}
                        className="btn"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', minWidth: '120px' }}
                      >
                        <Upload size={14} /> Escolher Arquivo
                      </button>
                      <span style={{ fontSize: '11px', color: excelFile ? '#000' : '#888', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '260px' }}>
                        {excelFile ? excelFile.name : 'Nenhum arquivo selecionado'}
                      </span>
                      <input
                        type="file"
                        ref={xlsxInputRef}
                        onChange={handleExcelFileChange}
                        accept=".xlsx,.xls"
                        style={{ display: 'none' }}
                      />
                    </div>
                  </div>

                  {/* Summary Textbox */}
                  {excelSummary && (
                    <div className="win-inset" style={{
                      backgroundColor: '#ffffe1',
                      border: '1px solid #808000',
                      padding: '8px 12px',
                      fontSize: '11px',
                      lineHeight: '14px',
                      color: '#000',
                      whiteSpace: 'pre-wrap'
                    }}>
                      {excelSummary}
                    </div>
                  )}

                  {/* Buttons */}
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
                    <button
                      type="button"
                      onClick={handleConfirmExcelImport}
                      disabled={excelLoading || !parsedExcelActivities || parsedExcelActivities.length === 0}
                      className="btn"
                      style={{ fontWeight: 'bold', minWidth: '80px' }}
                    >
                      {excelLoading ? 'Processando...' : 'Importar'}
                    </button>
                    <button
                      type="button"
                      className="btn"
                      disabled={excelLoading}
                      onClick={() => {
                        setExcelFile(null);
                        setExcelSummary('');
                        setParsedExcelActivities(null);
                        setActiveModal(null);
                      }}
                      style={{ minWidth: '80px' }}
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .control-panel-item {
          transition: background-color 0.15s, border-color 0.15s;
        }
        .control-panel-item:hover {
          background-color: rgba(0, 0, 0, 0.04) !important;
          border: 1px dotted var(--win-shadow-light) !important;
        }
        .control-panel-item:active {
          background-color: var(--win-select-bg) !important;
          border: 1px dotted var(--win-highlight) !important;
        }
        .control-panel-item:active span {
          color: var(--win-select-fg) !important;
        }
        .chat-list-item:hover {
          background-color: var(--win-select-bg) !important;
          color: var(--win-select-fg) !important;
        }
      `}</style>
    </div>
  );
};

