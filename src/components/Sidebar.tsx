import React from 'react';
import { 
  LayoutDashboard, 
  ClipboardList, 
  FileText, 
  Settings as SettingsIcon, 
  LogOut, 
  Clock 
} from 'lucide-react';

export type ViewType = 'dashboard' | 'activities' | 'reports' | 'settings';

interface SidebarProps {
  activeView: ViewType;
  onViewChange: (view: ViewType) => void;
  onLogout: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ activeView, onViewChange, onLogout }) => {
  const menuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'activities', label: 'Atividades', icon: ClipboardList },
    { id: 'reports', label: 'Relatórios', icon: FileText },
    { id: 'settings', label: 'Configurações', icon: SettingsIcon },
  ] as const;

  return (
    <aside className="sidebar">
      <div>
        <div className="sidebar-logo">
          <Clock size={24} style={{ color: 'var(--color-primary)' }} />
          <span className="sidebar-title">TempoTrack</span>
        </div>

        <nav className="sidebar-menu">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                className={`sidebar-item ${isActive ? 'active' : ''}`}
                onClick={() => onViewChange(item.id)}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="sidebar-footer">
        <button
          className="sidebar-item"
          style={{ width: '100%', color: 'var(--color-error)' }}
          onClick={onLogout}
        >
          <LogOut size={18} />
          <span>Sair</span>
        </button>
      </div>
    </aside>
  );
};
