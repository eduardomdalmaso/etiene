import { UI_KEYS, readUiState, writeUiState } from './uiState';
import {
  DbActivity,
  DbHoliday,
  DbInfo,
  DbLog,
  DbUser,
  DEFAULT_CATEGORIES,
  DEFAULT_HOLIDAYS,
  SETTING_KEYS,
} from './databaseTypes';

export type { DbActivity, DbHoliday, DbInfo, DbLog, DbUser };

let cache: {
  activities: DbActivity[];
  holidays: DbHoliday[];
  categories: string[];
  settings: Record<string, string>;
  logs: DbLog[];
  users: DbUser[];
} = {
  activities: [],
  holidays: [...DEFAULT_HOLIDAYS],
  categories: [...DEFAULT_CATEGORIES],
  settings: {},
  logs: [],
  users: [],
};

let initialized = false;
let usingSqlite = false;

export const isTauriRuntime = (): boolean =>
  typeof window !== 'undefined' && Boolean((window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__);

const invokeTauri = async <T>(cmd: string, args?: Record<string, unknown>): Promise<T> => {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<T>(cmd, args);
};

const safeParseArray = <T>(raw: string | null, fallback: T[]): T[] => {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
};

const readLegacyFromLocalStorage = () => {
  const settings: Record<string, string> = {};
  let hasAnyLegacy = false;

  for (const key of SETTING_KEYS) {
    const val = localStorage.getItem(key);
    if (val !== null) {
      settings[key] = val;
      hasAnyLegacy = true;
    }
  }

  const rawActivities = localStorage.getItem('activities');
  const rawHolidays = localStorage.getItem('holidays');
  const rawCategories = localStorage.getItem('categories');
  const rawLogs = localStorage.getItem('system_logs');
  if (rawActivities || rawHolidays || rawCategories || rawLogs) hasAnyLegacy = true;

  return {
    hasAnyLegacy,
    activities: safeParseArray<DbActivity>(rawActivities, []),
    holidays: safeParseArray<DbHoliday>(rawHolidays, [...DEFAULT_HOLIDAYS]),
    categories: safeParseArray<string>(rawCategories, [...DEFAULT_CATEGORIES]),
    settings,
    logs: safeParseArray<DbLog>(rawLogs, []),
  };
};

export const initDatabase = async (): Promise<void> => {
  if (initialized) return;

  if (isTauriRuntime()) {
    try {
      const snapshot = await invokeTauri<Omit<typeof cache, 'users'>>('db_load_snapshot');
      const dbUsers = await invokeTauri<DbUser[]>('db_load_users');
      const isDbEmpty =
        snapshot.activities.length === 0 &&
        snapshot.holidays.length === 0 &&
        snapshot.categories.length === 0 &&
        Object.keys(snapshot.settings).length === 0 &&
        snapshot.logs.length === 0;

      const alreadyMigrated = readUiState<boolean>(UI_KEYS.migratedToSqlite, false);
      if (isDbEmpty && !alreadyMigrated) {
        const legacy = readLegacyFromLocalStorage();
        cache = {
          activities: legacy.activities,
          holidays: legacy.holidays,
          categories: legacy.categories,
          settings: legacy.settings,
          logs: legacy.logs.slice(0, 1000),
          users: dbUsers,
        };
        await Promise.all([
          invokeTauri('db_save_activities', { items: cache.activities }),
          invokeTauri('db_save_holidays', { items: cache.holidays }),
          invokeTauri('db_save_categories', { items: cache.categories }),
          invokeTauri('db_save_settings', { entries: cache.settings }),
          invokeTauri('db_save_logs', { items: cache.logs }),
        ]);
        writeUiState(UI_KEYS.migratedToSqlite, true);
      } else {
        cache = {
          activities: snapshot.activities,
          holidays: snapshot.holidays.length > 0 ? snapshot.holidays : [...DEFAULT_HOLIDAYS],
          categories: snapshot.categories.length > 0 ? snapshot.categories : [...DEFAULT_CATEGORIES],
          settings: snapshot.settings,
          logs: snapshot.logs,
          users: dbUsers,
        };
        if (!alreadyMigrated) writeUiState(UI_KEYS.migratedToSqlite, true);
      }

      usingSqlite = true;
      initialized = true;
      return;
    } catch (err) {
      console.error('Falha ao inicializar SQLite, usando fallback localStorage:', err);
    }
  }

  const legacy = readLegacyFromLocalStorage();
  cache = {
    activities: legacy.activities,
    holidays: legacy.holidays,
    categories: legacy.categories,
    settings: legacy.settings,
    logs: legacy.logs.slice(0, 1000),
    users: safeParseArray<DbUser>(localStorage.getItem('users'), []),
  };
  usingSqlite = false;
  initialized = true;
};

export const isUsingSqlite = (): boolean => usingSqlite;

export const getDbInfo = async (): Promise<DbInfo | null> => {
  if (!usingSqlite) return null;
  try {
    return await invokeTauri<DbInfo>('db_get_info');
  } catch (err) {
    console.error('Erro ao consultar db_get_info:', err);
    return null;
  }
};

export const getActivities = (): DbActivity[] =>
  initialized ? cache.activities : safeParseArray<DbActivity>(localStorage.getItem('activities'), []);

export const setActivities = (items: DbActivity[]): void => {
  cache.activities = items;
  if (usingSqlite) {
    invokeTauri('db_save_activities', { items }).catch(err => console.error('Erro ao salvar activities:', err));
  } else {
    localStorage.setItem('activities', JSON.stringify(items));
  }
};

export const getHolidays = (): DbHoliday[] =>
  initialized ? cache.holidays : safeParseArray<DbHoliday>(localStorage.getItem('holidays'), [...DEFAULT_HOLIDAYS]);

export const setHolidays = (items: DbHoliday[]): void => {
  cache.holidays = items;
  if (usingSqlite) {
    invokeTauri('db_save_holidays', { items }).catch(err => console.error('Erro ao salvar holidays:', err));
  } else {
    localStorage.setItem('holidays', JSON.stringify(items));
  }
};

export const getCategories = (): string[] =>
  initialized ? cache.categories : safeParseArray<string>(localStorage.getItem('categories'), [...DEFAULT_CATEGORIES]);

export const setCategories = (items: string[]): void => {
  cache.categories = items;
  if (usingSqlite) {
    invokeTauri('db_save_categories', { items }).catch(err => console.error('Erro ao salvar categories:', err));
  } else {
    localStorage.setItem('categories', JSON.stringify(items));
  }
};

export const getSetting = (key: string, fallback = ''): string => {
  if (initialized) return cache.settings[key] ?? fallback;
  return localStorage.getItem(key) ?? fallback;
};

export const setSettings = (entries: Record<string, string>): void => {
  cache.settings = { ...cache.settings, ...entries };
  if (usingSqlite) {
    invokeTauri('db_save_settings', { entries }).catch(err => console.error('Erro ao salvar settings:', err));
  } else {
    for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v);
  }
};

export const getStoredLogs = (): DbLog[] =>
  initialized ? cache.logs : safeParseArray<DbLog>(localStorage.getItem('system_logs'), []);

export const setStoredLogs = (items: DbLog[]): void => {
  const trimmed = items.slice(0, 1000);
  cache.logs = trimmed;
  if (usingSqlite) {
    invokeTauri('db_save_logs', { items: trimmed }).catch(err => console.error('Erro ao salvar logs:', err));
  } else {
    localStorage.setItem('system_logs', JSON.stringify(trimmed));
  }
};

export const getUsers = (): DbUser[] =>
  initialized ? cache.users : safeParseArray<DbUser>(localStorage.getItem('users'), []);

export const setUsers = (items: DbUser[]): void => {
  cache.users = items;
  if (usingSqlite) {
    invokeTauri('db_save_users', { items }).catch(err => console.error('Erro ao salvar users:', err));
  } else {
    localStorage.setItem('users', JSON.stringify(items));
  }
};
