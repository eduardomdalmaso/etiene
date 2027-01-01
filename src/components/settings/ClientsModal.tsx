import React, { useState } from 'react';
import { Building2, Edit2, Plus, Trash2 } from 'lucide-react';
import { useMessageBox } from '../../contexts/MessageBoxContext';
import { addLog } from '../../utils/logger';
import { DbClient, getClients, normalizeCnpj, setClients as persistClients } from '../../utils/invoicesDb';

interface ClientsModalProps {
  onLogsChanged: () => void;
  onClose: () => void;
}

export const ClientsModal: React.FC<ClientsModalProps> = ({ onLogsChanged, onClose }) => {
  const { showMessage, showConfirm } = useMessageBox();
  const [clients, setClients] = useState<DbClient[]>(() => getClients());
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [shortName, setShortName] = useState('');
  const [cnpj, setCnpj] = useState('');
  const [cityState, setCityState] = useState('');
  const [taxRate, setTaxRate] = useState('5');

  const openNew = () => {
    setEditingId(null);
    setName('');
    setShortName('');
    setCnpj('');
    setCityState('');
    setTaxRate('5');
    setIsFormOpen(true);
  };

  const openEdit = (c: DbClient) => {
    setEditingId(c.id);
    setName(c.name);
    setShortName(c.shortName);
    setCnpj(c.cnpj);
    setCityState(c.cityState);
    setTaxRate(String(c.defaultTaxRate));
    setIsFormOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanCnpj = cnpj.trim();
    if (!cleanName || !cleanCnpj) return;

    const cnpjDigits = normalizeCnpj(cleanCnpj);
    if (clients.some(c => c.id !== editingId && normalizeCnpj(c.cnpj) === cnpjDigits)) {
      showMessage('Já existe um cliente cadastrado com este CNPJ.', 'warning', 'Cadastro de Clientes');
      return;
    }

    const parsedRate = Number(taxRate.replace(',', '.'));
    const entry: DbClient = {
      id: editingId ?? Date.now(),
      name: cleanName,
      shortName: shortName.trim() || cleanName.split(' ')[0].toUpperCase(),
      cnpj: cleanCnpj,
      cityState: cityState.trim(),
      defaultTaxRate: Number.isFinite(parsedRate) ? parsedRate : 5,
    };

    const updated = editingId
      ? clients.map(c => (c.id === editingId ? entry : c))
      : [...clients, entry];
    updated.sort((a, b) => a.name.localeCompare(b.name));
    setClients(updated);
    persistClients(updated);
    addLog('settings', `Cliente ${editingId ? 'atualizado' : 'cadastrado'}: "${entry.name}" (${entry.cnpj}).`);
    onLogsChanged();
    setIsFormOpen(false);
  };

  const handleDelete = async (client: DbClient) => {
    const confirmed = await showConfirm(
      `Remover o cliente "${client.name}"?\nAs notas fiscais já salvas serão mantidas.`,
      'Remover Cliente',
      'warning'
    );
    if (!confirmed) return;
    const updated = clients.filter(c => c.id !== client.id);
    setClients(updated);
    persistClients(updated);
    addLog('settings', `Cliente removido: "${client.name}" (${client.cnpj}).`);
    onLogsChanged();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', flex: 1, minHeight: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="form-label" style={{ fontWeight: 'bold' }}>CLIENTES ({clients.length})</span>
        <button type="button" onClick={openNew} className="btn" style={{ height: '22px', padding: '0 8px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          <Plus size={12} /> Registrar
        </button>
      </div>

      <div style={{ flex: 1, minHeight: '200px', overflowY: 'auto', background: 'white', border: '2px solid', borderColor: 'var(--win-shadow-light) var(--win-highlight) var(--win-highlight) var(--win-shadow-light)' }}>
        {clients.length === 0 ? (
          <div style={{ padding: '16px', textAlign: 'center', fontSize: '11px', color: '#666' }}>
            Nenhum cliente cadastrado. Clique em <strong>Registrar</strong> ou importe um PDF em Notas Fiscais.
          </div>
        ) : (
          clients.map((c) => (
            <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 10px', borderBottom: '1px solid var(--win-face)', background: 'white', color: 'black', fontSize: '11px', gap: '8px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <Building2 size={12} style={{ color: '#000080' }} />
                  <strong>{c.shortName}</strong>
                  <span style={{ color: '#444' }}>— {c.name}</span>
                </div>
                <span style={{ fontSize: '10px', color: '#555' }}>
                  CNPJ: {c.cnpj}{c.cityState ? ` • ${c.cityState}` : ''} • ISSQN padrão: {c.defaultTaxRate}%
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <button type="button" onClick={() => openEdit(c)} className="win-titlebar-btn" style={{ width: '20px', height: '20px' }} title="Editar cliente">
                  <Edit2 size={10} />
                </button>
                <button type="button" onClick={() => handleDelete(c)} style={{ border: 'none', background: 'transparent', color: 'var(--color-error)', cursor: 'pointer', padding: '2px', display: 'flex' }} title="Remover cliente">
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onClose}>Fechar</button>
      </div>

      {isFormOpen && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.2)', zIndex: 10000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          <div className="win-window" style={{ width: '420px', padding: '3px', boxShadow: '2px 2px 10px rgba(0,0,0,0.35)' }}>
            <div className="win-titlebar">
              <span className="win-titlebar-text">{editingId ? 'Editar Cliente' : 'Registrar Cliente'}</span>
              <div className="win-titlebar-controls">
                <button type="button" className="win-titlebar-btn" onClick={() => setIsFormOpen(false)}>X</button>
              </div>
            </div>
            <form onSubmit={handleSave} style={{ background: 'var(--win-face)', padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">NOME / RAZÃO SOCIAL</label>
                <input type="text" className="form-input" placeholder="Ex: AMA FACILITIES LTDA" value={name} onChange={e => setName(e.target.value)} required autoFocus />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">SIGLA</label>
                  <input type="text" className="form-input" placeholder="Ex: AMA" value={shortName} onChange={e => setShortName(e.target.value)} />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">ALÍQUOTA ISSQN (%)</label>
                  <input type="number" step="0.01" className="form-input" value={taxRate} onChange={e => setTaxRate(e.target.value)} required />
                </div>
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">CNPJ</label>
                <input type="text" className="form-input" placeholder="00.000.000/0001-00" value={cnpj} onChange={e => setCnpj(e.target.value)} required />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">CIDADE / UF</label>
                <input type="text" className="form-input" placeholder="Ex: São Caetano do Sul - SP" value={cityState} onChange={e => setCityState(e.target.value)} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
                <button type="submit" className="btn" style={{ fontWeight: 'bold' }}>Salvar</button>
                <button type="button" className="btn" onClick={() => setIsFormOpen(false)}>Cancelar</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
