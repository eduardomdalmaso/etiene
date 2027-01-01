import React, { useState } from 'react';
import { Award, Calendar, TrendingUp, Bell } from 'lucide-react';
import { computeDashboardStats } from '../utils/dashboardStats';
import { InvoicesDashboardTab } from '../components/InvoicesDashboardTab';
import { readUiState, UI_KEYS, writeUiState } from '../utils/uiState';

export const Dashboard: React.FC = () => {
  const [tab, setTab] = useState<'hours' | 'invoices'>(() =>
    readUiState<'hours' | 'invoices'>(UI_KEYS.dashboardTab, 'hours')
  );
  const stats = computeDashboardStats();

  const handleTab = (next: 'hours' | 'invoices') => {
    setTab(next);
    writeUiState(UI_KEYS.dashboardTab, next);
  };

  const cards = [
    { title: 'Total Trabalhado', value: `${stats.totalWorkedHours.toFixed(1)}h`, icon: Calendar, color: '#000080', subtitle: `${stats.activityCount} atividades registradas` },
    { title: 'Horas Extras', value: `${stats.totalOvertime.toFixed(1)}h`, icon: TrendingUp, color: '#a00000', subtitle: `${stats.totalHe60.toFixed(1)}h 60% | ${stats.totalHe100.toFixed(1)}h 100%` },
    { title: 'Média Diária', value: `${stats.averageDailyHours.toFixed(1)}h`, icon: Award, color: '#008000', subtitle: `Média sobre ${stats.activeDaysCount} dias` },
    { title: 'Meta Mensal', value: `${stats.targetPct}%`, icon: Bell, color: '#800080', subtitle: `${stats.totalWorkedHours.toFixed(0)}h de ${stats.targetMonthlyHours}h` },
  ];

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '8px', flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: 'bold', color: 'black' }}>Dashboard</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '11px', marginTop: '2px' }}>
            {tab === 'hours' ? 'Consolidado dinâmico de registro de horas.' : 'Consolidado financeiro de Notas Fiscais emitidas.'}
          </p>
        </div>
        <div style={{ display: 'flex', gap: '4px' }}>
          <button type="button" className="btn" onClick={() => handleTab('hours')} style={{ height: '24px', padding: '0 10px', fontWeight: tab === 'hours' ? 'bold' : 'normal', background: tab === 'hours' ? 'var(--win-select-bg)' : undefined, color: tab === 'hours' ? 'var(--win-select-fg)' : undefined }}>Horas</button>
          <button type="button" className="btn" onClick={() => handleTab('invoices')} style={{ height: '24px', padding: '0 10px', fontWeight: tab === 'invoices' ? 'bold' : 'normal', background: tab === 'invoices' ? 'var(--win-select-bg)' : undefined, color: tab === 'invoices' ? 'var(--win-select-fg)' : undefined }}>Notas Fiscais</button>
        </div>
      </header>

      {tab === 'invoices' ? <InvoicesDashboardTab /> : (
      <>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.5rem' }}>
        {cards.map((card, i) => {
          const Icon = card.icon;
          return (
            <div key={i} className="glass-panel" style={{ padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '11px', fontWeight: 'bold', color: 'black' }}>{card.title}</span>
                <div style={{ display: 'flex', color: card.color }}><Icon size={16} /></div>
              </div>
              <div className="win-inset" style={{ padding: '8px 12px', display: 'flex', flexDirection: 'column', justifyContent: 'center', height: '54px', background: '#fff' }}>
                <h3 style={{ fontSize: '1.5rem', fontWeight: 'bold', color: 'black', lineHeight: '1.2' }}>{card.value}</h3>
                <span style={{ fontSize: '9px', color: 'var(--text-muted)' }}>{card.subtitle}</span>
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '0.5rem', minHeight: '240px' }}>
        <div className="glass-panel" style={{ padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: 0 }}>
          <div>
            <h4 style={{ fontWeight: 'bold', fontSize: '12px', color: 'black' }}>Evolução Diária (Normais vs HE 60% vs HE 100%)</h4>
            <p style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Últimos 7 dias ativos de trabalho</p>
          </div>
          <div style={{ flex: 1, display: 'flex', alignItems: 'flex-end', justifyContent: 'space-around', paddingBottom: '0.5rem', gap: '8px', minHeight: '140px' }}>
            {stats.displayDays.map((bar, i) => (
              <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', flex: 1, height: '100%', justifyContent: 'flex-end' }}>
                <span style={{ fontSize: '8px', color: '#555', fontWeight: 'bold' }}>{bar.totalHrs > 0 ? `${bar.totalHrs.toFixed(1)}h` : ''}</span>
                <div style={{
                  flex: 1,
                  width: '20px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'flex-end',
                  background: 'white',
                  border: '2px solid',
                  borderColor: 'var(--win-shadow-light) var(--win-highlight) var(--win-highlight) var(--win-shadow-light)',
                  maxHeight: '110px',
                  height: '100%',
                }}>
                  {bar.he100Pct > 0 && <div style={{ height: `${bar.he100Pct}%`, width: '100%', background: '#ff0000' }} title={`HE 100%: ${bar.he100Pct.toFixed(0)}%`} />}
                  {bar.he60Pct > 0 && <div style={{ height: `${bar.he60Pct}%`, width: '100%', background: '#ff8000' }} title={`HE 60%: ${bar.he60Pct.toFixed(0)}%`} />}
                  {bar.normPct > 0 && <div style={{ height: `${bar.normPct}%`, width: '100%', background: '#000080' }} title={`Normal: ${bar.normPct.toFixed(0)}%`} />}
                </div>
                <span style={{ fontSize: '10px', color: 'black', fontWeight: 'bold' }}>{bar.day}</span>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', fontSize: '10px' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><span style={{ display: 'inline-block', width: '8px', height: '8px', background: '#000080' }} /> Horas Normais</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><span style={{ display: 'inline-block', width: '8px', height: '8px', background: '#ff8000' }} /> HE 60%</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><span style={{ display: 'inline-block', width: '8px', height: '8px', background: '#ff0000' }} /> HE 100%</span>
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: 0 }}>
          <div>
            <h4 style={{ fontWeight: 'bold', fontSize: '12px', color: 'black' }}>Distribuição de Horas por Projeto/Observação</h4>
            <p style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Proporção dedicada acumulada (Top 3)</p>
          </div>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '12px' }}>
            {stats.displayObs.map((cat, i) => (
              <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'black' }}>
                  <span>{cat.name}</span>
                  <span style={{ fontWeight: 'bold' }}>{cat.pct}% ({cat.hrs.toFixed(0)}h)</span>
                </div>
                <div className="win-progress-bar">
                  <div className="win-progress-bar-fill" style={{ width: `${cat.pct}%`, background: cat.pct === 0 ? 'transparent' : i === 0 ? '#000080' : i === 1 ? '#008080' : '#008000' }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '0.5rem' }}>
        <div className="glass-panel" style={{ padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: 0 }}>
          <div>
            <h4 style={{ fontWeight: 'bold', fontSize: '12px', color: 'black' }}>Evolução Mensal ({stats.latestYear})</h4>
            <p style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Distribuição de horas consolidadas por mês</p>
          </div>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '6px', justifyContent: 'center' }}>
            {stats.monthlyData.map((m, i) => {
              const norm = Math.max(0, m.total - m.he60 - m.he100);
              const normPct = m.total > 0 ? (norm / m.total) * 100 : 0;
              const he60Pct = m.total > 0 ? (m.he60 / m.total) * 100 : 0;
              const he100Pct = m.total > 0 ? (m.he100 / m.total) * 100 : 0;
              const barWidthPct = m.total > 0 ? (m.total / stats.maxMonthTotal) * 100 : 0;

              return (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '10px', height: '14px' }}>
                  <span style={{ width: '28px', fontWeight: 'bold', color: 'black' }}>{m.month}</span>
                  <div style={{ flex: 1, height: '12px', background: '#fff', border: '2px solid', borderColor: 'var(--win-shadow-light) var(--win-highlight) var(--win-highlight) var(--win-shadow-light)', overflow: 'hidden', display: 'flex', alignItems: 'stretch' }}>
                    {m.total > 0 && (
                      <div style={{ width: `${barWidthPct}%`, display: 'flex', alignItems: 'stretch' }}>
                        {normPct > 0 && <div style={{ width: `${normPct}%`, background: '#000080' }} title={`Normal: ${norm.toFixed(1)}h`} />}
                        {he60Pct > 0 && <div style={{ width: `${he60Pct}%`, background: '#ff8000' }} title={`HE 60%: ${m.he60.toFixed(1)}h`} />}
                        {he100Pct > 0 && <div style={{ width: `${he100Pct}%`, background: '#ff0000' }} title={`HE 100%: ${m.he100.toFixed(1)}h`} />}
                      </div>
                    )}
                  </div>
                  <span style={{ width: '42px', textAlign: 'right', fontWeight: 'bold', color: m.total > 0 ? '#000' : '#888' }}>
                    {m.total > 0 ? `${m.total.toFixed(0)}h` : '-'}
                  </span>
                </div>
              );
            })}
          </div>
          <div style={{ display: 'flex', gap: '8px', fontSize: '9px', borderTop: '1px solid var(--win-face)', paddingTop: '6px' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '3px' }}><span style={{ display: 'inline-block', width: '6px', height: '6px', background: '#000080' }} /> Normais</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '3px' }}><span style={{ display: 'inline-block', width: '6px', height: '6px', background: '#ff8000' }} /> HE 60%</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '3px' }}><span style={{ display: 'inline-block', width: '6px', height: '6px', background: '#ff0000' }} /> HE 100%</span>
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: 0 }}>
          <div>
            <h4 style={{ fontWeight: 'bold', fontSize: '12px', color: 'black' }}>Comparativo Anual & Insights</h4>
            <p style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Análise inter-anual e métricas analíticas</p>
          </div>
          <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '4px' }}>
            {stats.sortedYears.map((y, idx) => {
              const normalHours = Math.max(0, y.total - y.he60 - y.he100);
              const extraPct = y.total > 0 ? Math.round(((y.he60 + y.he100) / y.total) * 100) : 0;
              return (
                <div key={idx} style={{ flex: 1, minWidth: '110px', background: 'var(--win-face)', border: '1px solid', borderColor: 'var(--win-highlight) var(--win-shadow-light) var(--win-shadow-light) var(--win-highlight)', boxShadow: '1px 1px 0 0 var(--win-shadow-dark)', padding: '6px' }}>
                  <div style={{ fontSize: '11px', fontWeight: 'bold', color: 'white', background: '#000080', padding: '2px 4px', textAlign: 'center', marginBottom: '6px' }}>ANO {y.year}</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '10px', color: 'black' }}>
                    <div>Total: <strong>{y.total.toFixed(1)}h</strong></div>
                    <div style={{ color: '#555' }}>Normais: {normalHours.toFixed(0)}h</div>
                    <div style={{ color: '#b20000' }}>Extras: {(y.he60 + y.he100).toFixed(0)}h ({extraPct}%)</div>
                    <div style={{ color: '#006000' }}>Registros: {y.count}</div>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="win-inset" style={{ background: '#ffffe1', border: '1px solid #808000', padding: '8px 12px', display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '11px', lineHeight: '14px', color: '#000' }}>
            <div>💡 <strong>Mês de Pico ({stats.latestYear}):</strong> {stats.peakMonthName} ({stats.peakMonthHours.toFixed(1)}h totais)</div>
            <div>📊 <strong>Proporção de Extras:</strong> {stats.overtimePct}% do total trabalhado são horas extras ({stats.normalPctOverall}% normais).</div>
            <div>📈 <strong>Projeção Anual ({stats.latestYear}):</strong> Média de {stats.averageMonthHours.toFixed(1)}h/mês, projetando <strong>{stats.projectedYearlyHours.toFixed(0)}h</strong> no ano.</div>
          </div>
        </div>
      </div>
      </>
      )}
    </div>
  );
};
