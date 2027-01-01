import React from 'react';
import { DatePicker } from './DatePicker';
import { EMPTY_SIMPLE_DATE, InvoiceSimpleDateFilter } from '../utils/invoiceFilters';

interface InvoiceSimpleDateTabProps {
  simpleDate: InvoiceSimpleDateFilter;
  simpleActive: boolean;
  onChange: (patch: Partial<InvoiceSimpleDateFilter>) => void;
  onClear: () => void;
}

export const InvoiceSimpleDateTab: React.FC<InvoiceSimpleDateTabProps> = ({
  simpleDate,
  simpleActive,
  onChange,
  onClear,
}) => (
  <div className="win-inset" style={{ background: '#fff', padding: '12px', flex: 1, minHeight: '140px', display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '11px' }}>
    <div style={{ color: '#444' }}>
      Filtre por período de <strong>Data de Emissão</strong> ou <strong>Competência</strong> e, se quiser, combine com regras na aba <strong>Filtro Dinâmico</strong>.
    </div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px' }}>
      <label style={{ display: 'flex', flexDirection: 'column', gap: '3px', fontWeight: 'bold' }}>
        Base da data
        <select
          className="form-input"
          value={simpleDate.field}
          onChange={e => onChange({ field: e.target.value as 'issueDate' | 'competence', from: '', to: '' })}
          style={{ height: '26px', fontSize: '11px', fontWeight: 'normal' }}
        >
          <option value="issueDate">Data de Emissão</option>
          <option value="competence">Competência (Mês)</option>
        </select>
      </label>
      <label style={{ display: 'flex', flexDirection: 'column', gap: '3px', fontWeight: 'bold' }}>
        De
        {simpleDate.field === 'competence' ? (
          <input type="month" className="form-input" value={simpleDate.from} onChange={e => onChange({ from: e.target.value })} style={{ height: '26px', fontSize: '11px', fontWeight: 'normal' }} />
        ) : (
          <DatePicker value={simpleDate.from} onChange={val => onChange({ from: val })} />
        )}
      </label>
      <label style={{ display: 'flex', flexDirection: 'column', gap: '3px', fontWeight: 'bold' }}>
        Até
        {simpleDate.field === 'competence' ? (
          <input type="month" className="form-input" value={simpleDate.to} onChange={e => onChange({ to: e.target.value })} style={{ height: '26px', fontSize: '11px', fontWeight: 'normal' }} />
        ) : (
          <DatePicker value={simpleDate.to} onChange={val => onChange({ to: val })} />
        )}
      </label>
    </div>
    {simpleActive && (
      <div style={{ fontSize: '10px', color: 'var(--color-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
        <span>Regras de data no Filtro Dinâmico ficam bloqueadas enquanto este período estiver ativo.</span>
        <button type="button" className="btn" onClick={() => onClear()} data-empty={EMPTY_SIMPLE_DATE.field} style={{ fontSize: '10px', padding: '1px 8px' }}>Limpar data</button>
      </div>
    )}
  </div>
);
