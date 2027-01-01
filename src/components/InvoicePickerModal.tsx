import React from 'react';
import { DbInvoice } from '../utils/invoicesDb';
import { formatBRL } from '../utils/invoiceStats';

interface InvoicePickerModalProps {
  mode: 'edit' | 'delete';
  items: DbInvoice[];
  onSelect: (invoice: DbInvoice) => void;
  onClose: () => void;
}

export const InvoicePickerModal: React.FC<InvoicePickerModalProps> = ({
  mode,
  items,
  onSelect,
  onClose,
}) => (
  <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.2)', zIndex: 10000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
    <div className="win-window" style={{ width: '360px', padding: '3px', boxShadow: '2px 2px 10px rgba(0,0,0,0.35)' }}>
      <div className="win-titlebar">
        <span className="win-titlebar-text">{mode === 'edit' ? 'Selecione a nota para alterar' : 'Selecione a nota para excluir'}</span>
        <div className="win-titlebar-controls">
          <button type="button" className="win-titlebar-btn" onClick={onClose}>X</button>
        </div>
      </div>
      <div style={{ background: 'var(--win-face)', padding: '12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
        {items.map(inv => (
          <button
            key={inv.id}
            type="button"
            className="btn"
            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 10px', width: '100%' }}
            onClick={() => onSelect(inv)}
          >
            <span><strong>NF {inv.number}</strong> ({inv.model})</span>
            <span>{formatBRL(inv.grossValue)}</span>
          </button>
        ))}
        <button type="button" className="btn" onClick={onClose} style={{ marginTop: '4px', alignSelf: 'flex-end' }}>Cancelar</button>
      </div>
    </div>
  </div>
);
