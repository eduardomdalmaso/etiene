import React, { useCallback, useEffect, useState } from 'react';
import { FolderOpen, History, Plus, RotateCcw } from 'lucide-react';
import { useMessageBox } from '../../contexts/MessageBoxContext';
import { isTauriRuntime } from '../../utils/database';
import { addLog } from '../../utils/logger';
import { createSafetyBackup } from '../../utils/telegramBackup';

interface BackupSnapshot {
  name: string;
  path: string;
  sizeBytes: number;
  modifiedUnix: number;
}

interface BackupSnapshotsTabProps {
  onLogsChanged: () => void;
}

const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const formatUnixDate = (sec: number): string =>
  sec > 0 ? new Date(sec * 1000).toLocaleString('pt-BR') : '—';

export const BackupSnapshotsTab: React.FC<BackupSnapshotsTabProps> = ({ onLogsChanged }) => {
  const { showMessage, showConfirm } = useMessageBox();
  const [snapshots, setSnapshots] = useState<BackupSnapshot[]>([]);
  const [busy, setBusy] = useState(false);

  const loadSnapshots = useCallback(async () => {
    if (!isTauriRuntime()) return;
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const list = await invoke<BackupSnapshot[]>('db_list_safety_backups');
      setSnapshots(list);
    } catch (err) {
      console.error('Erro ao listar snapshots:', err);
    }
  }, []);

  useEffect(() => {
    loadSnapshots();
  }, [loadSnapshots]);

  const handleCreateNow = async () => {
    setBusy(true);
    try {
      await createSafetyBackup('manual');
      addLog('backup', 'Snapshot local de segurança criado manualmente.');
      onLogsChanged();
      await loadSnapshots();
      showMessage('Snapshot local criado com sucesso!', 'info', 'Snapshots');
    } catch (err) {
      showMessage(`Erro ao criar snapshot: ${err instanceof Error ? err.message : String(err)}`, 'error', 'Snapshots');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenFolder = async () => {
    if (!isTauriRuntime()) return;
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('db_open_backups_folder');
    } catch (err) {
      showMessage(`Erro ao abrir pasta: ${err instanceof Error ? err.message : String(err)}`, 'error', 'Snapshots');
    }
  };

  const handleRestore = async (snap: BackupSnapshot) => {
    const confirmed = await showConfirm(
      `Restaurar o snapshot "${snap.name}"?\nUma cópia do banco atual será salva antes e o aplicativo será recarregado.`,
      'Restaurar Snapshot',
      'warning'
    );
    if (!confirmed) return;
    setBusy(true);
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('db_restore_safety_backup', { path: snap.path });
      window.location.reload();
    } catch (err) {
      showMessage(`Erro ao restaurar snapshot: ${err instanceof Error ? err.message : String(err)}`, 'error', 'Snapshots');
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', flex: 1, minHeight: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
        <span style={{ fontSize: '11px', fontWeight: 'bold', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          <History size={12} /> Últimas cópias locais ({snapshots.length}/5)
        </span>
        <div style={{ display: 'flex', gap: '6px' }}>
          <button type="button" className="btn" onClick={handleCreateNow} disabled={busy || !isTauriRuntime()} style={{ height: '24px', padding: '0 8px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Plus size={11} /> Criar snapshot agora
          </button>
          <button type="button" className="btn" onClick={handleOpenFolder} disabled={!isTauriRuntime()} style={{ height: '24px', padding: '0 8px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <FolderOpen size={11} /> Abrir pasta
          </button>
        </div>
      </div>

      <div className="win-inset" style={{ background: '#fff', flex: 1, minHeight: '160px', maxHeight: '260px', overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
        {!isTauriRuntime() ? (
          <div style={{ padding: '12px', fontSize: '11px', color: '#666' }}>Snapshots locais disponíveis apenas no aplicativo desktop.</div>
        ) : snapshots.length === 0 ? (
          <div style={{ padding: '12px', fontSize: '11px', color: '#666' }}>Nenhum snapshot salvo ainda. Clique em <strong>Criar snapshot agora</strong>.</div>
        ) : (
          snapshots.map(snap => (
            <div key={snap.path} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', padding: '7px 10px', borderBottom: '1px solid var(--win-face)', fontSize: '10.5px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
                <strong style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{snap.name}</strong>
                <span style={{ color: '#555', fontSize: '9.5px' }}>{formatUnixDate(snap.modifiedUnix)} · {formatBytes(snap.sizeBytes)}</span>
              </div>
              <button type="button" className="btn" onClick={() => handleRestore(snap)} disabled={busy} style={{ height: '22px', padding: '0 8px', fontSize: '10px', display: 'inline-flex', alignItems: 'center', gap: '3px', flexShrink: 0 }}>
                <RotateCcw size={10} /> Restaurar
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
