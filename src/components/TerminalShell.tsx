import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  Bot,
  Briefcase,
  CandlestickChart as CandleIcon,
  ChevronRight,
  Clock,
  Cpu,
  FileBarChart2,
  FlaskConical,
  Globe,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  Power,
  Radar,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  TrendingUp,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTerminal } from '../contexts/TerminalContext';
import type { PageId } from '../i18n/translations';
import { EnvironmentIndicator } from './EnvironmentBadge';

const NAV_STRUCTURE: {
  groupKey: 'overview' | 'markets' | 'intelligence' | 'execution' | 'governance';
  items: { id: PageId; Icon: typeof LayoutDashboard; adminOnly?: boolean }[];
}[] = [
  {
    groupKey: 'overview',
    items: [{ id: 'dashboard', Icon: LayoutDashboard }],
  },
  {
    groupKey: 'markets',
    items: [
      { id: 'market-watch', Icon: Activity },
      { id: 'scanner', Icon: Radar },
      { id: 'charts', Icon: CandleIcon },
      { id: 'signals', Icon: TrendingUp },
    ],
  },
  {
    groupKey: 'intelligence',
    items: [
      { id: 'ai-intelligence', Icon: Bot },
      { id: 'quant-engine', Icon: Cpu },
      { id: 'strategy-lab', Icon: FlaskConical },
      { id: 'backtesting', Icon: BarChart3 },
    ],
  },
  {
    groupKey: 'execution',
    items: [
      { id: 'paper-trading', Icon: Sliders },
      { id: 'risk-shield', Icon: ShieldAlert },
      { id: 'portfolio', Icon: Briefcase },
      { id: 'history', Icon: Clock },
      { id: 'reports', Icon: FileBarChart2 },
    ],
  },
  {
    groupKey: 'governance',
    items: [
      { id: 'broker-connect', Icon: Link2 },
      { id: 'settings', Icon: Settings },
      { id: 'admin-center', Icon: ShieldCheck, adminOnly: true },
    ],
  },
];

export function TerminalShell({ children }: { children: React.ReactNode }) {
  const { user, isAdmin, logout } = useAuth();
  const {
    language,
    setLanguage,
    t,
    activePage,
    setActivePage,
    selectedSymbol,
    tickers,
    streamConnected,
    riskConfig,
    toggleKillSwitch,
    notifications,
    markNotificationRead,
  } = useTerminal();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const activeTicker = tickers[selectedSymbol];
  const unreadCount = notifications.filter((n) => !n.read).length;

  const envStatus =
    activePage === 'paper-trading' || activePage === 'portfolio'
      ? 'SIMULATED'
      : activePage === 'backtesting'
        ? 'REAL_HISTORICAL'
        : activeTicker?.dataStatus ?? 'UNAVAILABLE';

  const SidebarContent = (
    <div className="flex flex-col h-full bg-[#0B0D11] border-r border-white/[0.08] w-64 shrink-0">
      <div className="h-14 px-5 flex items-center justify-between border-b border-white/[0.08] shrink-0">
        <span className="text-sm font-bold tracking-[0.14em] text-[#C8A24A] whitespace-nowrap">
          {t.brand}
        </span>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 text-[#9CA3AF] hover:text-[#F5F7FA]"
          aria-label="Fechar menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-5">
        {NAV_STRUCTURE.map((group) => {
          const visibleItems = group.items.filter((i) => !i.adminOnly || isAdmin);
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.groupKey} className="space-y-1">
              <div className="px-2.5 pb-1 text-[11px] font-medium text-[#6B7280]">
                {t.navGroups[group.groupKey]}
              </div>
              {visibleItems.map(({ id, Icon }) => {
                const active = activePage === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setActivePage(id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#C8A24A]/15 text-[#DFBE68] border border-[#C8A24A]/30'
                        : 'text-[#9CA3AF] hover:text-[#F5F7FA] hover:bg-white/[0.04] border border-transparent'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{t.pages[id]}</span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </nav>

      <div className="p-3 border-t border-white/[0.08] space-y-2.5 shrink-0">
        <div className="px-2 py-1.5 rounded-md bg-[#11141A] border border-white/[0.06] flex items-center justify-between text-[11px]">
          <span className="text-[#9CA3AF]">Binance Stream</span>
          <span className="inline-flex items-center gap-1.5 font-mono-tabular">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                streamConnected ? 'bg-[#22C55E]' : 'bg-[#D97706]'
              }`}
            />
            <span className={streamConnected ? 'text-[#22C55E]' : 'text-[#D97706]'}>
              {streamConnected ? 'Conectado' : 'REST Polling'}
            </span>
          </span>
        </div>

        <button
          type="button"
          onClick={logout}
          className="w-full flex items-center justify-between px-2.5 py-2 rounded-md text-xs text-[#9CA3AF] hover:text-[#F5F7FA] hover:bg-white/[0.04] transition-colors"
        >
          <span className="truncate">{user?.email || 'Operador'}</span>
          <LogOut className="w-3.5 h-3.5 shrink-0" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#07080A] text-[#F5F7FA] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block">{SidebarContent}</aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 h-full">{SidebarContent}</div>
        </div>
      )}

      {/* Main Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Workspace Header */}
        <header className="h-14 px-4 lg:px-6 bg-[#0B0D11] border-b border-white/[0.08] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-[#9CA3AF] hover:text-[#F5F7FA] rounded-md border border-white/[0.08]"
              aria-label="Abrir menu"
            >
              <Menu className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1.5 text-xs text-[#9CA3AF] min-w-0">
              <span className="hidden sm:inline whitespace-nowrap">Terminal</span>
              <ChevronRight className="hidden sm:inline w-3.5 h-3.5 shrink-0" />
              <span className="text-sm font-semibold text-[#F5F7FA] truncate">
                {t.pages[activePage]}
              </span>
            </div>

            {activeTicker && (
              <div className="hidden xl:flex items-center gap-2 pl-4 ml-2 border-l border-white/[0.08] text-xs font-mono-tabular whitespace-nowrap">
                <span className="text-[#9CA3AF]">{selectedSymbol}</span>
                <span className="text-[#F5F7FA] font-medium">
                  ${activeTicker.lastPrice.toLocaleString('en-US', { maximumFractionDigits: 4 })}
                </span>
                <span
                  className={
                    activeTicker.priceChangePct >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'
                  }
                >
                  {activeTicker.priceChangePct >= 0 ? '+' : ''}
                  {activeTicker.priceChangePct.toFixed(2)}%
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden md:block">
              <EnvironmentIndicator status={envStatus} />
            </div>

            {/* Language Selector */}
            <button
              type="button"
              onClick={() => setLanguage(language === 'pt-BR' ? 'en-US' : 'pt-BR')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#D1D5DB] bg-[#11141A] border border-white/[0.08] rounded-md hover:border-white/20 transition-colors whitespace-nowrap"
              title="Alternar idioma"
            >
              <Globe className="w-3.5 h-3.5 text-[#C8A24A]" />
              <span>{language === 'pt-BR' ? 'PT' : 'EN'}</span>
            </button>

            {/* Notifications Drawer Toggle */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                className="relative p-2 text-[#D1D5DB] bg-[#11141A] border border-white/[0.08] rounded-md hover:border-white/20 transition-colors"
                aria-label={t.common.notifications}
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#C8A24A] text-[#07080A] text-[10px] font-bold flex items-center justify-center font-mono-tabular">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-[#11141A] border border-white/10 rounded-lg shadow-2xl z-40 p-3 space-y-2">
                  <div className="flex items-center justify-between pb-2 border-b border-white/[0.08]">
                    <span className="text-xs font-semibold text-[#F5F7FA]">
                      {t.common.notifications}
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs text-[#9CA3AF] hover:text-[#F5F7FA]"
                    >
                      Fechar
                    </button>
                  </div>
                  <div className="max-h-64 overflow-y-auto space-y-1.5">
                    {notifications.length === 0 ? (
                      <p className="text-xs text-[#6B7280] py-4 text-center">
                        Nenhuma notificação registrada.
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => markNotificationRead(n.id)}
                          className={`w-full text-left p-2.5 rounded-md border transition-colors ${
                            n.read
                              ? 'bg-[#0B0D11] border-white/[0.04] opacity-70'
                              : 'bg-[#161A22] border-[#C8A24A]/30'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[11px] font-semibold">
                            <span className="text-[#F5F7FA]">{n.title}</span>
                            <span className="text-[#C8A24A]">{n.category}</span>
                          </div>
                          <p className="text-[11px] text-[#9CA3AF] mt-1 leading-snug">
                            {n.message}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Emergency Kill Switch Action */}
            <button
              type="button"
              onClick={() => toggleKillSwitch(!riskConfig.killSwitchActive)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                riskConfig.killSwitchActive
                  ? 'bg-[#DC2626] text-white border-[#EF4444]'
                  : 'bg-[#11141A] text-[#F5F7FA] border-white/[0.12] hover:border-[#DC2626]/60'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              <span>
                {riskConfig.killSwitchActive ? t.common.killSwitchActive : t.common.killSwitch}
              </span>
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 lg:p-6 overflow-y-auto max-w-[1600px] w-full mx-auto">
          {children}
        </main>

        {/* Quiet Institutional Disclaimer Footer */}
        <footer className="px-6 py-3 border-t border-white/[0.06] bg-[#0B0D11] text-[11px] text-[#6B7280] flex flex-wrap items-center justify-between gap-2">
          <span>{t.common.disclaimer}</span>
          <span className="font-mono-tabular">ZK VYRON TRADER · {language}</span>
        </footer>
      </div>
    </div>
  );
}
