import { useState, useEffect } from "react";
import { Login } from "./views/Login";
import { Sidebar, ViewType } from "./components/Sidebar";
import { Dashboard } from "./views/Dashboard";
import { Activities } from "./views/Activities";
import { Reports } from "./views/Reports";
import { Settings } from "./views/Settings";
import { sendTelegramBackup } from "./utils/telegramBackup";

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [activeView, setActiveView] = useState<ViewType>('dashboard');

  useEffect(() => {
    let active = true;
    let unlistenPromise: Promise<(() => void) | undefined> | undefined;

    if (isAuthenticated) {
      const isEnabledInitial = localStorage.getItem('telegramBackupEnabled') === 'true';
      const botTokenInitial = localStorage.getItem('telegramBotToken') || '';
      const chatIdInitial = localStorage.getItem('telegramChatId') || '';

      if (isEnabledInitial && botTokenInitial && chatIdInitial) {
        // Dispara o backup automático em segundo plano na inicialização
        sendTelegramBackup(botTokenInitial, chatIdInitial).catch(err => {
          console.error("Erro no backup automático do Telegram na inicialização:", err);
        });
      }

      // Configura o listener para interceptar o fechamento do programa no Tauri v2
      const setupCloseListener = async () => {
        try {
          const { getCurrentWindow } = await import('@tauri-apps/api/window');
          const appWindow = getCurrentWindow();
          
          const unlisten = await appWindow.onCloseRequested(async (event) => {
            const isEnabled = localStorage.getItem('telegramBackupEnabled') === 'true';
            const botToken = localStorage.getItem('telegramBotToken') || '';
            const chatId = localStorage.getItem('telegramChatId') || '';

            if (isEnabled && botToken && chatId) {
              // Previne o fechamento imediato para dar tempo de enviar o backup
              event.preventDefault();
              
              try {
                // Envia o backup e aguarda a conclusão antes de fechar
                await sendTelegramBackup(botToken, chatId);
              } catch (err) {
                console.error("Erro ao enviar backup automático antes de fechar:", err);
              } finally {
                // Destrói/fecha a janela após a tentativa de backup
                await appWindow.destroy();
              }
            }
          });

          if (!active) {
            unlisten();
          } else {
            return unlisten;
          }
        } catch (err) {
          console.error("Falha ao registrar listener de fechamento da janela:", err);
        }
      };

      unlistenPromise = setupCloseListener();
    }

    return () => {
      active = false;
      if (unlistenPromise) {
        unlistenPromise.then(unlisten => {
          if (unlisten) unlisten();
        });
      }
    };
  }, [isAuthenticated]);

  if (!isAuthenticated) {
    return <Login onLoginSuccess={() => setIsAuthenticated(true)} />;
  }

  return (
    <div className="app-container">
      <Sidebar 
        activeView={activeView} 
        onViewChange={setActiveView} 
        onLogout={() => setIsAuthenticated(false)} 
      />

      <main className="main-content">
        <div className="win-inset" style={{ border: 'none', padding: '16px', height: '100%', overflowY: activeView === 'activities' ? 'hidden' : 'auto' }}>
          {activeView === 'dashboard' && <Dashboard />}
          {activeView === 'activities' && <Activities />}
          {activeView === 'reports' && <Reports />}
          {activeView === 'settings' && <Settings />}
        </div>
      </main>
    </div>
  );
}

export default App;
