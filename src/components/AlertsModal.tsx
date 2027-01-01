import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCheck, CheckCircle2, Maximize2, Minimize2, Send } from 'lucide-react';
import { getDbInfo, getSetting } from '../utils/database';
import { getSystemInfo, readSystemResources, SystemResourceSnapshot } from '../utils/systemStats';
import { sendTelegramBackup } from '../utils/telegramBackup';
import { dismissAlertIds, getAllLogAlerts, InterpretedAlert } from '../utils/logAdvisor';
import { detectResourceAnomalies } from '../utils/anomalyDetector';

interface AlertsModalProps {
  onClose: () => void;
  onStatusChanged: () => void;
}

type AlertsTab = 'active' | 'history';

export const AlertsModal: React.FC<AlertsModalProps> = ({ onClose, onStatusChanged }) => {
  const [tab, setTab] = useState<AlertsTab>('active');
  const [isExpanded, setIsExpanded] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const [resources, setResources] = useState<SystemResourceSnapshot>(() => readSystemResources());
  const [allLogAlerts, setAllLogAlerts] = useState<InterpretedAlert[]>(() => getAllLogAlerts());

  const refresh = async () => {
    const [dbInfo, sysInfo] = await Promise.all([getDbInfo(), getSystemInfo()]);
    setResources(readSystemResources(dbInfo, sysInfo));
    setAllLogAlerts(getAllLogAlerts());
  };

  useEffect(() => {
    refresh();
    const id = window.setInterval(refresh, 2000);
    return () => window.clearInterval(id);
  }, []);

  const backupEnabled = getSetting('telegramBackupEnabled', 'false') === 'true';
  const backupPending = backupEnabled && getSetting('telegramBackupPending', 'false') === 'true';
  const lastBackupAt = getSetting('telegramLastBackupAt', '');
  const lastBackupError = getSetting('telegramLastBackupError', '');
  const lastBackupChecksum = getSetting('telegramLastBackupChecksum', '');

  const unreadLogAlerts = allLogAlerts.filter(a => !a.isRead);

  const systemAlerts: { title: string; detail: string; solution: string; severity: 'warning' | 'error' }[] = [];
  if (backupPending) {
    systemAlerts.push({
      title: 'Backup externo (Telegram) pendente',
      detail: lastBackupError || 'O último envio falhou ou o app estava offline.',
      solution: 'Verifique a conexão e clique em "Reenviar agora". O app também tentará sozinho quando a internet voltar.',
      severity: 'warning',
    });
  }
  for (const anomaly of detectResourceAnomalies(resources)) {
    systemAlerts.push({
      title: anomaly.title,
      detail: anomaly.detail,
      solution: anomaly.solution,
      severity: anomaly.severity,
    });
  }

  const handleRetryBackup = async () => {
    const token = getSetting('telegramBotToken', '');
    const chatId = getSetting('telegramChatId', '');
    setIsRetrying(true);
    await sendTelegramBackup(token, chatId);
    setIsRetrying(false);
    await refresh();
    onStatusChanged();
  };

  const handleMarkAllRead = () => {
    dismissAlertIds(unreadLogAlerts.map(a => a.id));
    setAllLogAlerts(getAllLogAlerts());
    onStatusChanged();
  };

  const activeCount = systemAlerts.length + unreadLogAlerts.length;

  const renderLogCard = (alert: InterpretedAlert) => (
    <div key={alert.id} className="win-inset" style={{ flexShrink: 0, background: alert.isRead ? '#f5f5f5' : alert.severity === 'error' ? '#ffeaea' : '#ffffe0', border: `1px solid ${alert.isRead ? '#999' : alert.severity === 'error' ? '#a00000' : '#b8860b'}`, padding: '8px 10px', fontSize: '11px', color: '#000', display: 'flex', flexDirection: 'column', gap: '4px', opacity: alert.isRead ? 0.85 : 1, overflowWrap: 'anywhere' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <strong style={{ color: alert.isRead ? '#444' : alert.severity === 'error' ? '#a00000' : '#805500' }}>
          [{alert.type.toUpperCase()}] {alert.title}
        </strong>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap', flexShrink: 0 }}>
          {alert.isRead && <span style={{ fontSize: '9px', background: '#d0d0d0', padding: '0 4px', color: '#333' }}>Lido</span>}
          <span style={{ fontSize: '9px', color: '#555' }}>{alert.timestamp}</span>
        </div>
      </div>
      <span style={{ fontSize: '10px', lineHeight: '14px', color: '#222', whiteSpace: 'pre-wrap' }}>{alert.detail}</span>
      <span style={{ fontSize: '10px', lineHeight: '14px', color: '#004080' }}><strong>Solução:</strong> {alert.solution}</span>
    </div>
  );

  return (
    <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.2)', zIndex: 9999, display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '16px' }}>
      <div className="win-window" style={{ width: isExpanded ? '94vw' : '540px', height: isExpanded ? '90vh' : undefined, maxWidth: '95vw', maxHeight: '92vh', display: 'flex', flexDirection: 'column', padding: '3px', boxShadow: '2px 2px 10px rgba(0,0,0,0.35)' }}>
        <div className="win-titlebar">
          <span className="win-titlebar-text" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <AlertTriangle size={12} /> Avisos e Diagnóstico do Sistema
          </span>
          <div className="win-titlebar-controls">
            <button type="button" className="win-titlebar-btn" onClick={() => setIsExpanded(prev => !prev)} title={isExpanded ? 'Restaurar' : 'Maximizar'}>
              {isExpanded ? <Minimize2 size={10} /> : <Maximize2 size={10} />}
            </button>
            <button type="button" className="win-titlebar-btn" onClick={onClose}>X</button>
          </div>
        </div>

        <div style={{ background: 'var(--win-face)', padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px', flex: 1, minHeight: 0, overflowY: 'auto' }}>
          <div className="win-inset" style={{ background: '#fff', padding: '8px 12px', fontSize: '11px', color: '#000', display: 'flex', flexDirection: 'column', gap: '3px' }}>
            <div style={{ fontWeight: 'bold', color: '#000080' }}>Último Backup Externo (Telegram)</div>
            {lastBackupAt ? (
              <div>Data: <strong>{lastBackupAt}</strong>{lastBackupChecksum ? ` • SHA-256: ${lastBackupChecksum.slice(0, 12)}...` : ''}</div>
            ) : (
              <div style={{ color: '#666' }}>{backupEnabled ? 'Nenhum backup confirmado ainda.' : 'Backup automático do Telegram desativado.'}</div>
            )}
          </div>

          <div style={{ display: 'flex', gap: '4px' }}>
            {([
              { id: 'active', label: `Ativos (${activeCount})` },
              { id: 'history', label: `Histórico (${allLogAlerts.length})` },
            ] as const).map(item => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className="btn"
                style={{
                  height: '22px',
                  padding: '0 10px',
                  fontSize: '10px',
                  fontWeight: tab === item.id ? 'bold' : 'normal',
                  background: tab === item.id ? 'var(--win-select-bg)' : undefined,
                  color: tab === item.id ? 'var(--win-select-fg)' : undefined,
                }}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div style={{ flex: 1, minHeight: '180px', maxHeight: isExpanded ? undefined : '300px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {tab === 'active' ? (
              activeCount === 0 ? (
                <div className="win-inset" style={{ background: '#f2fff2', border: '1px solid #008000', padding: '12px', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11px', color: '#006000' }}>
                  <CheckCircle2 size={16} />
                  <span>Nenhum aviso pendente. Sistema, backups e logs operando normalmente.</span>
                </div>
              ) : (
                <>
                  {systemAlerts.map((alert, idx) => (
                    <div key={`sys-${idx}`} className="win-inset" style={{ flexShrink: 0, background: alert.severity === 'error' ? '#ffeaea' : '#ffffe0', border: `1px solid ${alert.severity === 'error' ? '#a00000' : '#b8860b'}`, padding: '8px 10px', fontSize: '11px', color: '#000', display: 'flex', flexDirection: 'column', gap: '4px', overflowWrap: 'anywhere' }}>
                      <strong style={{ color: alert.severity === 'error' ? '#a00000' : '#805500' }}>⚠ {alert.title}</strong>
                      <span style={{ lineHeight: '14px', whiteSpace: 'pre-wrap' }}>{alert.detail}</span>
                      <span style={{ fontSize: '10px', lineHeight: '14px', color: '#004080' }}><strong>Solução:</strong> {alert.solution}</span>
                    </div>
                  ))}
                  {unreadLogAlerts.map(renderLogCard)}
                </>
              )
            ) : allLogAlerts.length === 0 ? (
              <div className="win-inset" style={{ background: '#fff', padding: '12px', fontSize: '11px', color: '#666' }}>
                Nenhum erro ou alerta registrado no histórico de logs.
              </div>
            ) : (
              allLogAlerts.map(renderLogCard)
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: '6px' }}>
              {backupPending && (
                <button type="button" className="btn" onClick={handleRetryBackup} disabled={isRetrying} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 'bold' }}>
                  <Send size={12} /> {isRetrying ? 'Reenviando...' : 'Reenviar agora'}
                </button>
              )}
              {tab === 'active' && unreadLogAlerts.length > 0 && (
                <button type="button" className="btn btn-secondary" onClick={handleMarkAllRead} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <CheckCheck size={12} /> Marcar todos como lidos
                </button>
              )}
            </div>
            <button type="button" className="btn" onClick={onClose}>Fechar</button>
          </div>
        </div>
      </div>
    </div>
  );
};
