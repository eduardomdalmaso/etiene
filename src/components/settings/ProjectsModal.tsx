import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useMessageBox } from '../../contexts/MessageBoxContext';
import { addLog } from '../../utils/logger';
import { getCategories, setCategories as persistCategories } from '../../utils/database';

interface ProjectsModalProps {
  onLogsChanged: () => void;
  onClose: () => void;
}

export const ProjectsModal: React.FC<ProjectsModalProps> = ({ onLogsChanged, onClose }) => {
  const { showMessage } = useMessageBox();
  const [categories, setCategories] = useState<string[]>(() => getCategories());
  const [isAdding, setIsAdding] = useState(false);
  const [newCategory, setNewCategory] = useState('');

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCat = newCategory.trim();
    if (!cleanCat) return;

    if (categories.includes(cleanCat)) {
      showMessage('Esta observação/projeto já está cadastrado.', 'warning', 'Cadastro de Projeto');
      return;
    }

    const updated = [...categories, cleanCat];
    setCategories(updated);
    persistCategories(updated);
    addLog('project', `Novo projeto/observação cadastrado: "${cleanCat}".`);
    onLogsChanged();
    setNewCategory('');
    setIsAdding(false);
  };

  const handleDeleteCategory = (catToDelete: string) => {
    if (categories.length <= 1) {
      showMessage('Você deve manter pelo menos uma observação frequente.', 'warning', 'Exclusão de Projeto');
      return;
    }
    const updated = categories.filter(c => c !== catToDelete);
    setCategories(updated);
    persistCategories(updated);
    addLog('project', `Projeto/observação excluído: "${catToDelete}".`);
    onLogsChanged();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', flex: 1, minHeight: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="form-label" style={{ fontWeight: 'bold' }}>REGISTROS ({categories.length})</span>
        <button type="button" onClick={() => setIsAdding(true)} className="btn" style={{ height: '22px', padding: '0 8px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          <Plus size={12} /> Registrar
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: '200px', overflowY: 'auto', background: 'white', border: '2px solid', borderColor: 'var(--win-shadow-light) var(--win-highlight) var(--win-highlight) var(--win-shadow-light)' }}>
        {categories.map((cat, idx) => (
          <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 12px', borderBottom: '1px solid var(--win-face)', background: 'white', color: 'black', fontSize: '11px' }}>
            <span>{cat}</span>
            <button onClick={() => handleDeleteCategory(cat)} style={{ border: 'none', background: 'transparent', color: 'var(--color-error)', cursor: 'pointer', padding: '2px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Trash2 size={12} />
            </button>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onClose}>Fechar</button>
      </div>

      {isAdding && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.2)', zIndex: 10000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          <div className="win-window" style={{ width: '380px', padding: '3px', boxShadow: '2px 2px 10px rgba(0,0,0,0.35)' }}>
            <div className="win-titlebar">
              <span className="win-titlebar-text">Registrar Projeto / Observação</span>
              <div className="win-titlebar-controls">
                <button type="button" className="win-titlebar-btn" onClick={() => setIsAdding(false)}>X</button>
              </div>
            </div>
            <form onSubmit={handleAddCategory} style={{ background: 'var(--win-face)', padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">NOVO PROJETO / OBSERVAÇÃO</label>
                <input type="text" className="form-input" placeholder="Ex: Projeto CD2" value={newCategory} onChange={e => setNewCategory(e.target.value)} required autoFocus />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="submit" className="btn" style={{ fontWeight: 'bold' }}><Plus size={12} style={{ marginRight: '4px' }} /> Salvar</button>
                <button type="button" className="btn" onClick={() => { setNewCategory(''); setIsAdding(false); }}>Cancelar</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
