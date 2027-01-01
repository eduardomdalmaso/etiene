import { DbActivity } from './database';
import { DbClient, DbInvoice } from './invoicesDb';

const MONTH_LABELS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

export const formatBRL = (value: number): string =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const activityDurationHours = (act: DbActivity): number => {
  const [sh, sm] = (act.startTime || '').split(':').map(Number);
  const [eh, em] = (act.endTime || '').split(':').map(Number);
  if ([sh, sm, eh, em].some(n => Number.isNaN(n))) return 0;
  let diff = (eh * 60 + em) - (sh * 60 + sm);
  if (diff < 0) diff += 24 * 60;
  return diff / 60;
};

export const computeInvoiceStats = (
  invoices: DbInvoice[],
  clients: DbClient[],
  yearFilter: string,
  activities: DbActivity[] = []
) => {
  const years = Array.from(
    new Set(invoices.map(i => i.issueDate.slice(0, 4)).filter(y => y.length === 4))
  ).sort();
  const activeYear = yearFilter && years.includes(yearFilter)
    ? yearFilter
    : years.length > 0
      ? years[years.length - 1]
      : String(new Date().getFullYear());

  const yearInvoices = invoices.filter(i => i.issueDate.startsWith(activeYear));

  const totalGross = yearInvoices.reduce((s, i) => s + i.grossValue, 0);
  const totalTax = yearInvoices.reduce((s, i) => s + i.taxValue, 0);
  const totalNet = yearInvoices.reduce((s, i) => s + i.netValue, 0);

  const paidInvoices = yearInvoices.filter(i => Boolean(i.paid));
  const pendingInvoices = yearInvoices.filter(i => !i.paid);
  const paidCount = paidInvoices.length;
  const pendingCount = pendingInvoices.length;
  const paidGross = paidInvoices.reduce((s, i) => s + i.grossValue, 0);
  const paidNet = paidInvoices.reduce((s, i) => s + i.netValue, 0);
  const pendingGross = pendingInvoices.reduce((s, i) => s + i.grossValue, 0);
  const pendingNet = pendingInvoices.reduce((s, i) => s + i.netValue, 0);

  const workedHours = activities
    .filter(a => (a.date || '').startsWith(activeYear))
    .reduce((s, a) => s + activityDurationHours(a), 0);
  const hourlyGross = workedHours > 0 ? totalGross / workedHours : 0;
  const hourlyNet = workedHours > 0 ? totalNet / workedHours : 0;

  const mensalTotal = yearInvoices.filter(i => i.model === 'HR.MENSAL').reduce((s, i) => s + i.grossValue, 0);
  const extraTotal = yearInvoices.filter(i => i.model === 'HR.EXTRA').reduce((s, i) => s + i.grossValue, 0);
  const mensalPct = totalGross > 0 ? Math.round((mensalTotal / totalGross) * 100) : 0;
  const extraPct = totalGross > 0 ? 100 - mensalPct : 0;

  const monthly = MONTH_LABELS.map((label, idx) => {
    const mm = String(idx + 1).padStart(2, '0');
    const items = yearInvoices.filter(i => i.issueDate.slice(5, 7) === mm);
    const mensal = items.filter(i => i.model === 'HR.MENSAL').reduce((s, i) => s + i.grossValue, 0);
    const extra = items.filter(i => i.model === 'HR.EXTRA').reduce((s, i) => s + i.grossValue, 0);
    return { month: label, mensal, extra, total: mensal + extra };
  });
  const maxMonthTotal = Math.max(...monthly.map(m => m.total), 1);

  const clientTotals = new Map<string, number>();
  for (const inv of yearInvoices) {
    const linked = inv.clientId ? clients.find(c => c.id === inv.clientId) : undefined;
    const label = linked?.shortName || linked?.name || inv.companyName || 'Sem cliente';
    clientTotals.set(label, (clientTotals.get(label) ?? 0) + inv.grossValue);
  }
  const byClient = Array.from(clientTotals.entries())
    .map(([name, total]) => ({
      name,
      total,
      pct: totalGross > 0 ? Math.round((total / totalGross) * 100) : 0,
    }))
    .sort((a, b) => b.total - a.total);

  return {
    years: years.length > 0 ? years : [activeYear],
    activeYear,
    invoiceCount: yearInvoices.length,
    totalGross,
    totalTax,
    totalNet,
    paidCount,
    pendingCount,
    paidGross,
    paidNet,
    pendingGross,
    pendingNet,
    workedHours,
    hourlyGross,
    hourlyNet,
    mensalTotal,
    extraTotal,
    mensalPct,
    extraPct,
    monthly,
    maxMonthTotal,
    byClient,
  };
};
