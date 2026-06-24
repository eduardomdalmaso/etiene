export interface LogEntry {
  id: string;
  timestamp: string;
  type: 'activity' | 'settings' | 'holiday' | 'project' | 'backup' | 'telegram';
  description: string;
}

export const getLogs = (): LogEntry[] => {
  const saved = localStorage.getItem('system_logs');
  return saved ? JSON.parse(saved) : [];
};

export const addLog = (type: LogEntry['type'], description: string) => {
  const logs = getLogs();
  const newLog: LogEntry = {
    id: `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`,
    timestamp: new Date().toLocaleString('pt-BR'),
    type,
    description
  };
  const updated = [newLog, ...logs].slice(0, 100); // limit to last 100 entries
  localStorage.setItem('system_logs', JSON.stringify(updated));
};

export const clearLogs = () => {
  localStorage.setItem('system_logs', JSON.stringify([]));
  addLog('settings', 'Logs do sistema limpos pelo usuário.');
};
