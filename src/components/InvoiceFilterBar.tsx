import React, { useState } from 'react';
import { Filter, Maximize2, Minimize2, Plus, RotateCcw, X } from 'lucide-react';
import { InvoiceSimpleDateTab } from './InvoiceSimpleDateTab';
import {
  DATE_FILTER_FIELDS,
  EMPTY_SIMPLE_DATE,
  getFieldDef,
  hasActiveSimpleDate,
  INVOICE_FILTER_FIELDS,
  InvoiceFilterField,
  InvoiceFilterOp,
  InvoiceFilterRule,
  InvoiceSimpleDateFilter,
  NUMBER_OPS,
  TEXT_OPS,
} from '../utils/invoiceFilters';

interface InvoiceFilterBarProps {
  rules: InvoiceFilterRule[];
  mode: 'all' | 'any';
  simpleDate: InvoiceSimpleDateFilter;
  totalCount: number;
  matchedCount: number;
  onChangeRules: (rules: InvoiceFilterRule[]) => void;
  onChangeMode: (mode: 'all' | 'any') => void;
  onChangeSimpleDate: (next: InvoiceSimpleDateFilter) => void;
}

const makeRule = (field: InvoiceFilterField = 'grossValue', op: InvoiceFilterOp = 'gt', value = ''): InvoiceFilterRule => ({
  id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  field,
  op,
  value,
});

export const InvoiceFilterBar: React.FC<InvoiceFilterBarProps> = ({
  rules,
  mode,
  simpleDate,
  totalCount,
  matchedCount,
  onChangeRules,
  onChangeMode,
  onChangeSimpleDate,
}) => {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'simple' | 'dynamic'>('simple');
  const [isExpanded, setIsExpanded] = useState(false);

  const simpleActive = hasActiveSimpleDate(simpleDate);
  const dynamicActiveCount = rules.filter(r => r.value.trim() !== '').length;
  const activeCount = dynamicActiveCount + (simpleActive ? 1 : 0);
  const availableFields = simpleActive
    ? INVOICE_FILTER_FIELDS.filter(f => !DATE_FILTER_FIELDS.includes(f.key))
    : INVOICE_FILTER_FIELDS;

  const updateSimpleDate = (patch: Partial<InvoiceSimpleDateFilter>) => {
    const next = { ...simpleDate, ...patch };
    onChangeSimpleDate(next);
    if (hasActiveSimpleDate(next)) {
      const cleaned = rules.filter(r => !DATE_FILTER_FIELDS.includes(r.field));
      if (cleaned.length !== rules.length) onChangeRules(cleaned);
    }
  };

  const updateRule = (id: string, patch: Partial<InvoiceFilterRule>) => {
    onChangeRules(
      rules.map(r => {
        if (r.id !== id) return r;
        const next = { ...r, ...patch };
        if (patch.field && patch.field !== r.field) {
          const def = getFieldDef(patch.field);
          next.op = def.type === 'number' ? 'gt' : 'contains';
        }
        return next;
      })
    );
  };

  const clearAll = () => {
    onChangeSimpleDate(EMPTY_SIMPLE_DATE);
    onChangeRules([]);
  };

  const tabBtnStyle = (active: boolean): React.CSSProperties => ({
    height: '24px',
    padding: '0 12px',
    fontSize: '11px',
    fontWeight: active ? 'bold' : 'normal',
    background: active ? 'var(--win-select-bg)' : undefined,
    color: active ? 'var(--win-select-fg)' : undefined,
  });

  const addPreset = (field: InvoiceFilterField, op: InvoiceFilterOp, value: string) => {
    onChangeRules([...rules, makeRule(field, op, value)]);
  };

  return (
    <div style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
        <button
          type="button"
          className="btn"
          onClick={() => setOpen(prev => !prev)}
          style={{
            height: '26px',
            padding: '0 10px',
            fontWeight: open || activeCount > 0 ? 'bold' : 'normal',
            background: activeCount > 0 ? 'var(--win-select-bg)' : undefined,
            color: activeCount > 0 ? 'var(--win-select-fg)' : undefined,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
          }}
        >
          <Filter size={12} /> Filtros{activeCount > 0 ? ` (${activeCount})` : ''}
        </button>

        {activeCount > 0 && (
          <button type="button" className="btn" onClick={clearAll} style={{ height: '26px', padding: '0 8px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <RotateCcw size={11} /> Limpar filtros
          </button>
        )}

        <span style={{ fontSize: '10.5px', color: 'var(--text-secondary)', marginLeft: 'auto' }}>
          Mostrando <strong>{matchedCount}</strong> de <strong>{totalCount}</strong> notas
        </span>
      </div>

      {open && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.3)', zIndex: 9999, display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '16px' }}>
          <div className="win-window" style={{ width: isExpanded ? '94vw' : '640px', height: isExpanded ? '88vh' : undefined, maxWidth: '96vw', maxHeight: '90vh', display: 'flex', flexDirection: 'column', padding: '3px', boxShadow: '2px 2px 10px rgba(0,0,0,0.4)' }}>
            <div className="win-titlebar">
              <span className="win-titlebar-text" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Filter size={12} /> Filtros — Notas Fiscais
              </span>
              <div className="win-titlebar-controls">
                <button type="button" className="win-titlebar-btn" onClick={() => setIsExpanded(prev => !prev)} title={isExpanded ? 'Restaurar' : 'Maximizar'}>
                  {isExpanded ? <Minimize2 size={10} /> : <Maximize2 size={10} />}
                </button>
                <button type="button" className="win-titlebar-btn" onClick={() => setOpen(false)}>X</button>
              </div>
            </div>

            <div style={{ background: 'var(--win-face)', padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px', flex: 1, minHeight: 0 }}>
              <div style={{ display: 'flex', gap: '4px', alignItems: 'center', borderBottom: '1px solid var(--win-shadow-light)', paddingBottom: '8px' }}>
                <button type="button" className="btn" style={tabBtnStyle(tab === 'simple')} onClick={() => setTab('simple')}>
                  Filtro Simples{simpleActive ? ' •' : ''}
                </button>
                <button type="button" className="btn" style={tabBtnStyle(tab === 'dynamic')} onClick={() => setTab('dynamic')}>
                  Filtro Dinâmico{dynamicActiveCount > 0 ? ` (${dynamicActiveCount})` : ''}
                </button>
              </div>

              {tab === 'simple' ? (
                <InvoiceSimpleDateTab
                  simpleDate={simpleDate}
                  simpleActive={simpleActive}
                  onChange={updateSimpleDate}
                  onClear={() => onChangeSimpleDate(EMPTY_SIMPLE_DATE)}
                />
              ) : (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px' }}>
                      <strong>Corresponder a:</strong>
                      <select className="form-input" value={mode} onChange={e => onChangeMode(e.target.value as 'all' | 'any')} style={{ height: '24px', width: '165px', fontSize: '10.5px' }}>
                        <option value="all">Todas as regras (E)</option>
                        <option value="any">Qualquer regra (OU)</option>
                      </select>
                    </div>
                    <button type="button" className="btn" onClick={() => onChangeRules([...rules, makeRule()])} style={{ height: '24px', padding: '0 10px', fontSize: '10.5px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Plus size={11} /> Adicionar regra
                    </button>
                  </div>
                  {simpleActive && (
                    <div style={{ fontSize: '10px', color: 'var(--color-primary)', background: '#eef4ff', border: '1px solid var(--color-secondary)', padding: '4px 8px' }}>
                      Período ativo no <strong>Filtro Simples</strong> ({simpleDate.field === 'competence' ? 'Competência' : 'Emissão'}: {simpleDate.from || '...'} até {simpleDate.to || '...'}). Campos de data foram ocultados aqui para evitar conflito.
                    </div>
                  )}
                  <div className="win-inset" style={{ background: '#fff', padding: '10px', flex: 1, minHeight: '140px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {rules.length === 0 ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '10.5px', color: '#444' }}>
                        <span>Nenhuma regra configurada. Clique em <strong>Adicionar regra</strong> ou use um atalho:</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <button type="button" className="btn" onClick={() => addPreset('paid', 'contains', 'nao pago')} style={{ height: '24px', padding: '0 8px', fontSize: '10px' }}>Não pagas</button>
                          <button type="button" className="btn" onClick={() => addPreset('grossValue', 'gt', '5000')} style={{ height: '24px', padding: '0 8px', fontSize: '10px' }}>Bruto &gt; R$ 5.000</button>
                          <button type="button" className="btn" onClick={() => addPreset('model', 'eq', 'HR.EXTRA')} style={{ height: '24px', padding: '0 8px', fontSize: '10px' }}>Modelo = HR.EXTRA</button>
                          <button type="button" className="btn" onClick={() => addPreset('federalTax', 'gt', '0')} style={{ height: '24px', padding: '0 8px', fontSize: '10px' }}>Com Tributo Federal</button>
                        </div>
                      </div>
                    ) : (
                      rules.map(rule => {
                        const def = getFieldDef(rule.field);
                        const ops = def.type === 'number' ? NUMBER_OPS : TEXT_OPS;
                        return (
                          <div key={rule.id} style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                            <select className="form-input" value={rule.field} onChange={e => updateRule(rule.id, { field: e.target.value as InvoiceFilterField })} style={{ height: '24px', width: '180px', fontSize: '10.5px' }}>
                              {availableFields.map(f => <option key={f.key} value={f.key}>{f.label}</option>)}
                            </select>
                            <select className="form-input" value={rule.op} onChange={e => updateRule(rule.id, { op: e.target.value as InvoiceFilterOp })} style={{ height: '24px', width: '110px', fontSize: '10.5px' }}>
                              {ops.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
                            </select>
                            <input type="text" className="form-input" value={rule.value} onChange={e => updateRule(rule.id, { value: e.target.value })} placeholder={def.placeholder} style={{ height: '24px', flex: '1 1 150px', minWidth: '120px', fontSize: '10.5px' }} />
                            <button type="button" className="btn" onClick={() => onChangeRules(rules.filter(r => r.id !== rule.id))} title="Remover regra" style={{ height: '24px', width: '24px', padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-error)' }}>
                              <X size={12} />
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '10.5px', color: '#333' }}>
                  Resultado: <strong>{matchedCount}</strong> de <strong>{totalCount}</strong> notas
                </span>
                <div style={{ display: 'flex', gap: '6px' }}>
                  {activeCount > 0 && (
                    <button type="button" className="btn" onClick={clearAll} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <RotateCcw size={11} /> Limpar tudo
                    </button>
                  )}
                  <button type="button" className="btn" onClick={() => setOpen(false)} style={{ fontWeight: 'bold' }}>
                    Aplicar e Fechar
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
