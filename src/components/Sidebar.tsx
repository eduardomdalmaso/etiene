import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Clock,
  ClipboardList,
  FileText,
  LayoutDashboard,
  Settings as SettingsIcon,
  User,
} from 'lucide-react';

const InvoiceCalcIcon: React.FC = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="4" y="2" width="16" height="20" rx="2" />
    <rect x="7" y="5" width="10" height="4" rx="0.5" fill="currentColor" fillOpacity="0.2" />
    <circle cx="8" cy="13" r="1" fill="currentColor" stroke="none" />
    <circle cx="12" cy="13" r="1" fill="currentColor" stroke="none" />
    <circle cx="16" cy="13" r="1" fill="currentColor" stroke="none" />
    <circle cx="8" cy="17" r="1" fill="currentColor" stroke="none" />
    <circle cx="12" cy="17" r="1" fill="currentColor" stroke="none" />
    <rect x="15" y="15.8" width="2" height="2.4" rx="0.4" fill="currentColor" stroke="none" />
  </svg>
);

export type ViewType = 'dashboard' | 'activities' | 'reports' | 'invoices' | 'settings';

interface SidebarProps {
  activeView: ViewType;
  username: string;
  roleLabel: string;
  alertCount: number;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onViewChange: (view: ViewType) => void;
  onOpenAlerts: () => void;
  onLogout: () => void;
}

const ExitIcon: React.FC = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h5a1 1 0 1 0 0-2H5V5h5a1 1 0 1 0 0-2Z" />
    <path d="M16.7 7.3a1 1 0 0 0-1.4 1.4L17.59 11H9a1 1 0 1 0 0 2h8.59l-2.3 2.3a1 1 0 1 0 1.42 1.4l4-4a1 1 0 0 0 0-1.4l-4-4Z" />
  </svg>
);

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  username,
  roleLabel,
  alertCount,
  collapsed,
  onToggleCollapse,
  onViewChange,
  onOpenAlerts,
  onLogout,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [headerHovered, setHeaderHovered] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const userAreaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const clockTime = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const clockTitle = now.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });

  useEffect(() => {
    if (!menuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (userAreaRef.current && !userAreaRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const menuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'activities', label: 'Atividades', icon: ClipboardList },
    { id: 'reports', label: 'Relatórios', icon: FileText },
    { id: 'invoices', label: 'Notas Fiscais', icon: InvoiceCalcIcon },
  ] as const;

  const hasAlerts = alertCount > 0;

  return (
    <aside className="sidebar" style={{ padding: collapsed ? '6px 4px' : undefined, overflow: 'visible', position: 'relative' }}>
      <div>
        <div
          onMouseEnter={() => setHeaderHovered(true)}
          onMouseLeave={() => setHeaderHovered(false)}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: collapsed ? 'center' : 'space-between',
            padding: collapsed ? '4px 0 8px' : '4px 6px 8px',
            marginBottom: '4px',
            borderBottom: '1px solid var(--win-shadow-light)',
          }}
        >
          {!collapsed && (
            <span title={clockTitle} style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '11px', fontWeight: 'bold', color: '#000', cursor: 'default' }}>
              <Clock size={16} style={{ color: 'var(--color-primary)', flexShrink: 0 }} />
              <span>{clockTime}</span>
            </span>
          )}
          <button
            type="button"
            onClick={onToggleCollapse}
            className="win-titlebar-btn"
            title={collapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
            style={{
              width: '20px',
              height: '20px',
              opacity: headerHovered || collapsed ? 1 : 0.65,
              transition: 'opacity 0.15s',
            }}
          >
            {collapsed ? <ChevronRight size={12} /> : <ChevronLeft size={12} />}
          </button>
        </div>

        <nav className="sidebar-menu">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={collapsed ? item.label : undefined}
                className={`sidebar-item ${isActive ? 'active' : ''}`}
                onClick={() => onViewChange(item.id)}
                style={{ justifyContent: collapsed ? 'center' : undefined, padding: collapsed ? '6px 0' : undefined }}
              >
                <Icon size={18} />
                {!collapsed && <span>{item.label}</span>}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="sidebar-footer" style={{ position: 'relative' }}>
        <button
          type="button"
          title={collapsed ? `Avisos (${alertCount})` : undefined}
          className={`sidebar-item ${hasAlerts ? 'sidebar-alert-blink' : ''}`}
          style={{
            width: '100%',
            marginBottom: '4px',
            color: hasAlerts ? '#ffffff' : '#333',
            fontWeight: hasAlerts ? 'bold' : 'normal',
            justifyContent: collapsed ? 'center' : 'space-between',
            padding: collapsed ? '6px 0' : undefined,
          }}
          onClick={onOpenAlerts}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <AlertTriangle size={16} style={{ color: hasAlerts ? '#ffffff' : '#666' }} />
            {!collapsed && <span>Avisos</span>}
          </span>
          {hasAlerts && !collapsed && (
            <span style={{ fontSize: '10px', background: '#ffffff', color: 'var(--color-primary)', padding: '0 5px', fontWeight: 'bold' }}>
              {alertCount}
            </span>
          )}
        </button>

        <div ref={userAreaRef} style={{ position: 'relative' }}>
          <button
            type="button"
            title={collapsed ? `${username} (${roleLabel})` : 'Abrir menu do usuário'}
            className="sidebar-item"
            onClick={() => setMenuOpen(prev => !prev)}
            style={{
              width: '100%',
              borderTop: '1px solid var(--win-shadow-light)',
              justifyContent: collapsed ? 'center' : 'space-between',
              padding: collapsed ? '6px 0' : '6px 8px',
              alignItems: 'center',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
              <User size={16} style={{ flexShrink: 0, color: 'var(--color-primary)' }} />
              {!collapsed && (
                <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', lineHeight: '12px', minWidth: 0 }}>
                  <strong style={{ fontSize: '11px', color: '#000', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '105px' }}>
                    {username}
                  </strong>
                  <span style={{ fontSize: '9px', color: '#555' }}>{roleLabel}</span>
                </span>
              )}
            </span>
            {!collapsed && <ChevronRight size={12} style={{ flexShrink: 0, color: '#444' }} />}
          </button>

          {menuOpen && (
            <div
              className="win-window"
              style={{
                position: 'absolute',
                left: 'calc(100% + 4px)',
                bottom: 0,
                width: '165px',
                padding: '3px',
                zIndex: 10000,
                boxShadow: '2px 2px 8px rgba(0,0,0,0.35)',
              }}
            >
              <button
                type="button"
                className="sidebar-item"
                style={{ width: '100%', justifyContent: 'flex-start' }}
                onClick={() => {
                  setMenuOpen(false);
                  onViewChange('settings');
                }}
              >
                <SettingsIcon size={15} />
                <span>Configurações</span>
              </button>
              <button
                type="button"
                className="sidebar-item"
                style={{ width: '100%', color: 'var(--color-error)', justifyContent: 'flex-start' }}
                onClick={() => {
                  setMenuOpen(false);
                  onLogout();
                }}
              >
                <ExitIcon />
                <span>Sair</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
