import React, { useState } from 'react';
import { KeyRound, Plus, Trash2, User } from 'lucide-react';
import { useMessageBox } from '../../contexts/MessageBoxContext';
import { changeUserPassword, createUser, deleteUser, listPublicUsers, PublicUser } from '../../utils/auth';

interface UsersModalProps {
  currentUser: PublicUser;
  onLogsChanged: () => void;
  onClose: () => void;
}

export const UsersModal: React.FC<UsersModalProps> = ({ currentUser, onLogsChanged, onClose }) => {
  const { showMessage, showConfirm } = useMessageBox();
  const [users, setUsers] = useState<PublicUser[]>(() => listPublicUsers());
  const [isAdding, setIsAdding] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newRole, setNewRole] = useState<'admin' | 'user'>('user');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [passwordTarget, setPasswordTarget] = useState<PublicUser | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [nextPassword, setNextPassword] = useState('');
  const [confirmNextPassword, setConfirmNextPassword] = useState('');
  const [ackUnrecoverable, setAckUnrecoverable] = useState(false);

  const refresh = () => {
    setUsers(listPublicUsers());
    onLogsChanged();
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      showMessage('As senhas digitadas não conferem.', 'warning', 'Cadastro de Usuário');
      return;
    }
    try {
      await createUser({ username: newUsername, password: newPassword, role: newRole });
      refresh();
      setNewUsername('');
      setNewRole('user');
      setNewPassword('');
      setConfirmPassword('');
      setIsAdding(false);
    } catch (err) {
      showMessage(err instanceof Error ? err.message : String(err), 'error', 'Cadastro de Usuário');
    }
  };

  const handleDeleteUser = async (user: PublicUser) => {
    const confirmed = await showConfirm(
      `Remover o usuário "${user.username}" do sistema?`,
      'Remover Usuário',
      'warning'
    );
    if (!confirmed) return;
    try {
      deleteUser(user.id, currentUser.id);
      refresh();
    } catch (err) {
      showMessage(err instanceof Error ? err.message : String(err), 'error', 'Remover Usuário');
    }
  };

  const openPasswordModal = (user: PublicUser) => {
    setPasswordTarget(user);
    setCurrentPassword('');
    setNextPassword('');
    setConfirmNextPassword('');
    setAckUnrecoverable(false);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordTarget) return;
    if (nextPassword !== confirmNextPassword) {
      showMessage('A nova senha e a confirmação não conferem.', 'warning', 'Trocar Senha');
      return;
    }
    if (passwordTarget.username.toLowerCase() === 'admin' && !ackUnrecoverable) {
      showMessage('Confirme que você anotou a nova senha antes de salvar.', 'warning', 'Trocar Senha');
      return;
    }
    try {
      await changeUserPassword(passwordTarget.id, currentUser, {
        currentPassword,
        newPassword: nextPassword,
      });
      refresh();
      setPasswordTarget(null);
      showMessage('Senha alterada com sucesso!', 'info', 'Trocar Senha');
    } catch (err) {
      showMessage(err instanceof Error ? err.message : String(err), 'error', 'Trocar Senha');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', flex: 1, minHeight: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="form-label" style={{ fontWeight: 'bold' }}>USUÁRIOS ({users.length})</span>
        <button type="button" onClick={() => setIsAdding(true)} className="btn" style={{ height: '22px', padding: '0 8px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          <Plus size={12} /> Registrar
        </button>
      </div>

      <div style={{ flex: 1, minHeight: '180px', overflowY: 'auto', background: 'white', border: '2px solid', borderColor: 'var(--win-shadow-light) var(--win-highlight) var(--win-highlight) var(--win-shadow-light)' }}>
        {users.map((user) => {
          const isProtected = user.username.toLowerCase() === 'admin' || user.id === currentUser.id;
          return (
            <div key={user.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 10px', borderBottom: '1px solid var(--win-face)', background: 'white', color: 'black', fontSize: '11px', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <User size={12} style={{ color: user.role === 'admin' ? '#000080' : '#008080' }} />
                <span style={{ fontWeight: 'bold' }}>{user.username}</span>
                <span style={{ fontSize: '9px', padding: '1px 4px', background: user.role === 'admin' ? '#000080' : '#e0e0e0', color: user.role === 'admin' ? '#fff' : '#000', fontWeight: 'bold' }}>
                  {user.role === 'admin' ? 'ADMIN' : 'USUÁRIO'}
                </span>
                {user.isDefaultPassword && <span style={{ fontSize: '9px', color: '#a00000' }}>(senha padrão)</span>}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <button type="button" onClick={() => openPasswordModal(user)} className="btn" style={{ height: '20px', padding: '0 6px', fontSize: '10px', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                  <KeyRound size={10} /> Senha
                </button>
                {!isProtected && (
                  <button type="button" onClick={() => handleDeleteUser(user)} style={{ border: 'none', background: 'transparent', color: 'var(--color-error)', cursor: 'pointer', padding: '2px', display: 'flex' }} title="Remover usuário">
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onClose}>Fechar</button>
      </div>

      {isAdding && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.2)', zIndex: 10000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          <div className="win-window" style={{ width: '380px', padding: '3px', boxShadow: '2px 2px 10px rgba(0,0,0,0.35)' }}>
            <div className="win-titlebar">
              <span className="win-titlebar-text">Registrar Novo Usuário</span>
              <div className="win-titlebar-controls">
                <button type="button" className="win-titlebar-btn" onClick={() => setIsAdding(false)}>X</button>
              </div>
            </div>
            <form onSubmit={handleCreateUser} style={{ background: 'var(--win-face)', padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">USUÁRIO</label>
                <input type="text" className="form-input" value={newUsername} onChange={e => setNewUsername(e.target.value)} required autoFocus />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">PERFIL</label>
                <select className="form-input" value={newRole} onChange={e => setNewRole(e.target.value as 'admin' | 'user')}>
                  <option value="user">Usuário</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">SENHA (MÍN. 4 CARACTERES)</label>
                <input type="password" className="form-input" value={newPassword} onChange={e => setNewPassword(e.target.value)} required />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">CONFIRMAR SENHA</label>
                <input type="password" className="form-input" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
                <button type="submit" className="btn" style={{ fontWeight: 'bold' }}><Plus size={12} style={{ marginRight: '4px' }} /> Salvar</button>
                <button type="button" className="btn" onClick={() => setIsAdding(false)}>Cancelar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {passwordTarget && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.2)', zIndex: 10000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          <div className="win-window" style={{ width: '400px', padding: '3px', boxShadow: '2px 2px 10px rgba(0,0,0,0.35)' }}>
            <div className="win-titlebar">
              <span className="win-titlebar-text">Trocar Senha — {passwordTarget.username}</span>
              <div className="win-titlebar-controls">
                <button type="button" className="win-titlebar-btn" onClick={() => setPasswordTarget(null)}>X</button>
              </div>
            </div>
            <form onSubmit={handleChangePassword} style={{ background: 'var(--win-face)', padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {passwordTarget.id === currentUser.id && (
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">SENHA ATUAL</label>
                  <input type="password" className="form-input" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} required autoFocus />
                </div>
              )}
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">NOVA SENHA (MÍN. 4 CARACTERES)</label>
                <input type="password" className="form-input" value={nextPassword} onChange={e => setNextPassword(e.target.value)} required />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">CONFIRMAR NOVA SENHA</label>
                <input type="password" className="form-input" value={confirmNextPassword} onChange={e => setConfirmNextPassword(e.target.value)} required />
              </div>
              {passwordTarget.username.toLowerCase() === 'admin' && (
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: '6px', fontSize: '10px', color: '#800000', cursor: 'pointer', lineHeight: '13px' }}>
                  <input type="checkbox" checked={ackUnrecoverable} onChange={e => setAckUnrecoverable(e.target.checked)} style={{ marginTop: '1px' }} />
                  Anote sua nova senha. Ela não pode ser visualizada nem recuperada depois.
                </label>
              )}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
                <button type="submit" className="btn" style={{ fontWeight: 'bold' }}>Salvar Senha</button>
                <button type="button" className="btn" onClick={() => setPasswordTarget(null)}>Cancelar</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
