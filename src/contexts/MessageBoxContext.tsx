import React, { createContext, useContext, useState, useRef, useEffect, ReactNode } from 'react';
import { Info, AlertTriangle, XCircle, HelpCircle } from 'lucide-react';

type MessageType = 'info' | 'warning' | 'error' | 'help';

interface MessageBoxContextType {
  showMessage: (message: string, type?: MessageType, title?: string) => void;
  showConfirm: (message: string, title?: string, type?: MessageType) => Promise<boolean>;
}

const MessageBoxContext = createContext<MessageBoxContextType | undefined>(undefined);

export const useMessageBox = () => {
  const context = useContext(MessageBoxContext);
  if (!context) {
    throw new Error('useMessageBox must be used within a MessageBoxProvider');
  }
  return context;
};

export const MessageBoxProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isConfirm, setIsConfirm] = useState(false);
  const [message, setMessage] = useState('');
  const [type, setType] = useState<MessageType>('info');
  const [title, setTitle] = useState('TempoTrack');
  const resolverRef = useRef<((value: boolean) => void) | null>(null);

  const showMessage = (msg: string, t: MessageType = 'info', titleBar = 'Mensagem do Sistema') => {
    resolverRef.current = null;
    setIsConfirm(false);
    setMessage(msg);
    setType(t);
    setTitle(titleBar);
    setIsOpen(true);
  };

  const showConfirm = (msg: string, titleBar = 'Confirmação', t: MessageType = 'warning'): Promise<boolean> =>
    new Promise((resolve) => {
      resolverRef.current = resolve;
      setIsConfirm(true);
      setMessage(msg);
      setType(t);
      setTitle(titleBar);
      setIsOpen(true);
    });

  const handleClose = (result: boolean) => {
    setIsOpen(false);
    if (resolverRef.current) {
      resolverRef.current(result);
      resolverRef.current = null;
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  return (
    <MessageBoxContext.Provider value={{ showMessage, showConfirm }}>
      {children}
      {isOpen && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0, 0, 0, 0.15)', zIndex: 1000000, display: 'flex', justifyContent: 'center', alignItems: 'center', userSelect: 'none' }}>
          <div className="win-window" style={{ width: '340px', maxWidth: '92vw', boxShadow: '2px 2px 8px rgba(0,0,0,0.4)', padding: '3px' }}>
            <div className="win-titlebar">
              <span className="win-titlebar-text" style={{ fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                {type === 'info' && <Info size={10} />}
                {type === 'warning' && <AlertTriangle size={10} />}
                {type === 'error' && <XCircle size={10} />}
                {type === 'help' && <HelpCircle size={10} />}
                {title}
              </span>
              <div className="win-titlebar-controls">
                <button type="button" className="win-titlebar-btn" onClick={() => handleClose(false)}>X</button>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '16px', padding: '16px 20px', background: 'var(--win-face)', alignItems: 'flex-start' }}>
              <div style={{ display: 'flex', flexShrink: 0 }}>
                {type === 'info' && <Info size={32} style={{ color: '#000080' }} />}
                {type === 'warning' && <AlertTriangle size={32} style={{ color: '#808000' }} />}
                {type === 'error' && <XCircle size={32} style={{ color: '#a00000' }} />}
                {type === 'help' && <HelpCircle size={32} style={{ color: '#008080' }} />}
              </div>
              <div style={{ fontSize: '11px', color: 'black', lineHeight: '14px', whiteSpace: 'pre-line', flex: 1, paddingTop: '4px' }}>
                {message}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', paddingBottom: '12px', background: 'var(--win-face)' }}>
              {isConfirm ? (
                <>
                  <button type="button" className="btn" onClick={() => handleClose(true)} style={{ minWidth: '80px', boxShadow: '1px 1px 0px 0px var(--win-shadow-dark)' }}>
                    Sim
                  </button>
                  <button type="button" className="btn" onClick={() => handleClose(false)} style={{ minWidth: '80px', fontWeight: 'bold', boxShadow: '1px 1px 0px 0px var(--win-shadow-dark)' }} autoFocus>
                    Não
                  </button>
                </>
              ) : (
                <button type="button" className="btn" onClick={() => handleClose(true)} style={{ minWidth: '80px', fontWeight: 'bold', boxShadow: '1px 1px 0px 0px var(--win-shadow-dark)' }} autoFocus>
                  OK
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </MessageBoxContext.Provider>
  );
};
