import React, { useState } from 'react';
import { Edit2, Save } from 'lucide-react';

interface IdentityModalProps {
  collaborator: string;
  role: string;
  setCollaborator: (val: string) => void;
  setRole: (val: string) => void;
  onSaveSettings: (e: React.FormEvent) => void;
  onClose: () => void;
}

export const IdentityModal: React.FC<IdentityModalProps> = ({
  collaborator,
  role,
  setCollaborator,
  setRole,
  onSaveSettings,
  onClose,
}) => {
  const [isEditing, setIsEditing] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    onSaveSettings(e);
    setIsEditing(false);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="form-label" style={{ fontWeight: 'bold' }}>TÉCNICO ATUAL</span>
        <button type="button" onClick={() => setIsEditing(true)} className="btn" style={{ height: '22px', padding: '0 8px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          <Edit2 size={11} /> Registrar
        </button>
      </div>

      <div className="win-inset" style={{ background: '#fff', padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '11px', color: '#000' }}>
        <div><strong style={{ color: '#555' }}>COLABORADOR:</strong> <div>{collaborator}</div></div>
        <div><strong style={{ color: '#555' }}>FUNÇÃO / CARGO:</strong> <div>{role}</div></div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button type="button" className="btn" onClick={onClose}>Fechar</button>
      </div>

      {isEditing && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.2)', zIndex: 10000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          <div className="win-window" style={{ width: '400px', padding: '3px', boxShadow: '2px 2px 10px rgba(0,0,0,0.35)' }}>
            <div className="win-titlebar">
              <span className="win-titlebar-text">Registrar Identificação do Técnico</span>
              <div className="win-titlebar-controls">
                <button type="button" className="win-titlebar-btn" onClick={() => setIsEditing(false)}>X</button>
              </div>
            </div>
            <form onSubmit={handleSubmit} style={{ background: 'var(--win-face)', padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="form-group">
                <label className="form-label">COLABORADOR</label>
                <input type="text" className="form-input" value={collaborator} onChange={e => setCollaborator(e.target.value)} required autoFocus />
              </div>
              <div className="form-group">
                <label className="form-label">FUNÇÃO / CARGO</label>
                <input type="text" className="form-input" value={role} onChange={e => setRole(e.target.value)} required />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
                <button type="submit" className="btn" style={{ fontWeight: 'bold' }}><Save size={12} style={{ marginRight: '4px' }} /> Salvar</button>
                <button type="button" className="btn" onClick={() => setIsEditing(false)}>Cancelar</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
