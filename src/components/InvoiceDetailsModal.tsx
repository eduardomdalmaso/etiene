import React, { useEffect, useState } from 'react';
import { ExternalLink, FileText, FileUp, Maximize2, Minimize2, Trash2 } from 'lucide-react';
import { DbClient, DbInvoice, openInvoicePdf, openReceiptFile, pickAndCopyReceipt, readInvoicePdfBlobUrl, removeReceiptFile } from '../utils/invoicesDb';
import { formatBRL } from '../utils/invoiceStats';
import { useMessageBox } from '../contexts/MessageBoxContext';

interface InvoiceDetailsModalProps {
  invoices: DbInvoice[];
  client?: DbClient;
  onUpdate?: (invoice: DbInvoice, logMessage: string) => void;
  onDelete: (invoice: DbInvoice) => void;
  onClose: () => void;
}

const formatDateBR = (iso: string): string => {
  const parts = iso.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : iso || '-';
};

const formatMonthBR = (iso: string): string => {
  const parts = iso.split('-');
  return parts.length >= 2 ? `${parts[1]}/${parts[0]}` : iso || '-';
};

export const InvoiceDetailsModal: React.FC<InvoiceDetailsModalProps> = ({
  invoices,
  client,
  onUpdate,
  onDelete,
  onClose,
}) => {
  const { showMessage } = useMessageBox();
  const [selectedId, setSelectedId] = useState<number>(invoices[0]?.id ?? 0);
  const [isExpanded, setIsExpanded] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const active = invoices.find(i => i.id === selectedId) ?? invoices[0];

  useEffect(() => {
    if (active && active.id !== selectedId) setSelectedId(active.id);
  }, [invoices, active, selectedId]);

  useEffect(() => {
    let activeFlag = true;
    let createdUrl: string | null = null;
    setPdfUrl(null);
    setPdfError(null);

    if (!active?.pdfPath) return;

    readInvoicePdfBlobUrl(active.pdfPath)
      .then((url) => {
        if (!activeFlag) {
          URL.revokeObjectURL(url);
          return;
        }
        createdUrl = url;
        setPdfUrl(url);
      })
      .catch((err) => {
        if (activeFlag) setPdfError(err instanceof Error ? err.message : String(err));
      });

    return () => {
      activeFlag = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [active?.id, active?.pdfPath]);

  if (!active) return null;

  const handleOpenExternal = async () => {
    if (!active.pdfPath) return;
    try {
      await openInvoicePdf(active.pdfPath);
    } catch (err) {
      showMessage(`Erro ao abrir PDF: ${err instanceof Error ? err.message : String(err)}`, 'error', 'Abrir PDF');
    }
  };

  const handleReceiptAction = async (mode: 'open' | 'attach' | 'remove') => {
    try {
      if (mode === 'open' && active.receiptPath) {
        await openReceiptFile(active.receiptPath);
      } else if (mode === 'attach') {
        const year = active.issueDate.slice(0, 4) || String(new Date().getFullYear());
        const path = await pickAndCopyReceipt(year, active.number);
        if (path) onUpdate?.({ ...active, receiptPath: path }, `Comprovante da NF ${active.number} anexado/alterado.`);
      } else if (mode === 'remove' && active.receiptPath) {
        await removeReceiptFile(active.receiptPath);
        onUpdate?.({ ...active, receiptPath: '' }, `Comprovante da NF ${active.number} removido.`);
      }
    } catch (err) {
      showMessage(`Erro no comprovante: ${err instanceof Error ? err.message : String(err)}`, 'error', 'Comprovante');
    }
  };

  const hasBreakdown =
    (active.federalTax ?? 0) > 0 || (active.stateTax ?? 0) > 0 || (active.municipalTax ?? 0) > 0;
  const federalTax = active.federalTax ?? 0;
  const stateTax = active.stateTax ?? 0;
  const municipalTax = hasBreakdown ? (active.municipalTax ?? 0) : active.taxValue;

  const sectionTitleStyle: React.CSSProperties = {
    fontSize: '9.5px',
    fontWeight: 'bold',
    color: '#000080',
    textTransform: 'uppercase',
    borderBottom: '1px solid #d4d0c8',
    paddingBottom: '2px',
    marginBottom: '4px',
  };

  return (
    <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.35)', zIndex: 9999, display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '16px' }}>
      <div className="win-window" style={{ width: isExpanded ? '96vw' : '780px', height: isExpanded ? '94vh' : '88vh', maxWidth: '98vw', maxHeight: '96vh', display: 'flex', flexDirection: 'column', padding: '3px', boxShadow: '2px 2px 10px rgba(0,0,0,0.4)' }}>
        <div className="win-titlebar">
          <span className="win-titlebar-text" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <FileText size={12} /> Notas Fiscais — {formatMonthBR(active.competenceDate || active.issueDate)}
          </span>
          <div className="win-titlebar-controls">
            <button type="button" className="win-titlebar-btn" onClick={() => setIsExpanded(prev => !prev)} title={isExpanded ? 'Restaurar' : 'Maximizar'}>
              {isExpanded ? <Minimize2 size={10} /> : <Maximize2 size={10} />}
            </button>
            <button type="button" className="win-titlebar-btn" onClick={onClose}>X</button>
          </div>
        </div>

        <div style={{ background: 'var(--win-face)', padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px', flex: 1, minHeight: 0 }}>
          {invoices.length > 1 && (
            <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
              {invoices.map(inv => {
                const isSelected = inv.id === active.id;
                return (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => setSelectedId(inv.id)}
                    className="btn"
                    style={{
                      height: '24px',
                      padding: '0 10px',
                      fontSize: '10.5px',
                      fontWeight: isSelected ? 'bold' : 'normal',
                      background: isSelected ? 'var(--win-select-bg)' : undefined,
                      color: isSelected ? 'var(--win-select-fg)' : undefined,
                    }}
                  >
                    NF {inv.number} — {inv.model}
                  </button>
                );
              })}
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: isExpanded ? 'row' : 'column', gap: '8px', flex: 1, minHeight: 0 }}>
            <div className="win-inset" style={{
              background: '#fff',
              padding: '10px 12px',
              display: isExpanded ? 'flex' : 'grid',
              flexDirection: isExpanded ? 'column' : undefined,
              gridTemplateColumns: isExpanded ? undefined : 'repeat(auto-fit, minmax(210px, 1fr))',
              width: isExpanded ? '290px' : undefined,
              flexShrink: 0,
              overflowY: 'auto',
              gap: '10px',
              fontSize: '10.5px',
              color: '#000',
            }}>
              <div>
                <div style={sectionTitleStyle}>Identificação</div>
                <div><strong>Nº da NF:</strong> {active.number}</div>
                <div><strong>Modelo:</strong> {active.model}</div>
                <div><strong>Situação:</strong> <strong style={{ color: active.paid ? '#006000' : '#a00000' }}>{active.paid ? 'Paga' : 'Não paga'}</strong></div>
                <div><strong>Comprovante:</strong> {active.receiptPath ? <span style={{ color: '#006000' }}>Anexado</span> : '—'}</div>
                <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', margin: '3px 0' }}>
                  {active.receiptPath && (
                    <button type="button" className="btn" onClick={() => handleReceiptAction('open')} style={{ fontSize: '9.5px', padding: '1px 6px' }}>Abrir</button>
                  )}
                  <button type="button" className="btn" onClick={() => handleReceiptAction('attach')} style={{ fontSize: '9.5px', padding: '1px 6px', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                    <FileUp size={9} /> {active.receiptPath ? 'Alterar' : 'Anexar'}
                  </button>
                  {active.receiptPath && (
                    <button type="button" className="btn" onClick={() => handleReceiptAction('remove')} style={{ fontSize: '9.5px', padding: '1px 6px', color: 'var(--color-error)' }}>Remover</button>
                  )}
                </div>
                <div><strong>Competência:</strong> {formatMonthBR(active.competenceDate)}</div>
                <div><strong>Emissão:</strong> {formatDateBR(active.issueDate)}</div>
                {active.accessKey && (
                  <div style={{ marginTop: '3px', fontSize: '9px', fontFamily: 'Courier New, monospace', wordBreak: 'break-all', color: '#444' }}>
                    <strong>Chave:</strong> {active.accessKey}
                  </div>
                )}
              </div>

              <div>
                <div style={sectionTitleStyle}>Cliente / Tomador</div>
                <div><strong>Nome:</strong> {client?.name || active.companyName || '-'}</div>
                <div><strong>CNPJ:</strong> {active.companyCnpj || client?.cnpj || '-'}</div>
                {client?.cityState && <div><strong>Localidade:</strong> {client.cityState}</div>}
              </div>

              <div>
                <div style={sectionTitleStyle}>Valores</div>
                <div><strong>Bruto:</strong> {formatBRL(active.grossValue)}</div>
                <div><strong>Alíquota ISSQN:</strong> {active.taxRate.toFixed(2)}%</div>
                <div><strong>Imposto:</strong> <span style={{ color: '#a00000' }}>{formatBRL(active.taxValue)}</span></div>
                <div><strong>Líquido:</strong> <strong style={{ color: '#006000' }}>{formatBRL(active.netValue)}</strong></div>
              </div>

              <div>
                <div style={sectionTitleStyle}>Totais Aproximados dos Tributos</div>
                <div><strong>Federais:</strong> {federalTax > 0 ? formatBRL(federalTax) : '--'}</div>
                <div><strong>Estaduais:</strong> {stateTax > 0 ? formatBRL(stateTax) : '--'}</div>
                <div><strong>Municipais:</strong> <span style={{ color: municipalTax > 0 ? '#a00000' : '#444' }}>{municipalTax > 0 ? formatBRL(municipalTax) : '--'}</span></div>
              </div>

              {active.description && (
                <div style={{ gridColumn: isExpanded ? undefined : '1 / -1' }}>
                  <div style={sectionTitleStyle}>Descrição do Serviço</div>
                  <div style={{ whiteSpace: 'pre-wrap' }}>{active.description}</div>
                </div>
              )}
            </div>

            <div className="win-inset" style={{ flex: 1, minWidth: 0, minHeight: '220px', height: isExpanded ? '100%' : undefined, background: '#525659', display: 'flex', justifyContent: 'center', alignItems: 'center', overflow: 'hidden' }}>
              {!active.pdfPath ? (
                <span style={{ color: '#fff', fontSize: '11px' }}>Esta nota fiscal não possui arquivo PDF vinculado.</span>
              ) : pdfError ? (
                <span style={{ color: '#ffcccc', fontSize: '11px', padding: '12px' }}>Erro ao carregar PDF: {pdfError}</span>
              ) : pdfUrl ? (
                <iframe
                  key={`${active.id}-${isExpanded}`}
                  title={`PDF NF ${active.number}`}
                  src={`${pdfUrl}#view=FitH`}
                  style={{ width: '100%', height: '100%', border: 'none', background: '#fff' }}
                />
              ) : (
                <span style={{ color: '#fff', fontSize: '11px' }}>Carregando PDF...</span>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button type="button" className="btn" onClick={handleOpenExternal} disabled={!active.pdfPath} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <ExternalLink size={12} /> Abrir PDF externo
              </button>
              <button type="button" className="btn" onClick={() => onDelete(active)} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--color-error)' }}>
                <Trash2 size={12} /> Excluir NF {active.number}
              </button>
            </div>
            <button type="button" className="btn" onClick={onClose}>Fechar</button>
          </div>
        </div>
      </div>
    </div>
  );
};
