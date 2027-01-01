import { calculateHours, minutesToTimeStr } from './timeCalc';
import { getActivities } from './database';

const MONTH_LABELS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

const timeToHours = (tStr: string): number => {
  if (!tStr) return 0;
  const parts = tStr.split(':');
  return parts.length === 2 ? parseInt(parts[0], 10) + parseInt(parts[1], 10) / 60 : 0;
};

const loadEnrichedActivities = () => {
  try {
    const list = getActivities();
    return list.map(act => {
      const { totalMinutes, he60Minutes, he100Minutes } = calculateHours(act.date, act.startTime, act.endTime);
      const he60 = minutesToTimeStr(he60Minutes);
      const he100 = minutesToTimeStr(he100Minutes);
      return {
        ...act,
        totalHours: minutesToTimeStr(totalMinutes),
        he60: he60 === '00:00' ? '' : he60,
        he100: he100 === '00:00' ? '' : he100,
      };
    });
  } catch (e) {
    console.error(e);
    return [];
  }
};

export const computeDashboardStats = () => {
  const enriched = loadEnrichedActivities();
  const totalWorkedHours = enriched.reduce((sum, act) => sum + timeToHours(act.totalHours), 0);
  const totalHe60 = enriched.reduce((sum, act) => sum + timeToHours(act.he60), 0);
  const totalHe100 = enriched.reduce((sum, act) => sum + timeToHours(act.he100), 0);
  const totalOvertime = totalHe60 + totalHe100;

  const activeDaysCount = new Set(enriched.map(a => a.date)).size || 1;
  const averageDailyHours = totalWorkedHours / activeDaysCount;
  const targetMonthlyHours = 168.0;
  const targetPct = Math.min(100, Math.round((totalWorkedHours / targetMonthlyHours) * 100));

  const obsHours: Record<string, number> = {};
  enriched.forEach(act => {
    const obs = act.observation.trim() || 'Geral/Outros';
    obsHours[obs] = (obsHours[obs] || 0) + timeToHours(act.totalHours);
  });
  const totalObsHours = Object.values(obsHours).reduce((sum, val) => sum + val, 0) || 1;
  const sortedObs = Object.entries(obsHours)
    .map(([name, hrs]) => ({ name, pct: Math.round((hrs / totalObsHours) * 100), hrs }))
    .sort((a, b) => b.hrs - a.hrs)
    .slice(0, 3);
  const displayObs = sortedObs.length > 0 ? sortedObs : [{ name: 'Nenhum Projeto', pct: 0, hrs: 0 }];

  const dailyStats: Record<string, { total: number; he60: number; he100: number }> = {};
  [...enriched].sort((a, b) => a.date.localeCompare(b.date)).forEach(act => {
    if (!dailyStats[act.date]) dailyStats[act.date] = { total: 0, he60: 0, he100: 0 };
    dailyStats[act.date].total += timeToHours(act.totalHours);
    dailyStats[act.date].he60 += timeToHours(act.he60);
    dailyStats[act.date].he100 += timeToHours(act.he100);
  });
  const last7Days = Object.entries(dailyStats)
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, 7)
    .reverse()
    .map(([dateStr, stats]) => {
      const parts = dateStr.split('-');
      const label = parts.length === 3 ? `${parts[2]}/${parts[1]}` : dateStr;
      const normal = Math.max(0, stats.total - stats.he60 - stats.he100);
      const totalHrs = stats.total || 1;
      return {
        day: label,
        normPct: (normal / totalHrs) * 100,
        he60Pct: (stats.he60 / totalHrs) * 100,
        he100Pct: (stats.he100 / totalHrs) * 100,
        totalHrs: stats.total,
      };
    });
  const displayDays = last7Days.length > 0 ? last7Days : [{ day: 'Sem dados', normPct: 0, he60Pct: 0, he100Pct: 0, totalHrs: 0 }];

  const yearStats: Record<string, { total: number; he60: number; he100: number; count: number }> = {};
  enriched.forEach(act => {
    const year = act.date.split('-')[0];
    if (year && year.length === 4) {
      if (!yearStats[year]) yearStats[year] = { total: 0, he60: 0, he100: 0, count: 0 };
      yearStats[year].total += timeToHours(act.totalHours);
      yearStats[year].he60 += timeToHours(act.he60);
      yearStats[year].he100 += timeToHours(act.he100);
      yearStats[year].count += 1;
    }
  });
  const sortedYears = Object.entries(yearStats)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([year, stats]) => ({ year, ...stats }));

  const latestYear = sortedYears.length > 0 ? sortedYears[sortedYears.length - 1].year : new Date().getFullYear().toString();
  const monthStats: Record<string, { total: number; he60: number; he100: number }> = {};
  for (let m = 1; m <= 12; m++) {
    monthStats[m.toString().padStart(2, '0')] = { total: 0, he60: 0, he100: 0 };
  }
  enriched.forEach(act => {
    const [year, month] = act.date.split('-');
    if (year === latestYear && month && monthStats[month]) {
      monthStats[month].total += timeToHours(act.totalHours);
      monthStats[month].he60 += timeToHours(act.he60);
      monthStats[month].he100 += timeToHours(act.he100);
    }
  });
  const monthlyData = Object.entries(monthStats)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([, stats], idx) => ({ month: MONTH_LABELS[idx], ...stats }));
  const maxMonthTotal = Math.max(...monthlyData.map(m => m.total), 1);

  let peakMonthName = '-';
  let peakMonthHours = 0;
  monthlyData.forEach(m => {
    if (m.total > peakMonthHours) {
      peakMonthHours = m.total;
      peakMonthName = m.month;
    }
  });

  const overtimePct = Math.round((totalOvertime / (totalWorkedHours || 1)) * 100);
  const normalPctOverall = 100 - overtimePct;
  const activeMonthsCount = monthlyData.filter(m => m.total > 0).length || 1;
  const averageMonthHours = totalWorkedHours / activeMonthsCount;
  const projectedYearlyHours = averageMonthHours * 12;

  return {
    activityCount: enriched.length,
    totalWorkedHours,
    totalHe60,
    totalHe100,
    totalOvertime,
    activeDaysCount,
    averageDailyHours,
    targetMonthlyHours,
    targetPct,
    displayObs,
    displayDays,
    sortedYears: sortedYears.length > 0 ? sortedYears : [{ year: latestYear, total: totalWorkedHours, he60: totalHe60, he100: totalHe100, count: enriched.length }],
    latestYear,
    monthlyData,
    maxMonthTotal,
    peakMonthName,
    peakMonthHours,
    overtimePct,
    normalPctOverall,
    averageMonthHours,
    projectedYearlyHours,
  };
};
