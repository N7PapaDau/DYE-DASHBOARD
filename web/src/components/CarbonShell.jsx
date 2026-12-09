import React, { useState } from 'react';
import {
  PanelLeft,
  LayoutGrid,
  Layers,
  AlertTriangle,
  GitCompare,
  CalendarDays,
  Sun,
  Moon,
  RefreshCw,
  Plug,
  Radio,
  Sparkles,
  FileSpreadsheet,
  Lock,
} from 'lucide-react';

export default function CarbonShell({
  t,
  lang,
  onChangeLang,
  theme,
  onToggleTheme,
  dataSource,
  rowCount,
  lastUpdated,
  loading,
  onRefresh,
  onOpenModal,
  activeSection,
  onChangeSection,
  alertCount = 0,
  children,
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const navItems = [
    { id: 'overview', label: t('carbon.navOverview'), icon: LayoutGrid, ready: true },
    { id: 'buyer', label: t('carbon.navBuyer'), icon: Layers, ready: true },
    { id: 'alerts', label: t('carbon.navAlerts'), icon: AlertTriangle, ready: true, badge: alertCount },
    { id: 'compare', label: t('carbon.navCompare'), icon: GitCompare, ready: true },
    { id: 'timeline', label: t('carbon.navTimeline'), icon: CalendarDays, ready: true },
  ];

  const activeItem = navItems.find((i) => i.id === activeSection) || navItems[0];

  const sourceBadge =
    dataSource === 'live'
      ? {
          label: t('liveMode'),
          icon: Radio,
          cls: 'border-emerald-600/20 bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400',
        }
      : dataSource === 'file'
      ? {
          label: t('fileMode'),
          icon: FileSpreadsheet,
          cls: 'border-blue-600/20 bg-blue-500/10 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400',
        }
      : {
          label: t('demoMode'),
          icon: Sparkles,
          cls: 'border-yellow-600/25 bg-yellow-500/15 text-yellow-800 dark:bg-yellow-500/15 dark:text-yellow-400',
        };

  const SourceIcon = sourceBadge.icon;

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#fafafa] text-zinc-950 dark:bg-[#0c0c0e] dark:text-zinc-50">
      {/* Left Sidebar Rail (Carbon PrimaryNavigation style) */}
      <aside
        className={`hidden md:flex flex-col justify-between shrink-0 py-3 transition-all duration-200 select-none ${
          sidebarOpen ? 'w-[228px] px-2.5' : 'w-[56px] items-center px-1.5'
        }`}
      >
        <div className="flex flex-col gap-1 w-full">
          {/* Minimal Carbon-like Geometric Brand Mark */}
          <div
            className={`mb-3 flex items-center gap-2.5 px-2 py-1.5 ${
              sidebarOpen ? 'justify-start' : 'justify-center'
            }`}
          >
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 shadow-xs">
              <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                <polygon points="12,2 21,7 21,17 12,22 3,17 3,7" />
              </svg>
            </div>
            {sidebarOpen && (
              <span className="truncate text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                Dyeing ERP
              </span>
            )}
          </div>

          {/* Nav items */}
          <nav className="flex flex-col gap-1 w-full">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={!item.ready}
                  title={!sidebarOpen ? `${item.label}${item.ready ? '' : ` (${t('carbon.nextStep')})`}` : undefined}
                  onClick={() => item.ready && onChangeSection(item.id)}
                  className={`relative group flex items-center rounded-lg text-xs font-medium transition ${
                    sidebarOpen ? 'gap-2.5 px-2.5 py-2 w-full' : 'h-9 w-9 justify-center mx-auto'
                  } ${
                    isActive
                      ? 'bg-zinc-200/80 text-zinc-950 dark:bg-zinc-800 dark:text-white shadow-xs'
                      : item.ready
                      ? 'text-zinc-600 hover:bg-zinc-200/50 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/60 dark:hover:text-zinc-100 cursor-pointer'
                      : 'text-zinc-400/70 dark:text-zinc-600 cursor-not-allowed'
                  }`}
                >
                  <Icon className="h-[17px] w-[17px] shrink-0" strokeWidth={1.8} />
                  {!sidebarOpen && item.badge > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 font-mono text-[9px] font-bold text-white">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  )}
                  {sidebarOpen && (
                    <span className="flex-1 truncate text-left">{item.label}</span>
                  )}
                  {sidebarOpen && item.badge > 0 && (
                    <span className="rounded-full bg-red-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                      {item.badge}
                    </span>
                  )}
                  {sidebarOpen && !item.ready && (
                    <Lock className="h-3 w-3 shrink-0 opacity-60" />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Utility Icons */}
        <div className="flex flex-col gap-1 w-full border-t border-zinc-200/80 pt-2.5 dark:border-zinc-800/80">
          <button
            type="button"
            onClick={onOpenModal}
            title={!sidebarOpen ? t('connectProxy') : undefined}
            className={`flex items-center rounded-lg text-xs font-medium text-zinc-600 hover:bg-zinc-200/60 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 transition cursor-pointer ${
              sidebarOpen ? 'gap-2.5 px-2.5 py-2 w-full' : 'h-9 w-9 justify-center mx-auto'
            }`}
          >
            <Plug className="h-[17px] w-[17px] shrink-0" strokeWidth={1.8} />
            {sidebarOpen && <span className="truncate">{t('connectProxy')}</span>}
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            title={!sidebarOpen ? (theme === 'dark' ? 'Light Mode' : 'Dark Mode') : undefined}
            className={`flex items-center rounded-lg text-xs font-medium text-zinc-600 hover:bg-zinc-200/60 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 transition cursor-pointer ${
              sidebarOpen ? 'gap-2.5 px-2.5 py-2 w-full' : 'h-9 w-9 justify-center mx-auto'
            }`}
          >
            {theme === 'dark' ? (
              <Sun className="h-[17px] w-[17px] shrink-0" strokeWidth={1.8} />
            ) : (
              <Moon className="h-[17px] w-[17px] shrink-0" strokeWidth={1.8} />
            )}
            {sidebarOpen && (
              <span className="truncate">{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
            )}
          </button>
        </div>
      </aside>

      {/* Main Inset Panel (Carbon rounded-2xl card shell) */}
      <div className="flex flex-1 flex-col min-w-0 overflow-hidden bg-white dark:bg-[#141416] md:my-2 md:mr-2 md:rounded-2xl md:border md:border-zinc-200/90 dark:md:border-zinc-800 shadow-carbon-panel">
        {/* Topbar (49px Carbon Header with Breadcrumbs) */}
        <header className="sticky top-0 z-20 flex h-[49px] shrink-0 items-center justify-between border-b border-zinc-200/90 bg-white px-4 dark:border-zinc-800 dark:bg-[#141416]">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label="Toggle sidebar"
              className="hidden md:inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 cursor-pointer"
            >
              <PanelLeft className="h-4 w-4" strokeWidth={1.8} />
            </button>

            {/* Breadcrumbs */}
            <nav className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline font-medium text-zinc-500 dark:text-zinc-400">
                Dyeing ERP
              </span>
              <span className="hidden sm:inline text-zinc-300 dark:text-zinc-700">/</span>
              <span className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
                {activeItem.label}
              </span>
            </nav>

            <span
              className={`ml-1 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${sourceBadge.cls}`}
            >
              <SourceIcon className="h-3 w-3" />
              <span>{sourceBadge.label}</span>
              <span className="opacity-70">· {rowCount.toLocaleString()}</span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            {lastUpdated && (
              <span className="hidden xl:inline text-xs text-zinc-400 dark:text-zinc-500 font-mono">
                {lastUpdated}
              </span>
            )}

            {/* 3-Language Switcher VI / EN / KO */}
            <div className="flex items-center rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-[11px] font-semibold dark:border-zinc-800 dark:bg-zinc-900">
              {['vi', 'en', 'ko'].map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => onChangeLang(code)}
                  className={`rounded-md px-2 py-0.5 uppercase transition cursor-pointer ${
                    lang === code
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                      : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>

            {dataSource === 'live' && (
              <button
                type="button"
                onClick={() => onRefresh(true)}
                disabled={loading}
                title={t('refreshNow')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 hover:text-zinc-950 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            )}

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle theme"
              className="md:hidden inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              onClick={onOpenModal}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 shadow-xs cursor-pointer"
            >
              <Plug className="h-3.5 w-3.5 text-zinc-500" />
              <span className="hidden sm:inline">{t('connectProxy')}</span>
            </button>
          </div>
        </header>

        {/* Scrollable Content Canvas */}
        <main className="flex-1 overflow-y-auto px-5 py-6 sm:px-7">
          <div className="mx-auto max-w-[1440px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
