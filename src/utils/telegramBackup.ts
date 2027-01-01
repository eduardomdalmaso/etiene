import { addLog } from './logger';
import { getActivities, getCategories, getHolidays, getSetting, isTauriRuntime, setActivities, setCategories, setHolidays, setSettings } from './database';

export interface BackupData {
  app: string;
  version: string;
  timestamp: string;
  integrity?: {
    checksumSha256: string;
    activitiesCount: number;
    holidaysCount: number;
    categoriesCount: number;
  };
  data: {
    activities: any[];
    holidays: any[];
    categories: string[];
    settings: {
      collaborator: string;
      role: string;
      client: string;
      workdayHours: number;
      workdayHoursMonThu: number;
      workdayHoursFri: number;
      weeklyHours: number;
      weekendHours: number;
      fetchHolidays: boolean;
    };
  };
}

const TELEGRAM_TIMEOUT_MS = 10_000;

const computeSha256 = async (text: string): Promise<string> => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
};

const fetchWithTimeout = async (url: string, options: RequestInit = {}, timeoutMs = TELEGRAM_TIMEOUT_MS): Promise<Response> => {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
};

export const createSafetyBackup = async (reason: string): Promise<string | null> => {
  if (!isTauriRuntime()) return null;
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    const path = await invoke<string>('db_create_safety_backup', { reason });
    addLog('backup', `Snapshot local de segurança criado (${reason}).`);
    return path;
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error('Erro ao criar snapshot local de segurança:', err);
    addLog('backup', `Falha ao criar snapshot local de segurança (${reason}): ${errMsg}`);
    return null;
  }
};

export const generateBackupPayload = (): BackupData => ({
  app: 'TempoTrack',
  version: '1.0',
  timestamp: new Date().toISOString(),
  data: {
    activities: getActivities(),
    holidays: getHolidays(),
    categories: getCategories(),
    settings: {
      collaborator: getSetting('collaborator', 'TRACKTEMPO'),
      role: getSetting('role', 'TÉCNICO DE MANUTENÇÃO'),
      client: getSetting('client', 'NESTLE VILA VELHA 1'),
      workdayHours: Number(getSetting('workdayHours', '8')),
      workdayHoursMonThu: Number(getSetting('workdayHoursMonThu', '9')),
      workdayHoursFri: Number(getSetting('workdayHoursFri', '8')),
      weeklyHours: Number(getSetting('weeklyHours', '44')),
      weekendHours: Number(getSetting('weekendHours', '0')),
      fetchHolidays: getSetting('fetchHolidays', 'true') !== 'false',
    },
  },
});

export const restoreBackupPayload = async (payload: BackupData) => {
  if (!payload || payload.app !== 'TempoTrack' || !payload.data) {
    throw new Error('Formato de backup inválido.');
  }

  if (payload.integrity) {
    const expectedHash = payload.integrity.checksumSha256;
    const actualHash = await computeSha256(JSON.stringify(payload.data));
    if (expectedHash && actualHash !== expectedHash) {
      throw new Error('Checksum inválido: o arquivo de backup está corrompido ou foi alterado.');
    }
    if (payload.data.activities.length !== payload.integrity.activitiesCount) {
      throw new Error('Contagem de atividades não confere com os metadados de integridade.');
    }
  }

  await createSafetyBackup('pre_restore_json');
  const { activities, holidays, categories, settings } = payload.data;
  if (Array.isArray(activities)) setActivities(activities);
  if (Array.isArray(holidays)) setHolidays(holidays);
  if (Array.isArray(categories)) setCategories(categories);
  if (settings) {
    const entries: Record<string, string> = {};
    if (settings.collaborator) entries.collaborator = settings.collaborator;
    if (settings.role) entries.role = settings.role;
    if (settings.client) entries.client = settings.client;
    if (settings.workdayHours !== undefined) entries.workdayHours = settings.workdayHours.toString();
    if (settings.workdayHoursMonThu !== undefined) entries.workdayHoursMonThu = settings.workdayHoursMonThu.toString();
    if (settings.workdayHoursFri !== undefined) entries.workdayHoursFri = settings.workdayHoursFri.toString();
    if (settings.weeklyHours !== undefined) entries.weeklyHours = settings.weeklyHours.toString();
    if (settings.weekendHours !== undefined) entries.weekendHours = settings.weekendHours.toString();
    if (settings.fetchHolidays !== undefined) entries.fetchHolidays = settings.fetchHolidays ? 'true' : 'false';
    if (Object.keys(entries).length > 0) setSettings(entries);
  }
  addLog('backup', 'Dados locais restaurados com integridade verificada.');
};

export const sendTelegramBackup = async (botToken: string, chatId: string): Promise<{ success: boolean; error?: string }> => {
  if (!botToken || !chatId) {
    return { success: false, error: 'Token do Bot ou Chat ID não configurados.' };
  }

  try {
    const payload = generateBackupPayload();
    const checksumSha256 = await computeSha256(JSON.stringify(payload.data));
    payload.integrity = {
      checksumSha256,
      activitiesCount: payload.data.activities.length,
      holidaysCount: payload.data.holidays.length,
      categoriesCount: payload.data.categories.length,
    };

    const jsonStr = JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const filename = `backup_tempotrack_${new Date().toISOString().split('T')[0]}.json`;
    const formData = new FormData();
    formData.append('chat_id', chatId);
    formData.append('document', blob, filename);
    formData.append('caption', `📦 *TempoTrack - Backup*\n📅 ${new Date().toLocaleString('pt-BR')}\n👤 ${payload.data.settings.collaborator}\n🔐 SHA256: \`${checksumSha256.slice(0, 12)}...\``);

    const response = await fetchWithTimeout(`https://api.telegram.org/bot${botToken}/sendDocument`, { method: 'POST', body: formData });
    const resData = await response.json();
    const fileId: string | undefined = resData?.result?.document?.file_id;

    if (!response.ok || !resData.ok || !fileId) {
      const errMsg = resData.description || 'Resposta sem confirmação de entrega (file_id).';
      setSettings({ telegramBackupPending: 'true', telegramLastBackupError: errMsg });
      addLog('telegram', `Falha no envio de backup para o Telegram: ${errMsg}`);
      return { success: false, error: errMsg };
    }

    setSettings({
      telegramBackupPending: 'false',
      telegramLastBackupError: '',
      telegramLastBackupAt: new Date().toLocaleString('pt-BR'),
      telegramLastBackupFileId: fileId,
      telegramLastBackupChecksum: checksumSha256,
    });
    addLog('telegram', `Backup enviado e confirmado (SHA256: ${checksumSha256.slice(0, 10)}).`);
    return { success: true };
  } catch (err: any) {
    const isAbort = err?.name === 'AbortError';
    const errMsg = isAbort ? 'Tempo limite de 10s excedido (sem resposta do Telegram).' : (err?.message || String(err));
    setSettings({ telegramBackupPending: 'true', telegramLastBackupError: errMsg });
    addLog('telegram', `Backup pendente: ${errMsg}`);
    return { success: false, error: errMsg };
  }
};

export const parseCSVToActivities = (csvText: string): any[] => {
  const lines = csvText.replace('\uFEFF', '').split('\n').map(l => l.trim()).filter(l => l.length > 0);
  if (lines.length === 0) return [];
  const headers = lines[0].split(';');
  const activities: any[] = [];
  for (let i = 1; i < lines.length; i++) {
    const regex = /(?:^|;)(?:"([^"]*(?:""[^"]*)*)"|([^;]*))/g;
    const matches: string[] = [];
    let match;
    while ((match = regex.exec(lines[i])) !== null) {
      matches.push((match[1] !== undefined ? match[1].replace(/""/g, '"') : match[2]) || '');
    }
    const idIdx = headers.indexOf('id');
    const dateIdx = headers.indexOf('date');
    const descIdx = headers.indexOf('description');
    const startIdx = headers.indexOf('startTime');
    const endIdx = headers.indexOf('endTime');
    const obsIdx = headers.indexOf('observation');
    if (dateIdx !== -1 && startIdx !== -1 && endIdx !== -1 && matches[dateIdx] && matches[startIdx] && matches[endIdx]) {
      activities.push({
        id: idIdx !== -1 && matches[idIdx] ? Number(matches[idIdx]) : Date.now() + i,
        date: matches[dateIdx],
        description: descIdx !== -1 ? matches[descIdx] : '',
        startTime: matches[startIdx],
        endTime: matches[endIdx],
        observation: obsIdx !== -1 ? matches[obsIdx] : '',
      });
    }
  }
  return activities;
};

export const restoreActivitiesFromCSV = (csvText: string) => {
  const activities = parseCSVToActivities(csvText);
  if (activities.length === 0) throw new Error('Nenhuma atividade válida encontrada no arquivo CSV.');
  setActivities(activities);
  addLog('backup', `Importação manual de CSV realizada: ${activities.length} atividades carregadas.`);
};

export interface TelegramChatInfo { id: number; name: string; username?: string; type: string; }

export const fetchTelegramUpdates = async (botToken: string): Promise<{ success: boolean; chats?: TelegramChatInfo[]; error?: string }> => {
  if (!botToken.trim()) return { success: false, error: 'Token do Bot não informado.' };
  try {
    const response = await fetchWithTimeout(`https://api.telegram.org/bot${botToken.trim()}/getUpdates`);
    const resData = await response.json();
    if (!response.ok || !resData.ok) return { success: false, error: resData.description || 'Erro ao conectar com a API do Telegram.' };
    const chatsMap = new Map<number, TelegramChatInfo>();
    (resData.result || []).forEach((up: any) => {
      const chat = up.message?.chat || up.channel_post?.chat;
      if (chat?.id) {
        const name = chat.first_name ? `${chat.first_name} ${chat.last_name || ''}`.trim() : chat.title || `Chat ID: ${chat.id}`;
        chatsMap.set(chat.id, { id: chat.id, name, username: chat.username || '', type: chat.type || 'unknown' });
      }
    });
    return { success: true, chats: Array.from(chatsMap.values()) };
  } catch (err: any) {
    return { success: false, error: err?.name === 'AbortError' ? 'Tempo limite de 10s excedido.' : (err?.message || String(err)) };
  }
};
