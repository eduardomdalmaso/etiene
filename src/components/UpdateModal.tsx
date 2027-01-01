import React, { useState } from 'react';
import { Download, ExternalLink, Maximize2, Minimize2, RefreshCw } from 'lucide-react';
import {
  AvailableUpdate,
  downloadAndInstallUpdate,
  formatBytesMb,
  ignoreUpdateVersion,
  UpdateProgress,
} from '../utils/updater';

interface UpdateModalProps {
  update: AvailableUpdate;
  onClose: () => void;
}

const formatReleaseDate = (iso: string): string => {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('pt-BR');
};

export const UpdateModal: React.FC<UpdateModalProps> = ({ update, onClose }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [progress, setProgress] = useState<UpdateProgress>({ downloaded: 0, total: update.assetSize, percent: 0 });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleInstall = async () => {
    setErrorMsg(null);
    setIsDownloading(true);
    setProgress({ downloaded: 0, total: update.assetSize, percent: 0 });
    try {
      await downloadAndInstallUpdate(update, (next) => setProgress(next));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível baixar a atualização.');
      setIsDownloading(false);
    }
  };

  const handleIgnore = () => {
    ignoreUpdateVersion(update.version);
    onClose();
  };

  const handleOpenBrowser = async () => {
    try {
      const { openUrl } = await import('@tauri-apps/plugin-opener');
      await openUrl(update.htmlUrl);
    } catch {
      window.open(update.htmlUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const formattedDate = formatReleaseDate(update.publishedAt);
  const noteLines = (update.notes || 'Correções e melhorias gerais.').split(/\r?\n/);

  return (
    <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0, 0, 0, 0.25)', zIndex: 10050, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
      <div
        className="win-window"
        style={{
          width: isExpanded ? '94vw' : '500px',
          height: isExpanded ? '90vh' : undefined,
          maxWidth: '95vw',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '2px 2px 10px rgba(0,0,0,0.35)',
          padding: '3px',
        }}
      >
        <div className="win-titlebar">
          <span className="win-titlebar-text" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Download size={12} />
            Nova atualização disponível — v{update.version}
          </span>
          <div className="win-titlebar-controls">
            <button
              type="button"
              className="win-titlebar-btn"
              onClick={() => setIsExpanded(prev => !prev)}
              title={isExpanded ? 'Restaurar' : 'Maximizar'}
            >
              {isExpanded ? <Minimize2 size={10} /> : <Maximize2 size={10} />}
            </button>
            <button type="button" className="win-titlebar-btn" onClick={onClose} disabled={isDownloading} title="Fechar">
              X
            </button>
          </div>
        </div>

        <div style={{ background: 'var(--win-face)', padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px', flex: 1, minHeight: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: 'var(--color-primary)',
                color: '#fff',
                border: '1px solid var(--win-shadow-dark)',
              }}
            >
              <Download size={20} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', fontSize: '12px' }}>
              <span style={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                TempoTrack v{update.currentVersion} → v{update.version}
              </span>
              <span style={{ fontSize: '11px', color: '#333' }}>
                {formattedDate ? `Publicado em ${formattedDate} · ` : ''}
                Arquivo: {update.assetName} ({formatBytesMb(update.assetSize)})
              </span>
            </div>
          </div>

          <div style={{ fontSize: '11px', fontWeight: 700 }}>O que há de novo:</div>
          <div
            className="win-inset"
            style={{
              background: '#fff',
              padding: '10px',
              fontSize: '11px',
              lineHeight: 1.5,
              flex: isExpanded ? 1 : undefined,
              minHeight: '110px',
              maxHeight: isExpanded ? undefined : '220px',
              overflowY: 'auto',
              whiteSpace: 'pre-wrap',
            }}
          >
            {noteLines.map((line, idx) => (
              <div key={idx}>{line || '\u00A0'}</div>
            ))}
          </div>

          {isDownloading && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px' }}>
                <span>Baixando instalador...</span>
                <span>
                  {progress.percent}% ({formatBytesMb(progress.downloaded)} / {formatBytesMb(progress.total || update.assetSize)})
                </span>
              </div>
              <div className="win-inset" style={{ height: '16px', background: '#fff', padding: '1px', overflow: 'hidden' }}>
                <div
                  style={{
                    height: '100%',
                    width: `${progress.percent}%`,
                    backgroundColor: 'var(--color-secondary)',
                    transition: 'width 0.15s linear',
                  }}
                />
              </div>
              <span style={{ fontSize: '10px', color: '#444' }}>
                Ao concluir, o TempoTrack será fechado para iniciar a instalação.
              </span>
            </div>
          )}

          {errorMsg && (
            <div
              className="win-inset"
              style={{ background: '#fff4f4', padding: '8px', fontSize: '11px', color: '#800000', display: 'flex', flexDirection: 'column', gap: '6px' }}
            >
              <span>Erro ao atualizar: {errorMsg}</span>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button type="button" className="win-button" onClick={handleInstall} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <RefreshCw size={12} /> Tentar novamente
                </button>
                <button type="button" className="win-button" onClick={handleOpenBrowser} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <ExternalLink size={12} /> Abrir no navegador
                </button>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginTop: '4px', flexWrap: 'wrap' }}>
            <button type="button" className="win-button" onClick={handleIgnore} disabled={isDownloading} style={{ fontSize: '11px' }}>
              Ignorar esta versão
            </button>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button type="button" className="win-button" onClick={onClose} disabled={isDownloading} style={{ fontSize: '11px' }}>
                Agora não
              </button>
              <button
                type="button"
                className="win-button"
                onClick={handleInstall}
                disabled={isDownloading}
                style={{ fontSize: '11px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              >
                <Download size={12} />
                {isDownloading ? 'Baixando...' : 'Baixar e instalar'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
