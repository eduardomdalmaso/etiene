import React, { createContext, useContext, useState, ReactNode } from 'react';
import { Info, AlertTriangle, XCircle, HelpCircle } from 'lucide-react';

type MessageType = 'info' | 'warning' | 'error' | 'help';

interface MessageBoxContextType {
  showMessage: (message: string, type?: MessageType, title?: string) => void;
}

const MessageBoxContext = createContext<MessageBoxContextType | undefined>(undefined);

export const useMessageBox = () => {
  const context = useContext(MessageBoxContext);
  if (!context) {
    throw new Error('useMessageBox must be used within a MessageBoxProvider');
  }
  return context;
};

interface MessageBoxProviderProps {
  children: ReactNode;
}

export const MessageBoxProvider: React.FC<MessageBoxProviderProps> = ({ children }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [type, setType] = useState<MessageType>('info');
  const [title, setTitle] = useState('TempoTrack');

  const showMessage = (msg: string, t: MessageType = 'info', titleBar: string = 'Mensagem do Sistema') => {
    setMessage(msg);
    setType(t);
    setTitle(titleBar);
    setIsOpen(true);
  };

  const closeMessage = () => {
    setIsOpen(false);
  };

  return (
    <MessageBoxContext.Provider value={{ showMessage }}>
      {children}
      {isOpen && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100vw',
          height: '100vh',
          backgroundColor: 'rgba(0, 0, 0, 0.15)', // light gray overlay
          zIndex: 1000000,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          userSelect: 'none'
        }}>
          {/* Windows 98 Dialog Window */}
          <div className="win-window" style={{ 
            width: '320px', 
            boxShadow: '2px 2px 8px rgba(0,0,0,0.4)',
            padding: '3px'
          }}>
            {/* Titlebar */}
            <div className="win-titlebar">
              <span className="win-titlebar-text" style={{ fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                {type === 'info' && <Info size={10} />}
                {type === 'warning' && <AlertTriangle size={10} />}
                {type === 'error' && <XCircle size={10} />}
                {type === 'help' && <HelpCircle size={10} />}
                {title}
              </span>
              <div className="win-titlebar-controls">
                <button className="win-titlebar-btn" onClick={closeMessage}>X</button>
              </div>
            </div>

            {/* Dialog Body */}
            <div style={{ 
              display: 'flex', 
              gap: '16px', 
              padding: '16px 20px', 
              background: 'var(--win-face)',
              alignItems: 'flex-start'
            }}>
              {/* Icon */}
              <div style={{ display: 'flex', flexShrink: 0 }}>
                {type === 'info' && <Info size={32} style={{ color: '#000080' }} />}
                {type === 'warning' && <AlertTriangle size={32} style={{ color: '#808000' }} />}
                {type === 'error' && <XCircle size={32} style={{ color: '#a00000' }} />}
                {type === 'help' && <HelpCircle size={32} style={{ color: '#008080' }} />}
              </div>
              
              {/* Message Text */}
              <div style={{ 
                fontSize: '11px', 
                color: 'black', 
                lineHeight: '14px',
                whiteSpace: 'pre-line',
                flex: 1,
                paddingTop: '4px'
              }}>
                {message}
              </div>
            </div>

            {/* Dialog Footer */}
            <div style={{ 
              display: 'flex', 
              justifyContent: 'center', 
              paddingBottom: '12px', 
              background: 'var(--win-face)' 
            }}>
              <button 
                className="btn" 
                onClick={closeMessage} 
                style={{ 
                  minWidth: '80px', 
                  fontWeight: 'bold',
                  boxShadow: '1px 1px 0px 0px var(--win-shadow-dark)'
                }}
                autoFocus
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}
    </MessageBoxContext.Provider>
  );
};
