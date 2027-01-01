import React, { useState } from 'react';
import { Key, AlertCircle } from 'lucide-react';
import { useMessageBox } from '../contexts/MessageBoxContext';
import { hasAdminDefaultPassword, PublicUser, verifyCredentials } from '../utils/auth';

interface LoginProps {
  onLoginSuccess: (user: PublicUser) => void;
}

export const Login: React.FC<LoginProps> = ({ onLoginSuccess }) => {
  const { showMessage } = useMessageBox();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    setTimeout(async () => {
      try {
        const user = await verifyCredentials(username, password);
        if (user) {
          onLoginSuccess(user);
        } else {
          setError('A senha inserida está incorreta ou o usuário não existe.');
          setIsLoading(false);
        }
      } catch {
        setError('Erro ao verificar credenciais.');
        setIsLoading(false);
      }
    }, 250);
  };

  return (
    <div className="login-screen">
      <div className="login-card" style={{ width: '420px', padding: '3px' }}>
        {/* Titlebar */}
        <div className="win-titlebar">
          <span className="win-titlebar-text">
            <Key size={12} style={{ marginRight: '4px' }} />
            Entrar no TempoTrack
          </span>
          <div className="win-titlebar-controls">
            <button 
              className="win-titlebar-btn" 
              type="button" 
              onClick={() => {
                if (hasAdminDefaultPassword()) {
                  showMessage('Para o primeiro acesso, insira o usuário "admin" e a senha "admin".', 'help', 'Ajuda de Acesso');
                } else {
                  showMessage('Digite seu usuário e senha cadastrados. Em caso de dúvida, contate o administrador.', 'help', 'Ajuda de Acesso');
                }
              }}
            >
              ?
            </button>
            <button className="win-titlebar-btn" style={{ fontWeight: 800 }} type="button">X</button>
          </div>
        </div>

        {/* Dialog body */}
        <div style={{ display: 'flex', gap: '16px', padding: '12px', background: 'var(--win-face)' }}>
          {/* Left classic key icon column */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-start', paddingTop: '4px' }}>
            <div style={{ padding: '8px', background: '#ffffff', border: '2px solid', borderColor: 'var(--win-shadow-light) var(--win-highlight) var(--win-highlight) var(--win-shadow-light)', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
              <Key size={32} style={{ color: '#000080' }} />
            </div>
          </div>

          {/* Form and buttons row */}
          <form onSubmit={handleSubmit} style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <p style={{ fontSize: '11px', lineHeight: '14px', marginBottom: '4px', color: '#000' }}>
              Digite seu nome de usuário e senha para ter acesso ao rastreador de horas extras e atividades.
            </p>

            {error && (
              <div className="login-error" style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                <AlertCircle size={14} />
                <span>{error}</span>
              </div>
            )}

            {/* Inputs & OK/Cancel layout */}
            <div style={{ display: 'flex', gap: '16px' }}>
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <label htmlFor="username" style={{ width: '50px', fontSize: '11px', textAlign: 'right' }}>Nome:</label>
                  <input
                    id="username"
                    type="text"
                    className="form-input"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    style={{ flex: 1 }}
                    required
                    disabled={isLoading}
                    autoFocus
                  />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <label htmlFor="password" style={{ width: '50px', fontSize: '11px', textAlign: 'right' }}>Senha:</label>
                  <input
                    id="password"
                    type="password"
                    className="form-input"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    style={{ flex: 1 }}
                    required
                    disabled={isLoading}
                  />
                </div>
              </div>

              {/* Action Buttons stacked vertically on the right */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', width: '80px' }}>
                <button 
                  type="submit" 
                  className="btn" 
                  style={{ width: '100%', fontWeight: 'bold' }} 
                  disabled={isLoading}
                >
                  {isLoading ? '...' : 'OK'}
                </button>
                <button 
                  type="button" 
                  className="btn" 
                  style={{ width: '100%' }}
                  onClick={() => { setUsername(''); setPassword(''); setError(null); }}
                  disabled={isLoading}
                >
                  Cancelar
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
