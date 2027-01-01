import React, { useRef, useState } from 'react';
import { Download, Save, Send, Trash2, Upload } from 'lucide-react';
import { useMessageBox } from '../../contexts/MessageBoxContext';
import { addLog } from '../../utils/logger';
import { getActivities, setActivities } from '../../utils/database';
import { createSafetyBackup, fetchTelegramUpdates, restoreActivitiesFromCSV, sendTelegramBackup, TelegramChatInfo } from '../../utils/telegramBackup';

const MAX_IMPORT_BYTES = 20 * 1024 * 1024; // 20 MB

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
  const [isTestingTelegram, setIsTestingTelegram] = useState(false);
  const [detectedChats, setDetectedChats] = useState<TelegramChatInfo[]>([]);
  const [isSearchingChatId, setIsSearchingChatId] = useState(false);
  const [searchMessage, setSearchMessage] = useState<{ text: string; type: 'info' | 'error' | 'success' } | null>(null);

  const handleExportBackup = async () => {
    try {
      const activities = getActivities();
      let csvContent = '\uFEFFid;date;description;startTime;endTime;observation\n';
      activities.forEach((act: any) => {
        const descEscaped = (act.description || '').replace(/"/g, '""');
        const obsEscaped = (act.observation || '').replace(/"/g, '""');
        csvContent += `${act.id};${act.date};"${descEscaped}";${act.startTime};${act.endTime};"${obsEscaped}"\n`;
      });

      const fileName = `backup_atividades_${new Date().toISOString().split('T')[0]}.csv`;
      if ((window as any).__TAURI_INTERNALS__) {
        try {
          const { invoke } = await import('@tauri-apps/api/core');
          const savedPath = await invoke<string>('save_file_dialog', { defaultName: fileName, content: csvContent });
          addLog('backup', `Exportação de backup de atividades concluída. Salvo em: ${savedPath}`);
          onLogsChanged();
          showMessage(`Backup exportado com sucesso!\nSalvo em: ${savedPath}`, 'info', 'Exportar Backup');
        } catch (err) {
          if (err !== 'CANCELLED') {
            showMessage(`Erro ao salvar backup: ${err}`, 'error', 'Exportar Backup');
          }
        }
      } else {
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
        onLogsChanged();
        showMessage(`Backup exportado com sucesso!\nSalvo como: ${fileName}`, 'info', 'Exportar Backup');
      }
    } catch (err: any) {
      showMessage(`Erro ao exportar backup: ${err.message || String(err)}`, 'error', 'Exportar Backup');
    }
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      showMessage('Arquivo muito grande. O limite máximo para importação é 20 MB.', 'warning', 'Importar Backup');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        await createSafetyBackup('pre_csv_restore');
        restoreActivitiesFromCSV(event.target?.result as string);
        onLogsChanged();
        showMessage('Atividades importadas com sucesso do arquivo CSV!', 'info', 'Importar Backup');
      } catch (error: any) {
        showMessage(`Erro ao importar backup CSV: arquivo inválido.\nDetalhamento: ${error.message}`, 'error', 'Importar Backup');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleClearAllActivities = async () => {
    const confirmed = await showConfirm(
      'Tem certeza que deseja apagar todas as atividades?\nUma cópia local de segurança será salva antes de zerar.',
      'Limpar Banco de Dados',
      'warning'
    );
    if (confirmed) {
      await createSafetyBackup('pre_clear_all');
      setActivities([]);
      addLog('backup', 'Todas as atividades locais foram excluídas manualmente pelo usuário.');
      onLogsChanged();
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
    onLogsChanged();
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
          setSearchMessage({ text: 'Nenhuma conversa recente encontrada. Inicie uma conversa com o bot no Telegram primeiro.', type: 'info' });
        } else {
          setDetectedChats(result.chats);
          setSearchMessage({ text: `Encontrado(s) ${result.chats.length} chat(s). Clique no chat desejado para preencher o Chat ID.`, type: 'success' });
        }
      } else {
        setSearchMessage({ text: result.error || 'Erro desconhecido ao buscar conversas.', type: 'error' });
      }
    } catch (err: any) {
      setSearchMessage({ text: err.message || String(err), type: 'error' });
    } finally {
      setIsSearchingChatId(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        <span className="form-label" style={{ fontWeight: 'bold' }}>BACKUP MANUAL (ARQUIVO .CSV)</span>
        <div style={{ display: 'flex', gap: '0.75rem' }}>
          <button onClick={handleExportBackup} className="btn" style={{ flex: 1, display: 'inline-flex', gap: '0.25rem' }}>
            <Download size={14} style={{ marginRight: '4px' }} /> Exportar CSV
          </button>
          <button onClick={() => fileInputRef.current?.click()} className="btn" style={{ flex: 1, display: 'inline-flex', gap: '0.25rem' }}>
            <Upload size={14} style={{ marginRight: '4px' }} /> Importar CSV
          </button>
          <input type="file" ref={fileInputRef} onChange={handleImportBackup} accept=".csv" style={{ display: 'none' }} />
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', borderTop: '1px solid var(--border-glass)', paddingTop: '10px' }}>
        <span className="form-label" style={{ fontWeight: 'bold', color: 'var(--color-error)' }}>LIMPAR DADOS</span>
        <button onClick={handleClearAllActivities} className="btn" style={{ backgroundColor: 'var(--color-error)', color: 'white', fontWeight: 'bold', display: 'inline-flex', gap: '0.25rem', justifyContent: 'center', borderColor: 'var(--color-error)' }}>
          <Trash2 size={14} /> Limpar Banco de Dados (Zerar Atividades)
        </button>
      </div>

      <form onSubmit={(e) => { onSaveSettings(e); onClose(); }} style={{ display: 'flex', flexDirection: 'column', gap: '10px', borderTop: '1px solid var(--border-glass)', paddingTop: '10px' }}>
        <span className="form-label" style={{ fontWeight: 'bold' }}>BACKUP VIA TELEGRAM</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <input type="checkbox" id="telegramBackupEnabled" checked={telegramBackupEnabled} onChange={e => setTelegramBackupEnabled(e.target.checked)} style={{ cursor: 'pointer' }} />
          <label htmlFor="telegramBackupEnabled" style={{ fontSize: '11px', color: '#000', cursor: 'pointer' }}>Enviar backup automático ao abrir o programa</label>
        </div>

        <div className="form-group">
          <label className="form-label">TOKEN DO BOT DO TELEGRAM</label>
          <input type="password" className="form-input" placeholder="Ex: 123456:ABC-DEF..." value={telegramBotToken} onChange={e => setTelegramBotToken(e.target.value)} />
        </div>

        <div className="form-group">
          <label className="form-label">CHAT ID DO TELEGRAM</label>
          <div style={{ display: 'flex', gap: '8px' }}>
            <input type="text" className="form-input" placeholder="Ex: -100123456789" value={telegramChatId} onChange={e => setTelegramChatId(e.target.value)} style={{ flex: 1 }} />
            <button type="button" onClick={handleSearchChatId} disabled={isSearchingChatId} className="btn" style={{ height: '24px', padding: '0 8px', fontSize: '11px', whiteSpace: 'nowrap' }}>
              {isSearchingChatId ? 'Buscando...' : 'Buscar Chat ID'}
            </button>
          </div>
        </div>

        {searchMessage && (
          <div style={{ padding: '8px', border: '1px solid', borderColor: searchMessage.type === 'error' ? 'var(--color-error)' : searchMessage.type === 'success' ? '#008000' : 'var(--color-secondary)', backgroundColor: '#ffffe0', color: '#000', fontSize: '10px', lineHeight: '12px' }}>
            <strong>{searchMessage.type === 'error' ? 'Erro: ' : searchMessage.type === 'success' ? 'Sucesso! ' : 'Instrução: '}</strong>
            {searchMessage.text}
          </div>
        )}

        {detectedChats.length > 0 && (
          <div style={{ maxHeight: '120px', overflowY: 'auto', border: '2px solid', borderColor: 'var(--win-shadow-light) var(--win-highlight) var(--win-highlight) var(--win-shadow-light)', background: '#fff' }}>
            {detectedChats.map((chat) => (
              <button key={chat.id} type="button" onClick={() => { setTelegramChatId(chat.id.toString()); setDetectedChats([]); setSearchMessage(null); }} className="chat-list-item" style={{ display: 'flex', justifyContent: 'space-between', width: '100%', border: 'none', borderBottom: '1px solid var(--win-face)', background: '#fff', color: '#000', padding: '6px 8px', textAlign: 'left', cursor: 'pointer', fontSize: '11px', alignItems: 'center' }}>
                <span style={{ fontWeight: 'bold' }}>{chat.name} {chat.username ? `(@${chat.username})` : ''}</span>
                <span style={{ color: '#666', fontSize: '9px' }}>[{chat.type.toUpperCase()}] ID: {chat.id}</span>
              </button>
            ))}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', marginTop: '8px' }}>
          <button type="button" onClick={handleTestTelegram} disabled={isTestingTelegram} className="btn btn-secondary" style={{ display: 'inline-flex', gap: '0.25rem' }}>
            <Send size={12} style={{ marginRight: '4px' }} /> {isTestingTelegram ? 'Enviando...' : 'Testar Envio'}
          </button>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="submit" className="btn" style={{ fontWeight: 'bold' }}>
              <Save size={12} style={{ marginRight: '4px' }} /> Salvar
            </button>
            <button type="button" className="btn" onClick={onClose}>Cancelar</button>
          </div>
        </div>
      </form>
    </div>
  );
};
