import { addLog } from './logger';

export interface BackupData {
  app: string;
  version: string;
  timestamp: string;
  data: {
    activities: any[];
    holidays: any[];
    categories: string[];
    settings: {
      collaborator: string;
      role: string;
      client: string;
      workdayHours: number;
      workdayHoursMonThu?: number;
      workdayHoursFri?: number;
      weeklyHours: number;
      weekendHours: number;
      fetchHolidays: boolean;
    };
  };
}

export const generateBackupPayload = (): BackupData => {
  const activities = JSON.parse(localStorage.getItem('activities') || '[]');
  const holidays = JSON.parse(localStorage.getItem('holidays') || '[]');
  const categories = JSON.parse(localStorage.getItem('categories') || '[]');
  
  return {
    app: 'TempoTrack',
    version: '1.0',
    timestamp: new Date().toISOString(),
    data: {
      activities,
      holidays,
      categories,
      settings: {
        collaborator: localStorage.getItem('collaborator') || 'ETIENE MANTOVANELLI',
        role: localStorage.getItem('role') || 'TÉCNICO DE MANUTENÇÃO',
        client: localStorage.getItem('client') || 'NESTLE VILA VELHA 1',
        workdayHours: Number(localStorage.getItem('workdayHours') || '8'),
        workdayHoursMonThu: Number(localStorage.getItem('workdayHoursMonThu') || '9'),
        workdayHoursFri: Number(localStorage.getItem('workdayHoursFri') || '8'),
        weeklyHours: Number(localStorage.getItem('weeklyHours') || '44'),
        weekendHours: Number(localStorage.getItem('weekendHours') || '0'),
        fetchHolidays: localStorage.getItem('fetchHolidays') !== 'false'
      }
    }
  };
};

export const restoreBackupPayload = (payload: BackupData) => {
  if (!payload || payload.app !== 'TempoTrack' || !payload.data) {
    throw new Error('Formato de backup inválido.');
  }

  const { activities, holidays, categories, settings } = payload.data;

  if (Array.isArray(activities)) {
    localStorage.setItem('activities', JSON.stringify(activities));
  }
  if (Array.isArray(holidays)) {
    localStorage.setItem('holidays', JSON.stringify(holidays));
  }
  if (Array.isArray(categories)) {
    localStorage.setItem('categories', JSON.stringify(categories));
  }
  if (settings) {
    if (settings.collaborator) localStorage.setItem('collaborator', settings.collaborator);
    if (settings.role) localStorage.setItem('role', settings.role);
    if (settings.client) localStorage.setItem('client', settings.client);
    if (settings.workdayHours !== undefined) localStorage.setItem('workdayHours', settings.workdayHours.toString());
    if (settings.workdayHoursMonThu !== undefined) localStorage.setItem('workdayHoursMonThu', settings.workdayHoursMonThu.toString());
    if (settings.workdayHoursFri !== undefined) localStorage.setItem('workdayHoursFri', settings.workdayHoursFri.toString());
    if (settings.weeklyHours !== undefined) localStorage.setItem('weeklyHours', settings.weeklyHours.toString());
    if (settings.weekendHours !== undefined) localStorage.setItem('weekendHours', settings.weekendHours.toString());
    if (settings.fetchHolidays !== undefined) localStorage.setItem('fetchHolidays', settings.fetchHolidays ? 'true' : 'false');
  }

  addLog('backup', 'Dados locais restaurados com sucesso a partir do backup.');
};

export const sendTelegramBackup = async (botToken: string, chatId: string): Promise<{ success: boolean; error?: string }> => {
  if (!botToken || !chatId) {
    return { success: false, error: 'Token do Bot ou Chat ID não configurados.' };
  }

  try {
    const payload = generateBackupPayload();
    const jsonStr = JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    
    // Format filename with current date
    const dateStr = new Date().toISOString().split('T')[0];
    const filename = `backup_tempotrack_${dateStr}.json`;

    const formData = new FormData();
    formData.append('chat_id', chatId);
    formData.append('document', blob, filename);
    formData.append(
      'caption',
      `📦 *TempoTrack - Backup Automático*\n📅 Data: ${new Date().toLocaleString('pt-BR')}\n👤 Colaborador: ${payload.data.settings.collaborator}`
    );

    const response = await fetch(`https://api.telegram.org/bot${botToken}/sendDocument`, {
      method: 'POST',
      body: formData
    });

    const resData = await response.json();
    if (!response.ok || !resData.ok) {
      const errMsg = resData.description || 'Erro desconhecido da API do Telegram';
      addLog('telegram', `Falha no envio de backup para o Telegram: ${errMsg}`);
      return { success: false, error: errMsg };
    }

    addLog('telegram', 'Backup enviado com sucesso para o Telegram.');
    return { success: true };
  } catch (err: any) {
    const errMsg = err.message || String(err);
    addLog('telegram', `Erro ao realizar backup para o Telegram: ${errMsg}`);
    return { success: false, error: errMsg };
  }
};

export const parseCSVToActivities = (csvText: string): any[] => {
  const lines = csvText.replace('\uFEFF', '').split('\n').map(l => l.trim()).filter(l => l.length > 0);
  if (lines.length === 0) return [];
  
  const headers = lines[0].split(';');
  const activities: any[] = [];
  
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    // Semicolon delimited split that handles optional quotes
    const regex = /(?:^|;)(?:"([^"]*(?:""[^"]*)*)"|([^;]*))/g;
    const matches: string[] = [];
    let match;
    while ((match = regex.exec(line)) !== null) {
      const val = match[1] !== undefined ? match[1].replace(/""/g, '"') : match[2];
      matches.push(val || '');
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
        observation: obsIdx !== -1 ? matches[obsIdx] : ''
      });
    }
  }
  return activities;
};

export const restoreActivitiesFromCSV = (csvText: string) => {
  const activities = parseCSVToActivities(csvText);
  if (activities.length === 0) {
    throw new Error('Nenhuma atividade válida encontrada no arquivo CSV.');
  }
  localStorage.setItem('activities', JSON.stringify(activities));
  addLog('backup', `Importação manual de CSV realizada: ${activities.length} atividades carregadas.`);
};

export interface TelegramChatInfo {
  id: number;
  name: string;
  username?: string;
  type: string;
}

export const fetchTelegramUpdates = async (botToken: string): Promise<{ success: boolean; chats?: TelegramChatInfo[]; error?: string }> => {
  if (!botToken.trim()) {
    return { success: false, error: 'Token do Bot não informado.' };
  }

  try {
    const response = await fetch(`https://api.telegram.org/bot${botToken.trim()}/getUpdates`);
    const resData = await response.json();
    
    if (!response.ok || !resData.ok) {
      return { success: false, error: resData.description || 'Erro ao conectar com a API do Telegram.' };
    }

    const updates = resData.result || [];
    const chatsMap = new Map<number, TelegramChatInfo>();

    updates.forEach((up: any) => {
      let chat = null;
      let name = '';
      let username = '';

      if (up.message && up.message.chat) {
        chat = up.message.chat;
        name = chat.first_name ? `${chat.first_name} ${chat.last_name || ''}`.trim() : chat.title || '';
        username = chat.username || '';
      } else if (up.channel_post && up.channel_post.chat) {
        chat = up.channel_post.chat;
        name = chat.title || '';
        username = chat.username || '';
      }

      if (chat && chat.id) {
        chatsMap.set(chat.id, {
          id: chat.id,
          name: name || `Chat ID: ${chat.id}`,
          username: username,
          type: chat.type || 'unknown'
        });
      }
    });

    const uniqueChats = Array.from(chatsMap.values());
    return { success: true, chats: uniqueChats };
  } catch (err: any) {
    return { success: false, error: err.message || String(err) };
  }
};
