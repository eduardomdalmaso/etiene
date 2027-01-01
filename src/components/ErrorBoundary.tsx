import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || 'Erro inesperado na interface.' };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('ErrorBoundary capturou erro:', error, info);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', background: 'var(--win-desktop)', padding: '20px' }}>
        <div className="win-window" style={{ width: '440px', maxWidth: '95vw', padding: '3px', boxShadow: '2px 2px 10px rgba(0,0,0,0.4)' }}>
          <div className="win-titlebar">
            <span className="win-titlebar-text" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <AlertTriangle size={12} /> TempoTrack — Recuperação
            </span>
          </div>
          <div style={{ background: 'var(--win-face)', padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px', color: '#000' }}>
            <p style={{ fontSize: '11px', margin: 0, lineHeight: '15px' }}>
              Ocorreu um erro inesperado ao renderizar a tela. Seus dados salvos no SQLite estão seguros.
            </p>
            <div className="win-inset" style={{ background: '#ffffe1', padding: '8px 10px', fontSize: '10px', fontFamily: 'Courier New, monospace', wordBreak: 'break-word' }}>
              {this.state.message}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" className="btn" onClick={() => window.location.reload()} style={{ fontWeight: 'bold', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <RefreshCw size={12} /> Recarregar Aplicativo
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }
}
