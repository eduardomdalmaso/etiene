import React, { useState } from 'react';
import { FileText, Maximize2, Minimize2 } from 'lucide-react';
import { DatePicker } from './DatePicker';
import { useMessageBox } from '../contexts/MessageBoxContext';
import {
  copyInvoicePdfToStorage,
  DbClient,
  DbInvoice,
  getClients,
  normalizeCnpj,
  ParsedInvoicePdf,
  setClients,
} from '../utils/invoicesDb';

interface InvoiceFormModalProps {
  initialPdf: ParsedInvoicePdf | null;
  editingInvoice?: DbInvoice | null;
  existingInvoices: DbInvoice[];
  onSave: (invoice: DbInvoice) => void;
  onClose: () => void;
}

export const InvoiceFormModal: React.FC<InvoiceFormModalProps> = ({
  initialPdf,
  editingInvoice = null,
  existingInvoices,
  onSave,
  onClose,
}) => {
  const { showMessage } = useMessageBox();
  const [isExpanded, setIsExpanded] = useState(false);
  const [clients, setLocalClients] = useState<DbClient[]>(() => getClients());

  const initialCnpj = editingInvoice?.companyCnpj || initialPdf?.companyCnpj || '';
  const initialCnpjDigits = normalizeCnpj(initialCnpj);
  const matchedClient = editingInvoice?.clientId
    ? clients.find(c => c.id === editingInvoice.clientId)
    : initialCnpjDigits
      ? clients.find(c => normalizeCnpj(c.cnpj) === initialCnpjDigits)
      : undefined;

  const [clientId, setClientId] = useState<string>(matchedClient ? String(matchedClient.id) : '');
  const [autoRegisterClient, setAutoRegisterClient] = useState(Boolean(!editingInvoice && initialPdf && !matchedClient && initialPdf.companyCnpj));
  const [accessKey, setAccessKey] = useState(editingInvoice?.accessKey || initialPdf?.accessKey || '');
  const [number, setNumber] = useState(editingInvoice?.number || initialPdf?.number || '');
  const [issueDate, setIssueDate] = useState(editingInvoice?.issueDate || initialPdf?.issueDate || new Date().toISOString().slice(0, 10));
  const [competenceDate] = useState(editingInvoice?.competenceDate || initialPdf?.competenceDate || '');
  const [model, setModel] = useState<'HR.MENSAL' | 'HR.EXTRA'>(
    (editingInvoice?.model || initialPdf?.model) === 'HR.EXTRA' ? 'HR.EXTRA' : 'HR.MENSAL'
  );
  const [companyName, setCompanyName] = useState(editingInvoice?.companyName || initialPdf?.companyName || '');
  const [companyCnpj, setCompanyCnpj] = useState(initialCnpj);
  const [cityState, setCityState] = useState(matchedClient?.cityState || initialPdf?.cityState || '');
  const [grossStr, setGrossStr] = useState(editingInvoice ? String(editingInvoice.grossValue) : initialPdf ? String(initialPdf.grossValue) : '');
  const [taxRateStr, setTaxRateStr] = useState(editingInvoice ? String(editingInvoice.taxRate) : initialPdf ? String(initialPdf.taxRate) : '5');
  const [description, setDescription] = useState(editingInvoice?.description || initialPdf?.description || '');
  const [paid, setPaid] = useState<boolean>(editingInvoice ? Boolean(editingInvoice.paid) : false);
  const [isSaving, setIsSaving] = useState(false);

  const grossValue = Number(grossStr.replace(',', '.')) || 0;
  const taxRate = Number(taxRateStr.replace(',', '.')) || 0;
  const taxValue = Math.round(grossValue * (taxRate / 100) * 100) / 100;
  const netValue = Math.round((grossValue - taxValue) * 100) / 100;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNum = number.trim();
    const cleanKey = accessKey.trim() || `MANUAL-${Date.now()}`;
    const cnpjDigits = normalizeCnpj(companyCnpj);

    const otherInvoices = editingInvoice
      ? existingInvoices.filter(i => i.id !== editingInvoice.id)
      : existingInvoices;
    const isDuplicateKey = accessKey.trim().length > 0 && otherInvoices.some(i => i.accessKey === accessKey.trim());
    const isDuplicateNumCnpj = otherInvoices.some(
      i => i.number === cleanNum && cnpjDigits && normalizeCnpj(i.companyCnpj) === cnpjDigits
    );
    if (isDuplicateKey || isDuplicateNumCnpj) {
      showMessage('Esta Nota Fiscal já está cadastrada (chave de acesso ou Nº + CNPJ duplicado).', 'warning', 'Nota Duplicada');
      return;
    }

    setIsSaving(true);
    try {
      let resolvedClientId: number | null = clientId ? Number(clientId) : null;
      if (!resolvedClientId && autoRegisterClient && companyName.trim() && cnpjDigits) {
        const newClient: DbClient = {
          id: Date.now(),
          name: companyName.trim(),
          shortName: companyName.trim().split(' ')[0].toUpperCase(),
          cnpj: companyCnpj.trim(),
          cityState: cityState.trim(),
          defaultTaxRate: taxRate || 5,
        };
        const updatedClients = [...clients, newClient].sort((a, b) => a.name.localeCompare(b.name));
        setClients(updatedClients);
        setLocalClients(updatedClients);
        resolvedClientId = newClient.id;
      }

      let pdfPath = editingInvoice?.pdfPath || '';
      if (initialPdf?.sourcePath) {
        const year = issueDate.slice(0, 4) || String(new Date().getFullYear());
        pdfPath = await copyInvoicePdfToStorage(initialPdf.sourcePath, year, cleanNum);
      }

      onSave({
        id: editingInvoice?.id ?? Date.now() + 1,
        clientId: resolvedClientId,
        accessKey: cleanKey,
        number: cleanNum,
        issueDate,
        competenceDate,
        model,
        companyName: companyName.trim(),
        companyCnpj: companyCnpj.trim(),
        grossValue,
        taxRate,
        taxValue,
        netValue,
        federalTax: initialPdf?.federalTax ?? editingInvoice?.federalTax ?? 0,
        stateTax: initialPdf?.stateTax ?? editingInvoice?.stateTax ?? 0,
        municipalTax: initialPdf?.municipalTax ?? editingInvoice?.municipalTax ?? taxValue,
        paid,
        receiptPath: editingInvoice?.receiptPath || '',
        description: description.trim(),
        pdfPath,
      });
      onClose();
    } catch (err) {
      showMessage(`Erro ao salvar Nota Fiscal: ${err instanceof Error ? err.message : String(err)}`, 'error', 'Notas Fiscais');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.25)', zIndex: 9999, display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '16px' }}>
      <div className="win-window" style={{ width: isExpanded ? '94vw' : '540px', height: isExpanded ? '90vh' : undefined, maxWidth: '95vw', maxHeight: '92vh', display: 'flex', flexDirection: 'column', padding: '3px', boxShadow: '2px 2px 10px rgba(0,0,0,0.35)' }}>
        <div className="win-titlebar">
          <span className="win-titlebar-text" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <FileText size={12} /> {editingInvoice ? `Alterar Nota Fiscal NF ${editingInvoice.number}` : initialPdf ? 'Conferir Nota Fiscal Extraída do PDF' : 'Nova Nota Fiscal'}
          </span>
          <div className="win-titlebar-controls">
            <button type="button" className="win-titlebar-btn" onClick={() => setIsExpanded(prev => !prev)} title={isExpanded ? 'Restaurar' : 'Maximizar'}>
              {isExpanded ? <Minimize2 size={10} /> : <Maximize2 size={10} />}
            </button>
            <button type="button" className="win-titlebar-btn" onClick={onClose}>X</button>
          </div>
        </div>

        <form onSubmit={handleSubmit} style={{ background: 'var(--win-face)', padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px', flex: 1, minHeight: 0, overflowY: 'auto' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Nº NFS-e</label>
              <input type="text" className="form-input" value={number} onChange={e => setNumber(e.target.value)} required />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">EMISSÃO</label>
              <DatePicker value={issueDate} onChange={setIssueDate} required />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">MODELO</label>
              <select className="form-input" value={model} onChange={e => setModel(e.target.value as 'HR.MENSAL' | 'HR.EXTRA')}>
                <option value="HR.MENSAL">HR.MENSAL</option>
                <option value="HR.EXTRA">HR.EXTRA</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">EMPRESA / TOMADOR</label>
              <input type="text" className="form-input" value={companyName} onChange={e => setCompanyName(e.target.value)} required />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">CNPJ</label>
              <input type="text" className="form-input" value={companyCnpj} onChange={e => setCompanyCnpj(e.target.value)} required />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">VINCULAR A CLIENTE</label>
              <select className="form-input" value={clientId} onChange={e => setClientId(e.target.value)}>
                <option value="">(Nenhum / Cadastrar abaixo)</option>
                {clients.map(c => <option key={c.id} value={String(c.id)}>{c.shortName} — {c.name}</option>)}
              </select>
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">CIDADE / UF</label>
              <input type="text" className="form-input" value={cityState} onChange={e => setCityState(e.target.value)} />
            </div>
          </div>

          {!clientId && companyCnpj && (
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '10px', color: '#000080', cursor: 'pointer' }}>
              <input type="checkbox" checked={autoRegisterClient} onChange={e => setAutoRegisterClient(e.target.checked)} />
              CNPJ ainda não cadastrado — cadastrar cliente automaticamente ao salvar
            </label>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">VALOR BRUTO (R$)</label>
              <input type="number" step="0.01" className="form-input" value={grossStr} onChange={e => setGrossStr(e.target.value)} required />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">ISSQN (%)</label>
              <input type="number" step="0.01" className="form-input" value={taxRateStr} onChange={e => setTaxRateStr(e.target.value)} required />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">LÍQUIDO CALCULADO</label>
              <div className="win-inset" style={{ background: '#f5f5f5', padding: '4px 6px', fontSize: '11px', fontWeight: 'bold', color: '#006000', height: '24px', display: 'flex', alignItems: 'center' }}>
                {netValue.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
              </div>
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">DESCRIÇÃO DO SERVIÇO</label>
            <input type="text" className="form-input" value={description} onChange={e => setDescription(e.target.value)} />
          </div>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '11px', fontWeight: 'bold', color: paid ? '#006000' : '#800000', cursor: 'pointer', alignSelf: 'flex-start' }}>
            <input type="checkbox" checked={paid} onChange={e => setPaid(e.target.checked)} />
            Situação: {paid ? 'Paga' : 'Não paga'}
          </label>

          {accessKey && (
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">CHAVE DE ACESSO (NFS-e)</label>
              <input type="text" className="form-input" value={accessKey} onChange={e => setAccessKey(e.target.value)} style={{ fontFamily: 'Courier New, monospace', fontSize: '10px' }} />
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
            <button type="submit" className="btn" disabled={isSaving} style={{ fontWeight: 'bold', minWidth: '90px' }}>
              {isSaving ? 'Salvando...' : 'Salvar NF'}
            </button>
            <button type="button" className="btn" onClick={onClose} disabled={isSaving}>Cancelar</button>
          </div>
        </form>
      </div>
    </div>
  );
};
