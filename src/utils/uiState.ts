export const UI_KEYS = {
  migratedToSqlite: 'ui:migrated_to_sqlite',
  activeView: 'ui:activeView',
  activitiesPage: 'ui:activities.page',
  activitiesLastObservation: 'ui:activities.lastObservation',
  reportsFilterType: 'ui:reports.filterType',
  reportsSelectedMonth: 'ui:reports.selectedMonth',
  reportsSelectedYear: 'ui:reports.selectedYear',
  reportsStartDate: 'ui:reports.startDate',
  reportsEndDate: 'ui:reports.endDate',
  logsFilter: 'ui:logs.filter',
  excelImportMode: 'ui:excel.importMode',
  alertsDismissedIds: 'ui:alerts.dismissedIds',
  sidebarCollapsed: 'ui:sidebar.collapsed',
  dashboardTab: 'ui:dashboard.tab',
  invoicesYear: 'ui:invoices.year',
} as const;

export const readUiState = <T>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
};

export const writeUiState = <T>(key: string, value: T): void => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors for ephemeral UI preferences
  }
};
