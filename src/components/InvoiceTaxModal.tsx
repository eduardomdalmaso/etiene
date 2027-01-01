import React, { useState } from 'react';
import { Maximize2, Minimize2, Percent } from 'lucide-react';
import { DbInvoice } from '../utils/invoicesDb';
import { formatBRL } from '../utils/invoiceStats';

interface InvoiceTaxModalProps {
  monthLabel: string;
  clientLabel: string;
  invoices: DbInvoice[];
  onClose: () => void;
}

export const InvoiceTaxModal: React.FC<InvoiceTaxModalProps> = ({
  monthLabel,
  clientLabel,
  invoices,
  onClose,
}) => {
  const [selected, setSelected] = useState<'all' | number>('all');
  const [isExpanded, setIsExpanded] = useState(false);

  const scope = selected === 'all' ? invoices : invoices.filter(i => i.id === selected);
  const totalGross = scope.reduce((s, i) => s + i.grossValue, 0);
  const totalTax = scope.reduce((s, i) => s + i.taxValue, 0);
  const totalNet = scope.reduce((s, i) => s + i.netValue, 0);
  const hasBreakdown = (i: DbInvoice) =>
    (i.federalTax ?? 0) > 0 || (i.stateTax ?? 0) > 0 || (i.municipalTax ?? 0) > 0;
  const totalFederal = scope.reduce((s, i) => s + (i.federalTax ?? 0), 0);
  const totalState = scope.reduce((s, i) => s + (i.stateTax ?? 0), 0);
  const totalMunicipal = scope.reduce(
    (s, i) => s + (hasBreakdown(i) ? (i.municipalTax ?? 0) : i.taxValue),
    0
  );
  const effectiveRate = totalGross > 0 ? (totalTax / totalGross) * 100 : 0;
  const netPct = totalGross > 0 ? (totalNet / totalGross) * 100 : 0;

  return (
    <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.25)', zIndex: 9999, display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '16px' }}>
      <div className="win-window" style={{ width: isExpanded ? '94vw' : '560px', height: isExpanded ? '90vh' : undefined, maxWidth: '95vw', maxHeight: '92vh', display: 'flex', flexDirection: 'column', padding: '3px', boxShadow: '2px 2px 10px rgba(0,0,0,0.35)' }}>
        <div className="win-titlebar">
          <span className="win-titlebar-text" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Percent size={12} /> Demonstrativo Econômico e Impostos — {monthLabel}
          </span>
          <div className="win-titlebar-controls">
            <button type="button" className="win-titlebar-btn" onClick={() => setIsExpanded(prev => !prev)} title={isExpanded ? 'Restaurar' : 'Maximizar'}>
              {isExpanded ? <Minimize2 size={10} /> : <Maximize2 size={10} />}
            </button>
            <button type="button" className="win-titlebar-btn" onClick={onClose}>X</button>
          </div>
        </div>

        <div style={{ background: 'var(--win-face)', padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px', flex: 1, minHeight: 0, overflowY: 'auto' }}>
          <div style={{ fontSize: '11px', color: '#000' }}>
            <strong>Cliente:</strong> {clientLabel} • <strong>Competência:</strong> {monthLabel}
          </div>

          <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setSelected('all')}
              className="btn"
              style={{
                height: '24px',
                padding: '0 10px',
                fontSize: '10.5px',
                fontWeight: selected === 'all' ? 'bold' : 'normal',
                background: selected === 'all' ? 'var(--win-select-bg)' : undefined,
                color: selected === 'all' ? 'var(--win-select-fg)' : undefined,
              }}
            >
              Todas ({invoices.length})
            </button>
            {invoices.map(inv => (
              <button
                key={inv.id}
                type="button"
                onClick={() => setSelected(inv.id)}
                className="btn"
                style={{
                  height: '24px',
                  padding: '0 10px',
                  fontSize: '10.5px',
                  fontWeight: selected === inv.id ? 'bold' : 'normal',
                  background: selected === inv.id ? 'var(--win-select-bg)' : undefined,
                  color: selected === inv.id ? 'var(--win-select-fg)' : undefined,
                }}
              >
                NF {inv.number} ({inv.model})
              </button>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
            <div className="win-inset" style={{ background: '#fff', padding: '8px 10px' }}>
              <div style={{ fontSize: '9.5px', color: '#555' }}>VALOR BRUTO</div>
              <div style={{ fontSize: '13px', fontWeight: 'bold', color: '#000080' }}>{formatBRL(totalGross)}</div>
            </div>
            <div className="win-inset" style={{ background: '#fff', padding: '8px 10px' }}>
              <div style={{ fontSize: '9.5px', color: '#555' }}>IMPOSTO (ISSQN {effectiveRate.toFixed(2)}%)</div>
              <div style={{ fontSize: '13px', fontWeight: 'bold', color: '#a00000' }}>{formatBRL(totalTax)}</div>
            </div>
            <div className="win-inset" style={{ background: '#fff', padding: '8px 10px' }}>
              <div style={{ fontSize: '9.5px', color: '#555' }}>VALOR LÍQUIDO ({netPct.toFixed(1)}%)</div>
              <div style={{ fontSize: '13px', fontWeight: 'bold', color: '#006000' }}>{formatBRL(totalNet)}</div>
            </div>
          </div>

          <div className="win-inset" style={{ background: '#fff', padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <div style={{ fontSize: '10px', fontWeight: 'bold', color: '#000' }}>Proporção Líquido vs. Imposto</div>
            <div className="win-progress-bar" style={{ height: '12px', display: 'flex' }}>
              <div style={{ width: `${netPct}%`, background: '#008000', height: '100%' }} title={`Líquido: ${netPct.toFixed(2)}%`} />
              <div style={{ width: `${effectiveRate}%`, background: '#a00000', height: '100%' }} title={`Imposto: ${effectiveRate.toFixed(2)}%`} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9.5px', color: '#555' }}>
              <span>Líquido: {netPct.toFixed(2)}%</span>
              <span>ISSQN: {effectiveRate.toFixed(2)}%</span>
            </div>
          </div>

          <div className="win-inset" style={{ background: '#fff', padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ fontSize: '10px', fontWeight: 'bold', color: '#000' }}>TOTAIS APROXIMADOS DOS TRIBUTOS</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', fontSize: '10.5px' }}>
              <div style={{ border: '1px solid #d4d0c8', padding: '5px 8px', background: '#f8f8f8' }}>
                <div style={{ fontSize: '9.5px', color: '#555' }}>Federais</div>
                <div style={{ fontWeight: 'bold', color: totalFederal > 0 ? '#a00000' : '#444' }}>
                  {totalFederal > 0 ? formatBRL(totalFederal) : '--'}
                </div>
              </div>
              <div style={{ border: '1px solid #d4d0c8', padding: '5px 8px', background: '#f8f8f8' }}>
                <div style={{ fontSize: '9.5px', color: '#555' }}>Estaduais</div>
                <div style={{ fontWeight: 'bold', color: totalState > 0 ? '#a00000' : '#444' }}>
                  {totalState > 0 ? formatBRL(totalState) : '--'}
                </div>
              </div>
              <div style={{ border: '1px solid #d4d0c8', padding: '5px 8px', background: '#f8f8f8' }}>
                <div style={{ fontSize: '9.5px', color: '#555' }}>Municipais</div>
                <div style={{ fontWeight: 'bold', color: totalMunicipal > 0 ? '#a00000' : '#444' }}>
                  {totalMunicipal > 0 ? formatBRL(totalMunicipal) : '--'}
                </div>
              </div>
            </div>
          </div>

          <div style={{ flex: 1, minHeight: '120px', overflowY: 'auto', background: '#fff', border: '2px solid', borderColor: 'var(--win-shadow-light) var(--win-highlight) var(--win-highlight) var(--win-shadow-light)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10.5px' }}>
              <thead>
                <tr style={{ background: 'var(--win-face)' }}>
                  <th style={{ padding: '5px 8px', textAlign: 'left' }}>Nota</th>
                  <th style={{ padding: '5px 8px', textAlign: 'left' }}>Modelo</th>
                  <th style={{ padding: '5px 8px', textAlign: 'right' }}>Bruto</th>
                  <th style={{ padding: '5px 8px', textAlign: 'right' }}>Alíquota</th>
                  <th style={{ padding: '5px 8px', textAlign: 'right' }}>ISSQN</th>
                  <th style={{ padding: '5px 8px', textAlign: 'right' }}>Líquido</th>
                </tr>
              </thead>
              <tbody>
                {scope.map(inv => (
                  <tr key={inv.id} style={{ borderBottom: '1px solid #eee' }}>
                    <td style={{ padding: '5px 8px', fontWeight: 'bold' }}>NF {inv.number}</td>
                    <td style={{ padding: '5px 8px' }}>{inv.model}</td>
                    <td style={{ padding: '5px 8px', textAlign: 'right' }}>{formatBRL(inv.grossValue)}</td>
                    <td style={{ padding: '5px 8px', textAlign: 'right' }}>{inv.taxRate.toFixed(2)}%</td>
                    <td style={{ padding: '5px 8px', textAlign: 'right', color: '#a00000' }}>{formatBRL(inv.taxValue)}</td>
                    <td style={{ padding: '5px 8px', textAlign: 'right', fontWeight: 'bold', color: '#006000' }}>{formatBRL(inv.netValue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={onClose}>Fechar</button>
          </div>
        </div>
      </div>
    </div>
  );
};
