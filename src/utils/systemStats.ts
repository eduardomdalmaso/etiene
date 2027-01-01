import { DbInfo, getActivities, getCategories, getHolidays, getStoredLogs, isTauriRuntime } from './database';

export interface SystemInfo {
  diskTotalBytes: number;
  diskFreeBytes: number;
  ramTotalBytes: number;
  ramAvailableBytes: number;
}

export interface SystemResourceSnapshot {
  storageUsedBytes: number;
  storageQuotaBytes: number;
  storagePct: number;
  activitiesCount: number;
  holidaysCount: number;
  categoriesCount: number;
  logsCount: number;
  heapUsedBytes: number | null;
  heapLimitBytes: number | null;
  cpuCores: number | null;
  isOnline: boolean;
  uptimeSeconds: number;
  dbInfo: DbInfo | null;
  sysInfo: SystemInfo | null;
}

const STORAGE_QUOTA_BYTES = 5 * 1024 * 1024; // 5 MB localStorage quota

export const getSystemInfo = async (): Promise<SystemInfo | null> => {
  if (!isTauriRuntime()) return null;
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    return await invoke<SystemInfo>('sys_get_disk_info');
  } catch (err) {
    console.error('Erro ao consultar sys_get_disk_info:', err);
    return null;
  }
};

export const getStorageUsedBytes = (): number => {
  let total = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key) {
        const value = localStorage.getItem(key) || '';
        total += (key.length + value.length) * 2;
      }
    }
  } catch {
    return 0;
  }
  return total;
};

export const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes < 1024 * 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  return `${(bytes / (1024 * 1024 * 1024 * 1024)).toFixed(2)} TB`;
};

export const readSystemResources = (
  dbInfo: DbInfo | null = null,
  sysInfo: SystemInfo | null = null
): SystemResourceSnapshot => {
  const storageUsedBytes = getStorageUsedBytes();
  const storagePct = Math.min(100, (storageUsedBytes / STORAGE_QUOTA_BYTES) * 100);

  const perfMem = (performance as unknown as {
    memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number };
  }).memory;

  return {
    storageUsedBytes,
    storageQuotaBytes: STORAGE_QUOTA_BYTES,
    storagePct,
    activitiesCount: dbInfo ? dbInfo.counts.activities : getActivities().length,
    holidaysCount: dbInfo ? dbInfo.counts.holidays : getHolidays().length,
    categoriesCount: dbInfo ? dbInfo.counts.categories : getCategories().length,
    logsCount: dbInfo ? dbInfo.counts.logs : getStoredLogs().length,
    heapUsedBytes: perfMem ? perfMem.usedJSHeapSize : null,
    heapLimitBytes: perfMem ? perfMem.jsHeapSizeLimit : null,
    cpuCores: typeof navigator !== 'undefined' && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : null,
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    uptimeSeconds: Math.floor(performance.now() / 1000),
    dbInfo,
    sysInfo,
  };
};
