import { addLog } from './logger';
import { formatBytes, SystemResourceSnapshot } from './systemStats';

export interface ResourceAnomaly {
  id: 'memory_high' | 'memory_leak' | 'sqlite_wal_large' | 'sqlite_bloat' | 'localstorage_high' | 'disk_low';
  title: string;
  detail: string;
  solution: string;
  severity: 'warning' | 'error';
}

const MB = 1024 * 1024;
const GB = 1024 * MB;
const MAX_HIGH_MEM_CAP_BYTES = 512 * MB;
const HIGH_MEM_RAM_RATIO = 0.03; // 3% of PC RAM
const LEAK_GROWTH_BYTES = 50 * MB;
const LEAK_MIN_CONSECUTIVE_RISES = 3;
const MAX_SAMPLES = 10;
const WAL_ALERT_BYTES = 4 * MB;
const MAX_BYTES_PER_RECORD = 4 * 1024; // 4 KB/record
const BLOAT_SMALL_DB_BYTES = 10 * MB;
const LOCAL_STORAGE_ALERT_BYTES = 500 * 1024; // 500 KB
const LOW_DISK_RATIO = 0.05; // 5% of total disk
const COOLDOWN_MS = 10 * 60 * 1000; // 10 minutes

let memorySamples: number[] = [];
const lastLoggedAt = new Map<string, number>();

export const resetAnomalyState = (): void => {
  memorySamples = [];
  lastLoggedAt.clear();
};

export const recordMemorySample = (bytes: number | null): void => {
  if (bytes === null || bytes < 0) return;
  memorySamples.push(bytes);
  if (memorySamples.length > MAX_SAMPLES) {
    memorySamples.shift();
  }
};

const hasContinuousLeak = (): { leaked: boolean; growthBytes: number } => {
  if (memorySamples.length < LEAK_MIN_CONSECUTIVE_RISES + 1) {
    return { leaked: false, growthBytes: 0 };
  }
  let rises = 0;
  let startIdx = memorySamples.length - 1;
  for (let i = memorySamples.length - 1; i > 0; i--) {
    if (memorySamples[i] > memorySamples[i - 1]) {
      rises++;
      startIdx = i - 1;
    } else {
      break;
    }
  }
  const growthBytes = memorySamples[memorySamples.length - 1] - memorySamples[startIdx];
  return {
    leaked: rises >= LEAK_MIN_CONSECUTIVE_RISES && growthBytes > LEAK_GROWTH_BYTES,
    growthBytes,
  };
};

export const detectResourceAnomalies = (
  snapshot: SystemResourceSnapshot,
  opts: { logNew?: boolean; now?: number } = {}
): ResourceAnomaly[] => {
  const anomalies: ResourceAnomaly[] = [];
  const usedMem = snapshot.heapUsedBytes;
  const ramTotal = snapshot.sysInfo?.ramTotalBytes ?? 0;

  if (usedMem !== null) {
    const threshold = ramTotal > 0 ? Math.min(MAX_HIGH_MEM_CAP_BYTES, ramTotal * HIGH_MEM_RAM_RATIO) : MAX_HIGH_MEM_CAP_BYTES;
    if (usedMem > threshold) {
      anomalies.push({
        id: 'memory_high',
        title: 'Uso anormal de memória',
        detail: `O app está usando ${formatBytes(usedMem)} (limite dinâmico: ${formatBytes(threshold)}).`,
        solution: 'Feche modais pesados ou reinicie o aplicativo para liberar memória.',
        severity: 'error',
      });
    }

    const leak = hasContinuousLeak();
    if (leak.leaked) {
      anomalies.push({
        id: 'memory_leak',
        title: 'Possível vazamento de memória detectado',
        detail: `A memória cresceu continuamente +${formatBytes(leak.growthBytes)} nas últimas leituras.`,
        solution: 'Reinicie o aplicativo e verifique em Logs se alguma importação ou tela travou em loop.',
        severity: 'warning',
      });
    }
  }

  const db = snapshot.dbInfo;
  if (db) {
    if (db.walSizeBytes > WAL_ALERT_BYTES) {
      anomalies.push({
        id: 'sqlite_wal_large',
        title: 'Arquivo WAL do SQLite acima do normal',
        detail: `O arquivo -wal está com ${formatBytes(db.walSizeBytes)} (acima de 4 MB).`,
        solution: 'Reinicie o aplicativo para forçar a compactação automática (wal_checkpoint).',
        severity: 'warning',
      });
    }
    const totalRecords = db.counts.activities + db.counts.holidays + db.counts.categories + db.counts.logs;
    const isDenseBloat = totalRecords >= 50 && db.dbSizeBytes / totalRecords > MAX_BYTES_PER_RECORD;
    const isSmallDbBloat = totalRecords < 50 && db.dbSizeBytes > BLOAT_SMALL_DB_BYTES;
    if (isDenseBloat || isSmallDbBloat) {
      anomalies.push({
        id: 'sqlite_bloat',
        title: 'Crescimento anormal do banco SQLite',
        detail: `Banco com ${formatBytes(db.dbSizeBytes)} para ${totalRecords} registros.`,
        solution: 'Verifique Logs do Sistema e considere exportar backup CSV e restaurar em banco limpo.',
        severity: 'warning',
      });
    }
  }

  if (snapshot.storageUsedBytes > LOCAL_STORAGE_ALERT_BYTES) {
    anomalies.push({
      id: 'localstorage_high',
      title: 'DiscoLocal (localStorage) acima do esperado',
      detail: `Usando ${formatBytes(snapshot.storageUsedBytes)} (esperado < 500 KB apenas para preferências ui:*).`,
      solution: 'Verifique se há dados antigos acumulados no armazenamento local do WebView.',
      severity: 'warning',
    });
  }

  const diskTotal = snapshot.sysInfo?.diskTotalBytes ?? 0;
  const diskFree = snapshot.sysInfo?.diskFreeBytes ?? 0;
  const diskThreshold = diskTotal > 0 ? Math.max(GB, diskTotal * LOW_DISK_RATIO) : GB;
  if (diskFree > 0 && diskFree < diskThreshold) {
    anomalies.push({
      id: 'disk_low',
      title: 'Pouco espaço livre em disco',
      detail: `Restam ${formatBytes(diskFree)} livres (limite dinâmico: ${formatBytes(diskThreshold)}).`,
      solution: 'Libere espaço no disco para evitar falhas ao salvar dados ou backups.',
      severity: 'error',
    });
  }

  if (opts.logNew) {
    const now = opts.now ?? Date.now();
    for (const item of anomalies) {
      const last = lastLoggedAt.get(item.id) ?? 0;
      if (now - last >= COOLDOWN_MS) {
        lastLoggedAt.set(item.id, now);
        addLog('settings', `Alerta dinâmico [${item.id}]: ${item.title} — ${item.detail}`);
      }
    }
  }

  return anomalies;
};
