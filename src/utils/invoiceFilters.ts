import { DbInvoice } from './invoicesDb';

export type InvoiceFilterField =
  | 'number'
  | 'client'
  | 'cnpj'
  | 'model'
  | 'paid'
  | 'competence'
  | 'issueDate'
  | 'description'
  | 'accessKey'
  | 'grossValue'
  | 'taxRate'
  | 'taxValue'
  | 'netValue'
  | 'federalTax'
  | 'stateTax'
  | 'municipalTax';

export type InvoiceFilterOp = 'contains' | 'eq' | 'neq' | 'startsWith' | 'gt' | 'gte' | 'lt' | 'lte';

export interface InvoiceFilterRule {
  id: string;
  field: InvoiceFilterField;
  op: InvoiceFilterOp;
  value: string;
}

export interface InvoiceSimpleDateFilter {
  field: 'issueDate' | 'competence';
  from: string;
  to: string;
}

export const DATE_FILTER_FIELDS: InvoiceFilterField[] = ['issueDate', 'competence'];

export const EMPTY_SIMPLE_DATE: InvoiceSimpleDateFilter = {
  field: 'issueDate',
  from: '',
  to: '',
};

export const hasActiveSimpleDate = (simple?: InvoiceSimpleDateFilter): boolean =>
  Boolean(simple && (simple.from.trim() !== '' || simple.to.trim() !== ''));

export interface InvoiceFieldDef {
  key: InvoiceFilterField;
  label: string;
  type: 'text' | 'number';
  placeholder: string;
}

export const INVOICE_FILTER_FIELDS: InvoiceFieldDef[] = [
  { key: 'grossValue', label: 'Valor Bruto (R$)', type: 'number', placeholder: 'ex: 5000' },
  { key: 'netValue', label: 'Valor Líquido (R$)', type: 'number', placeholder: 'ex: 4500' },
  { key: 'taxValue', label: 'Imposto Total (R$)', type: 'number', placeholder: 'ex: 250' },
  { key: 'taxRate', label: 'Alíquota ISSQN (%)', type: 'number', placeholder: 'ex: 5' },
  { key: 'municipalTax', label: 'Tributo Municipal (R$)', type: 'number', placeholder: 'ex: 200' },
  { key: 'federalTax', label: 'Tributo Federal (R$)', type: 'number', placeholder: 'ex: 0' },
  { key: 'stateTax', label: 'Tributo Estadual (R$)', type: 'number', placeholder: 'ex: 0' },
  { key: 'number', label: 'Nº da NF', type: 'text', placeholder: 'ex: 74' },
  { key: 'client', label: 'Cliente', type: 'text', placeholder: 'ex: Nestlé' },
  { key: 'cnpj', label: 'CNPJ', type: 'text', placeholder: 'ex: 60.409' },
  { key: 'model', label: 'Modelo', type: 'text', placeholder: 'HR.MENSAL ou HR.EXTRA' },
  { key: 'paid', label: 'Situação (Pago)', type: 'text', placeholder: 'pago ou nao pago' },
  { key: 'competence', label: 'Competência', type: 'text', placeholder: 'ex: 2025-12' },
  { key: 'issueDate', label: 'Data Emissão', type: 'text', placeholder: 'ex: 2025-12-10' },
  { key: 'description', label: 'Descrição', type: 'text', placeholder: 'palavra-chave' },
  { key: 'accessKey', label: 'Chave de Acesso', type: 'text', placeholder: 'trecho da chave' },
];

export const TEXT_OPS: { key: InvoiceFilterOp; label: string }[] = [
  { key: 'contains', label: 'contém' },
  { key: 'eq', label: 'igual a' },
  { key: 'neq', label: 'diferente de' },
  { key: 'startsWith', label: 'começa com' },
];

export const NUMBER_OPS: { key: InvoiceFilterOp; label: string }[] = [
  { key: 'gt', label: '>' },
  { key: 'gte', label: '≥' },
  { key: 'lt', label: '<' },
  { key: 'lte', label: '≤' },
  { key: 'eq', label: '=' },
  { key: 'neq', label: '≠' },
];

export const getFieldDef = (field: InvoiceFilterField): InvoiceFieldDef =>
  INVOICE_FILTER_FIELDS.find(f => f.key === field) ?? INVOICE_FILTER_FIELDS[0];

const parseFilterNumber = (raw: string): number | null => {
  const cleaned = raw.replace(/[R$\s%]/g, '').trim();
  if (!cleaned) return null;
  const normalized = cleaned.includes(',') ? cleaned.replace(/\./g, '').replace(',', '.') : cleaned;
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
};

const getInvoiceNumericValue = (inv: DbInvoice, field: InvoiceFilterField): number => {
  const hasBreakdown = (inv.federalTax ?? 0) > 0 || (inv.stateTax ?? 0) > 0 || (inv.municipalTax ?? 0) > 0;
  switch (field) {
    case 'grossValue': return inv.grossValue;
    case 'netValue': return inv.netValue;
    case 'taxValue': return inv.taxValue;
    case 'taxRate': return inv.taxRate;
    case 'federalTax': return inv.federalTax ?? 0;
    case 'stateTax': return inv.stateTax ?? 0;
    case 'municipalTax': return hasBreakdown ? (inv.municipalTax ?? 0) : inv.taxValue;
    default: return 0;
  }
};

const getInvoiceTextValue = (inv: DbInvoice, clientLabel: string, field: InvoiceFilterField): string => {
  switch (field) {
    case 'number': return inv.number;
    case 'client': return `${clientLabel} ${inv.companyName}`;
    case 'cnpj': return inv.companyCnpj;
    case 'model': return inv.model;
    case 'paid': return inv.paid ? 'pago paga sim' : 'nao pago não pago pendente aberto';
    case 'competence': return inv.competenceDate || inv.issueDate;
    case 'issueDate': return inv.issueDate;
    case 'description': return inv.description;
    case 'accessKey': return inv.accessKey;
    default: return '';
  }
};

const evaluateRule = (inv: DbInvoice, clientLabel: string, rule: InvoiceFilterRule): boolean => {
  const raw = rule.value.trim();
  if (!raw) return true;
  const def = getFieldDef(rule.field);

  if (def.type === 'number') {
    const target = parseFilterNumber(raw);
    if (target === null) return true;
    const actual = getInvoiceNumericValue(inv, rule.field);
    switch (rule.op) {
      case 'gt': return actual > target;
      case 'gte': return actual >= target;
      case 'lt': return actual < target;
      case 'lte': return actual <= target;
      case 'eq': return Math.abs(actual - target) < 0.005;
      case 'neq': return Math.abs(actual - target) >= 0.005;
      default: return true;
    }
  }

  const actual = getInvoiceTextValue(inv, clientLabel, rule.field).toLowerCase();
  const needle = raw.toLowerCase();
  switch (rule.op) {
    case 'contains': return actual.includes(needle);
    case 'eq': return actual.trim() === needle;
    case 'neq': return actual.trim() !== needle;
    case 'startsWith': return actual.startsWith(needle);
    default: return true;
  }
};

export const matchSimpleDate = (inv: DbInvoice, simple?: InvoiceSimpleDateFilter): boolean => {
  if (!simple || !hasActiveSimpleDate(simple)) return true;
  const from = simple.from.trim();
  const to = simple.to.trim();
  if (simple.field === 'competence') {
    const val = (inv.competenceDate || inv.issueDate).slice(0, 7);
    if (from && val < from.slice(0, 7)) return false;
    if (to && val > to.slice(0, 7)) return false;
    return true;
  }
  const val = (inv.issueDate || '').slice(0, 10);
  if (from && val < from.slice(0, 10)) return false;
  if (to && val > to.slice(0, 10)) return false;
  return true;
};

export const matchInvoiceRules = (
  inv: DbInvoice,
  clientLabel: string,
  rules: InvoiceFilterRule[],
  mode: 'all' | 'any'
): boolean => {
  const active = rules.filter(r => r.value.trim() !== '');
  if (active.length === 0) return true;
  return mode === 'all'
    ? active.every(r => evaluateRule(inv, clientLabel, r))
    : active.some(r => evaluateRule(inv, clientLabel, r));
};

export const matchInvoiceFilters = (
  inv: DbInvoice,
  clientLabel: string,
  rules: InvoiceFilterRule[],
  mode: 'all' | 'any',
  simple?: InvoiceSimpleDateFilter
): boolean => matchSimpleDate(inv, simple) && matchInvoiceRules(inv, clientLabel, rules, mode);
