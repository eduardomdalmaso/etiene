import React, { useState, useEffect } from 'react';
import { Building2, Calendar, User, Users, Sliders, Briefcase, Terminal, Database, FileSpreadsheet, Download, Maximize2, Minimize2 } from 'lucide-react';
import { useMessageBox } from '../contexts/MessageBoxContext';
import { addLog, getLogs, LogEntry } from '../utils/logger';
import { getSetting, setSettings } from '../utils/database';
import { PublicUser } from '../utils/auth';
import { AvailableUpdate, checkForAppUpdate, getCurrentAppVersion } from '../utils/updater';
import { IdentityModal } from '../components/settings/IdentityModal';
import { ClientsModal } from '../components/settings/ClientsModal';
import { WorkdayModal } from '../components/settings/WorkdayModal';
import { HolidaysModal } from '../components/settings/HolidaysModal';
import { ProjectsModal } from '../components/settings/ProjectsModal';
import { UsersModal } from '../components/settings/UsersModal';
import { BackupTelegramModal } from '../components/settings/BackupTelegramModal';
import { LogsModal } from '../components/settings/LogsModal';
import { ExcelImportModal } from '../components/settings/ExcelImportModal';

type ModalId = 'id' | 'clientes' | 'jornada' | 'projetos' | 'feriados' | 'usuarios' | 'backup' | 'logs' | 'importXlsx';

interface SettingsProps {
  currentUser: PublicUser;
  onUpdateFound?: (update: AvailableUpdate) => void;
}

const SHORTCUTS = [
  { id: 'id', label: 'Identificação', description: 'Nome e Cargo do Técnico', icon: User, color: '#000080', adminOnly: false },
  { id: 'clientes', label: 'Clientes', description: 'Razão Social, CNPJ e ISSQN', icon: Building2, color: '#005580', adminOnly: false },
  { id: 'jornada', label: 'Jornada', description: 'Metas e limites de jornada', icon: Sliders, color: '#800080', adminOnly: false },
  { id: 'projetos', label: 'Projetos / Obs', description: 'Gerenciar categorias frequentes', icon: Briefcase, color: '#008080', adminOnly: false },
  { id: 'feriados', label: 'Feriados', description: 'Adicionar e remover feriados', icon: Calendar, color: '#808000', adminOnly: false },
  { id: 'usuarios', label: 'Usuários', description: 'Acessos e senhas do sistema', icon: Users, color: '#004080', adminOnly: true },
  { id: 'backup', label: 'Backup / Telegram', description: 'Exportar CSV e bot Telegram', icon: Database, color: '#800000', adminOnly: false },
  { id: 'importXlsx', label: 'Importar Planilha', description: 'Importar dados de arquivo Excel (.xlsx)', icon: FileSpreadsheet, color: '#107c41', adminOnly: false },
  { id: 'logs', label: 'Logs do Sistema', description: 'Visualizar console de logs', icon: Terminal, color: '#008000', adminOnly: false },
  { id: 'updates', label: 'Atualizações', description: 'Verificar novas versões no GitHub', icon: Download, color: '#000080', adminOnly: false },
] as const;

const MODAL_TITLES: Record<ModalId, string> = {
  id: 'Identificação do Técnico',
  clientes: 'Clientes Cadastrados',
  jornada: 'Parâmetros de Jornada',
  projetos: 'Projetos / Observações Frequentes',
  feriados: 'Feriados Registrados',
  usuarios: 'Usuários do Sistema',
  backup: 'Configurações de Backup & Telegram',
  logs: 'Logs do Sistema',
  importXlsx: 'Importar Planilha Excel',
};

export const Settings: React.FC<SettingsProps> = ({ currentUser, onUpdateFound }) => {
  const { showMessage } = useMessageBox();
  const [checkingUpdates, setCheckingUpdates] = useState(false);

  const [collaborator, setCollaborator] = useState(() => getSetting('collaborator', 'TRACKTEMPO'));
  const [role, setRole] = useState(() => getSetting('role', 'TÉCNICO DE MANUTENÇÃO'));
  const [client] = useState(() => getSetting('client', ''));
  const [workdayHours] = useState(() => Number(getSetting('workdayHours', '8')));
  const [workdayHoursMonThu, setWorkdayHoursMonThu] = useState(() => Number(getSetting('workdayHoursMonThu', '9')));
  const [workdayHoursFri, setWorkdayHoursFri] = useState(() => Number(getSetting('workdayHoursFri', '8')));
  const [weeklyHours, setWeeklyHours] = useState(() => Number(getSetting('weeklyHours', '44')));
  const [weekendHours, setWeekendHours] = useState(() => Number(getSetting('weekendHours', '0')));
  const [fetchHolidays, setFetchHolidays] = useState(() => getSetting('fetchHolidays', 'true') !== 'false');

  const [activeModal, setActiveModal] = useState<ModalId | null>(null);
  const [isModalExpanded, setIsModalExpanded] = useState(false);
  const [telegramBackupEnabled, setTelegramBackupEnabled] = useState(() => getSetting('telegramBackupEnabled', 'false') === 'true');
  const [telegramBotToken, setTelegramBotToken] = useState(() => getSetting('telegramBotToken', ''));
  const [telegramChatId, setTelegramChatId] = useState(() => getSetting('telegramChatId', ''));
  const [logs, setLogs] = useState<LogEntry[]>([]);

  useEffect(() => {
    setLogs(getLogs());
  }, []);

  const refreshLogs = () => setLogs(getLogs());

  const openModal = (id: ModalId) => {
    setIsModalExpanded(false);
    setActiveModal(id);
  };

  const closeModal = () => {
    setIsModalExpanded(false);
    setActiveModal(null);
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    setSettings({
      collaborator: collaborator.trim().toUpperCase(),
      role: role.trim().toUpperCase(),
      client: client.trim().toUpperCase(),
      workdayHours: workdayHours.toString(),
      workdayHoursMonThu: workdayHoursMonThu.toString(),
      workdayHoursFri: workdayHoursFri.toString(),
      weeklyHours: weeklyHours.toString(),
      weekendHours: weekendHours.toString(),
      fetchHolidays: fetchHolidays ? 'true' : 'false',
      telegramBackupEnabled: telegramBackupEnabled ? 'true' : 'false',
      telegramBotToken: telegramBotToken.trim(),
      telegramChatId: telegramChatId.trim(),
    });
    addLog('settings', 'Configurações do sistema e integrações salvas com sucesso.');
    refreshLogs();
    showMessage('Configurações salvas com sucesso!', 'info', 'Configurações');
  };

  const handleCheckUpdates = async () => {
    if (checkingUpdates) return;
    setCheckingUpdates(true);
    try {
      const update = await checkForAppUpdate({ ignoreSkipped: true, throwOnError: true });
      if (update) {
        onUpdateFound?.(update);
      } else {
        const ver = await getCurrentAppVersion();
        showMessage(`Você já está usando a versão mais recente (v${ver}).`, 'info', 'Atualizações');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      showMessage(
        msg.includes('RATE_LIMIT')
          ? 'Limite temporário da API do GitHub atingido (60 consultas/hora por IP). Aguarde alguns minutos e tente novamente.'
          : 'Não foi possível verificar atualizações agora. Verifique sua conexão.',
        'warning',
        'Atualizações'
      );
    } finally {
      setCheckingUpdates(false);
    }
  };

  const visibleShortcuts = SHORTCUTS.filter(s => !s.adminOnly || currentUser.role === 'admin');
  const activeShortcut = SHORTCUTS.find(s => s.id === activeModal);
  const ActiveIcon = activeShortcut?.icon;

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <header>
        <h2 style={{ fontSize: '1.75rem', fontWeight: 800 }}>Configurações</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '0.25rem' }}>
          Painel de Controle. Clique em um ícone para abrir as opções de cadastro e backup do sistema.
        </p>
      </header>

      <div className="glass-panel" style={{ padding: '24px', display: 'flex', flexWrap: 'wrap', gap: '24px', backgroundColor: '#ffffff', border: '2px solid', borderColor: 'var(--win-shadow-light) var(--win-highlight) var(--win-highlight) var(--win-shadow-light)', boxShadow: 'inset 1px 1px 0px 0px var(--win-shadow-dark)', minHeight: '260px', alignContent: 'flex-start', marginBottom: 0 }}>
        {visibleShortcuts.map((item) => {
          const Icon = item.icon;
          return (
            <button key={item.id} onClick={() => item.id === 'updates' ? handleCheckUpdates() : openModal(item.id)} className="control-panel-item" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', width: '120px', padding: '12px 8px', background: 'transparent', border: '1px solid transparent', cursor: 'pointer', textAlign: 'center', outline: 'none', gap: '8px' }}>
              <div className="icon-wrapper" style={{ width: '48px', height: '48px', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--win-face)', border: '1px solid', borderColor: 'var(--win-highlight) var(--win-shadow-light) var(--win-shadow-light) var(--win-highlight)', boxShadow: '1px 1px 0 0 var(--win-shadow-dark)' }}>
                <Icon size={28} style={{ color: item.color }} />
              </div>
              <span style={{ fontWeight: 'bold', fontSize: '11px', color: '#000', lineHeight: '12px' }}>{item.label}</span>
              <span style={{ fontSize: '9px', color: '#555', lineHeight: '10px' }}>{item.description}</span>
            </button>
          );
        })}
      </div>

      {activeModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', backgroundColor: 'rgba(0, 0, 0, 0.15)', zIndex: 9999, display: 'flex', justifyContent: 'center', alignItems: 'center', userSelect: 'none' }}>
          <div className="win-window" style={{ width: isModalExpanded ? '94vw' : activeModal === 'logs' ? '680px' : activeModal === 'importXlsx' ? '460px' : '440px', height: isModalExpanded ? '90vh' : undefined, maxWidth: '95vw', maxHeight: '92vh', display: 'flex', flexDirection: 'column', boxShadow: '2px 2px 10px rgba(0,0,0,0.3)', padding: '3px' }}>
            <div className="win-titlebar">
              <span className="win-titlebar-text" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                {ActiveIcon && <ActiveIcon size={12} />}
                {MODAL_TITLES[activeModal]}
              </span>
              <div className="win-titlebar-controls">
                <button type="button" className="win-titlebar-btn" onClick={() => setIsModalExpanded(prev => !prev)} title={isModalExpanded ? 'Restaurar' : 'Maximizar'}>
                  {isModalExpanded ? <Minimize2 size={10} /> : <Maximize2 size={10} />}
                </button>
                <button type="button" className="win-titlebar-btn" onClick={closeModal}>X</button>
              </div>
            </div>

            <div style={{ background: 'var(--win-face)', padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px', flex: 1, minHeight: 0, overflowY: 'auto' }}>
              {activeModal === 'id' && <IdentityModal collaborator={collaborator} role={role} setCollaborator={setCollaborator} setRole={setRole} onSaveSettings={handleSaveSettings} onClose={closeModal} />}
              {activeModal === 'clientes' && <ClientsModal onLogsChanged={refreshLogs} onClose={closeModal} />}
              {activeModal === 'jornada' && <WorkdayModal workdayHoursMonThu={workdayHoursMonThu} workdayHoursFri={workdayHoursFri} weeklyHours={weeklyHours} weekendHours={weekendHours} fetchHolidays={fetchHolidays} setWorkdayHoursMonThu={setWorkdayHoursMonThu} setWorkdayHoursFri={setWorkdayHoursFri} setWeeklyHours={setWeeklyHours} setWeekendHours={setWeekendHours} setFetchHolidays={setFetchHolidays} onSaveSettings={handleSaveSettings} onClose={closeModal} />}
              {activeModal === 'projetos' && <ProjectsModal onLogsChanged={refreshLogs} onClose={closeModal} />}
              {activeModal === 'feriados' && <HolidaysModal fetchHolidays={fetchHolidays} onLogsChanged={refreshLogs} onClose={closeModal} />}
              {activeModal === 'usuarios' && currentUser.role === 'admin' && <UsersModal currentUser={currentUser} onLogsChanged={refreshLogs} onClose={closeModal} />}
              {activeModal === 'backup' && <BackupTelegramModal telegramBackupEnabled={telegramBackupEnabled} telegramBotToken={telegramBotToken} telegramChatId={telegramChatId} setTelegramBackupEnabled={setTelegramBackupEnabled} setTelegramBotToken={setTelegramBotToken} setTelegramChatId={setTelegramChatId} onSaveSettings={handleSaveSettings} onLogsChanged={refreshLogs} onClose={closeModal} />}
              {activeModal === 'logs' && <LogsModal logs={logs} onLogsChanged={refreshLogs} onClose={closeModal} />}
              {activeModal === 'importXlsx' && <ExcelImportModal onLogsChanged={refreshLogs} onClose={closeModal} />}
            </div>
          </div>
        </div>
      )}

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        .control-panel-item { transition: background-color 0.15s, border-color 0.15s; }
        .control-panel-item:hover { background-color: rgba(0, 0, 0, 0.04) !important; border: 1px dotted var(--win-shadow-light) !important; }
        .control-panel-item:active { background-color: var(--win-select-bg) !important; border: 1px dotted var(--win-highlight) !important; }
        .control-panel-item:active span { color: var(--win-select-fg) !important; }
        .chat-list-item:hover { background-color: var(--win-select-bg) !important; color: var(--win-select-fg) !important; }
      `}</style>
    </div>
  );
};
