import { getLogs, LogEntry } from './logger';
import { readUiState, UI_KEYS, writeUiState } from './uiState';

export interface InterpretedAlert {
  id: string;
  timestamp: string;
  type: LogEntry['type'];
  title: string;
  detail: string;
  solution: string;
  severity: 'warning' | 'error';
  isRead?: boolean;
}

const ERROR_KEYWORDS = [
  'erro',
  'falha',
  'pendente',
  'inválid',
  'invalid',
  'corrompid',
  'checksum',
  'tempo limite',
  'timeout',
  'não encontrado',
];

const isProblemLog = (log: LogEntry): boolean => {
  const lower = log.description.toLowerCase();
  return ERROR_KEYWORDS.some(k => lower.includes(k));
};

const diagnoseLog = (log: LogEntry): { title: string; solution: string; severity: 'warning' | 'error' } => {
  const lower = log.description.toLowerCase();

  if (lower.includes('tempo limite') || lower.includes('timeout')) {
    return {
      title: 'Tempo limite de conexão excedido',
      solution: 'Verifique sua internet e clique em "Reenviar agora" quando a conexão estabilizar.',
      severity: 'warning',
    };
  }
  if (log.type === 'telegram' || lower.includes('telegram')) {
    if (lower.includes('unauthorized') || lower.includes('token')) {
      return {
        title: 'Token do bot Telegram inválido',
        solution: 'Abra Configurações → Backup / Telegram e confira o Token do Bot.',
        severity: 'error',
      };
    }
    if (lower.includes('chat not found') || lower.includes('chat id')) {
      return {
        title: 'Chat ID do Telegram não encontrado',
        solution: 'Envie uma mensagem para o bot no Telegram e use "Buscar Chat ID" em Configurações.',
        severity: 'error',
      };
    }
    return {
      title: 'Falha ao enviar backup para o Telegram',
      solution: 'Confira sua conexão, o Token e o Chat ID em Configurações → Backup / Telegram.',
      severity: 'warning',
    };
  }
  if (lower.includes('brasilapi') || (log.type === 'holiday' && lower.includes('sincroniz'))) {
    return {
      title: 'Falha ao sincronizar feriados',
      solution: 'Verifique sua conexão com a internet e tente novamente em Configurações → Feriados.',
      severity: 'warning',
    };
  }
  if (lower.includes('snapshot local')) {
    return {
      title: 'Falha ao criar snapshot local de segurança',
      solution: 'Verifique se há espaço livre em disco e permissão de escrita em %APPDATA%\\com.ubuntu.tempotrack\\backups.',
      severity: 'error',
    };
  }
  if (lower.includes('checksum') || lower.includes('corrompid')) {
    return {
      title: 'Arquivo de backup corrompido ou alterado',
      solution: 'Tente restaurar outra versão do backup ou use uma cópia local em %APPDATA%\\com.ubuntu.tempotrack\\backups.',
      severity: 'error',
    };
  }
  if (lower.includes('excel') || lower.includes('planilha') || lower.includes('xlsx')) {
    return {
      title: 'Erro ao ler ou importar planilha Excel',
      solution: 'Confirme se o arquivo tem até 20 MB e contém a aba BaseDados com a coluna DIA.',
      severity: 'error',
    };
  }
  if (lower.includes('csv')) {
    return {
      title: 'Erro ao importar arquivo CSV',
      solution: 'Verifique se o CSV foi exportado pelo TempoTrack (separador ponto e vírgula).',
      severity: 'error',
    };
  }
  return {
    title: 'Erro registrado pelo sistema',
    solution: 'Consulte Configurações → Logs do Sistema para ver os detalhes técnicos completos.',
    severity: 'warning',
  };
};

export const getDismissedAlertIds = (): Set<string> =>
  new Set(readUiState<string[]>(UI_KEYS.alertsDismissedIds, []));

export const dismissAlertIds = (ids: string[]): void => {
  const existing = getDismissedAlertIds();
  ids.forEach(id => existing.add(id));
  // Cap stored dismissed IDs to the last 1000 entries
  writeUiState(UI_KEYS.alertsDismissedIds, Array.from(existing).slice(-1000));
};

export const getAllLogAlerts = (): InterpretedAlert[] => {
  const dismissed = getDismissedAlertIds();
  return getLogs()
    .filter(isProblemLog)
    .slice(0, 100)
    .map(log => {
      const diag = diagnoseLog(log);
      return {
        id: log.id,
        timestamp: log.timestamp,
        type: log.type,
        title: diag.title,
        detail: log.description,
        solution: diag.solution,
        severity: diag.severity,
        isRead: dismissed.has(log.id),
      };
    });
};

export const getUnreadLogAlerts = (): InterpretedAlert[] =>
  getAllLogAlerts().filter(a => !a.isRead).slice(0, 50);
