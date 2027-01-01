import { getVersion } from '@tauri-apps/api/app';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { isTauriRuntime } from './database';
import { addLog } from './logger';
import { readUiState, writeUiState } from './uiState';

export const APP_UPDATE_REPO = 'eduardomdalmaso/etiene';
const IGNORED_VERSION_KEY = 'ui:ignoredUpdateVersion';
const FALLBACK_VERSION = '1.1.1';

export interface AvailableUpdate {
  currentVersion: string;
  version: string;
  publishedAt: string;
  notes: string;
  assetName: string;
  assetUrl: string;
  assetSize: number;
  htmlUrl: string;
}

export interface UpdateProgress {
  downloaded: number;
  total: number;
  percent: number;
}

interface GithubAsset {
  name: string;
  browser_download_url: string;
  size: number;
}

interface GithubRelease {
  tag_name: string;
  published_at?: string;
  body?: string;
  html_url: string;
  draft?: boolean;
  prerelease?: boolean;
  assets: GithubAsset[];
}

export const getCurrentAppVersion = async (): Promise<string> => {
  if (!isTauriRuntime()) return FALLBACK_VERSION;
  try {
    return await getVersion();
  } catch {
    return FALLBACK_VERSION;
  }
};

export const compareSemver = (a: string, b: string): number => {
  const cleanA = a.replace(/^v/i, '').split('-')[0].split('.').map(n => parseInt(n, 10) || 0);
  const cleanB = b.replace(/^v/i, '').split('-')[0].split('.').map(n => parseInt(n, 10) || 0);
  const len = Math.max(cleanA.length, cleanB.length, 3);
  for (let i = 0; i < len; i += 1) {
    const diff = (cleanA[i] ?? 0) - (cleanB[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
};

const pickInstallerAsset = (assets: GithubAsset[]): GithubAsset | null => {
  const exe = assets.find(a => a.name.toLowerCase().endsWith('.exe'));
  if (exe) return exe;
  return assets.find(a => a.name.toLowerCase().endsWith('.msi')) ?? null;
};

export const ignoreUpdateVersion = (version: string): void => {
  writeUiState(IGNORED_VERSION_KEY, version.replace(/^v/i, ''));
};

const fetchLatestRelease = async (): Promise<GithubRelease | null> => {
  if (isTauriRuntime()) {
    return invoke<GithubRelease | null>('update_check_latest', { repo: APP_UPDATE_REPO });
  }
  const res = await fetch(`https://api.github.com/repos/${APP_UPDATE_REPO}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (res.status === 404) return null;
  if (res.status === 403 || res.status === 429) throw new Error('RATE_LIMIT');
  if (!res.ok) throw new Error(`HTTP_${res.status}`);
  return (await res.json()) as GithubRelease;
};

export const checkForAppUpdate = async (
  options: { ignoreSkipped?: boolean; throwOnError?: boolean } = {}
): Promise<AvailableUpdate | null> => {
  const { ignoreSkipped = false, throwOnError = false } = options;
  const currentVersion = await getCurrentAppVersion();
  try {
    const release = await fetchLatestRelease();
    if (!release || release.draft || release.prerelease || !release.tag_name) return null;

    const latestVersion = release.tag_name.replace(/^v/i, '');
    if (compareSemver(latestVersion, currentVersion) <= 0) return null;

    if (!ignoreSkipped) {
      const ignored = readUiState<string>(IGNORED_VERSION_KEY, '');
      if (ignored === latestVersion) return null;
    }

    const asset = pickInstallerAsset(release.assets || []);
    if (!asset) return null;

    return {
      currentVersion,
      version: latestVersion,
      publishedAt: release.published_at || '',
      notes: (release.body || '').trim(),
      assetName: asset.name,
      assetUrl: asset.browser_download_url,
      assetSize: asset.size || 0,
      htmlUrl: release.html_url,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (throwOnError) {
      addLog('settings', `Consulta manual de atualização indisponível (${msg}).`);
      throw new Error(msg);
    }
    return null;
  }
};

export const downloadAndInstallUpdate = async (
  update: AvailableUpdate,
  onProgress: (progress: UpdateProgress) => void
): Promise<void> => {
  if (!isTauriRuntime()) {
    throw new Error('Instalação automática disponível apenas no aplicativo desktop.');
  }
  const unlisten = await listen<UpdateProgress>('update-download-progress', (event) => {
    onProgress(event.payload);
  });
  try {
    await invoke('update_download_and_launch', {
      url: update.assetUrl,
      fileName: update.assetName,
    });
  } finally {
    unlisten();
  }
};

export const formatBytesMb = (bytes: number): string =>
  bytes > 0 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : '—';
