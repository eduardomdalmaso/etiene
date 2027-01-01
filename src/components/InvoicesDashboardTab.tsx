import React, { useState } from 'react';
import { Building2, CheckCircle2, Clock, FileText, Percent, Wallet, Wrench } from 'lucide-react';
import { getActivities } from '../utils/database';
import { getClients, getInvoices } from '../utils/invoicesDb';
import { computeInvoiceStats, formatBRL } from '../utils/invoiceStats';

export const InvoicesDashboardTab: React.FC = () => {
  const [selectedYear, setSelectedYear] = useState<string>('');
  const stats = computeInvoiceStats(getInvoices(), getClients(), selectedYear, getActivities());

  const cards = [
    { title: 'Total Bruto', value: formatBRL(stats.totalGross), icon: FileText, color: '#000080', subtitle: `${stats.invoiceCount} NF(s) no ano ${stats.activeYear}` },
    { title: 'Impostos (ISSQN)', value: formatBRL(stats.totalTax), icon: Percent, color: '#a00000', subtitle: 'Retenção / apuração' },
    { title: 'Total Líquido', value: formatBRL(stats.totalNet), icon: Wallet, color: '#008000', subtitle: 'Bruto menos impostos' },
    { title: 'Notas Emitidas', value: String(stats.invoiceCount), icon: Building2, color: '#800080', subtitle: `${stats.byClient.length} cliente(s)` },
  ];

  const financialCards = [
    { title: 'Valor Recebido', value: formatBRL(stats.paidNet), icon: CheckCircle2, color: '#006000', subtitle: `${stats.paidCount}/${stats.invoiceCount} NF(s) · Bruto: ${formatBRL(stats.paidGross)}` },
    { title: 'Valor Pendente', value: formatBRL(stats.pendingNet), icon: Clock, color: '#a00000', subtitle: `${stats.pendingCount}/${stats.invoiceCount} NF(s) · Bruto: ${formatBRL(stats.pendingGross)}` },
    {
      title: 'Mão de Obra (Est.)',
      value: stats.workedHours > 0 ? `${formatBRL(stats.hourlyNet)}/h` : 'Sem horas',
      icon: Wrench,
      color: '#005580',
      subtitle: stats.workedHours > 0
        ? `Bruto: ${formatBRL(stats.hourlyGross)}/h · ${stats.workedHours.toFixed(1)}h em ${stats.activeYear}`
        : `Lance atividades em ${stats.activeYear} para estimar`,
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '6px' }}>
        <span style={{ fontSize: '11px', fontWeight: 'bold' }}>Ano:</span>
        <select className="form-input" value={stats.activeYear} onChange={e => setSelectedYear(e.target.value)} style={{ width: '90px' }}>
          {stats.years.map(y => <option key={y} value={y}>{y}</option>)}
        </select>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.5rem' }}>
        {cards.map((card, i) => {
          const Icon = card.icon;
          return (
            <div key={i} className="glass-panel" style={{ padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '11px', fontWeight: 'bold', color: 'black' }}>{card.title}</span>
                <Icon size={16} style={{ color: card.color }} />
              </div>
              <div className="win-inset" style={{ padding: '8px 12px', display: 'flex', flexDirection: 'column', justifyContent: 'center', height: '54px', background: '#fff' }}>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 'bold', color: 'black', lineHeight: '1.2' }}>{card.value}</h3>
                <span style={{ fontSize: '9px', color: 'var(--text-muted)' }}>{card.subtitle}</span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="glass-panel" style={{ padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: 0 }}>
        <div>
          <h4 style={{ fontWeight: 'bold', fontSize: '12px', color: 'black' }}>Consolidado Financeiro &amp; Mão de Obra ({stats.activeYear})</h4>
          <p style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Notas recebidas/pendentes (base líquida com bruto abaixo) e valor médio da hora trabalhada</p>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.5rem' }}>
          {financialCards.map((card, i) => {
            const Icon = card.icon;
            return (
              <div key={i} className="win-inset" style={{ padding: '8px 12px', background: '#fff', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '10.5px', fontWeight: 'bold', color: card.color }}>{card.title}</span>
                  <Icon size={14} style={{ color: card.color }} />
                </div>
                <div style={{ fontSize: '1.2rem', fontWeight: 'bold', color: '#000', lineHeight: '1.2' }}>{card.value}</div>
                <span style={{ fontSize: '9.5px', color: '#555' }}>{card.subtitle}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '0.5rem' }}>
        <div className="glass-panel" style={{ padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: 0 }}>
          <div>
            <h4 style={{ fontWeight: 'bold', fontSize: '12px', color: 'black' }}>Evolução Mensal ({stats.activeYear})</h4>
            <p style={{ fontSize: '10px', color: 'var(--text-muted)' }}>HR.MENSAL vs HR.EXTRA por mês</p>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
            {stats.monthly.map(m => {
              const barPct = m.total > 0 ? (m.total / stats.maxMonthTotal) * 100 : 0;
              const mensalPct = m.total > 0 ? (m.mensal / m.total) * 100 : 0;
              const extraPct = m.total > 0 ? (m.extra / m.total) * 100 : 0;
              return (
                <div key={m.month} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '10px', height: '14px' }}>
                  <span style={{ width: '28px', fontWeight: 'bold', color: 'black' }}>{m.month}</span>
                  <div style={{ flex: 1, height: '12px', background: '#fff', border: '2px solid', borderColor: 'var(--win-shadow-light) var(--win-highlight) var(--win-highlight) var(--win-shadow-light)', overflow: 'hidden', display: 'flex' }}>
                    {m.total > 0 && (
                      <div style={{ width: `${barPct}%`, display: 'flex' }}>
                        {mensalPct > 0 && <div style={{ width: `${mensalPct}%`, background: '#000080' }} title={`HR.MENSAL: ${formatBRL(m.mensal)}`} />}
                        {extraPct > 0 && <div style={{ width: `${extraPct}%`, background: '#ff8000' }} title={`HR.EXTRA: ${formatBRL(m.extra)}`} />}
                      </div>
                    )}
                  </div>
                  <span style={{ width: '74px', textAlign: 'right', fontWeight: 'bold', color: m.total > 0 ? '#000' : '#888' }}>
                    {m.total > 0 ? formatBRL(m.total) : '-'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: 0 }}>
          <div>
            <h4 style={{ fontWeight: 'bold', fontSize: '12px', color: 'black' }}>HR.MENSAL vs HR.EXTRA</h4>
            <p style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Faturamento fixo vs variável</p>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '11px' }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>HR.MENSAL</span>
                <strong>{stats.mensalPct}% ({formatBRL(stats.mensalTotal)})</strong>
              </div>
              <div className="win-progress-bar"><div className="win-progress-bar-fill" style={{ width: `${stats.mensalPct}%`, background: '#000080' }} /></div>
            </div>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>HR.EXTRA</span>
                <strong>{stats.extraPct}% ({formatBRL(stats.extraTotal)})</strong>
              </div>
              <div className="win-progress-bar"><div className="win-progress-bar-fill" style={{ width: `${stats.extraPct}%`, background: '#ff8000' }} /></div>
            </div>
          </div>

          <div style={{ borderTop: '1px solid var(--win-shadow-light)', paddingTop: '8px' }}>
            <h4 style={{ fontWeight: 'bold', fontSize: '12px', color: 'black', marginBottom: '6px' }}>Ranking por Cliente</h4>
            {stats.byClient.length === 0 ? (
              <div style={{ fontSize: '10px', color: '#666' }}>Nenhuma nota fiscal neste ano.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {stats.byClient.map(c => (
                  <div key={c.name} style={{ fontSize: '11px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>{c.name}</span>
                      <strong>{c.pct}% ({formatBRL(c.total)})</strong>
                    </div>
                    <div className="win-progress-bar"><div className="win-progress-bar-fill" style={{ width: `${c.pct}%`, background: '#008080' }} /></div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
