import { DbLog, getStoredLogs, setStoredLogs } from './database';

export type LogEntry = DbLog;
export const LOGS_CHANGED_EVENT = 'tempotrack:logs-changed';

const emitLogsChanged = () => {
  try {
    window.dispatchEvent(new Event(LOGS_CHANGED_EVENT));
  } catch {
    // ignore outside browser
  }
};

const MAX_LOGS_COUNT = 1000;
const MAX_LOGS_TOTAL_BYTES = 1024 * 1024; // 1 MB
const MAX_LOG_DESC_CHARS = 500;

export const getLogs = (): LogEntry[] => getStoredLogs();

const enforceLogLimits = (entries: LogEntry[]): LogEntry[] => {
  const out: LogEntry[] = [];
  let bytes = 0;
  for (const entry of entries.slice(0, MAX_LOGS_COUNT)) {
    const desc = entry.description.length > MAX_LOG_DESC_CHARS
      ? entry.description.slice(0, MAX_LOG_DESC_CHARS)
      : entry.description;
    const size = (entry.id.length + entry.timestamp.length + entry.type.length + desc.length) * 2;
    if (bytes + size > MAX_LOGS_TOTAL_BYTES) break;
    bytes += size;
    out.push(desc === entry.description ? entry : { ...entry, description: desc });
  }
  return out;
};

export const addLog = (type: LogEntry['type'], description: string) => {
  const logs = getLogs();
  const safeDesc = description.length > MAX_LOG_DESC_CHARS ? description.slice(0, MAX_LOG_DESC_CHARS) : description;
  const newLog: LogEntry = {
    id: `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`,
    timestamp: new Date().toLocaleString('pt-BR'),
    type,
    description: safeDesc,
  };
  setStoredLogs(enforceLogLimits([newLog, ...logs]));
  emitLogsChanged();
};

export const clearLogs = () => {
  setStoredLogs([]);
  addLog('settings', 'Logs do sistema limpos pelo usuário.');
  emitLogsChanged();
};
