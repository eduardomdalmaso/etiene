import React from 'react';
import { Award, Calendar, TrendingUp, Bell } from 'lucide-react';
import { calculateHours, minutesToTimeStr } from '../utils/timeCalc';

interface Activity {
  id: number;
  date: string;
  description: string;
  startTime: string;
  endTime: string;
  observation: string;
}

export const Dashboard: React.FC = () => {
  // Helper to convert "HH:MM" to decimal hours
  const timeToHours = (tStr: string): number => {
    if (!tStr) return 0;
    const parts = tStr.split(':');
    if (parts.length === 2) {
      const h = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      return h + m / 60;
    }
    return 0;
  };

  // Load activities from localStorage and enrich dynamically
  const getActivities = () => {
    try {
      const saved = localStorage.getItem('activities');
      if (saved) {
        const list: Activity[] = JSON.parse(saved);
        return list.map(act => {
          const { totalMinutes, he60Minutes, he100Minutes } = calculateHours(
            act.date,
            act.startTime,
            act.endTime,
            8.0 // workday limit
          );
          return {
            ...act,
            totalHours: minutesToTimeStr(totalMinutes),
            he60: minutesToTimeStr(he60Minutes) === '00:00' ? '' : minutesToTimeStr(he60Minutes),
            he100: minutesToTimeStr(he100Minutes) === '00:00' ? '' : minutesToTimeStr(he100Minutes)
          };
        });
      }
    } catch (e) {
      console.error(e);
    }
    return [];
  };

  const enrichedActivities = getActivities();

  // Compute overall stats
  const totalWorkedHours = enrichedActivities.reduce((sum, act) => sum + timeToHours(act.totalHours), 0);
  const totalHe60 = enrichedActivities.reduce((sum, act) => sum + timeToHours(act.he60), 0);
  const totalHe100 = enrichedActivities.reduce((sum, act) => sum + timeToHours(act.he100), 0);
  const totalOvertime = totalHe60 + totalHe100;
  
  const uniqueDates = new Set(enrichedActivities.map(a => a.date));
  const activeDaysCount = uniqueDates.size || 1;
  const averageDailyHours = totalWorkedHours / activeDaysCount;
  
  const targetMonthlyHours = 168.0;
  const targetPct = Math.min(100, Math.round((totalWorkedHours / targetMonthlyHours) * 100));

  // Compute project/observation distribution (Top 3)
  const obsHours: Record<string, number> = {};
  enrichedActivities.forEach(act => {
    const obs = act.observation.trim() || 'Geral/Outros';
    const hrs = timeToHours(act.totalHours);
    obsHours[obs] = (obsHours[obs] || 0) + hrs;
  });

  const totalObsHours = Object.values(obsHours).reduce((sum, val) => sum + val, 0) || 1;
  const sortedObs = Object.entries(obsHours)
    .map(([name, hrs]) => ({
      name,
      pct: Math.round((hrs / totalObsHours) * 100),
      hrs
    }))
    .sort((a, b) => b.hrs - a.hrs)
    .slice(0, 3);

  // If no projects recorded, fallback to empty list
  const displayObs = sortedObs.length > 0 ? sortedObs : [
    { name: 'Nenhum Projeto', pct: 0, hrs: 0 }
  ];

  // Compute evolution for the last 7 active days
  const dailyStats: Record<string, { total: number; he60: number; he100: number }> = {};
  // Sort activities ascending by date to select the earliest of the recent ones correctly
  const sortedActivities = [...enrichedActivities].sort((a, b) => a.date.localeCompare(b.date));
  
  sortedActivities.forEach(act => {
    if (!dailyStats[act.date]) {
      dailyStats[act.date] = { total: 0, he60: 0, he100: 0 };
    }
    dailyStats[act.date].total += timeToHours(act.totalHours);
    dailyStats[act.date].he60 += timeToHours(act.he60);
    dailyStats[act.date].he100 += timeToHours(act.he100);
  });

  const last7Days = Object.entries(dailyStats)
    .sort((a, b) => b[0].localeCompare(a[0])) // Date desc
    .slice(0, 7)
    .reverse() // Chronological order
    .map(([dateStr, stats]) => {
      const dateParts = dateStr.split('-');
      const label = dateParts.length === 3 ? `${dateParts[2]}/${dateParts[1]}` : dateStr;
      
      const normal = Math.max(0, stats.total - stats.he60 - stats.he100);
      const totalHrs = stats.total || 1; // prevent divide by zero
      
      return {
        day: label,
        normPct: (normal / totalHrs) * 100,
        he60Pct: (stats.he60 / totalHrs) * 100,
        he100Pct: (stats.he100 / totalHrs) * 100,
        totalHrs: stats.total
      };
    });

  // Fallback days if empty
  const displayDays = last7Days.length > 0 ? last7Days : [
    { day: 'Sem dados', normPct: 0, he60Pct: 0, he100Pct: 0, totalHrs: 0 }
  ];

  // Group activities by Year
  const yearStats: Record<string, { total: number; he60: number; he100: number; count: number }> = {};
  enrichedActivities.forEach(act => {
    const year = act.date.split('-')[0];
    if (year && year.length === 4) {
      if (!yearStats[year]) {
        yearStats[year] = { total: 0, he60: 0, he100: 0, count: 0 };
      }
      yearStats[year].total += timeToHours(act.totalHours);
      yearStats[year].he60 += timeToHours(act.he60);
      yearStats[year].he100 += timeToHours(act.he100);
      yearStats[year].count += 1;
    }
  });

  const sortedYears = Object.entries(yearStats)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([year, stats]) => ({
      year,
      total: stats.total,
      he60: stats.he60,
      he100: stats.he100,
      count: stats.count
    }));

  // Group current/latest year by Month
  const latestYear = sortedYears.length > 0 ? sortedYears[sortedYears.length - 1].year : new Date().getFullYear().toString();
  
  const monthStats: Record<string, { total: number; he60: number; he100: number }> = {};
  // Initialize all 12 months for visual consistency
  for (let m = 1; m <= 12; m++) {
    monthStats[m.toString().padStart(2, '0')] = { total: 0, he60: 0, he100: 0 };
  }

  enrichedActivities.forEach(act => {
    const [year, month] = act.date.split('-');
    if (year === latestYear && month) {
      if (monthStats[month]) {
        monthStats[month].total += timeToHours(act.totalHours);
        monthStats[month].he60 += timeToHours(act.he60);
        monthStats[month].he100 += timeToHours(act.he100);
      }
    }
  });

  const monthLabels = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  const monthlyData = Object.entries(monthStats)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([_month, stats], index) => ({
      month: monthLabels[index],
      total: stats.total,
      he60: stats.he60,
      he100: stats.he100
    }));

  const maxMonthTotal = Math.max(...monthlyData.map(m => m.total), 1);

  // Compute specific insights
  // 1. Month with most hours
  let peakMonthName = '-';
  let peakMonthHours = 0;
  monthlyData.forEach(m => {
    if (m.total > peakMonthHours) {
      peakMonthHours = m.total;
      peakMonthName = m.month;
    }
  });

  // 2. Overtime ratio
  const totalWorked = totalWorkedHours || 1;
  const overtimePct = Math.round((totalOvertime / totalWorked) * 100);
  const normalPctOverall = 100 - overtimePct;

  // 3. Projection for the year
  const activeMonthsCount = monthlyData.filter(m => m.total > 0).length || 1;
  const averageMonthHours = totalWorkedHours / activeMonthsCount;
  const projectedYearlyHours = averageMonthHours * 12;

  const cards = [
    { title: 'Total Trabalhado', value: `${totalWorkedHours.toFixed(1)}h`, icon: Calendar, color: '#000080', subtitle: `${enrichedActivities.length} atividades registradas` },
    { title: 'Horas Extras', value: `${totalOvertime.toFixed(1)}h`, icon: TrendingUp, color: '#a00000', subtitle: `${totalHe60.toFixed(1)}h 60% | ${totalHe100.toFixed(1)}h 100%` },
    { title: 'Média Diária', value: `${averageDailyHours.toFixed(1)}h`, icon: Award, color: '#008000', subtitle: `Média sobre ${activeDaysCount} dias` },
    { title: 'Meta Mensal', value: `${targetPct}%`, icon: Bell, color: '#800080', subtitle: `${totalWorkedHours.toFixed(0)}h de ${targetMonthlyHours}h` },
  ];

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <header>
        <h2 style={{ fontSize: '1.5rem', fontWeight: 'bold', color: 'black' }}>Dashboard</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '11px', marginTop: '2px' }}>
          Consolidado dinâmico de registro de horas baseado na base de dados do controle de técnicos.
        </p>
      </header>

      {/* Grid de Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
        {cards.map((card, i) => {
          const Icon = card.icon;
          return (
            <div key={i} className="glass-panel" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '11px', fontWeight: 'bold', color: 'black' }}>{card.title}</span>
                <div style={{ display: 'flex', color: card.color }}>
                  <Icon size={16} />
                </div>
              </div>
              <div className="win-inset" style={{ padding: '8px 12px', display: 'flex', flexDirection: 'column', justifyContent: 'center', height: '54px', background: '#fff' }}>
                <h3 style={{ fontSize: '1.5rem', fontWeight: 'bold', color: 'black', lineHeight: '1.2' }}>{card.value}</h3>
                <span style={{ fontSize: '9px', color: 'var(--text-muted)' }}>{card.subtitle}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Seção de Gráficos Windows 98 */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem', minHeight: '260px' }}>
        {/* Gráfico de Evolução Diária */}
        <div className="glass-panel" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <h4 style={{ fontWeight: 'bold', fontSize: '12px', color: 'black' }}>Evolução Diária (Normais vs HE 60% vs HE 100%)</h4>
            <p style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Últimos 7 dias ativos de trabalho</p>
          </div>
          <div style={{ flex: 1, display: 'flex', alignItems: 'flex-end', justifyContent: 'space-around', paddingBottom: '0.5rem', gap: '8px', minHeight: '140px' }}>
            {displayDays.map((bar, i) => (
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
                  height: '100%'
                }}>
                  {bar.he100Pct > 0 && (
                    <div style={{ height: `${bar.he100Pct}%`, width: '100%', background: '#ff0000' }} title={`HE 100%: ${bar.he100Pct.toFixed(0)}%`} />
                  )}
                  {bar.he60Pct > 0 && (
                    <div style={{ height: `${bar.he60Pct}%`, width: '100%', background: '#ff8000' }} title={`HE 60%: ${bar.he60Pct.toFixed(0)}%`} />
                  )}
                  {bar.normPct > 0 && (
                    <div style={{ height: `${bar.normPct}%`, width: '100%', background: '#000080' }} title={`Normal: ${bar.normPct.toFixed(0)}%`} />
                  )}
                </div>
                <span style={{ fontSize: '10px', color: 'black', fontWeight: 'bold' }}>{bar.day}</span>
              </div>
            ))}
          </div>
          {/* Legenda */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', fontSize: '10px' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ display: 'inline-block', width: '8px', height: '8px', background: '#000080' }}></span> Horas Normais
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ display: 'inline-block', width: '8px', height: '8px', background: '#ff8000' }}></span> HE 60%
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ display: 'inline-block', width: '8px', height: '8px', background: '#ff0000' }}></span> HE 100%
            </span>
          </div>
        </div>

        {/* Distribuição de Projetos */}
        <div className="glass-panel" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <h4 style={{ fontWeight: 'bold', fontSize: '12px', color: 'black' }}>Distribuição de Horas por Projeto/Observação</h4>
            <p style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Proporção dedicada acumulada (Top 3)</p>
          </div>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '12px' }}>
            {displayObs.map((cat, i) => (
              <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'black' }}>
                  <span>{cat.name}</span>
                  <span style={{ fontWeight: 'bold' }}>{cat.pct}% ({cat.hrs.toFixed(0)}h)</span>
                </div>
                {/* Windows 98 Inset Progress Bar */}
                <div className="win-progress-bar">
                  <div className="win-progress-bar-fill" style={{ width: `${cat.pct}%`, background: cat.pct === 0 ? 'transparent' : i === 0 ? '#000080' : i === 1 ? '#008080' : '#008000' }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Nova Seção de Relatórios e Gráficos Comparativos (Anual e Mensal) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem', marginTop: '1rem' }}>
        {/* Gráfico de Evolução Mensal do Ano Atual */}
        <div className="glass-panel" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <h4 style={{ fontWeight: 'bold', fontSize: '12px', color: 'black' }}>Evolução Mensal ({latestYear})</h4>
            <p style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Distribuição de horas consolidadas por mês</p>
          </div>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '6px', justifyContent: 'center' }}>
            {monthlyData.map((m, i) => {
              const norm = Math.max(0, m.total - m.he60 - m.he100);
              const normPct = m.total > 0 ? (norm / m.total) * 100 : 0;
              const he60Pct = m.total > 0 ? (m.he60 / m.total) * 100 : 0;
              const he100Pct = m.total > 0 ? (m.he100 / m.total) * 100 : 0;
              
              const barWidthPct = m.total > 0 ? (m.total / maxMonthTotal) * 100 : 0;
              
              return (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '10px', height: '14px' }}>
                  <span style={{ width: '28px', fontWeight: 'bold', color: 'black' }}>{m.month}</span>
                  <div style={{
                    flex: 1,
                    height: '12px',
                    background: '#fff',
                    border: '2px solid',
                    borderColor: 'var(--win-shadow-light) var(--win-highlight) var(--win-highlight) var(--win-shadow-light)',
                    overflow: 'hidden',
                    display: 'flex',
                    alignItems: 'stretch'
                  }}>
                    {m.total > 0 ? (
                      <div style={{ width: `${barWidthPct}%`, display: 'flex', alignItems: 'stretch' }}>
                        {normPct > 0 && <div style={{ width: `${normPct}%`, background: '#000080' }} title={`Normal: ${norm.toFixed(1)}h`} />}
                        {he60Pct > 0 && <div style={{ width: `${he60Pct}%`, background: '#ff8000' }} title={`HE 60%: ${m.he60.toFixed(1)}h`} />}
                        {he100Pct > 0 && <div style={{ width: `${he100Pct}%`, background: '#ff0000' }} title={`HE 100%: ${m.he100.toFixed(1)}h`} />}
                      </div>
                    ) : null}
                  </div>
                  <span style={{ width: '42px', textAlign: 'right', fontWeight: 'bold', color: m.total > 0 ? '#000' : '#888' }}>
                    {m.total > 0 ? `${m.total.toFixed(0)}h` : '-'}
                  </span>
                </div>
              );
            })}
          </div>
          {/* Legenda Curta */}
          <div style={{ display: 'flex', gap: '8px', fontSize: '9px', borderTop: '1px solid var(--win-face)', paddingTop: '6px' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
              <span style={{ display: 'inline-block', width: '6px', height: '6px', background: '#000080' }}></span> Normais
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
              <span style={{ display: 'inline-block', width: '6px', height: '6px', background: '#ff8000' }}></span> HE 60%
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
              <span style={{ display: 'inline-block', width: '6px', height: '6px', background: '#ff0000' }}></span> HE 100%
            </span>
          </div>
        </div>

        {/* Comparativo Anual e Quadro de Insights */}
        <div className="glass-panel" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <h4 style={{ fontWeight: 'bold', fontSize: '12px', color: 'black' }}>Comparativo Anual & Insights</h4>
            <p style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Análise inter-anual e métricas analíticas</p>
          </div>
          
          {/* Blocos Anuais */}
          <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '4px' }}>
            {(sortedYears.length > 0 ? sortedYears : [{ year: latestYear, total: totalWorkedHours, he60: totalHe60, he100: totalHe100, count: enrichedActivities.length }]).map((y, idx) => {
              const normalHours = Math.max(0, y.total - y.he60 - y.he100);
              const extraPct = y.total > 0 ? Math.round(((y.he60 + y.he100) / y.total) * 100) : 0;
              return (
                <div key={idx} style={{
                  flex: 1,
                  minWidth: '110px',
                  background: 'var(--win-face)',
                  border: '1px solid',
                  borderColor: 'var(--win-highlight) var(--win-shadow-light) var(--win-shadow-light) var(--win-highlight)',
                  boxShadow: '1px 1px 0 0 var(--win-shadow-dark)',
                  padding: '6px'
                }}>
                  <div style={{ fontSize: '11px', fontWeight: 'bold', color: 'white', background: '#000080', padding: '2px 4px', textAlign: 'center', marginBottom: '6px' }}>
                    ANO {y.year}
                  </div>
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

          {/* Quadro de Insights */}
          <div className="win-inset" style={{
            background: '#ffffe1',
            border: '1px solid #808000',
            padding: '8px 12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            fontSize: '11px',
            lineHeight: '14px',
            color: '#000'
          }}>
            <div>
              💡 <strong>Mês de Pico ({latestYear}):</strong> {peakMonthName} ({peakMonthHours.toFixed(1)}h totais)
            </div>
            <div>
              📊 <strong>Proporção de Extras:</strong> {overtimePct}% do total trabalhado são horas extras ({normalPctOverall}% normais).
            </div>
            <div>
              📈 <strong>Projeção Anual ({latestYear}):</strong> Média de {averageMonthHours.toFixed(1)}h/mês, projetando <strong>{projectedYearlyHours.toFixed(0)}h</strong> no ano.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
