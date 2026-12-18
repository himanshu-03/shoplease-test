import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  CloudOff,
  Layers,
  Lock,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Store,
  TrendingUp,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { LanguageSegmentedSwitch, useI18n, type TranslationKey } from '../contexts/I18nContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import type { NavTab } from '../types';
import { DrawerSkylineAccent } from './Illustrations';
import { ModalShell } from './ModalShell';
import { NavIcon, type NavIconName } from './NavIcon';
import { PWAInstallButton } from './PWAInstallButton';
import { acquireScrollLock } from '../utils/scrollLock';
import appIconImg from '../assets/images/shoplease_icon.png';

export interface AttentionItem {
  id: string;
  kind: 'profile' | 'expiring' | 'escalation' | 'overdue';
  title: string;
  subtitle: string;
  agreementId?: string;
}

export type SettingsSectionTarget =
  | 'menu'
  | 'profile'
  | 'buildings'
  | 'owner'
  | 'defaults'
  | 'templates'
  | 'team'
  | 'activity'
  | 'backup'
  | 'preferences';

export type QuickActionKind = 'agreement' | 'shop' | 'tenant' | 'template' | 'building';

interface LayoutProps {
  activeTab: NavTab;
  activeAgreementsMode?: 'list' | 'ledger' | 'templates';
  activeSettingsSection?: SettingsSectionTarget;
  missingPropertyCount?: number;
  onSelectTab: (tab: NavTab) => void;
  onOpenTemplates?: () => void;
  onOpenSettingsSection: (section: SettingsSectionTarget) => void;
  onQuickAction: (action: QuickActionKind) => void;
  attentionItems: AttentionItem[];
  onResolveAttention: (item: AttentionItem) => void;
  children: React.ReactNode;
}

const PRIMARY_NAV: Array<{ id: NavTab; labelKey: TranslationKey; iconName: NavIconName }> = [
  { id: 'home', labelKey: 'navHome', iconName: 'home' },
  { id: 'premise', labelKey: 'navPremise', iconName: 'premise' },
  { id: 'agreements', labelKey: 'navAgreements', iconName: 'agreements' },
  { id: 'tenants', labelKey: 'navTenants', iconName: 'tenants' },
];

export const Layout: React.FC<LayoutProps> = ({
  activeTab,
  activeAgreementsMode = 'list',
  activeSettingsSection = 'menu',
  missingPropertyCount = 0,
  onSelectTab,
  onOpenTemplates,
  onOpenSettingsSection,
  onQuickAction,
  attentionItems,
  onResolveAttention,
  children,
}) => {
  const { isAdmin, isSuperAdmin, member, user, hasPin, lockAppNow, logout } = useAuth();
  const {
    buildings,
    activeBuildingId,
    building,
    hasPendingWrites,
    requests,
    switchBuilding,
  } = useData();
  const { t, lang, setLang } = useI18n();
  const isOnline = useOnlineStatus();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [quickSheetOpen, setQuickSheetOpen] = useState(false);
  const [actionSheetOpen, setActionSheetOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('shoplease_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const mainRef = useRef<HTMLElement>(null);
  const sidebarNavRef = useRef<HTMLElement>(null);
  const [sidebarPill, setSidebarPill] = useState({
    top: 0,
    left: 12,
    width: 0,
    height: 44,
    visible: false,
  });

  const currentRouteKey =
    activeTab === 'settings'
      ? activeSettingsSection === 'owner' || activeSettingsSection === 'buildings'
        ? 'settings-property'
        : `settings-${activeSettingsSection}`
      : activeTab;

  const currentRouteOrder =
    activeTab === 'home'
      ? 0
      : activeTab === 'premise'
      ? 1
      : activeTab === 'agreements'
      ? 2
      : activeTab === 'tenants'
      ? 3
      : activeTab === 'settings' && (activeSettingsSection === 'owner' || activeSettingsSection === 'buildings')
      ? 4
      : activeTab === 'settings' && activeSettingsSection === 'team'
      ? 5
      : activeTab === 'settings' && activeSettingsSection === 'activity'
      ? 6
      : 7;

  const prevRouteRef = useRef({
    key: currentRouteKey,
    order: currentRouteOrder,
    dir: 'next' as 'next' | 'prev',
  });
  if (prevRouteRef.current.key !== currentRouteKey) {
    const dir = currentRouteOrder >= prevRouteRef.current.order ? 'next' : 'prev';
    prevRouteRef.current = { key: currentRouteKey, order: currentRouteOrder, dir };
  }
  const pageFlowClass =
    prevRouteRef.current.dir === 'prev' ? 'animate-page-flow-prev' : 'animate-page-flow-next';

  const measureSidebarPill = () => {
    const navEl = sidebarNavRef.current;
    if (!navEl) return;
    const activeEl = navEl.querySelector<HTMLElement>('[data-nav-active="true"]');
    if (!activeEl) {
      setSidebarPill((p) => (p.visible ? { ...p, visible: false } : p));
      return;
    }
    let top = 0;
    let left = 0;
    let node: HTMLElement | null = activeEl;
    while (node && node !== navEl) {
      top += node.offsetTop;
      left += node.offsetLeft;
      node = node.offsetParent as HTMLElement | null;
    }
    setSidebarPill({
      top,
      left,
      width: activeEl.offsetWidth,
      height: activeEl.offsetHeight,
      visible: true,
    });
  };

  useLayoutEffect(() => {
    measureSidebarPill();
    const raf = window.requestAnimationFrame(measureSidebarPill);
    const timer = window.setTimeout(measureSidebarPill, 240);
    const navEl = sidebarNavRef.current;
    const activeEl = navEl?.querySelector<HTMLElement>('[data-nav-active="true"]') ?? null;
    const observer =
      typeof ResizeObserver !== 'undefined' && navEl
        ? new ResizeObserver(() => measureSidebarPill())
        : null;
    if (observer && navEl) {
      observer.observe(navEl);
      if (activeEl) observer.observe(activeEl);
    }
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      observer?.disconnect();
    };
  }, [activeTab, activeAgreementsMode, activeSettingsSection, sidebarCollapsed, isAdmin]);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [activeTab, activeSettingsSection]);

  useEffect(() => {
    if (!drawerOpen) return;
    const release = acquireScrollLock();
    return () => release();
  }, [drawerOpen]);

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('shoplease_sidebar_collapsed', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const cycleLanguage = () => {
    const order: Array<'en' | 'hi' | 'te'> = ['en', 'hi', 'te'];
    const next = order[(order.indexOf(lang) + 1) % order.length];
    setLang(next);
  };

  const pendingReqCount = isSuperAdmin ? requests.filter((r) => r.status === 'pending').length : 0;
  const roleLabel = isSuperAdmin ? t('roleSuperAdmin') : isAdmin ? t('roleOwner') : t('roleHelper');
  const userInitial = (member?.displayName || user?.email || 'U').slice(0, 1).toUpperCase();
  const firstAlert = attentionItems[0];
  const isTemplatesActive = activeTab === 'agreements' && activeAgreementsMode === 'templates';
  const isPropertyActive =
    activeTab === 'settings' &&
    (activeSettingsSection === 'owner' || activeSettingsSection === 'buildings');
  const isTeamActive = activeTab === 'settings' && activeSettingsSection === 'team';
  const isActivityActive = activeTab === 'settings' && activeSettingsSection === 'activity';
  const isProfileActive = activeTab === 'settings' && activeSettingsSection === 'profile';
  const isPrefsActive = activeTab === 'settings' && activeSettingsSection === 'preferences';
  const isSettingsHubActive =
    activeTab === 'settings' &&
    !isPropertyActive &&
    !isTeamActive &&
    !isActivityActive &&
    !isProfileActive &&
    !isPrefsActive;

  const handleQuickPick = (action: QuickActionKind) => {
    setQuickSheetOpen(false);
    onQuickAction(action);
  };

  return (
    <div className="min-h-dvh md:h-dvh md:overflow-hidden print:h-auto print:overflow-visible print:block app-backdrop text-slate-900 dark:text-slate-100 flex flex-col md:flex-row">
      {/* Tablet & Desktop Static Collapsible Sidebar (hidden on phones) */}
      <aside
        aria-label="Sidebar navigation"
        className={`hidden md:flex md:flex-col md:shrink-0 md:h-full pt-safe pb-safe border-r border-indigo-100/80 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 z-30 no-print overflow-hidden transition-[width] duration-200 ease-out ${
          sidebarCollapsed ? 'md:w-[76px]' : 'md:w-64'
        }`}
      >
        <div
          className={`h-16 shrink-0 flex items-center border-b border-indigo-100/70 dark:border-slate-800 ${
            sidebarCollapsed ? 'px-2 justify-center' : 'pl-4 pr-3 justify-between gap-2'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl overflow-hidden shadow-sm shrink-0 bg-indigo-900">
              <img
                src={appIconImg}
                alt="ShopLease"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <span className="font-display font-bold text-base tracking-tight block truncate">{t('appName')}</span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate">
                  {buildings.length} building{buildings.length === 1 ? '' : 's'}
                </span>
              </div>
            )}
          </div>
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-slate-800 transition-colors shrink-0 btn-press"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="p-3 shrink-0 border-b border-indigo-100/70 dark:border-slate-800 space-y-2.5">
          {sidebarCollapsed && (
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="w-11 h-9 mx-auto flex items-center justify-center rounded-xl border border-indigo-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-slate-700/80 transition-colors btn-press"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setQuickSheetOpen(true)}
            title={sidebarCollapsed ? t('quickCreate') : undefined}
            aria-label={t('quickCreate')}
            className={
              sidebarCollapsed
                ? 'w-11 h-11 mx-auto flex items-center justify-center rounded-xl bg-gradient-to-r from-indigo-600 to-rose-500 text-white shadow-sm hover:opacity-95 transition-opacity btn-press'
                : 'w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-rose-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:opacity-95 transition-opacity btn-press'
            }
          >
            <Plus className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && t('quickCreate')}
          </button>
          {sidebarCollapsed ? (
            <button
              type="button"
              onClick={cycleLanguage}
              title={`${t('language')}: ${lang.toUpperCase()}`}
              aria-label={`${t('language')}: ${lang.toUpperCase()}`}
              className="w-11 h-8 mx-auto flex items-center justify-center rounded-lg border border-indigo-100 dark:border-slate-700 bg-indigo-50/80 dark:bg-slate-800 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-slate-700 transition-colors"
            >
              {lang === 'hi' ? 'हिं' : lang === 'te' ? 'తె' : 'EN'}
            </button>
          ) : (
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">{t('language')}</span>
              <LanguageSegmentedSwitch compact />
            </div>
          )}
        </div>

        <nav
          ref={sidebarNavRef}
          aria-label="Primary navigation"
          className="relative flex-1 p-3 overflow-y-auto overscroll-y-contain"
        >
          {/* Gliding Slim Vertical Indicator Bar (no rectangular box overlay; icon fill + bold label signal active item) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 z-10 w-[3.5px] rounded-full bg-indigo-600 dark:bg-indigo-400 transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
            style={{
              height: '22px',
              transform: `translate3d(4px, ${sidebarPill.top + Math.max(0, (sidebarPill.height - 22) / 2)}px, 0)`,
              opacity: sidebarPill.visible ? 1 : 0,
            }}
          />

          <div className="relative z-10 space-y-1">
            {!sidebarCollapsed && (
              <p className="px-3.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                {t('workspaceLabel')}
              </p>
            )}
            {PRIMARY_NAV.map((item) => {
              const active =
                item.id === 'agreements'
                  ? activeTab === 'agreements' && activeAgreementsMode !== 'templates'
                  : activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-nav-active={active ? 'true' : undefined}
                  onClick={() => onSelectTab(item.id)}
                  title={sidebarCollapsed ? t(item.labelKey) : undefined}
                  aria-label={t(item.labelKey)}
                  className={
                    sidebarCollapsed
                      ? `group w-11 h-11 mx-auto flex items-center justify-center rounded-xl transition-all duration-150 btn-press ${
                          active
                            ? 'text-indigo-700 dark:text-indigo-300'
                            : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 hover:text-indigo-700 dark:hover:text-indigo-200'
                        }`
                      : `group w-full min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm transition-all duration-150 whitespace-nowrap btn-press ${
                          active
                            ? 'text-indigo-700 dark:text-indigo-300 font-bold'
                            : 'font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 hover:text-indigo-700 dark:hover:text-indigo-200 hover:font-semibold'
                        }`
                  }
                >
                  {sidebarCollapsed ? (
                    <NavIcon
                      name={item.iconName}
                      filled={active}
                      className="w-[19px] h-[19px] shrink-0 transition-transform duration-150 group-hover:scale-110"
                    />
                  ) : (
                    <span className="flex items-center gap-3">
                      <NavIcon
                        name={item.iconName}
                        filled={active}
                        className={`w-[18px] h-[18px] shrink-0 transition-transform duration-150 ${
                          active ? 'text-indigo-700 dark:text-indigo-300' : 'group-hover:scale-110'
                        }`}
                      />
                      {t(item.labelKey)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="relative z-10 space-y-1 mt-4 pt-3 border-t border-indigo-100/70 dark:border-slate-800">
            {!sidebarCollapsed && (
              <p className="px-3.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                {t('managementLabel')}
              </p>
            )}

            <button
              type="button"
              data-nav-active={isTemplatesActive ? 'true' : undefined}
              onClick={() =>
                onOpenTemplates ? onOpenTemplates() : onOpenSettingsSection('templates')
              }
              title={sidebarCollapsed ? t('templatesVersions') : undefined}
              aria-label={t('templatesVersions')}
              className={
                sidebarCollapsed
                  ? `group w-11 h-11 mx-auto flex items-center justify-center rounded-xl transition-all duration-150 btn-press ${
                      isTemplatesActive
                        ? 'text-indigo-700 dark:text-indigo-300'
                        : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 hover:text-indigo-700 dark:hover:text-indigo-200'
                    }`
                  : `group w-full min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm transition-all duration-150 whitespace-nowrap btn-press ${
                      isTemplatesActive
                        ? 'text-indigo-700 dark:text-indigo-300 font-bold'
                        : 'font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 hover:text-indigo-700 dark:hover:text-indigo-200 hover:font-semibold'
                    }`
              }
            >
              {sidebarCollapsed ? (
                <NavIcon
                  name="templates"
                  filled={isTemplatesActive}
                  className="w-[19px] h-[19px] shrink-0 transition-transform duration-150 group-hover:scale-110"
                />
              ) : (
                <span className="flex items-center gap-3">
                  <NavIcon
                    name="templates"
                    filled={isTemplatesActive}
                    className={`w-[18px] h-[18px] shrink-0 transition-transform duration-150 ${
                      isTemplatesActive ? 'text-indigo-700 dark:text-indigo-300' : 'group-hover:scale-110'
                    }`}
                  />
                  {t('templatesVersions')}
                </span>
              )}
            </button>

            <button
              type="button"
              data-nav-active={isPropertyActive ? 'true' : undefined}
              onClick={() => onOpenSettingsSection(missingPropertyCount > 0 ? 'owner' : 'buildings')}
              title={sidebarCollapsed ? t('propertyLessor') : undefined}
              aria-label={t('propertyLessor')}
              className={
                sidebarCollapsed
                  ? `group relative w-11 h-11 mx-auto flex items-center justify-center rounded-xl transition-all duration-150 btn-press ${
                      isPropertyActive
                        ? 'text-indigo-700 dark:text-indigo-300'
                        : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 hover:text-indigo-700 dark:hover:text-indigo-200'
                    }`
                  : `group w-full min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm transition-all duration-150 whitespace-nowrap btn-press ${
                      isPropertyActive
                        ? 'text-indigo-700 dark:text-indigo-300 font-bold'
                        : 'font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 hover:text-indigo-700 dark:hover:text-indigo-200 hover:font-semibold'
                    }`
              }
            >
              {sidebarCollapsed ? (
                <>
                  <NavIcon
                    name="property"
                    filled={isPropertyActive}
                    className="w-[19px] h-[19px] shrink-0 transition-transform duration-150 group-hover:scale-110"
                  />
                  {missingPropertyCount > 0 && (
                    <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-slate-900" />
                  )}
                </>
              ) : (
                <>
                  <span className="flex items-center gap-3">
                    <NavIcon
                      name="property"
                      filled={isPropertyActive}
                      className={`w-[18px] h-[18px] shrink-0 transition-transform duration-150 ${
                        isPropertyActive ? 'text-indigo-700 dark:text-indigo-300' : 'group-hover:scale-110'
                      }`}
                    />
                    {t('propertyLessor')}
                  </span>
                  {missingPropertyCount > 0 && (
                    <span className="text-xs font-mono-num font-bold text-rose-600 dark:text-rose-400">
                      {missingPropertyCount}
                    </span>
                  )}
                </>
              )}
            </button>

            {isAdmin && (
              <button
                type="button"
                data-nav-active={isTeamActive ? 'true' : undefined}
                onClick={() => onOpenSettingsSection('team')}
                title={sidebarCollapsed ? t('teamAccess') : undefined}
                aria-label={t('teamAccess')}
                className={
                  sidebarCollapsed
                    ? `group relative w-11 h-11 mx-auto flex items-center justify-center rounded-xl transition-all duration-150 btn-press ${
                        isTeamActive
                          ? 'text-indigo-700 dark:text-indigo-300'
                          : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 hover:text-indigo-700 dark:hover:text-indigo-200'
                      }`
                    : `group w-full min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm transition-all duration-150 whitespace-nowrap btn-press ${
                        isTeamActive
                          ? 'text-indigo-700 dark:text-indigo-300 font-bold'
                          : 'font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 hover:text-indigo-700 dark:hover:text-indigo-200 hover:font-semibold'
                      }`
                }
              >
                {sidebarCollapsed ? (
                  <>
                    <NavIcon
                      name="team"
                      filled={isTeamActive}
                      className="w-[19px] h-[19px] shrink-0 transition-transform duration-150 group-hover:scale-110"
                    />
                    {pendingReqCount > 0 && (
                      <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-slate-900" />
                    )}
                  </>
                ) : (
                  <>
                    <span className="flex items-center gap-3">
                      <NavIcon
                        name="team"
                        filled={isTeamActive}
                        className={`w-[18px] h-[18px] shrink-0 transition-transform duration-150 ${
                          isTeamActive ? 'text-indigo-700 dark:text-indigo-300' : 'group-hover:scale-110'
                        }`}
                      />
                      {t('teamAccess')}
                    </span>
                    {pendingReqCount > 0 && (
                      <span className="text-xs font-mono-num font-bold text-rose-600 dark:text-rose-400">
                        {pendingReqCount}
                      </span>
                    )}
                  </>
                )}
              </button>
            )}

            {isAdmin && (
              <button
                type="button"
                data-nav-active={isActivityActive ? 'true' : undefined}
                onClick={() => onOpenSettingsSection('activity')}
                title={sidebarCollapsed ? t('activityLog') : undefined}
                aria-label={t('activityLog')}
                className={
                  sidebarCollapsed
                    ? `group w-11 h-11 mx-auto flex items-center justify-center rounded-xl transition-all duration-150 btn-press ${
                        isActivityActive
                          ? 'text-indigo-700 dark:text-indigo-300'
                          : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 hover:text-indigo-700 dark:hover:text-indigo-200'
                      }`
                    : `group w-full min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm transition-all duration-150 whitespace-nowrap btn-press ${
                        isActivityActive
                          ? 'text-indigo-700 dark:text-indigo-300 font-bold'
                          : 'font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 hover:text-indigo-700 dark:hover:text-indigo-200 hover:font-semibold'
                      }`
                }
              >
                {sidebarCollapsed ? (
                  <NavIcon
                    name="activity"
                    filled={isActivityActive}
                    className="w-[19px] h-[19px] shrink-0 transition-transform duration-150 group-hover:scale-110"
                  />
                ) : (
                  <span className="flex items-center gap-3">
                    <NavIcon
                      name="activity"
                      filled={isActivityActive}
                      className={`w-[18px] h-[18px] shrink-0 transition-transform duration-150 ${
                        isActivityActive ? 'text-indigo-700 dark:text-indigo-300' : 'group-hover:scale-110'
                      }`}
                    />
                    {t('activityLog')}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              data-nav-active={activeTab === 'settings' && !isPropertyActive && !isTeamActive && !isActivityActive ? 'true' : undefined}
              onClick={() => {
                onOpenSettingsSection('menu');
                onSelectTab('settings');
              }}
              title={sidebarCollapsed ? t('navSettings') : undefined}
              aria-label={t('navSettings')}
              className={
                sidebarCollapsed
                  ? `group w-11 h-11 mx-auto flex items-center justify-center rounded-xl transition-all duration-150 btn-press ${
                      activeTab === 'settings' && !isPropertyActive && !isTeamActive && !isActivityActive
                        ? 'text-indigo-700 dark:text-indigo-300'
                        : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 hover:text-indigo-700 dark:hover:text-indigo-200'
                    }`
                  : `group w-full min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm transition-all duration-150 whitespace-nowrap btn-press ${
                      activeTab === 'settings' && !isPropertyActive && !isTeamActive && !isActivityActive
                        ? 'text-indigo-700 dark:text-indigo-300 font-bold'
                        : 'font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 hover:text-indigo-700 dark:hover:text-indigo-200 hover:font-semibold'
                    }`
              }
            >
              {sidebarCollapsed ? (
                <NavIcon
                  name="settings"
                  filled={activeTab === 'settings' && !isPropertyActive && !isTeamActive && !isActivityActive}
                  className="w-[19px] h-[19px] shrink-0 transition-transform duration-150 group-hover:scale-110"
                />
              ) : (
                <span className="flex items-center gap-3">
                  <NavIcon
                    name="settings"
                    filled={activeTab === 'settings' && !isPropertyActive && !isTeamActive && !isActivityActive}
                    className={`w-[18px] h-[18px] shrink-0 transition-transform duration-150 ${
                      activeTab === 'settings' && !isPropertyActive && !isTeamActive && !isActivityActive
                        ? 'text-indigo-700 dark:text-indigo-300'
                        : 'group-hover:scale-110'
                    }`}
                  />
                  {t('navSettings')}
                </span>
              )}
            </button>
          </div>
        </nav>

        <div
          className={`shrink-0 border-t border-indigo-100/70 dark:border-slate-800 ${
            sidebarCollapsed ? 'p-3 space-y-2 flex flex-col items-center' : 'p-4 space-y-3'
          }`}
        >
          {attentionItems.length > 0 && (
            <button
              type="button"
              onClick={() => setActionSheetOpen(true)}
              title={sidebarCollapsed ? `${t('actionNeeded')} (${attentionItems.length})` : undefined}
              aria-label={`${t('actionNeeded')} (${attentionItems.length})`}
              className={
                sidebarCollapsed
                  ? 'relative w-11 h-11 flex items-center justify-center rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 hover:bg-rose-100/70'
                  : 'w-full min-h-[40px] flex items-center justify-between gap-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100/70'
              }
            >
              {sidebarCollapsed ? (
                <>
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {attentionItems.length}
                  </span>
                </>
              ) : (
                <>
                  <span className="flex items-center gap-2 truncate">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    {t('actionNeeded')} ({attentionItems.length})
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                </>
              )}
            </button>
          )}
          {!sidebarCollapsed && <PWAInstallButton compact />}
          {sidebarCollapsed ? (
            <div className="flex flex-col items-center gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => onOpenSettingsSection('profile')}
                title={`${member?.displayName || member?.email} (${roleLabel})`}
                aria-label="Open profile settings"
                className="w-9 h-9 rounded-full bg-gradient-to-br from-indigo-600 to-rose-500 text-white text-xs font-bold flex items-center justify-center shadow-sm hover:opacity-90"
              >
                {userInitial}
              </button>
              {hasPin && (
                <button
                  type="button"
                  onClick={lockAppNow}
                  aria-label={t('lockNow')}
                  title={t('lockNow')}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-slate-800"
                >
                  <Lock className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={logout}
                aria-label={t('signOut')}
                title={t('signOut')}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => onOpenSettingsSection('profile')}
                className="min-w-0 text-left hover:opacity-80"
              >
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                  {member?.displayName || member?.email}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {roleLabel}
                </p>
              </button>
              <div className="flex items-center gap-1 shrink-0">
                {hasPin && (
                  <button
                    type="button"
                    onClick={lockAppNow}
                    aria-label={t('lockNow')}
                    title={t('lockNow')}
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-slate-800"
                  >
                    <Lock className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={logout}
                  aria-label={t('signOut')}
                  title={t('signOut')}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Shell (Right pane scrolls independently on tablet & desktop) */}
      <div className="flex-1 min-w-0 flex flex-col min-h-dvh md:min-h-0 md:h-full print:h-auto print:block">
        {/* Compact Top Bar */}
        <header className="shrink-0 sticky md:static top-0 z-20 pt-safe px-safe bg-white/95 dark:bg-slate-900/95 border-b border-indigo-100/80 dark:border-slate-800 no-print">
          <div className="h-14 md:h-16 px-3 md:px-6 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              {/* Mobile menu + logo */}
              <div className="flex items-center gap-1.5 shrink-0 md:hidden">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  aria-label="Open navigation drawer"
                  className="w-10 h-10 -ml-1 flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-slate-800 shrink-0"
                >
                  <Menu className="w-5 h-5" />
                </button>
                <div className="w-8 h-8 rounded-xl overflow-hidden shadow-sm shrink-0 bg-indigo-900 ring-1 ring-indigo-950/10">
                  <img
                    src={appIconImg}
                    alt="ShopLease"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover block"
                  />
                </div>
              </div>

              {/* Building Switcher (flexes cleanly on mobile, compact left-aligned on tablet/desktop) */}
              <button
                type="button"
                onClick={() => setSwitcherOpen(true)}
                className="min-h-[40px] flex-1 min-w-0 max-w-[240px] sm:max-w-xs md:flex-none md:w-auto md:max-w-sm inline-flex items-center justify-between md:justify-start gap-2 rounded-xl border border-indigo-100 dark:border-slate-700 bg-indigo-50/60 dark:bg-slate-800/80 px-2.5 sm:px-3 py-1.5 text-left hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Building2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <span className="font-display font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100 truncate">
                    {building?.name || t('selectBuilding')}
                  </span>
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              </button>
            </div>

            {/* Right Status + Profile Avatar */}
            <div className="flex items-center gap-1.5 shrink-0">
              {!isOnline && (
                <span
                  title="Offline mode"
                  className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-300 px-1.5"
                >
                  <CloudOff className="w-4 h-4" />
                </span>
              )}
              {isOnline && hasPendingWrites && (
                <span
                  title="Syncing changes"
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-300 px-1.5"
                >
                  <RefreshCw className="w-4 h-4 animate-spin" />
                </span>
              )}
              <button
                type="button"
                onClick={() => onOpenSettingsSection('preferences')}
                aria-label={t('menuNotificationsPrefs')}
                title={t('menuNotificationsPrefs')}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-slate-800 transition-colors"
              >
                <Bell className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onOpenSettingsSection('profile')}
                aria-label="Open profile settings"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center"
              >
                <span className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-600 to-rose-500 text-white text-xs font-bold flex items-center justify-center shadow-sm">
                  {userInitial}
                </span>
              </button>
            </div>
          </div>
        </header>

        {/* Independent Scrollable Right Viewport */}
        <main
          ref={mainRef}
          className={`flex-1 min-w-0 print:overflow-visible ${
            drawerOpen ? 'overflow-hidden pointer-events-none' : 'md:overflow-y-auto md:overscroll-y-contain'
          }`}
        >
          <div
            className={`py-4 md:py-7 px-safe-4 md-px-safe-8 max-w-7xl w-full mx-auto ${
              attentionItems.length > 0
                ? 'pb-[calc(6.75rem+env(safe-area-inset-bottom,0px))] md:pb-10'
                : 'pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] md:pb-10'
            }`}
          >
            <div key={currentRouteKey} className={pageFlowClass}>
              {children}
            </div>
          </div>
        </main>
      </div>

      {/* Docked Slim Action Needed Bar (Mobile — positioned directly above bottom navbar) */}
      {attentionItems.length > 0 && firstAlert && (
        <div className="md:hidden fixed bottom-[calc(58px+env(safe-area-inset-bottom,0px))] left-0 right-0 z-20 px-safe no-print animate-banner-in">
          <button
            type="button"
            onClick={() => setActionSheetOpen(true)}
            className="w-full h-9 px-4 bg-gradient-to-r from-rose-600 via-rose-500 to-indigo-600 text-white flex items-center justify-between gap-2 text-xs font-medium shadow-md btn-press"
          >
            <span className="flex items-center gap-2 min-w-0 truncate">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span className="font-semibold shrink-0">{t('actionNeeded')} ({attentionItems.length}):</span>
              <span className="truncate opacity-95">{firstAlert.title}</span>
            </span>
            <ChevronRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
      )}

      {/* Mobile Bottom Navigation Bar (4 destinations + Elevated Center '+' Pop-up Button) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-indigo-100/90 dark:border-slate-800 pb-safe no-print shadow-[0_-4px_16px_rgba(49,46,129,0.06)]"
      >
        <div className="relative grid grid-cols-5 h-[58px] items-center">

          {/* Home */}
          <button
            type="button"
            onClick={() => onSelectTab('home')}
            className={`relative z-10 group flex flex-col items-center justify-center min-h-[44px] h-[46px] transition-all duration-150 btn-press ${
              activeTab === 'home'
                ? 'text-indigo-700 dark:text-indigo-300 font-bold'
                : 'font-medium text-slate-500 dark:text-slate-400 hover:text-indigo-700 dark:hover:text-indigo-200 hover:font-semibold'
            }`}
          >
            <NavIcon
              name="home"
              filled={activeTab === 'home'}
              className={`w-[20px] h-[20px] transition-transform duration-150 ${
                activeTab === 'home' ? 'scale-105' : 'group-hover:scale-105'
              }`}
            />
            <span className="text-[11px] mt-0.5 whitespace-nowrap leading-none">{t('navHome')}</span>
          </button>

          {/* Premise (Unified 3D Map + Shop Units) */}
          <button
            type="button"
            onClick={() => onSelectTab('premise')}
            className={`relative z-10 group flex flex-col items-center justify-center min-h-[44px] h-[46px] transition-all duration-150 btn-press ${
              activeTab === 'premise'
                ? 'text-indigo-700 dark:text-indigo-300 font-bold'
                : 'font-medium text-slate-500 dark:text-slate-400 hover:text-indigo-700 dark:hover:text-indigo-200 hover:font-semibold'
            }`}
          >
            <NavIcon
              name="premise"
              filled={activeTab === 'premise'}
              className={`w-[20px] h-[20px] transition-transform duration-150 ${
                activeTab === 'premise' ? 'scale-105' : 'group-hover:scale-105'
              }`}
            />
            <span className="text-[11px] mt-0.5 whitespace-nowrap leading-none">{t('navPremise')}</span>
          </button>

          {/* Center Plus Trigger (vertically & horizontally centered inside the navbar box) */}
          <div className="relative z-10 h-full flex items-center justify-center">
            <button
              type="button"
              aria-label={t('quickCreate')}
              onClick={() => setQuickSheetOpen(true)}
              className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-600 to-rose-500 text-white shadow-md flex items-center justify-center btn-press hover:opacity-95"
            >
              <Plus className="w-6 h-6" />
            </button>
          </div>

          {/* Agreements */}
          <button
            type="button"
            onClick={() => onSelectTab('agreements')}
            className={`relative z-10 group flex flex-col items-center justify-center min-h-[44px] h-[46px] transition-all duration-150 btn-press ${
              activeTab === 'agreements' && activeAgreementsMode !== 'templates'
                ? 'text-indigo-700 dark:text-indigo-300 font-bold'
                : 'font-medium text-slate-500 dark:text-slate-400 hover:text-indigo-700 dark:hover:text-indigo-200 hover:font-semibold'
            }`}
          >
            <NavIcon
              name="agreements"
              filled={activeTab === 'agreements' && activeAgreementsMode !== 'templates'}
              className={`w-[20px] h-[20px] transition-transform duration-150 ${
                activeTab === 'agreements' && activeAgreementsMode !== 'templates'
                  ? 'scale-105'
                  : 'group-hover:scale-105'
              }`}
            />
            <span className="text-[11px] mt-0.5 whitespace-nowrap leading-none">{t('navAgreements')}</span>
          </button>

          {/* Tenants */}
          <button
            type="button"
            onClick={() => onSelectTab('tenants')}
            className={`relative z-10 group flex flex-col items-center justify-center min-h-[44px] h-[46px] transition-all duration-150 btn-press ${
              activeTab === 'tenants'
                ? 'text-indigo-700 dark:text-indigo-300 font-bold'
                : 'font-medium text-slate-500 dark:text-slate-400 hover:text-indigo-700 dark:hover:text-indigo-200 hover:font-semibold'
            }`}
          >
            <NavIcon
              name="tenants"
              filled={activeTab === 'tenants'}
              className={`w-[20px] h-[20px] transition-transform duration-150 ${
                activeTab === 'tenants' ? 'scale-105' : 'group-hover:scale-105'
              }`}
            />
            <span className="text-[11px] mt-0.5 whitespace-nowrap leading-none">{t('navTenants')}</span>
          </button>
        </div>
      </nav>

      {/* 3-Line Menu Slide-Over Drawer (Mobile Only) */}
      {drawerOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 flex overscroll-none"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <button
            type="button"
            aria-label="Close drawer backdrop"
            onClick={() => setDrawerOpen(false)}
            onTouchMove={(e) => e.preventDefault()}
            onWheel={(e) => e.preventDefault()}
            className="fixed inset-0 bg-slate-950/60 animate-backdrop-in touch-none overscroll-none"
          />
          <aside className="relative w-[84vw] max-w-xs bg-white dark:bg-slate-900 h-full max-h-full flex flex-col shadow-2xl border-r border-indigo-100 dark:border-slate-800 z-10 overflow-hidden overscroll-none animate-drawer-in">
            {/* Profile Hero with Skyline Vector (shrink-0 prevents top clipping on tall menus) */}
            <div className="shrink-0 relative overflow-hidden px-5 pb-5 pt-safe-5 bg-gradient-to-br from-indigo-900 via-indigo-700 to-rose-600 text-white space-y-3 touch-none overscroll-none">
              <div className="flex items-center justify-between relative z-10">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl overflow-hidden border border-white/25 shadow-sm shrink-0 bg-indigo-900">
                    <img
                      src={appIconImg}
                      alt="ShopLease"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <span className="font-display font-bold text-base tracking-tight truncate">
                    {t('appName')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close drawer"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-white/90 hover:bg-white/10 shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="relative z-10 flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center font-display font-bold text-sm shrink-0">
                  {userInitial}
                </div>
                <div className="min-w-0">
                  <p className="font-display font-bold text-sm truncate">
                    {member?.displayName || user?.displayName || 'User'}
                  </p>
                  <p className="text-[11px] text-indigo-100 truncate">{user?.email}</p>
                  <p className="text-[11px] text-rose-100 font-medium truncate">
                    {roleLabel} · {building?.name || 'Complex'}
                  </p>
                </div>
              </div>
              <div aria-hidden="true" className="absolute inset-x-0 bottom-0 pointer-events-none">
                <DrawerSkylineAccent className="w-full h-11 opacity-15" />
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain touch-pan-y p-3 space-y-4">
              {/* Instant Language Switcher */}
              <div className="px-2 pt-1 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {t('language')}
                </span>
                <LanguageSegmentedSwitch compact />
              </div>

              <div className="space-y-1">
                <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {t('workspaceLabel')}
                </p>
                {PRIMARY_NAV.map((item) => {
                  const active =
                    item.id === 'agreements'
                      ? activeTab === 'agreements' && activeAgreementsMode !== 'templates'
                      : activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setDrawerOpen(false);
                        onSelectTab(item.id);
                      }}
                      className={`group w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center gap-3 text-sm transition-all duration-150 btn-press ${
                        active
                          ? 'text-indigo-700 dark:text-indigo-300 font-bold'
                          : 'font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 hover:text-indigo-700 dark:hover:text-indigo-200 hover:font-semibold'
                      }`}
                    >
                      {active && (
                        <span className="w-[3.5px] h-4 rounded-full bg-indigo-600 dark:bg-indigo-400 -ml-2 mr-0.5 shrink-0" />
                      )}
                      <NavIcon
                        name={item.iconName}
                        filled={active}
                        className={`w-[18px] h-[18px] shrink-0 transition-transform duration-150 ${
                          active ? 'text-indigo-700 dark:text-indigo-300' : 'group-hover:scale-110'
                        }`}
                      />
                      {t(item.labelKey)}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1 pt-2 border-t border-slate-100 dark:border-slate-800">
                <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {t('managementLabel')}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    setSwitcherOpen(true);
                  }}
                  className="group w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center justify-between text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 hover:text-indigo-700 dark:hover:text-indigo-200 hover:font-semibold transition-all duration-150 btn-press"
                >
                  <span className="flex items-center gap-3">
                    <Building2 className="w-[18px] h-[18px] text-indigo-600 dark:text-indigo-400 transition-transform duration-150 group-hover:scale-110" />
                    {isSuperAdmin ? t('switchOrAddBuilding') : t('switchBuilding')}
                  </span>
                  <span className="text-xs font-mono-num text-slate-400">{buildings.length}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onOpenSettingsSection(missingPropertyCount > 0 ? 'owner' : 'buildings');
                  }}
                  className={`group w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center justify-between text-sm transition-all duration-150 btn-press ${
                    isPropertyActive
                      ? 'text-indigo-700 dark:text-indigo-300 font-bold'
                      : 'font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 hover:text-indigo-700 dark:hover:text-indigo-200 hover:font-semibold'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    {isPropertyActive && (
                      <span className="w-[3.5px] h-4 rounded-full bg-indigo-600 dark:bg-indigo-400 -ml-2 mr-0.5 shrink-0" />
                    )}
                    <NavIcon
                      name="property"
                      filled={isPropertyActive}
                      className={`w-[18px] h-[18px] transition-transform duration-150 ${
                        isPropertyActive
                          ? 'text-indigo-700 dark:text-indigo-300'
                          : 'text-indigo-600 dark:text-indigo-400 group-hover:scale-110'
                      }`}
                    />
                    {t('propertyLessor')}
                  </span>
                  {missingPropertyCount > 0 && (
                    <span className="text-xs font-mono-num font-bold text-rose-600 dark:text-rose-400">
                      {missingPropertyCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    if (onOpenTemplates) onOpenTemplates();
                    else onOpenSettingsSection('templates');
                  }}
                  className={`group w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center gap-3 text-sm transition-all duration-150 btn-press ${
                    isTemplatesActive
                      ? 'text-indigo-700 dark:text-indigo-300 font-bold'
                      : 'font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 hover:text-indigo-700 dark:hover:text-indigo-200 hover:font-semibold'
                  }`}
                >
                  {isTemplatesActive && (
                    <span className="w-[3.5px] h-4 rounded-full bg-indigo-600 dark:bg-indigo-400 -ml-2 mr-0.5 shrink-0" />
                  )}
                  <NavIcon
                    name="templates"
                    filled={isTemplatesActive}
                    className={`w-[18px] h-[18px] transition-transform duration-150 ${
                      isTemplatesActive ? 'text-indigo-700 dark:text-indigo-300' : 'text-rose-500 group-hover:scale-110'
                    }`}
                  />
                  {t('templatesVersions')}
                </button>
                {isAdmin && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setDrawerOpen(false);
                        onOpenSettingsSection('team');
                      }}
                      className={`group w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center justify-between text-sm transition-all duration-150 btn-press ${
                        isTeamActive
                          ? 'text-indigo-700 dark:text-indigo-300 font-bold'
                          : 'font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 hover:text-indigo-700 dark:hover:text-indigo-200 hover:font-semibold'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        {isTeamActive && (
                          <span className="w-[3.5px] h-4 rounded-full bg-indigo-600 dark:bg-indigo-400 -ml-2 mr-0.5 shrink-0" />
                        )}
                        <NavIcon
                          name="team"
                          filled={isTeamActive}
                          className={`w-[18px] h-[18px] transition-transform duration-150 ${
                            isTeamActive
                              ? 'text-indigo-700 dark:text-indigo-300'
                              : 'text-indigo-600 dark:text-indigo-400 group-hover:scale-110'
                          }`}
                        />
                        {t('teamAccess')}
                      </span>
                      {pendingReqCount > 0 && (
                        <span className="text-xs font-mono-num font-bold text-rose-600 dark:text-rose-400">
                          {pendingReqCount}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDrawerOpen(false);
                        onOpenSettingsSection('activity');
                      }}
                      className={`group w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center gap-3 text-sm transition-all duration-150 btn-press ${
                        isActivityActive
                          ? 'text-indigo-700 dark:text-indigo-300 font-bold'
                          : 'font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 hover:text-indigo-700 dark:hover:text-indigo-200 hover:font-semibold'
                      }`}
                    >
                      {isActivityActive && (
                        <span className="w-[3.5px] h-4 rounded-full bg-indigo-600 dark:bg-indigo-400 -ml-2 mr-0.5 shrink-0" />
                      )}
                      <NavIcon
                        name="activity"
                        filled={isActivityActive}
                        className={`w-[18px] h-[18px] transition-transform duration-150 ${
                          isActivityActive
                            ? 'text-indigo-700 dark:text-indigo-300'
                            : 'text-indigo-600 dark:text-indigo-400 group-hover:scale-110'
                        }`}
                      />
                      {t('activityLog')}
                    </button>
                  </>
                )}
              </div>

              <div className="space-y-1 pt-2 border-t border-slate-100 dark:border-slate-800">
                <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {t('preferencesDeviceLabel')}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onOpenSettingsSection('profile');
                  }}
                  className={`group w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center gap-3 text-sm transition-all duration-150 btn-press ${
                    isProfileActive
                      ? 'text-indigo-700 dark:text-indigo-300 font-bold'
                      : 'font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 hover:text-indigo-700 dark:hover:text-indigo-200 hover:font-semibold'
                  }`}
                >
                  {isProfileActive && (
                    <span className="w-[3.5px] h-4 rounded-full bg-indigo-600 dark:bg-indigo-400 -ml-2 mr-0.5 shrink-0" />
                  )}
                  <UserCheck
                    className={`w-[18px] h-[18px] transition-transform duration-150 ${
                      isProfileActive
                        ? 'text-indigo-700 dark:text-indigo-300'
                        : 'text-indigo-600 dark:text-indigo-400 group-hover:scale-110'
                    }`}
                  />
                  {t('userProfile')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onOpenSettingsSection('preferences');
                  }}
                  className={`group w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center gap-3 text-sm transition-all duration-150 btn-press ${
                    isPrefsActive
                      ? 'text-indigo-700 dark:text-indigo-300 font-bold'
                      : 'font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 hover:text-indigo-700 dark:hover:text-indigo-200 hover:font-semibold'
                  }`}
                >
                  {isPrefsActive && (
                    <span className="w-[3.5px] h-4 rounded-full bg-indigo-600 dark:bg-indigo-400 -ml-2 mr-0.5 shrink-0" />
                  )}
                  <Bell
                    className={`w-[18px] h-[18px] transition-transform duration-150 ${
                      isPrefsActive ? 'text-indigo-700 dark:text-indigo-300' : 'text-amber-500 group-hover:scale-110'
                    }`}
                  />
                  {t('menuNotificationsPrefs')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onOpenSettingsSection('menu');
                    onSelectTab('settings');
                  }}
                  className={`group w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center justify-between text-sm transition-all duration-150 btn-press ${
                    isSettingsHubActive
                      ? 'text-indigo-700 dark:text-indigo-300 font-bold'
                      : 'font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 hover:text-indigo-700 dark:hover:text-indigo-200 hover:font-semibold'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    {isSettingsHubActive && (
                      <span className="w-[3.5px] h-4 rounded-full bg-indigo-600 dark:bg-indigo-400 -ml-2 mr-0.5 shrink-0" />
                    )}
                    <NavIcon
                      name="settings"
                      filled={isSettingsHubActive}
                      className={`w-[18px] h-[18px] transition-transform duration-150 ${
                        isSettingsHubActive ? 'text-indigo-700 dark:text-indigo-300' : 'text-slate-500 group-hover:scale-110'
                      }`}
                    />
                    {t('allSettingsHub')}
                  </span>
                </button>
              </div>
            </div>

            <div className="shrink-0 px-4 sm:px-5 py-4 pb-safe-5 border-t border-slate-100 dark:border-slate-800 space-y-2 touch-none overscroll-none">
              <PWAInstallButton compact />
              {hasPin && (
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    lockAppNow();
                  }}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center gap-3 text-sm font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/30"
                >
                  <Lock className="w-4 h-4" />
                  {t('lockNow')}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  logout();
                }}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center gap-3 text-sm font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
              >
                <LogOut className="w-4 h-4" />
                {t('signOut')}
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Multi-Building Switcher Sheet */}
      {switcherOpen && (
        <ModalShell
          onClose={() => setSwitcherOpen(false)}
          title={t('switchBuilding')}
          subtitle="Manage shops, tenants & deeds per property"
          closeAriaLabel="Close switcher"
          maxWidthClass="sm:max-w-md"
          footer={
            isSuperAdmin ? (
              <button
                type="button"
                onClick={() => {
                  setSwitcherOpen(false);
                  onQuickAction('building');
                }}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-rose-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:opacity-95 btn-press"
              >
                <Plus className="w-4 h-4" />
                {t('quickAddBuilding')}
              </button>
            ) : undefined
          }
        >
          <div className="space-y-2">
            {buildings.map((b) => {
              const isSelected = b.id === activeBuildingId;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    switchBuilding(b.id);
                    setSwitcherOpen(false);
                  }}
                  className={`w-full min-h-[60px] p-3.5 rounded-2xl border text-left flex items-center justify-between gap-3 transition-colors ${
                    isSelected
                      ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40'
                      : 'border-slate-200 dark:border-slate-800 hover:border-indigo-300'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {b.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {b.floors} floor{b.floors === 1 ? '' : 's'} · {b.address}
                    </p>
                  </div>
                  {isSelected && <Check className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />}
                </button>
              );
            })}
          </div>
        </ModalShell>
      )}

      {/* Center '+' Quick Create Action Sheet */}
      {quickSheetOpen && (
        <ModalShell
          onClose={() => setQuickSheetOpen(false)}
          title={t('quickCreate')}
          subtitle={building?.name || t('selectBuilding')}
          closeAriaLabel="Close quick menu"
          maxWidthClass="sm:max-w-md"
        >
          <div className="grid grid-cols-1 gap-2.5">
            <button
              type="button"
              onClick={() => handleQuickPick('agreement')}
              className="min-h-[58px] px-4 py-3 rounded-2xl bg-gradient-to-r from-indigo-600 to-rose-500 text-white flex items-center justify-between gap-3 text-left shadow-sm"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                  <NavIcon name="agreements" filled className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold">{t('quickNewAgreement')}</p>
                  <p className="text-xs text-indigo-100">{t('quickNewAgreementSub')}</p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 shrink-0" />
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleQuickPick('shop')}
                className="min-h-[68px] p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-indigo-400 bg-slate-50/70 dark:bg-slate-800/50 text-left space-y-1"
              >
                <Store className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                <p className="text-sm font-semibold">{t('quickAddShop')}</p>
                <p className="text-[11px] text-slate-500">{t('quickAddShopSub')}</p>
              </button>

              <button
                type="button"
                onClick={() => handleQuickPick('tenant')}
                className="min-h-[68px] p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-rose-400 bg-slate-50/70 dark:bg-slate-800/50 text-left space-y-1"
              >
                <UserPlus className="w-5 h-5 text-rose-500" />
                <p className="text-sm font-semibold">{t('quickAddTenant')}</p>
                <p className="text-[11px] text-slate-500">{t('quickAddTenantSub')}</p>
              </button>
            </div>

            {isAdmin && (
              <div className={`grid ${isSuperAdmin ? 'grid-cols-2' : 'grid-cols-1'} gap-2.5`}>
                <button
                  type="button"
                  onClick={() => handleQuickPick('template')}
                  className="min-h-[64px] p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-indigo-400 text-left space-y-1"
                >
                  <Layers className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                  <p className="text-sm font-semibold">{t('quickCustomTemplate')}</p>
                  <p className="text-[11px] text-slate-500">{t('quickCustomTemplateSub')}</p>
                </button>

                {isSuperAdmin && (
                  <button
                    type="button"
                    onClick={() => handleQuickPick('building')}
                    className="min-h-[64px] p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-indigo-400 text-left space-y-1"
                  >
                    <Building2 className="w-5 h-5 text-rose-500" />
                    <p className="text-sm font-semibold">{t('quickAddBuilding')}</p>
                    <p className="text-[11px] text-slate-500">{t('quickAddBuildingSub')}</p>
                  </button>
                )}
              </div>
            )}
          </div>
        </ModalShell>
      )}

      {/* Action Needed Bottom Sheet */}
      {actionSheetOpen && (
        <ModalShell
          onClose={() => setActionSheetOpen(false)}
          title={`${t('actionNeeded')} (${attentionItems.length})`}
          subtitle="Tap an item to review and resolve it"
          closeAriaLabel="Close alerts"
          maxWidthClass="sm:max-w-lg"
          bodyClassName="!px-0 !py-0"
        >
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {attentionItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActionSheetOpen(false);
                  onResolveAttention(item);
                }}
                className="w-full min-h-[64px] px-5 sm:px-6 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
                      item.kind === 'overdue'
                        ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300'
                        : item.kind === 'escalation'
                        ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300'
                        : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {item.kind === 'escalation' ? (
                      <TrendingUp className="w-5 h-5" />
                    ) : (
                      <AlertTriangle className="w-5 h-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {item.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {item.subtitle}
                    </p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            ))}
          </div>
        </ModalShell>
      )}
    </div>
  );
};
