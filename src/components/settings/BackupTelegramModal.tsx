import React, { useRef, useState } from 'react';
import { Database, Download, Save, Send, Trash2, Upload } from 'lucide-react';
import { useMessageBox } from '../../contexts/MessageBoxContext';
import { addLog } from '../../utils/logger';
import { getActivities, getSetting, isTauriRuntime, setActivities } from '../../utils/database';
import { createSafetyBackup, fetchTelegramUpdates, restoreActivitiesFromCSV, sendTelegramBackup, TelegramChatInfo } from '../../utils/telegramBackup';
import { BackupSnapshotsTab } from './BackupSnapshotsTab';

const MAX_IMPORT_BYTES = 20 * 1024 * 1024;

interface BackupTelegramModalProps {
  telegramBackupEnabled: boolean;
  telegramBotToken: string;
  telegramChatId: string;
  setTelegramBackupEnabled: (val: boolean) => void;
  setTelegramBotToken: (val: string) => void;
  setTelegramChatId: (val: string) => void;
  onSaveSettings: (e: React.FormEvent) => void;
  onLogsChanged: () => void;
  onClose: () => void;
}

export const BackupTelegramModal: React.FC<BackupTelegramModalProps> = ({
  telegramBackupEnabled,
  telegramBotToken,
  telegramChatId,
  setTelegramBackupEnabled,
  setTelegramBotToken,
  setTelegramChatId,
  onSaveSettings,
  onLogsChanged,
  onClose,
}) => {
  const { showMessage, showConfirm } = useMessageBox();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<'local' | 'telegram' | 'snapshots'>('local');
  const [busy, setBusy] = useState(false);
  const [isTestingTelegram, setIsTestingTelegram] = useState(false);
  const [detectedChats, setDetectedChats] = useState<TelegramChatInfo[]>([]);
  const [isSearchingChatId, setIsSearchingChatId] = useState(false);
  const [searchMessage, setSearchMessage] = useState<{ text: string; type: 'info' | 'error' | 'success' } | null>(null);

  const lastChecksum = getSetting('telegramLastBackupChecksum', '');
  const lastBackupAt = getSetting('telegramLastBackupAt', '');

  const handleExportDb = async () => {
    if (!isTauriRuntime()) return showMessage('Exportação .db disponível apenas no app desktop.', 'warning', 'Backup .db');
    setBusy(true);
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const savedPath = await invoke<string>('db_export_sqlite_file');
      addLog('backup', `Banco SQLite exportado com sucesso em: ${savedPath}`);
      onLogsChanged();
      showMessage(`Banco completo (.db) exportado!\nSalvo em: ${savedPath}`, 'info', 'Exportar .db');
    } catch (err) {
      if (err !== 'CANCELLED') showMessage(`Erro ao exportar .db: ${err}`, 'error', 'Exportar .db');
    } finally {
      setBusy(false);
    }
  };

  const handleImportDb = async () => {
    if (!isTauriRuntime()) return showMessage('Importação .db disponível apenas no app desktop.', 'warning', 'Backup .db');
    const confirmed = await showConfirm(
      'Importar um arquivo .db substituirá o banco atual.\nO arquivo será validado (integrity_check) e uma cópia de segurança será criada antes. Continuar?',
      'Importar Banco SQLite',
      'warning'
    );
    if (!confirmed) return;
    setBusy(true);
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke<string>('db_import_sqlite_file');
      window.location.reload();
    } catch (err) {
      if (err !== 'CANCELLED') showMessage(`Erro ao importar .db: ${err}`, 'error', 'Importar .db');
      setBusy(false);
    }
  };

  const handleExportCsv = async () => {
    const activities = getActivities();
    let csvContent = '\uFEFFid;date;description;startTime;endTime;observation\n';
    activities.forEach((act: any) => {
      csvContent += `${act.id};${act.date};"${(act.description || '').replace(/"/g, '""')}";${act.startTime};${act.endTime};"${(act.observation || '').replace(/"/g, '""')}"\n`;
    });
    const fileName = `backup_atividades_${new Date().toISOString().split('T')[0]}.csv`;
    if (isTauriRuntime()) {
      try {
        const { invoke } = await import('@tauri-apps/api/core');
        const savedPath = await invoke<string>('save_file_dialog', { defaultName: fileName, content: csvContent });
        addLog('backup', `Exportação CSV concluída: ${savedPath}`);
        onLogsChanged();
        showMessage(`Backup CSV salvo em:\n${savedPath}`, 'info', 'Exportar CSV');
      } catch (err) {
        if (err !== 'CANCELLED') showMessage(`Erro ao salvar CSV: ${err}`, 'error', 'Exportar CSV');
      }
    }
  };

  const handleImportCsv = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      showMessage('Arquivo muito grande. Limite máximo: 20 MB.', 'warning', 'Importar CSV');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        await createSafetyBackup('pre_csv_restore');
        restoreActivitiesFromCSV(ev.target?.result as string);
        onLogsChanged();
        showMessage('Atividades importadas com sucesso do CSV!', 'info', 'Importar CSV');
      } catch (err: any) {
        showMessage(`Erro ao importar CSV: ${err.message}`, 'error', 'Importar CSV');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleClearAll = async () => {
    const confirmed = await showConfirm('Apagar todas as atividades?\nUma cópia local de segurança será salva antes.', 'Limpar Banco de Dados', 'warning');
    if (!confirmed) return;
    await createSafetyBackup('pre_clear_all');
    setActivities([]);
    addLog('backup', 'Todas as atividades locais foram excluídas pelo usuário.');
    onLogsChanged();
    showMessage('Atividades zeradas com sucesso!', 'info', 'Limpar Banco');
  };

  const handleTestTelegram = async () => {
    if (!telegramBotToken.trim() || !telegramChatId.trim()) {
      return showMessage('Preencha o Token do Bot e o Chat ID para testar.', 'warning', 'Telegram');
    }
    setIsTestingTelegram(true);
    const result = await sendTelegramBackup(telegramBotToken.trim(), telegramChatId.trim());
    setIsTestingTelegram(false);
    onLogsChanged();
    showMessage(result.success ? 'Backup de teste enviado!' : `Falha ao enviar:\n${result.error}`, result.success ? 'info' : 'error', 'Telegram');
  };

  const handleSearchChatId = async () => {
    if (!telegramBotToken.trim()) return showMessage('Preencha o Token do Bot antes de buscar.', 'warning', 'Buscar Chat ID');
    setIsSearchingChatId(true);
    setSearchMessage(null);
    setDetectedChats([]);
    try {
      const result = await fetchTelegramUpdates(telegramBotToken.trim());
      if (result.success && result.chats) {
        setDetectedChats(result.chats);
        setSearchMessage({ text: result.chats.length ? `${result.chats.length} chat(s) encontrado(s). Clique para preencher.` : 'Nenhuma conversa recente. Envie uma mensagem ao bot primeiro.', type: result.chats.length ? 'success' : 'info' });
      } else {
        setSearchMessage({ text: result.error || 'Erro ao buscar conversas.', type: 'error' });
      }
    } finally {
      setIsSearchingChatId(false);
    }
  };

  const tabStyle = (active: boolean): React.CSSProperties => ({
    height: '24px',
    padding: '0 12px',
    fontSize: '11px',
    fontWeight: active ? 'bold' : 'normal',
    background: active ? 'var(--win-select-bg)' : undefined,
    color: active ? 'var(--win-select-fg)' : undefined,
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', flex: 1, minHeight: 0 }}>
      <div style={{ display: 'flex', gap: '4px', borderBottom: '1px solid var(--win-shadow-light)', paddingBottom: '8px' }}>
        <button type="button" className="btn" style={tabStyle(tab === 'local')} onClick={() => setTab('local')}>Local</button>
        <button type="button" className="btn" style={tabStyle(tab === 'telegram')} onClick={() => setTab('telegram')}>Telegram</button>
        <button type="button" className="btn" style={tabStyle(tab === 'snapshots')} onClick={() => setTab('snapshots')}>Snapshots</button>
      </div>

      {tab === 'local' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="win-inset" style={{ background: '#fff', padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <span className="form-label" style={{ fontWeight: 'bold', color: 'var(--color-primary)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              <Database size={12} /> BANCO COMPLETO (.DB — RECOMENDADO)
            </span>
            <span style={{ fontSize: '10px', color: '#444' }}>Salva e restaura atividades, feriados, clientes, notas fiscais, usuários e configurações com verificação de integridade.</span>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button type="button" onClick={handleExportDb} disabled={busy} className="btn" style={{ flex: 1, fontWeight: 'bold', display: 'inline-flex', justifyContent: 'center', gap: '4px' }}><Download size={13} /> Exportar .db</button>
              <button type="button" onClick={handleImportDb} disabled={busy} className="btn" style={{ flex: 1, display: 'inline-flex', justifyContent: 'center', gap: '4px' }}><Upload size={13} /> Importar .db</button>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <span className="form-label" style={{ fontWeight: 'bold' }}>PLANILHA CSV (SOMENTE ATIVIDADES)</span>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button type="button" onClick={handleExportCsv} className="btn" style={{ flex: 1, display: 'inline-flex', justifyContent: 'center', gap: '4px' }}><Download size={12} /> Exportar CSV</button>
              <button type="button" onClick={() => fileInputRef.current?.click()} className="btn" style={{ flex: 1, display: 'inline-flex', justifyContent: 'center', gap: '4px' }}><Upload size={12} /> Importar CSV</button>
              <input type="file" ref={fileInputRef} onChange={handleImportCsv} accept=".csv" style={{ display: 'none' }} />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', borderTop: '1px solid var(--border-glass)', paddingTop: '10px' }}>
            <span className="form-label" style={{ fontWeight: 'bold', color: 'var(--color-error)' }}>LIMPAR DADOS</span>
            <button type="button" onClick={handleClearAll} className="btn" style={{ backgroundColor: 'var(--color-error)', color: 'white', fontWeight: 'bold', display: 'inline-flex', justifyContent: 'center', gap: '4px', borderColor: 'var(--color-error)' }}>
              <Trash2 size={13} /> Limpar Banco de Dados (Zerar Atividades)
            </button>
          </div>
        </div>
      )}

      {tab === 'telegram' && (
        <form onSubmit={(e) => { onSaveSettings(e); onClose(); }} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', cursor: 'pointer' }}>
            <input type="checkbox" checked={telegramBackupEnabled} onChange={e => setTelegramBackupEnabled(e.target.checked)} />
            Enviar backup automático ao abrir o programa
          </label>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">TOKEN DO BOT DO TELEGRAM</label>
            <input type="password" className="form-input" placeholder="Ex: 123456:ABC-DEF..." value={telegramBotToken} onChange={e => setTelegramBotToken(e.target.value)} />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">CHAT ID DO TELEGRAM</label>
            <div style={{ display: 'flex', gap: '6px' }}>
              <input type="text" className="form-input" placeholder="Ex: -100123456789" value={telegramChatId} onChange={e => setTelegramChatId(e.target.value)} style={{ flex: 1 }} />
              <button type="button" onClick={handleSearchChatId} disabled={isSearchingChatId} className="btn" style={{ height: '24px', padding: '0 8px', whiteSpace: 'nowrap' }}>{isSearchingChatId ? 'Buscando...' : 'Buscar Chat ID'}</button>
            </div>
          </div>
          {searchMessage && (
            <div style={{ padding: '6px 8px', border: '1px solid', borderColor: searchMessage.type === 'error' ? 'var(--color-error)' : searchMessage.type === 'success' ? '#008000' : 'var(--color-secondary)', background: '#ffffe0', fontSize: '10px' }}>{searchMessage.text}</div>
          )}
          {detectedChats.length > 0 && (
            <div style={{ maxHeight: '110px', overflowY: 'auto', border: '1px solid var(--win-shadow-light)', background: '#fff' }}>
              {detectedChats.map(chat => (
                <button key={chat.id} type="button" onClick={() => { setTelegramChatId(chat.id.toString()); setDetectedChats([]); setSearchMessage(null); }} className="chat-list-item" style={{ display: 'flex', justifyContent: 'space-between', width: '100%', border: 'none', borderBottom: '1px solid var(--win-face)', background: '#fff', padding: '5px 8px', cursor: 'pointer', fontSize: '10.5px' }}>
                  <strong>{chat.name}</strong>
                  <span>[{chat.type.toUpperCase()}] {chat.id}</span>
                </button>
              ))}
            </div>
          )}
          {lastBackupAt && (
            <div style={{ fontSize: '9.5px', color: '#444' }}>Último backup: <strong>{new Date(lastBackupAt).toLocaleString('pt-BR')}</strong>{lastChecksum ? ` · SHA-256: ${lastChecksum.slice(0, 12)}...` : ''}</div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', marginTop: '4px' }}>
            <button type="button" onClick={handleTestTelegram} disabled={isTestingTelegram} className="btn" style={{ display: 'inline-flex', gap: '4px' }}><Send size={12} /> {isTestingTelegram ? 'Enviando...' : 'Testar Envio'}</button>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button type="submit" className="btn" style={{ fontWeight: 'bold', display: 'inline-flex', gap: '4px' }}><Save size={12} /> Salvar</button>
              <button type="button" className="btn" onClick={onClose}>Cancelar</button>
            </div>
          </div>
        </form>
      )}

      {tab === 'snapshots' && <BackupSnapshotsTab onLogsChanged={onLogsChanged} />}
    </div>
  );
};
