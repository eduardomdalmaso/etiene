import { useState, useEffect, useCallback } from "react";
import { Login } from "./views/Login";
import { Sidebar, ViewType } from "./components/Sidebar";
import { AlertsModal } from "./components/AlertsModal";
import { UpdateModal } from "./components/UpdateModal";
import { Dashboard } from "./views/Dashboard";
import { Activities } from "./views/Activities";
import { Reports } from "./views/Reports";
import { Invoices } from "./views/Invoices";
import { Settings } from "./views/Settings";
import { sendTelegramBackup } from "./utils/telegramBackup";
import { getDbInfo, getSetting, initDatabase, isTauriRuntime } from "./utils/database";
import { initInvoicesDb } from "./utils/invoicesDb";
import { ensureDefaultAdmin, PublicUser } from "./utils/auth";
import { getSystemInfo, readSystemResources } from "./utils/systemStats";
import { getUnreadLogAlerts } from "./utils/logAdvisor";
import { LOGS_CHANGED_EVENT } from "./utils/logger";
import { detectResourceAnomalies, recordMemorySample } from "./utils/anomalyDetector";
import { readUiState, UI_KEYS, writeUiState } from "./utils/uiState";
import { AvailableUpdate, checkForAppUpdate } from "./utils/updater";

function App() {
  const [dbReady, setDbReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<PublicUser | null>(null);
  const [isAlertsOpen, setIsAlertsOpen] = useState(false);
  const [alertCount, setAlertCount] = useState(0);
  const [availableUpdate, setAvailableUpdate] = useState<AvailableUpdate | null>(null);
  const [activeView, setActiveView] = useState<ViewType>(() =>
    readUiState<ViewType>(UI_KEYS.activeView, 'dashboard')
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() =>
    readUiState<boolean>(UI_KEYS.sidebarCollapsed, false)
  );

  useEffect(() => {
    initDatabase()
      .then(() => Promise.all([ensureDefaultAdmin(), initInvoicesDb()]))
      .finally(() => setDbReady(true));
  }, []);

  const evaluateAlerts = useCallback(async () => {
    let count = 0;
    const backupEnabled = getSetting('telegramBackupEnabled', 'false') === 'true';
    if (backupEnabled && getSetting('telegramBackupPending', 'false') === 'true') count += 1;
    const [dbInfo, sysInfo] = await Promise.all([getDbInfo(), getSystemInfo()]);
    const snapshot = readSystemResources(dbInfo, sysInfo);
    recordMemorySample(snapshot.heapUsedBytes);
    count += detectResourceAnomalies(snapshot, { logNew: true }).length;
    count += getUnreadLogAlerts().length;
    setAlertCount(count);
  }, []);

  useEffect(() => {
    if (!dbReady || !currentUser) return;
    evaluateAlerts();
    const id = window.setInterval(evaluateAlerts, 5000);
    const onLogsChanged = () => { evaluateAlerts(); };
    window.addEventListener(LOGS_CHANGED_EVENT, onLogsChanged);
    return () => {
      window.clearInterval(id);
      window.removeEventListener(LOGS_CHANGED_EVENT, onLogsChanged);
    };
  }, [dbReady, currentUser, evaluateAlerts]);

  useEffect(() => {
    if (!dbReady || !currentUser) return;
    const handleOnline = () => {
      const enabled = getSetting('telegramBackupEnabled', 'false') === 'true';
      const pending = getSetting('telegramBackupPending', 'false') === 'true';
      const token = getSetting('telegramBotToken', '');
      const chatId = getSetting('telegramChatId', '');
      if (enabled && pending && token && chatId) {
        sendTelegramBackup(token, chatId).finally(() => evaluateAlerts());
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [dbReady, currentUser, evaluateAlerts]);

  useEffect(() => {
    if (!dbReady || !currentUser) return;
    let active = true;
    let unlistenPromise: Promise<(() => void) | undefined> | undefined;

    const isEnabledInitial = getSetting('telegramBackupEnabled', 'false') === 'true';
    const botTokenInitial = getSetting('telegramBotToken', '');
    const chatIdInitial = getSetting('telegramChatId', '');

    if (isEnabledInitial && botTokenInitial && chatIdInitial) {
      sendTelegramBackup(botTokenInitial, chatIdInitial)
        .catch(err => console.error("Erro no backup automático do Telegram:", err))
        .finally(() => evaluateAlerts());

      const setupCloseListener = async () => {
        try {
          const { getCurrentWindow } = await import('@tauri-apps/api/window');
          const appWindow = getCurrentWindow();
          const unlisten = await appWindow.onCloseRequested(async (event) => {
            event.preventDefault();
            try {
              await sendTelegramBackup(botTokenInitial, chatIdInitial);
            } catch (err) {
              console.error("Erro ao enviar backup antes de fechar:", err);
            } finally {
              await appWindow.destroy();
            }
          });
          if (!active) unlisten();
          else return unlisten;
        } catch (err) {
          console.error("Falha ao registrar listener de fechamento:", err);
        }
      };
      unlistenPromise = setupCloseListener();
    }

    return () => {
      active = false;
      if (unlistenPromise) unlistenPromise.then(unlisten => { if (unlisten) unlisten(); });
    };
  }, [dbReady, currentUser, evaluateAlerts]);

  useEffect(() => {
    if (!dbReady || !currentUser) return;
    let active = true;
    const timer = window.setTimeout(() => {
      checkForAppUpdate().then(found => {
        if (active && found) setAvailableUpdate(found);
      });
    }, 2000);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [dbReady, currentUser]);

  const handleViewChange = (view: ViewType) => {
    setActiveView(view);
    writeUiState(UI_KEYS.activeView, view);
  };

  useEffect(() => {
    const title = currentUser
      ? `TempoTrack - Bem vindo ${currentUser.username}`
      : 'TempoTrack';
    document.title = title;
    if (isTauriRuntime()) {
      import('@tauri-apps/api/window')
        .then(({ getCurrentWindow }) => getCurrentWindow().setTitle(title))
        .catch(() => {});
    }
  }, [currentUser]);

  const handleToggleSidebar = () => {
    setSidebarCollapsed(prev => {
      const next = !prev;
      writeUiState(UI_KEYS.sidebarCollapsed, next);
      return next;
    });
  };

  if (!dbReady) {
    return <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', color: '#fff', fontSize: '12px' }}>Carregando banco de dados...</div>;
  }

  if (!currentUser) {
    return <Login onLoginSuccess={(user) => setCurrentUser(user)} />;
  }

  const roleLabel = currentUser.role === 'admin' ? 'Administrador' : 'Usuário';

  return (
    <div className="app-container" style={{ gridTemplateColumns: sidebarCollapsed ? '52px 1fr' : '180px 1fr' }}>
      <Sidebar
        activeView={activeView}
        username={currentUser.username}
        roleLabel={roleLabel}
        alertCount={alertCount}
        collapsed={sidebarCollapsed}
        onToggleCollapse={handleToggleSidebar}
        onViewChange={handleViewChange}
        onOpenAlerts={() => setIsAlertsOpen(true)}
        onLogout={() => setCurrentUser(null)}
      />

      <main className="main-content">
        <div className="win-inset" style={{ border: 'none', padding: '16px', height: '100%', overflowY: activeView === 'activities' || activeView === 'invoices' ? 'hidden' : 'auto' }}>
          {activeView === 'dashboard' && <Dashboard />}
          {activeView === 'activities' && <Activities />}
          {activeView === 'reports' && <Reports />}
          {activeView === 'invoices' && <Invoices />}
          {activeView === 'settings' && <Settings currentUser={currentUser} onUpdateFound={setAvailableUpdate} />}
        </div>
      </main>

      {isAlertsOpen && (
        <AlertsModal onClose={() => setIsAlertsOpen(false)} onStatusChanged={evaluateAlerts} />
      )}

      {availableUpdate && (
        <UpdateModal update={availableUpdate} onClose={() => setAvailableUpdate(null)} />
      )}
    </div>
  );
}

export default App;
