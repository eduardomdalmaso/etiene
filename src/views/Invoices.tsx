import React, { useMemo, useState } from 'react';
import { Edit2, Eye, FileUp, Plus, Trash2 } from 'lucide-react';
import { InvoiceFormModal } from '../components/InvoiceFormModal';
import { InvoiceDetailsModal } from '../components/InvoiceDetailsModal';
import { InvoiceTaxModal } from '../components/InvoiceTaxModal';
import { InvoiceFilterBar } from '../components/InvoiceFilterBar';
import { InvoicePaymentDialog } from '../components/InvoicePaymentDialog';
import { InvoicePickerModal } from '../components/InvoicePickerModal';
import { EMPTY_SIMPLE_DATE, InvoiceFilterRule, InvoiceSimpleDateFilter, matchInvoiceFilters } from '../utils/invoiceFilters';
import { useMessageBox } from '../contexts/MessageBoxContext';
import { addLog } from '../utils/logger';
import { formatBRL } from '../utils/invoiceStats';
import {
  DbInvoice,
  getClients,
  getInvoices,
  normalizeCnpj,
  ParsedInvoicePdf,
  pickAndParseInvoicePdf,
  setInvoices as persistInvoices,
} from '../utils/invoicesDb';
import { readUiState, UI_KEYS, writeUiState } from '../utils/uiState';

const formatMonthBR = (iso: string): string => {
  const parts = iso.split('-');
  return parts.length >= 2 ? `${parts[1]}/${parts[0]}` : iso || '-';
};

interface MonthGroup {
  key: string;
  monthKey: string;
  clientId: number | null;
  clientLabel: string;
  mensal: DbInvoice[];
  extra: DbInvoice[];
  grossTotal: number;
  taxTotal: number;
  netTotal: number;
}

export const Invoices: React.FC = () => {
  const { showMessage, showConfirm } = useMessageBox();
  const [invoices, setInvoices] = useState<DbInvoice[]>(() => getInvoices());
  const [yearFilter, setYearFilter] = useState<string>(() => readUiState<string>(UI_KEYS.invoicesYear, 'all'));
  const [filterRules, setFilterRules] = useState<InvoiceFilterRule[]>([]);
  const [filterMode, setFilterMode] = useState<'all' | 'any'>('all');
  const [simpleDate, setSimpleDate] = useState<InvoiceSimpleDateFilter>(EMPTY_SIMPLE_DATE);
  const [modalOpen, setModalOpen] = useState(false);
  const [parsedPdf, setParsedPdf] = useState<ParsedInvoicePdf | null>(null);
  const [editingInvoice, setEditingInvoice] = useState<DbInvoice | null>(null);
  const [viewingGroupKey, setViewingGroupKey] = useState<string | null>(null);
  const [taxGroupKey, setTaxGroupKey] = useState<string | null>(null);
  const [pickerState, setPickerState] = useState<{ mode: 'edit' | 'delete'; items: DbInvoice[] } | null>(null);
  const [paymentItems, setPaymentItems] = useState<DbInvoice[] | null>(null);
  const [isParsing, setIsParsing] = useState(false);

  const clients = getClients();
  const years = Array.from(new Set(invoices.map(i => i.issueDate.slice(0, 4)).filter(Boolean))).sort().reverse();
  const getClientLabel = (inv: DbInvoice) => {
    const c = inv.clientId ? clients.find(x => x.id === inv.clientId) : undefined;
    return c?.name || inv.companyName || c?.shortName || '-';
  };

  const yearScoped = yearFilter === 'all' ? invoices : invoices.filter(i => i.issueDate.startsWith(yearFilter));
  const filtered = useMemo(
    () => yearScoped.filter(i => matchInvoiceFilters(i, getClientLabel(i), filterRules, filterMode, simpleDate)),
    [yearScoped, filterRules, filterMode, simpleDate, clients]
  );
  const sumGross = filtered.reduce((s, i) => s + i.grossValue, 0);
  const sumTax = filtered.reduce((s, i) => s + i.taxValue, 0);
  const sumNet = filtered.reduce((s, i) => s + i.netValue, 0);

  const groups = useMemo<MonthGroup[]>(() => {
    const map = new Map<string, MonthGroup>();
    for (const inv of filtered) {
      const monthKey = (inv.competenceDate || inv.issueDate).slice(0, 7);
      const clientKey = inv.clientId ? `c-${inv.clientId}` : normalizeCnpj(inv.companyCnpj) || inv.companyName;
      const key = `${monthKey}__${clientKey}`;
      let group = map.get(key);
      if (!group) {
        group = { key, monthKey, clientId: inv.clientId, clientLabel: getClientLabel(inv), mensal: [], extra: [], grossTotal: 0, taxTotal: 0, netTotal: 0 };
        map.set(key, group);
      }
      if (inv.model === 'HR.EXTRA') group.extra.push(inv);
      else group.mensal.push(inv);
      group.grossTotal += inv.grossValue;
      group.taxTotal += inv.taxValue;
      group.netTotal += inv.netValue;
    }
    return Array.from(map.values()).sort((a, b) => b.monthKey.localeCompare(a.monthKey));
  }, [filtered, clients]);

  const viewingGroup = viewingGroupKey ? groups.find(g => g.key === viewingGroupKey) : undefined;
  const viewingInvoices = viewingGroup ? [...viewingGroup.mensal, ...viewingGroup.extra] : [];
  const taxGroup = taxGroupKey ? groups.find(g => g.key === taxGroupKey) : undefined;
  const taxInvoices = taxGroup ? [...taxGroup.mensal, ...taxGroup.extra] : [];

  const handleYearChange = (val: string) => {
    setYearFilter(val);
    writeUiState(UI_KEYS.invoicesYear, val);
  };

  const handleImportPdf = async () => {
    setIsParsing(true);
    try {
      const parsed = await pickAndParseInvoicePdf();
      if (parsed) {
        setEditingInvoice(null);
        setParsedPdf(parsed);
        setModalOpen(true);
      }
    } catch (err) {
      showMessage(`Erro ao ler PDF: ${err instanceof Error ? err.message : String(err)}`, 'error', 'Importar PDF');
    } finally {
      setIsParsing(false);
    }
  };

  const handleSaveInvoice = (inv: DbInvoice) => {
    const exists = invoices.some(i => i.id === inv.id);
    const updated = (exists ? invoices.map(i => (i.id === inv.id ? inv : i)) : [inv, ...invoices])
      .sort((a, b) => b.issueDate.localeCompare(a.issueDate));
    setInvoices(updated);
    persistInvoices(updated);
    addLog('activity', `Nota Fiscal NF ${inv.number} ${exists ? 'alterada' : 'cadastrada'} (${inv.model} — ${formatBRL(inv.grossValue)}).`);
  };

  const handleDelete = async (inv: DbInvoice) => {
    const confirmed = await showConfirm(
      `Remover a NF ${inv.number} (${inv.model}) do sistema?\nO arquivo PDF salvo na pasta será mantido por segurança.`,
      'Remover Nota Fiscal',
      'warning'
    );
    if (!confirmed) return;
    const updated = invoices.filter(i => i.id !== inv.id);
    setInvoices(updated);
    persistInvoices(updated);
    addLog('activity', `Nota Fiscal NF ${inv.number} removida do registro (PDF mantido no disco).`);
    if (viewingInvoices.length <= 1) setViewingGroupKey(null);
  };

  const triggerRowAction = (mode: 'edit' | 'delete', g: MonthGroup) => {
    const items = [...g.mensal, ...g.extra];
    if (items.length === 1) {
      if (mode === 'edit') {
        setParsedPdf(null);
        setEditingInvoice(items[0]);
        setModalOpen(true);
      } else {
        handleDelete(items[0]);
      }
      return;
    }
    setPickerState({ mode, items });
  };

  const handleUpdateInvoice = (inv: DbInvoice, logMessage: string) => {
    const updated = invoices.map(i => (i.id === inv.id ? inv : i));
    setInvoices(updated);
    persistInvoices(updated);
    addLog('activity', logMessage);
  };

  const handleBatchUpdateInvoices = (changed: DbInvoice[], logMessage: string) => {
    const byId = new Map(changed.map(c => [c.id, c]));
    const updated = invoices.map(i => byId.get(i.id) ?? i);
    setInvoices(updated);
    persistInvoices(updated);
    addLog('activity', logMessage);
  };

  const renderPaidBadge = (g: MonthGroup) => {
    const items = [...g.mensal, ...g.extra];
    const paidList = items.filter(i => Boolean(i.paid));
    const paidCount = paidList.length;
    const allPaid = paidCount === items.length && items.length > 0;
    const partial = paidCount > 0 && paidCount < items.length;
    const label = allPaid ? 'Pago' : partial ? `${paidCount}/${items.length}` : 'Não paga';
    const color = allPaid ? '#006000' : partial ? '#806000' : '#a00000';
    const tooltip = partial
      ? `Pagas: ${paidList.map(i => `NF ${i.number}`).join(', ')} | Em aberto: ${items.filter(i => !i.paid).map(i => `NF ${i.number}`).join(', ')}`
      : 'Clique para gerenciar pagamento e comprovante';
    return (
      <button type="button" onClick={() => setPaymentItems(items)} title={tooltip} style={{ border: '1px solid ' + color, background: '#fff', color, fontSize: '9.5px', fontWeight: 'bold', padding: '1px 6px', cursor: 'pointer', whiteSpace: 'nowrap' }}>
        {label}
      </button>
    );
  };

  const renderNfBadges = (items: DbInvoice[], color: string) => {
    if (items.length === 0) return <span style={{ color: '#888', fontSize: '10px' }}>—</span>;
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
        {items.map(inv => (
          <div key={inv.id} style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', whiteSpace: 'nowrap' }}>
            <span style={{ fontSize: '9px', padding: '1px 4px', background: color, color: '#fff', fontWeight: 'bold' }}>NF {inv.number}</span>
            <span style={{ fontSize: '10.5px', fontWeight: 'bold' }}>{formatBRL(inv.grossValue)}</span>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', gap: '0.75rem', overflow: 'hidden' }}>
      <header style={{ flexShrink: 0, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '1rem', flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ fontSize: '1.75rem', fontWeight: 800 }}>Notas Fiscais</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '0.25rem' }}>
            Agrupadas por competência e cliente. Use os ícones em Ações para visualizar, alterar ou excluir.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          <select className="form-input" value={yearFilter} onChange={e => handleYearChange(e.target.value)} style={{ width: '90px', height: '28px' }}>
            <option value="all">Todos</option>
            {years.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
          <button type="button" className="btn" onClick={handleImportPdf} disabled={isParsing} style={{ height: '28px', padding: '0 10px', fontWeight: 'bold', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <FileUp size={14} /> {isParsing ? 'Lendo...' : 'Importar PDF'}
          </button>
          <button type="button" className="btn" onClick={() => { setParsedPdf(null); setEditingInvoice(null); setModalOpen(true); }} style={{ height: '28px', padding: '0 10px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Plus size={14} /> Nova NF
          </button>
        </div>
      </header>

      <InvoiceFilterBar
        rules={filterRules}
        mode={filterMode}
        simpleDate={simpleDate}
        totalCount={yearScoped.length}
        matchedCount={filtered.length}
        onChangeRules={setFilterRules}
        onChangeMode={setFilterMode}
        onChangeSimpleDate={setSimpleDate}
      />

      <div className="glass-panel" style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: 0, marginBottom: 0 }}>
        <div style={{ flex: 1, overflowY: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr>
                <th style={{ padding: '6px 8px', fontSize: '11px', width: '80px', textAlign: 'center' }}>Competência</th>
                <th style={{ padding: '6px 8px', fontSize: '11px' }}>Cliente</th>
                <th style={{ padding: '6px 8px', fontSize: '11px', width: '140px' }}>NF Mensal</th>
                <th style={{ padding: '6px 8px', fontSize: '11px', width: '140px' }}>NF Extra</th>
                <th style={{ padding: '6px 8px', fontSize: '11px', width: '100px', textAlign: 'right' }}>Total Bruto</th>
                <th style={{ padding: '6px 8px', fontSize: '11px', width: '100px', textAlign: 'right' }}>Imposto</th>
                <th style={{ padding: '6px 8px', fontSize: '11px', width: '100px', textAlign: 'right' }}>Líquido</th>
                <th style={{ padding: '6px 8px', fontSize: '11px', width: '78px', textAlign: 'center' }}>Pago</th>
                <th style={{ padding: '6px 8px', fontSize: '11px', width: '88px', textAlign: 'center' }}>Ações</th>
              </tr>
            </thead>
            <tbody>
              {groups.map(g => (
                <tr key={g.key} style={{ borderBottom: '1px solid var(--win-face)', verticalAlign: 'middle' }}>
                  <td style={{ padding: '6px 8px', fontSize: '11px', textAlign: 'center', fontWeight: 'bold' }}>{formatMonthBR(g.monthKey)}</td>
                  <td style={{ padding: '6px 8px', fontSize: '11px' }}>{g.clientLabel}</td>
                  <td style={{ padding: '6px 8px' }}>{renderNfBadges(g.mensal, '#000080')}</td>
                  <td style={{ padding: '6px 8px' }}>{renderNfBadges(g.extra, '#ff8000')}</td>
                  <td style={{ padding: '6px 8px', fontSize: '11px', textAlign: 'right', fontWeight: 'bold' }}>{formatBRL(g.grossTotal)}</td>
                  <td style={{ padding: '6px 8px', fontSize: '11px', textAlign: 'right' }}>
                    <button
                      type="button"
                      onClick={() => setTaxGroupKey(g.key)}
                      title="Clique para abrir o demonstrativo econômico e de impostos"
                      style={{
                        border: 'none',
                        background: 'transparent',
                        color: '#a00000',
                        fontSize: '11px',
                        cursor: 'pointer',
                        textDecoration: 'underline',
                        padding: 0,
                      }}
                    >
                      {formatBRL(g.taxTotal)}
                    </button>
                  </td>
                  <td style={{ padding: '6px 8px', fontSize: '11px', textAlign: 'right', fontWeight: 'bold', color: '#006000' }}>{formatBRL(g.netTotal)}</td>
                  <td style={{ padding: '6px 4px', textAlign: 'center' }}>{renderPaidBadge(g)}</td>
                  <td style={{ padding: '4px 6px', textAlign: 'center' }}>
                    <div style={{ display: 'inline-flex', gap: '4px' }}>
                      <button type="button" className="win-titlebar-btn" style={{ width: '20px', height: '20px' }} onClick={() => setViewingGroupKey(g.key)} title="Visualizar notas e PDFs do mês">
                        <Eye size={11} />
                      </button>
                      <button type="button" className="win-titlebar-btn" style={{ width: '20px', height: '20px' }} onClick={() => triggerRowAction('edit', g)} title="Alterar uma nota do mês">
                        <Edit2 size={10} />
                      </button>
                      <button type="button" className="win-titlebar-btn" style={{ width: '20px', height: '20px' }} onClick={() => triggerRowAction('delete', g)} title="Excluir uma nota do mês">
                        <Trash2 size={10} style={{ color: 'var(--color-error)' }} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {groups.length === 0 && (
                <tr><td colSpan={9} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>Nenhuma nota fiscal cadastrada.</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div style={{ flexShrink: 0, background: 'var(--win-face)', padding: '6px 12px', borderTop: '2px solid var(--win-shadow-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px', color: '#000', flexWrap: 'wrap', gap: '8px' }}>
          <span><strong>{groups.length}</strong> competência(s) • <strong>{filtered.length}</strong> nota(s)</span>
          <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
            <span>Bruto: <strong>{formatBRL(sumGross)}</strong></span>
            <span style={{ color: '#a00000' }}>Imposto: <strong>{formatBRL(sumTax)}</strong></span>
            <span style={{ color: '#006000' }}>Líquido: <strong>{formatBRL(sumNet)}</strong></span>
          </div>
        </div>
      </div>

      {pickerState && (
        <InvoicePickerModal
          mode={pickerState.mode}
          items={pickerState.items}
          onSelect={(inv) => {
            const mode = pickerState.mode;
            setPickerState(null);
            if (mode === 'edit') {
              setParsedPdf(null);
              setEditingInvoice(inv);
              setModalOpen(true);
            } else {
              handleDelete(inv);
            }
          }}
          onClose={() => setPickerState(null)}
        />
      )}

      {modalOpen && (
        <InvoiceFormModal
          initialPdf={parsedPdf}
          editingInvoice={editingInvoice}
          existingInvoices={invoices}
          onSave={handleSaveInvoice}
          onClose={() => { setModalOpen(false); setParsedPdf(null); setEditingInvoice(null); }}
        />
      )}

      {viewingGroup && viewingInvoices.length > 0 && (
        <InvoiceDetailsModal
          invoices={viewingInvoices}
          client={viewingGroup.clientId ? clients.find(c => c.id === viewingGroup.clientId) : undefined}
          onUpdate={handleUpdateInvoice}
          onDelete={handleDelete}
          onClose={() => setViewingGroupKey(null)}
        />
      )}

      {paymentItems && (
        <InvoicePaymentDialog items={paymentItems} allInvoices={invoices} onBatchUpdate={handleBatchUpdateInvoices} onClose={() => setPaymentItems(null)} />
      )}

      {taxGroup && taxInvoices.length > 0 && (
        <InvoiceTaxModal
          monthLabel={formatMonthBR(taxGroup.monthKey)}
          clientLabel={taxGroup.clientLabel}
          invoices={taxInvoices}
          onClose={() => setTaxGroupKey(null)}
        />
      )}
    </div>
  );
};
