import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Cpu, Database, HardDrive } from 'lucide-react';
import { clearLogs, LogEntry } from '../../utils/logger';
import { getDbInfo } from '../../utils/database';
import { formatBytes, getSystemInfo, readSystemResources, SystemResourceSnapshot } from '../../utils/systemStats';
import { readUiState, UI_KEYS, writeUiState } from '../../utils/uiState';
import { detectResourceAnomalies } from '../../utils/anomalyDetector';

type LogFilter = 'all' | 'system' | 'backup' | 'records';

interface LogsModalProps {
  logs: LogEntry[];
  onLogsChanged: () => void;
  onClose: () => void;
}

const getLogTypeColor = (type: LogEntry['type']): string => {
  if (type === 'telegram') return '#00bcff';
  if (type === 'backup') return '#ffb300';
  if (type === 'holiday') return '#ff00c8';
  if (type === 'settings') return '#e1a6ff';
  if (type === 'activity') return '#32cd32';
  return '#00ff00';
};

const matchesFilter = (type: LogEntry['type'], filter: LogFilter): boolean => {
  if (filter === 'all') return true;
  if (filter === 'system') return type === 'settings' || type === 'telegram';
  if (filter === 'backup') return type === 'backup';
  return type === 'activity' || type === 'holiday' || type === 'project';
};

const formatUptime = (seconds: number): string => {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

export const LogsModal: React.FC<LogsModalProps> = ({ logs, onLogsChanged, onClose }) => {
  const [filter, setFilter] = useState<LogFilter>(() => readUiState<LogFilter>(UI_KEYS.logsFilter, 'all'));
  const [resources, setResources] = useState<SystemResourceSnapshot>(() => readSystemResources());
  const logsContainerRef = useRef<HTMLDivElement>(null);

  const refreshResources = async () => {
    const [dbInfo, sysInfo] = await Promise.all([getDbInfo(), getSystemInfo()]);
    setResources(readSystemResources(dbInfo, sysInfo));
  };

  useEffect(() => {
    refreshResources();
    const id = window.setInterval(() => {
      refreshResources();
    }, 1500);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (logsContainerRef.current) {
      logsContainerRef.current.scrollTop = 0;
    }
  }, [logs, filter]);

  const handleFilterChange = (next: LogFilter) => {
    setFilter(next);
    writeUiState(UI_KEYS.logsFilter, next);
  };

  const counts = useMemo(() => ({
    all: logs.length,
    system: logs.filter(l => matchesFilter(l.type, 'system')).length,
    backup: logs.filter(l => matchesFilter(l.type, 'backup')).length,
    records: logs.filter(l => matchesFilter(l.type, 'records')).length,
  }), [logs]);

  const filteredLogs = useMemo(() => logs.filter(l => matchesFilter(l.type, filter)), [logs, filter]);

  const handleClearLogs = () => {
    clearLogs();
    onLogsChanged();
    refreshResources();
  };

  const filterButtons: { id: LogFilter; label: string }[] = [
    { id: 'all', label: `Todos (${counts.all})` },
    { id: 'system', label: `Sistema (${counts.system})` },
    { id: 'backup', label: `Backups (${counts.backup})` },
    { id: 'records', label: `Registros (${counts.records})` },
  ];

  const db = resources.dbInfo;
  const sys = resources.sysInfo;
  const projectDbBytes = db ? db.dbSizeBytes + db.walSizeBytes : 0;
  const diskTotalBytes = sys ? sys.diskTotalBytes : 0;
  const diskFreeBytes = sys ? sys.diskFreeBytes : 0;
  const diskPct = diskFreeBytes > 0 ? Math.min(100, (projectDbBytes / diskFreeBytes) * 100) : 0;
  const formatPct = (val: number) => (val > 0 && val < 0.0001 ? '< 0.0001%' : `${val.toFixed(4)}%`);
  const storageBarTooltip = [
    db
      ? `SQLite (WAL): ${formatBytes(projectDbBytes)}${diskFreeBytes > 0 ? ` (${formatPct((projectDbBytes / diskFreeBytes) * 100)} do disponível)` : ''}`
      : 'SQLite (WAL): N/D',
    `DiscoLocal (localStorage): ${formatBytes(resources.storageUsedBytes)} (${formatPct(resources.storagePct)} de 5 MB${diskFreeBytes > 0 ? ` | ${formatPct((resources.storageUsedBytes / diskFreeBytes) * 100)} do disponível` : ''})`,
    diskTotalBytes > 0 ? `Disco total: ${formatBytes(diskTotalBytes)}` : '',
  ].filter(Boolean).join('\n');

  const ramTotalBytes = sys && sys.ramTotalBytes > 0 ? sys.ramTotalBytes : resources.heapLimitBytes ?? 0;
  const appMemBytes = resources.heapUsedBytes ?? 0;
  const memPct = ramTotalBytes > 0 ? Math.min(100, (appMemBytes / ramTotalBytes) * 100) : 0;

  const anomalies = detectResourceAnomalies(resources);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', flex: 1, minHeight: 0 }}>
      {anomalies.length > 0 && (
        <div className="win-inset" style={{ background: '#ffeaea', border: '1px solid #a00000', padding: '6px 10px', fontSize: '10px', color: '#800000', fontWeight: 'bold' }}>
          {anomalies.map(a => `⚠ ${a.title}: ${a.detail}`).join(' • ')}
        </div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' }}>
        <div className="win-inset" style={{ background: '#fff', padding: '6px 8px', display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '9.5px', color: '#000' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontWeight: 'bold', color: '#000080', fontSize: '10px' }}>
            <HardDrive size={11} /> Armazenamento
          </div>
          <div style={{ whiteSpace: 'nowrap' }} title={db ? db.path : undefined}>
            Disco: <strong>{db ? formatBytes(projectDbBytes) : 'N/D'}</strong>{diskFreeBytes > 0 ? ` / ${formatBytes(diskFreeBytes)}` : ''}
          </div>
          <div style={{ whiteSpace: 'nowrap' }}>
            DiscoLocal: <strong>{formatBytes(resources.storageUsedBytes)}</strong> / 5 MB
          </div>
          <div className="win-progress-bar" style={{ height: '8px', cursor: 'help' }} title={storageBarTooltip}>
            <div className="win-progress-bar-fill" style={{ width: `${Math.max(diskPct, resources.storagePct)}%`, background: '#000080' }} />
          </div>
        </div>

        <div className="win-inset" style={{ background: '#fff', padding: '6px 8px', display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '9.5px', color: '#000' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontWeight: 'bold', color: '#008000', fontSize: '10px' }}>
            <Activity size={11} /> Memória Utilizada
          </div>
          <div style={{ whiteSpace: 'nowrap', fontWeight: 'bold' }}>
            {resources.heapUsedBytes !== null ? formatBytes(appMemBytes) : 'N/D'}
            {ramTotalBytes > 0 ? ` / ${formatBytes(ramTotalBytes)}` : ''}
          </div>
          <div className="win-progress-bar" style={{ height: '8px' }}>
            <div className="win-progress-bar-fill" style={{ width: `${memPct}%`, background: '#008000' }} />
          </div>
          <span style={{ color: '#555', fontSize: '9px' }}>
            {sys && sys.ramTotalBytes > 0 ? 'Uso do app / RAM do PC' : 'WebView padrão'}
          </span>
        </div>

        <div className="win-inset" style={{ background: '#fff', padding: '6px 8px', display: 'flex', flexDirection: 'column', gap: '2px', fontSize: '10px', color: '#000' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontWeight: 'bold', color: '#800080', marginBottom: '2px' }}>
            <Database size={11} /> Registros
          </div>
          <div>Atividades: <strong>{resources.activitiesCount}</strong></div>
          <div>Feriados: <strong>{resources.holidaysCount}</strong></div>
          <div>Projetos: <strong>{resources.categoriesCount}</strong></div>
        </div>

        <div className="win-inset" style={{ background: '#fff', padding: '6px 8px', display: 'flex', flexDirection: 'column', gap: '2px', fontSize: '10px', color: '#000' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontWeight: 'bold', color: '#800000', marginBottom: '2px' }}>
            <Cpu size={11} /> Sessão
          </div>
          <div>CPU: <strong>{resources.cpuCores ?? '?'} núcleos</strong></div>
          <div>Rede: <strong style={{ color: resources.isOnline ? '#008000' : '#a00000' }}>{resources.isOnline ? 'Online' : 'Offline'}</strong></div>
          <div>Uptime: <strong>{formatUptime(resources.uptimeSeconds)}</strong></div>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
          {filterButtons.map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => handleFilterChange(btn.id)}
              className="btn"
              style={{
                height: '22px',
                padding: '0 8px',
                fontSize: '10px',
                fontWeight: filter === btn.id ? 'bold' : 'normal',
                background: filter === btn.id ? 'var(--win-select-bg)' : undefined,
                color: filter === btn.id ? 'var(--win-select-fg)' : undefined,
              }}
            >
              {btn.label}
            </button>
          ))}
        </div>
        <button onClick={handleClearLogs} className="btn btn-secondary" style={{ height: '22px', padding: '0 8px', fontSize: '10px' }}>
          Limpar Logs
        </button>
      </div>

      <div
        ref={logsContainerRef}
        style={{
          backgroundColor: '#000000',
          color: '#00ff00',
          fontFamily: 'Courier New, monospace',
          fontSize: '10px',
          padding: '10px',
          height: '220px',
          minHeight: '220px',
          flex: 1,
          overflowY: 'auto',
          border: '2px solid',
          borderColor: 'var(--win-shadow-light) var(--win-highlight) var(--win-highlight) var(--win-shadow-light)',
        }}
      >
        {filteredLogs.length === 0 ? (
          <div style={{ color: '#888' }}>Nenhum log encontrado para este filtro.</div>
        ) : (
          filteredLogs.map((log) => (
            <div key={log.id} style={{ marginBottom: '4px', lineHeight: '12px', whiteSpace: 'pre-wrap' }}>
              <span style={{ color: '#888' }}>[{log.timestamp}]</span>{' '}
              <span style={{ color: getLogTypeColor(log.type), fontWeight: 'bold' }}>[{log.type.toUpperCase()}]</span>{' '}
              <span>{log.description}</span>
            </div>
          ))
        )}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '10px', color: '#555' }}>
        <span>Atualização em tempo real (1,5s) • Mais recentes no topo</span>
        <button className="btn" onClick={onClose}>Fechar</button>
      </div>
    </div>
  );
};
