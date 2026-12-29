import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Menu,
  User,
  Search,
  LayoutDashboard,
  ListOrdered,
  Users,
  Stethoscope,
  CalendarClock,
  BookOpen,
  Pill,
  Wallet,
  Settings,
  Sun,
  Moon,
  Lock,
  LogOut,
  RefreshCw,
  Globe,
  X,
  Keyboard,
  WifiOff,
  CheckCircle2,
  PanelLeftClose,
  PanelLeftOpen,
  Volume2,
  VolumeX,
  Receipt
} from 'lucide-react';
import { useClinic } from '../context/ClinicContext.jsx';
import { canRoleAccessRoute, KEYBOARD_SHORTCUTS } from '../services/router.js';
import { remedySlug, todayStr } from '../services/seed.js';
import { isSoundMuted, toggleSoundMuted, playAlertSound } from '../services/sound.js';
import { Modal, ClinicMonogram, lockBodyScroll, unlockBodyScroll } from './primitives.jsx';
import { useVirtualKeyboard, useOverlayBackButton, isCoarsePointerDevice } from '../hooks/useVirtualKeyboard.js';

export default function AppShell({ route, children }) {
  const {
    user,
    authRole,
    isPinEnabled,
    lang,
    setLanguage,
    palette,
    colorMode,
    updateSettings,
    syncState,
    isOnline,
    pendingWritesCount,
    triggerManualSync,
    handleLockNow,
    handleSignOut,
    requestNavigation,
    patients,
    medicines,
    tokenQueue,
    bills,
    settings,
    showToast,
    t
  } = useClinic();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [soundMuted, setSoundMutedState] = useState(() => isSoundMuted());
  const [pwaUpdateReady, setPwaUpdateReady] = useState(false);
  const { isKeyboardOpen } = useVirtualKeyboard();
  const drawerTouchStartXRef = useRef(null);

  useOverlayBackButton(drawerOpen, () => setDrawerOpen(false));

  const handleToggleSound = () => {
    const nextMuted = toggleSoundMuted();
    setSoundMutedState(nextMuted);
    if (!nextMuted) playAlertSound();
    showToast(nextMuted ? t('muteSound') : t('unmuteSound'));
  };

  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    let hadController = Boolean(navigator.serviceWorker.controller);
    const onControllerChange = () => {
      if (hadController) setPwaUpdateReady(true);
      hadController = true;
    };
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    return () => navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
  }, []);
  const [accountOpen, setAccountOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [cmdIndex, setCmdIndex] = useState(0);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem('alshifa_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });
  const gPrefixRef = useRef(0);

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed(prev => {
      const next = !prev;
      try {
        localStorage.setItem('alshifa_sidebar_collapsed', next ? '1' : '0');
      } catch {}
      return next;
    });
  };

  const navItems = useMemo(
    () =>
      [
        { id: 'dashboard', path: '/dashboard', label: t('navHome'), icon: LayoutDashboard },
        { id: 'queue', path: '/queue', label: t('navQueue'), icon: ListOrdered },
        { id: 'patients', path: '/patients', label: t('navPatients'), icon: Users },
        { id: 'consultation', path: '/consultation/new', label: t('navConsult'), icon: Stethoscope },
        { id: 'followups', path: '/followups', label: t('navFollowUps'), icon: CalendarClock },
        { id: 'register', path: '/register', label: t('navRegister'), icon: BookOpen },
        { id: 'pharmacy', path: '/pharmacy', label: t('navPharmacy'), icon: Pill },
        { id: 'finance', path: '/finance', label: t('navFinance'), icon: Wallet },
        { id: 'settings', path: '/settings', label: t('navSettings'), icon: Settings }
      ].filter(item => canRoleAccessRoute(authRole, item.id)),
    [authRole, t]
  );

  // Full Keyboard Shortcuts Engine: Ctrl+K, ?, N, and G + (D/Q/P/F/R/M/B/S)
  useEffect(() => {
    const onKeyDown = e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen(v => !v);
        setCmdQuery('');
        setCmdIndex(0);
        return;
      }

      const tag = document.activeElement?.tagName;
      const editing =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        document.activeElement?.isContentEditable;
      if (editing || e.ctrlKey || e.metaKey || e.altKey) return;

      // Never trigger global navigation/utility shortcuts behind an open modal, FullScreenForm, or drawer
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;

      // Ignore pure modifier keypresses so Shift does not consume the `g` prefix
      if (e.key === 'Shift' || e.key === 'Control' || e.key === 'Alt' || e.key === 'Meta') return;

      const key = e.key.toLowerCase();

      if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen(v => !v);
        return;
      }

      const now = Date.now();
      if (key === 'g') {
        gPrefixRef.current = now;
        return;
      }

      if (now - gPrefixRef.current < 900) {
        const seq = `g ${key}`;
        const match = KEYBOARD_SHORTCUTS.find(s => s.seq === seq);
        gPrefixRef.current = 0;
        if (match && canRoleAccessRoute(authRole, match.routeId)) {
          e.preventDefault();
          requestNavigation(match.path);
        }
        return;
      }

      if (key === 'n' && canRoleAccessRoute(authRole, 'consultation')) {
        e.preventDefault();
        requestNavigation('/consultation/new');
        return;
      }
      if (key === 't' && canRoleAccessRoute(authRole, 'queue')) {
        e.preventDefault();
        requestNavigation('/queue');
        return;
      }
      if (key === 'm') {
        e.preventDefault();
        handleToggleSound();
        return;
      }
      if (e.shiftKey && key === 's') {
        e.preventDefault();
        triggerManualSync();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authRole, requestNavigation, triggerManualSync, showToast, t]);

  // Ref-counted body scroll lock + Escape key for Mobile Drawer
  useEffect(() => {
    if (!drawerOpen) return;
    lockBodyScroll();
    const onEsc = e => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => {
      unlockBodyScroll();
      window.removeEventListener('keydown', onEsc);
    };
  }, [drawerOpen]);

  // Escape-to-close + mobile scroll lock for Account Dropdown
  useEffect(() => {
    if (!accountOpen) return;
    if (isCoarsePointerDevice()) lockBodyScroll();
    const onEsc = e => {
      if (e.key === 'Escape') setAccountOpen(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => {
      if (isCoarsePointerDevice()) unlockBodyScroll();
      window.removeEventListener('keydown', onEsc);
    };
  }, [accountOpen]);

  useEffect(() => {
    setDrawerOpen(false);
    setAccountOpen(false);
    setCmdOpen(false);
    setShortcutsOpen(false);
  }, [route.path]);

  const cmdResults = useMemo(() => {
    const q = cmdQuery.trim().toLowerCase();
    const today = todayStr();

    const quickActions = [
      {
        kind: 'action',
        id: 'act_sync',
        title: t('shortcutSync'),
        sub: 'Shift + S',
        onRun: () => triggerManualSync(),
        icon: RefreshCw
      },
      {
        kind: 'action',
        id: 'act_mute',
        title: soundMuted ? t('unmuteSound') : t('muteSound'),
        sub: 'M',
        onRun: () => handleToggleSound(),
        icon: soundMuted ? Volume2 : VolumeX
      }
    ].filter(a => !q || a.title.toLowerCase().includes(q));

    const matchedNav = navItems
      .filter(i => !q || i.label.toLowerCase().includes(q) || i.path.includes(q))
      .map(i => ({ kind: 'nav', id: i.id, title: i.label, sub: i.path, path: i.path, icon: i.icon }));

    const matchedTokens = q
      ? (tokenQueue || [])
          .filter(
            tk =>
              tk &&
              tk.date === today &&
              (`#${tk.tokenNo}`.includes(q) ||
                String(tk.patientName || '').toLowerCase().includes(q) ||
                String(tk.patientId || '').toLowerCase().includes(q))
          )
          .slice(0, 4)
          .map(tk => ({
            kind: 'token',
            id: tk.id,
            title: `#${tk.tokenNo} · ${tk.patientName}`,
            sub: `${t(`status_${tk.status}`)} · ${tk.doctorName || ''}`,
            path: '/queue',
            icon: ListOrdered
          }))
      : [];

    const matchedPatients = (q ? patients : patients.slice(0, 4))
      .filter(
        p =>
          !q ||
          String(p.name || '').toLowerCase().includes(q) ||
          String(p.id || '').toLowerCase().includes(q) ||
          String(p.phone || '').includes(q)
      )
      .slice(0, 6)
      .map(p => ({
        kind: 'patient',
        id: p.id,
        title: p.name,
        sub: `${p.id}${p.phone ? ` · ${p.phone}` : ''}`,
        path: `/patients/${encodeURIComponent(p.id)}`,
        icon: Users
      }));

    // Search Medicines by Name OR Shelf/Rack location!
    const matchedMeds = q
      ? medicines
          .filter(
            m =>
              String(m.name || '').toLowerCase().includes(q) ||
              String(m.shelf || '').toLowerCase().includes(q) ||
              String(m.potency || '').toLowerCase().includes(q)
          )
          .slice(0, 5)
          .map(m => ({
            kind: 'remedy',
            id: m.id,
            title: `${m.name} ${m.potency || ''}`.trim(),
            sub: `${m.shelf ? `[${m.shelf}] · ` : ''}Qty: ${m.qty || 0}`,
            path: `/pharmacy/remedies/${encodeURIComponent(remedySlug(m.name))}`,
            icon: Pill
          }))
      : [];

    const matchedBills = q
      ? (bills || [])
          .filter(
            b =>
              String(b.id || '').toLowerCase().includes(q) ||
              String(b.patientName || '').toLowerCase().includes(q)
          )
          .slice(0, 3)
          .map(b => ({
            kind: 'bill',
            id: b.id,
            title: `${b.id} · ${b.patientName || b.patientId}`,
            sub: `${b.date} · Rs. ${b.amount} (${t(b.status || 'paid')})`,
            path: '/finance',
            icon: Receipt
          }))
      : [];

    return [...matchedTokens, ...matchedPatients, ...matchedMeds, ...matchedBills, ...matchedNav, ...quickActions];
  }, [cmdQuery, navItems, patients, medicines, tokenQueue, bills, soundMuted, t, triggerManualSync]);

  useEffect(() => {
    setCmdIndex(0);
  }, [cmdQuery, cmdOpen]);

  const handleCmdKeyDown = e => {
    if (cmdResults.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setCmdIndex(i => (i + 1) % cmdResults.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setCmdIndex(i => (i - 1 + cmdResults.length) % cmdResults.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = cmdResults[cmdIndex];
      if (target) {
        setCmdOpen(false);
        if (target.onRun) target.onRun();
        else if (target.path) requestNavigation(target.path);
      }
    }
  };

  const isNavActive = itemId => {
    if (route.name === itemId) return true;
    if (itemId === 'patients' && (route.name === 'patient_profile' || route.name === 'patient_compare')) return true;
    if (itemId === 'consultation' && (route.name === 'visit_edit' || route.name === 'visit_detail')) return true;
    if (itemId === 'register' && route.name === 'visit_detail' && !canRoleAccessRoute(authRole, 'consultation')) return true;
    if (itemId === 'pharmacy' && route.name === 'remedy_detail') return true;
    return false;
  };

  const bottomItems = [
    { id: 'dashboard', path: '/dashboard', label: t('navHome'), icon: LayoutDashboard },
    { id: 'queue', path: '/queue', label: t('navQueue'), icon: ListOrdered },
    { id: 'patients', path: '/patients', label: t('navPatients'), icon: Users },
    ...(canRoleAccessRoute(authRole, 'consultation')
      ? [{ id: 'consultation', path: '/consultation/new', label: t('navConsult'), icon: Stethoscope }]
      : [{ id: 'finance', path: '/finance', label: t('navFinance'), icon: Wallet }])
  ];

  const palettes = [
    { id: 'teal', label: t('paletteTeal'), swatch: '#0f766e' },
    { id: 'navy', label: t('paletteNavy'), swatch: '#1b1f5c' },
    { id: 'emerald', label: t('paletteEmerald'), swatch: '#047857' },
    { id: 'slate', label: t('paletteSlate'), swatch: '#334155' }
  ];

  return (
    <div className="min-h-[100dvh] flex bg-[var(--surface-canvas)] text-[var(--text-primary)]">
      {/* Collapsible Desktop Sidebar (256px Expanded <-> 72px Icon Rail with Hover Tooltips) */}
      <aside
        className={`no-print hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 lg:start-0 bg-[var(--surface-card)] border-e border-[var(--border-hairline)] z-30 transition-all duration-200 ${
          sidebarCollapsed ? 'lg:w-[76px]' : 'lg:w-64'
        }`}
      >
        <div
          className={`h-14 border-b border-[var(--border-hairline)] flex items-center ${
            sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <button
            type="button"
            onClick={() => requestNavigation('/dashboard')}
            title={t('clinicName')}
            className="flex items-center gap-2.5 text-start min-w-0 hover:opacity-90 transition"
          >
            <ClinicMonogram lang={lang} size="md" />
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <div className="text-sm font-bold truncate text-slate-900 dark:text-white">
                  {t('clinicName')}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {t(`role_${authRole}`)}
                </div>
              </div>
            )}
          </button>

          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            title={sidebarCollapsed ? t('expandSidebar') : t('collapseSidebar')}
            aria-label={sidebarCollapsed ? t('expandSidebar') : t('collapseSidebar')}
            className="touch-target rounded-lg inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4 rtl:rotate-180" />
            ) : (
              <PanelLeftClose className="w-4 h-4 rtl:rotate-180" />
            )}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-2 space-y-0.5">
          {navItems.map(item => {
            const Icon = item.icon;
            const active = isNavActive(item.id);
            return (
              <div key={item.id} className="relative">
                <button
                  type="button"
                  onClick={() => requestNavigation(item.path)}
                  title={sidebarCollapsed ? item.label : undefined}
                  aria-label={item.label}
                  className={`w-full min-h-[42px] ${
                    sidebarCollapsed ? 'justify-center px-0' : 'px-3 gap-3'
                  } rounded-xl flex items-center text-sm font-semibold transition ${
                    active
                      ? 'brand-soft-bg'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </button>
              </div>
            );
          })}
        </nav>

        <div className="p-2.5 border-t border-[var(--border-hairline)] space-y-1.5">
          <button
            type="button"
            onClick={() => {
              setCmdOpen(true);
              setCmdQuery('');
            }}
            title={t('quickSearch')}
            aria-label={t('quickSearch')}
            className={`w-full min-h-[44px] ${
              sidebarCollapsed ? 'justify-center px-0' : 'px-3 justify-between'
            } rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 text-sm flex items-center hover:bg-slate-100 dark:hover:bg-slate-800`}
          >
            <span className="inline-flex items-center gap-2">
              <Search className="w-4 h-4" />
              {!sidebarCollapsed && <span>{t('quickSearch')}</span>}
            </span>
            {!sidebarCollapsed && (
              <kbd className="font-mono text-xs px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                Ctrl K
              </kbd>
            )}
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-all duration-200 ${
          sidebarCollapsed ? 'lg:ps-[76px]' : 'lg:ps-64'
        }`}
      >
        <header className="no-print sticky top-0 z-30 safe-area-top safe-area-x bg-[var(--surface-card)] border-b border-[var(--border-hairline)]">
          <div className="h-14 sm:h-16 px-3 sm:px-6 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {/* Show clinic branding on mobile/tablet OR desktop when sidebar is collapsed (no duplicate side-by-side title) */}
            <button
              type="button"
              onClick={() => requestNavigation('/dashboard')}
              className={`${
                sidebarCollapsed ? 'flex' : 'flex lg:hidden'
              } min-h-[44px] px-1.5 rounded-xl items-center gap-2 text-start hover:bg-slate-100 dark:hover:bg-slate-800 transition min-w-0`}
            >
              <ClinicMonogram lang={lang} size="sm" className="lg:hidden" />
              <span className="font-heading font-bold text-base sm:text-lg text-slate-900 dark:text-white truncate leading-snug py-0.5">
                <span className="sm:hidden">{lang === 'ur' ? 'الشفاء' : 'Al-Shifa'}</span>
                <span className="hidden sm:inline">{t('clinicName')}</span>
              </span>
            </button>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleToggleSound}
              title={soundMuted ? t('unmuteSound') : t('muteSound')}
              aria-label={soundMuted ? t('unmuteSound') : t('muteSound')}
              className="hidden sm:inline-flex touch-target items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {soundMuted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 brand-text" />}
            </button>
            <button
              type="button"
              onClick={triggerManualSync}
              disabled={!isOnline}
              title={t('syncNow')}
              aria-label={t('syncNow')}
              className="inline-flex min-h-[44px] min-w-[44px] justify-center px-2.5 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {!isOnline ? (
                <>
                  <WifiOff className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-amber-600" />
                  <span className="hidden sm:inline">
                    {t('offlineMode')}
                    {pendingWritesCount > 0 ? ` · ${pendingWritesCount} ${t('pendingSync')}` : ''}
                  </span>
                  {pendingWritesCount > 0 && (
                    <span className="sm:hidden font-mono text-[11px] text-amber-700 dark:text-amber-400">
                      {pendingWritesCount}
                    </span>
                  )}
                </>
              ) : syncState === 'syncing' ? (
                <>
                  <RefreshCw className="w-4 h-4 sm:w-3.5 sm:h-3.5 animate-spin brand-text" />
                  <span className="hidden sm:inline">{t('syncingStatus')}</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-emerald-600" />
                  <span className="hidden sm:inline">
                    {t('syncedStatus')}
                    {pendingWritesCount > 0 ? ` · ${pendingWritesCount} ${t('pendingSync')}` : ''}
                  </span>
                  {pendingWritesCount > 0 && (
                    <span className="sm:hidden font-mono text-[11px]">
                      {pendingWritesCount}
                    </span>
                  )}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setCmdOpen(true);
                setCmdQuery('');
              }}
              title={t('quickSearch')}
              aria-label={t('quickSearch')}
              className="touch-target inline-flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Search className="w-5 h-5" />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setAccountOpen(v => !v)}
                title={t('accountMenu')}
                aria-label={t('accountMenu')}
                aria-expanded={accountOpen}
                aria-haspopup="menu"
                className="touch-target inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <User className="w-5 h-5" />
              </button>

              {accountOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setAccountOpen(false)} />
                  <div
                    role="menu"
                    className="absolute end-0 mt-2 w-72 max-h-[calc(100dvh-5rem)] overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl z-50"
                  >
                    <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
                      <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {user?.displayName || (authRole === 'receptionist' ? t('role_receptionist') : settings?.doc1Name)}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{user?.email}</div>
                      <div className="mt-1.5 inline-block text-xs font-semibold px-2 py-0.5 rounded-full brand-soft-bg">
                        {t(`role_${authRole}`)}
                      </div>
                    </div>

                    <div className="p-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setLanguage(lang === 'ur' ? 'en' : 'ur')}
                          className="flex-1 min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <Globe className="w-4 h-4" />
                          <span>{t('switchLanguage')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateSettings({ colorMode: colorMode === 'dark' ? 'light' : 'dark' })
                          }
                          className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          {colorMode === 'dark' ? (
                            <>
                              <Sun className="w-4 h-4 text-amber-500" />
                              <span>{t('lightMode')}</span>
                            </>
                          ) : (
                            <>
                              <Moon className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                              <span>{t('darkMode')}</span>
                            </>
                          )}
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        {palettes.map(p => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => updateSettings({ theme: p.id })}
                            title={p.label}
                            aria-label={p.label}
                            aria-pressed={palette === p.id}
                            className={`flex-1 min-h-[44px] rounded-lg border-2 flex items-center justify-center transition ${
                              palette === p.id
                                ? 'border-slate-900 dark:border-white scale-105'
                                : 'border-transparent'
                            }`}
                            style={{ backgroundColor: p.swatch }}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="p-2 space-y-0.5">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          handleToggleSound();
                        }}
                        className="sm:hidden w-full min-h-[44px] px-3 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5"
                      >
                        {soundMuted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 brand-text" />}
                        <span>{soundMuted ? t('unmuteSound') : t('muteSound')}</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setAccountOpen(false);
                          setShortcutsOpen(true);
                        }}
                        className="hidden md:flex w-full min-h-[44px] px-3 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 items-center gap-2.5"
                      >
                        <Keyboard className="w-4 h-4" />
                        <span>{t('keyboardShortcuts')}</span>
                      </button>

                      {canRoleAccessRoute(authRole, 'settings') && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setAccountOpen(false);
                            requestNavigation('/settings');
                          }}
                          className="w-full min-h-[44px] px-3 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5"
                        >
                          <Settings className="w-4 h-4" />
                          <span>{t('navSettings')}</span>
                        </button>
                      )}

                      {isPinEnabled && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setAccountOpen(false);
                            handleLockNow();
                          }}
                          className="w-full min-h-[44px] px-3 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5"
                        >
                          <Lock className="w-4 h-4" />
                          <span>{t('lockNow')}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setAccountOpen(false);
                          handleSignOut();
                        }}
                        className="w-full min-h-[44px] px-3 rounded-xl text-sm font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-2.5"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>{t('signOut')}</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
          </div>
        </header>

        {pwaUpdateReady && (
          <div className="no-print bg-emerald-700 text-white px-4 py-2 text-sm flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium">{t("pwaUpdateAvailable")}</span>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-4 rounded-xl bg-white text-emerald-800 font-bold text-xs hover:bg-emerald-50 transition"
            >
              {t("pwaRefreshNow")}
            </button>
          </div>
        )}
        <main className="flex-1 w-full max-w-6xl mx-auto px-3 sm:px-6 pt-4 sm:pt-6 mobile-main-pad safe-area-x">
          {children}
        </main>
      </div>

      {/* Mobile Left Feature Drawer with Swipe-to-Close, Safe Area, Quick Sync & Sign-Out Footer */}
      {drawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('openMenu')}
          className="no-print fixed inset-0 z-50 lg:hidden flex"
        >
          <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]" onClick={() => setDrawerOpen(false)} />
          <div
            onTouchStart={e => {
              drawerTouchStartXRef.current = e.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={e => {
              const startX = drawerTouchStartXRef.current;
              drawerTouchStartXRef.current = null;
              const endX = e.changedTouches[0]?.clientX;
              if (startX === null || typeof endX !== 'number') return;
              const isRtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
              const delta = isRtl ? endX - startX : startX - endX;
              if (delta > 60) setDrawerOpen(false);
            }}
            className="relative w-72 max-w-[85vw] bg-[var(--surface-card)] h-full shadow-2xl flex flex-col z-10 safe-area-top"
          >
            <div className="h-14 sm:h-16 px-4 flex items-center justify-between border-b border-[var(--border-hairline)]">
              <div className="font-heading font-bold text-base text-slate-900 dark:text-white truncate">
                {t('clinicName')}
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                title={t('close')}
                aria-label={t('close')}
                className="touch-target inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {navItems.map(item => {
                const Icon = item.icon;
                const active = isNavActive(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      requestNavigation(item.path);
                    }}
                    className={`w-full min-h-[48px] px-4 rounded-xl flex items-center gap-3 text-base font-semibold transition active:scale-[0.98] ${
                      active
                        ? 'brand-soft-bg'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-5 h-5 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-[var(--border-hairline)] space-y-1.5 safe-sheet-footer">
              <button
                type="button"
                disabled={!isOnline}
                onClick={() => {
                  setDrawerOpen(false);
                  triggerManualSync();
                }}
                className="w-full min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-2.5 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-[0.98]"
              >
                <RefreshCw className={`w-4 h-4 brand-text ${syncState === 'syncing' ? 'animate-spin' : ''}`} />
                <span>{t('syncNow')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  handleSignOut();
                }}
                className="w-full min-h-[44px] px-4 rounded-xl text-sm font-semibold text-red-600 dark:text-red-400 flex items-center gap-2.5 hover:bg-red-50 dark:hover:bg-red-950/40 active:scale-[0.98]"
              >
                <LogOut className="w-4 h-4" />
                <span>{t('signOut')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation Bar — automatically hides while virtual keyboard is open */}
      {!isKeyboardOpen && (
        <nav
          aria-label="Mobile Navigation"
          className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--surface-card)] border-t border-[var(--border-hairline)] mobile-bottom-nav px-1 pt-1.5"
        >
          <div className="grid grid-cols-5 gap-0.5 max-w-lg mx-auto">
            {bottomItems.map(item => {
              const Icon = item.icon;
              const active = isNavActive(item.id);
              const shortLabelMap = {
                dashboard: lang === 'ur' ? 'ہوم' : 'Home',
                queue: lang === 'ur' ? 'قطار' : 'Queue',
                patients: lang === 'ur' ? 'مریض' : 'Patients',
                consultation: lang === 'ur' ? 'معائنہ' : 'Consult',
                pharmacy: lang === 'ur' ? 'فارمیسی' : 'Pharmacy',
                finance: lang === 'ur' ? 'فنانس' : 'Finance',
              };
              const mobileLabel = shortLabelMap[item.id] || item.label;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={item.label}
                  aria-label={item.label}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => requestNavigation(item.path)}
                  className={`min-h-[52px] rounded-xl flex flex-col items-center justify-center gap-0.5 px-0.5 transition ${
                    active
                      ? 'brand-soft-bg brand-text font-bold'
                      : 'text-slate-500 dark:text-slate-400 font-medium'
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span className="text-[11px] leading-normal whitespace-nowrap">
                    {mobileLabel}
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              title={t('openMenu')}
              aria-label={t('openMenu')}
              onClick={() => setDrawerOpen(true)}
              className="min-h-[52px] rounded-xl flex flex-col items-center justify-center gap-0.5 px-0.5 text-slate-500 dark:text-slate-400 font-medium"
            >
              <Menu className="w-5 h-5 shrink-0" />
              <span className="text-[11px] leading-normal">{t('navMore')}</span>
            </button>
          </div>
        </nav>
      )}

      {/* Global Ctrl+K Command Palette with ArrowUp/ArrowDown/Enter */}
      <Modal
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        title={t('quickSearch')}
        maxWidth="max-w-xl"
      >
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5" />
            <input
              type="search"
              autoFocus={!isCoarsePointerDevice()}
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="search"
              value={cmdQuery}
              onChange={e => setCmdQuery(e.target.value)}
              onKeyDown={handleCmdKeyDown}
              placeholder={t('searchPlaceholder')}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 ps-10 pe-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none brand-focus focus-ring"
            />
          </div>
          <div role="listbox" className="divide-y divide-slate-100 dark:divide-slate-800">
            {cmdResults.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">{t('noResults')}</p>
            ) : (
              cmdResults.map((r, i) => {
                const Icon = r.icon;
                const focused = i === cmdIndex;
                return (
                  <button
                    key={`${r.kind}-${r.id}-${i}`}
                    type="button"
                    role="option"
                    aria-selected={focused}
                    onClick={() => {
                      setCmdOpen(false);
                      if (r.onRun) r.onRun();
                      else if (r.path) requestNavigation(r.path);
                    }}
                    className={`w-full min-h-[48px] px-3 py-2.5 flex items-center gap-3 text-start rounded-lg ${
                      focused
                        ? 'brand-soft-bg'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <Icon className="w-4 h-4 brand-text shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {r.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate">{r.sub}</div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </Modal>

      {/* Complete Keyboard Shortcuts Modal */}
      <Modal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        title={t('keyboardShortcuts')}
      >
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {[
            { label: t('quickSearch'), keys: 'Ctrl + K' },
            { label: t('shortcutQueueQuick'), keys: 'T' },
            { label: t('shortcutMute'), keys: 'M' },
            { label: t('shortcutSync'), keys: 'Shift + S' },
            { label: t('keyboardShortcuts'), keys: '?' },
            ...KEYBOARD_SHORTCUTS.filter(s => canRoleAccessRoute(authRole, s.routeId)).map(s => ({
              label: t(s.labelKey),
              keys: s.keys
            })),
            { label: t('close'), keys: 'Esc' }
          ].map(row => (
            <div key={row.keys} className="py-2.5 flex items-center justify-between text-sm">
              <span className="text-slate-700 dark:text-slate-300">{row.label}</span>
              <kbd className="font-mono text-xs px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold">
                {row.keys}
              </kbd>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
