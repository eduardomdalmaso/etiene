export interface DbActivity {
  id: number;
  date: string;
  description: string;
  startTime: string;
  endTime: string;
  observation: string;
}

export interface DbHoliday {
  id: number;
  date: string;
  name: string;
  isCustom: boolean;
}

export interface DbLog {
  id: string;
  timestamp: string;
  type: 'activity' | 'settings' | 'holiday' | 'project' | 'backup' | 'telegram';
  description: string;
}

export interface DbUser {
  id: number;
  username: string;
  role: 'admin' | 'user';
  passwordHash: string;
  passwordSalt: string;
  isDefaultPassword: boolean;
  createdAt: string;
}

export interface DbInfo {
  path: string;
  dbSizeBytes: number;
  walSizeBytes: number;
  journalMode: string;
  counts: {
    activities: number;
    holidays: number;
    categories: number;
    logs: number;
  };
}

export const DEFAULT_HOLIDAYS: DbHoliday[] = [
  { id: 1, date: '2026-01-01', name: 'Confraternização Universal', isCustom: false },
  { id: 2, date: '2026-04-21', name: 'Tiradentes', isCustom: false },
  { id: 3, date: '2026-05-01', name: 'Dia do Trabalhador', isCustom: false },
  { id: 4, date: '2026-09-07', name: 'Independência do Brasil', isCustom: false },
  { id: 5, date: '2026-10-12', name: 'Nossa Senhora Aparecida', isCustom: false },
];

export const DEFAULT_CATEGORIES = ['Páscoa', 'Projeto CD2', 'Projeto CD3', 'Roosevelt'];

export const SETTING_KEYS = [
  'collaborator',
  'role',
  'client',
  'workdayHours',
  'workdayHoursMonThu',
  'workdayHoursFri',
  'weeklyHours',
  'weekendHours',
  'fetchHolidays',
  'telegramBackupEnabled',
  'telegramBotToken',
  'telegramChatId',
] as const;
