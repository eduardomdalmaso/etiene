import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, FileUp, Trash2 } from 'lucide-react';
import { DbInvoice, pickAndCopyReceipt, removeReceiptFile } from '../utils/invoicesDb';
import { formatBRL } from '../utils/invoiceStats';
import { useMessageBox } from '../contexts/MessageBoxContext';

interface InvoicePaymentDialogProps {
  items: DbInvoice[];
  allInvoices: DbInvoice[];
  onBatchUpdate: (updated: DbInvoice[], logMessage: string) => void;
  onClose: () => void;
}

export const InvoicePaymentDialog: React.FC<InvoicePaymentDialogProps> = ({
  items,
  allInvoices,
  onBatchUpdate,
  onClose,
}) => {
  const { showMessage } = useMessageBox();
  const [selectedIds, setSelectedIds] = useState<number[]>(() => items.map(i => i.id));
  const [confirmedSelection, setConfirmedSelection] = useState<boolean>(items.length === 1);
  const [busy, setBusy] = useState(false);

  const selected = items.filter(i => selectedIds.includes(i.id));
  const allPaid = selected.length > 0 && selected.every(i => Boolean(i.paid));
  const anyReceipt = selected.some(i => Boolean(i.receiptPath));
  const totalSelected = selected.reduce((s, i) => s + i.grossValue, 0);
  const refInv = selected[0] ?? items[0];
  const year = refInv ? (refInv.issueDate.slice(0, 4) || String(new Date().getFullYear())) : String(new Date().getFullYear());
  const labelNums = selected.map(i => `NF ${i.number}`).join(', ');
  const fileKey = selected.map(i => i.number).join('_').slice(0, 24) || 'lote';

  const toggleId = (id: number) => {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const canDeletePhysicalFile = (path: string, targetIds: Set<number>): boolean => {
    if (!path) return false;
    return !allInvoices.some(inv => !targetIds.has(inv.id) && inv.receiptPath === path);
  };

  const handleMarkPaidWithReceipt = async () => {
    if (selected.length === 0) return;
    setBusy(true);
    try {
      const path = await pickAndCopyReceipt(year, fileKey);
      if (!path) { setBusy(false); return; }
      onBatchUpdate(
        selected.map(i => ({ ...i, paid: true, receiptPath: path })),
        `${labelNums} marcada(s) como Paga(s) com comprovante anexado.`
      );
      onClose();
    } catch (err) {
      showMessage(`Erro ao anexar comprovante: ${err instanceof Error ? err.message : String(err)}`, 'error', 'Comprovante');
      setBusy(false);
    }
  };

  const handleMarkPaidOnly = () => {
    if (selected.length === 0) return;
    onBatchUpdate(
      selected.map(i => ({ ...i, paid: true })),
      `${labelNums} marcada(s) como Paga(s) (sem novo comprovante).`
    );
    onClose();
  };

  const handleMarkUnpaidKeepReceipt = () => {
    if (selected.length === 0) return;
    onBatchUpdate(
      selected.map(i => ({ ...i, paid: false })),
      `${labelNums} alterada(s) para Não paga(s) (comprovante mantido).`
    );
    onClose();
  };

  const handleMarkUnpaidRemoveReceipt = async () => {
    if (selected.length === 0) return;
    setBusy(true);
    try {
      const ids = new Set(selected.map(i => i.id));
      const paths = Array.from(new Set(selected.map(i => i.receiptPath || '').filter(Boolean)));
      for (const path of paths) {
        if (canDeletePhysicalFile(path, ids)) await removeReceiptFile(path);
      }
      onBatchUpdate(
        selected.map(i => ({ ...i, paid: false, receiptPath: '' })),
        `${labelNums} alterada(s) para Não paga(s) e comprovante removido.`
      );
      onClose();
    } catch (err) {
      showMessage(`Erro ao remover comprovante: ${err instanceof Error ? err.message : String(err)}`, 'error', 'Comprovante');
      setBusy(false);
    }
  };

  const handleReplaceReceipt = async () => {
    if (selected.length === 0) return;
    setBusy(true);
    try {
      const path = await pickAndCopyReceipt(year, fileKey);
      if (!path) { setBusy(false); return; }
      onBatchUpdate(
        selected.map(i => ({ ...i, receiptPath: path })),
        `Comprovante de ${labelNums} alterado.`
      );
      onClose();
    } catch (err) {
      showMessage(`Erro ao alterar comprovante: ${err instanceof Error ? err.message : String(err)}`, 'error', 'Comprovante');
      setBusy(false);
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.25)', zIndex: 10020, display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '16px' }}>
      <div className="win-window" style={{ width: '440px', maxWidth: '95vw', padding: '3px', boxShadow: '2px 2px 10px rgba(0,0,0,0.35)' }}>
        <div className="win-titlebar">
          <span className="win-titlebar-text">
            {!confirmedSelection ? 'Selecionar Notas Fiscais' : allPaid ? 'Alterar para Não paga' : 'Marcar como Paga'}
          </span>
          <div className="win-titlebar-controls">
            <button type="button" className="win-titlebar-btn" onClick={onClose} disabled={busy}>X</button>
          </div>
        </div>

        <div style={{ background: 'var(--win-face)', padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '11px' }}>
          {!confirmedSelection ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Marque uma ou mais notas para atualizar juntas:</span>
                <button type="button" className="btn" style={{ fontSize: '10px', padding: '1px 6px' }} onClick={() => setSelectedIds(selectedIds.length === items.length ? [] : items.map(i => i.id))}>
                  {selectedIds.length === items.length ? 'Desmarcar todas' : 'Selecionar todas'}
                </button>
              </div>
              <div className="win-inset" style={{ background: '#fff', padding: '6px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {items.map(item => (
                  <label key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 6px', cursor: 'pointer' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <input type="checkbox" checked={selectedIds.includes(item.id)} onChange={() => toggleId(item.id)} />
                      <strong>NF {item.number}</strong> ({item.model})
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                      <span>{formatBRL(item.grossValue)}</span>
                      <strong style={{ color: item.paid ? '#006000' : '#a00000' }}>{item.paid ? 'Pago' : 'Não paga'}</strong>
                    </span>
                  </label>
                ))}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Total selecionado: <strong>{formatBRL(totalSelected)}</strong></span>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button type="button" className="btn" onClick={() => setConfirmedSelection(true)} disabled={selected.length === 0} style={{ fontWeight: 'bold' }}>
                    Continuar ({selected.length})
                  </button>
                  <button type="button" className="btn" onClick={onClose}>Cancelar</button>
                </div>
              </div>
            </>
          ) : !allPaid ? (
            <>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                <CheckCircle2 size={24} style={{ color: '#006000', flexShrink: 0 }} />
                <div>
                  Deseja anexar um <strong>comprovante de pagamento</strong> (PDF ou imagem) para <strong>{labelNums}</strong> ({formatBRL(totalSelected)}) agora?
                  {selected.length > 1 && <div style={{ fontSize: '10px', color: '#444', marginTop: '4px' }}>O mesmo arquivo será vinculado às {selected.length} notas selecionadas.</div>}
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px', flexWrap: 'wrap' }}>
                <button type="button" className="btn" onClick={handleMarkPaidWithReceipt} disabled={busy} style={{ fontWeight: 'bold', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <FileUp size={12} /> Sim, buscar arquivo
                </button>
                <button type="button" className="btn" onClick={handleMarkPaidOnly} disabled={busy}>Não, só marcar Pago</button>
                <button type="button" className="btn" onClick={onClose} disabled={busy}>Cancelar</button>
              </div>
            </>
          ) : (
            <>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                <AlertTriangle size={24} style={{ color: '#806000', flexShrink: 0 }} />
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <div><strong>{labelNums}</strong> já estava(m) marcada(s) como <strong>Paga(s)</strong>. Deseja realmente alterar para <strong>Não paga</strong>?</div>
                  {anyReceipt && (
                    <div className="win-inset" style={{ background: '#fff8e1', padding: '6px 8px', fontSize: '10.5px', color: '#5c4300' }}>
                      Atenção: há <strong>comprovante anexado</strong>. Escolha se deseja mantê-lo, removê-lo ou alterá-lo.
                      <div style={{ fontSize: '9.5px', marginTop: '2px' }}>O arquivo só será apagado do disco se nenhuma outra nota ainda o utilizar.</div>
                    </div>
                  )}
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px', flexWrap: 'wrap' }}>
                {anyReceipt ? (
                  <>
                    <button type="button" className="btn" onClick={handleMarkUnpaidKeepReceipt} disabled={busy} style={{ fontWeight: 'bold' }}>Manter comprovante</button>
                    <button type="button" className="btn" onClick={handleMarkUnpaidRemoveReceipt} disabled={busy} style={{ color: 'var(--color-error)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Trash2 size={11} /> Remover arquivo
                    </button>
                    <button type="button" className="btn" onClick={handleReplaceReceipt} disabled={busy} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <FileUp size={11} /> Alterar comprovante
                    </button>
                  </>
                ) : (
                  <button type="button" className="btn" onClick={handleMarkUnpaidKeepReceipt} disabled={busy} style={{ fontWeight: 'bold' }}>Sim, marcar Não paga</button>
                )}
                <button type="button" className="btn" onClick={onClose} disabled={busy}>Cancelar</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
