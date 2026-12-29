import React, { useState, useEffect } from 'react';
import { ShieldAlert, AlertTriangle, CheckCircle2, AlertCircle, X } from 'lucide-react';
import { ClinicProvider, useClinic } from './context/ClinicContext.jsx';
import {
  getCurrentPath,
  parseRoute,
  navigateTo,
  canRoleAccessRoute
} from './services/router.js';
import AppShell from './design-system/AppShell.jsx';
import { SingleSurface, Button, ConfirmDialog } from './design-system/primitives.jsx';
import PublicClinicPage from './modules/public/PublicClinicPage.jsx';
import { StaffAuthPage, PinLockScreen } from './modules/public/StaffAuthPage.jsx';
// Eagerly bundle all routes into the single cached PWA bundle so offline navigation NEVER fails with chunk-fetch errors
import PatientPortalPage from './modules/public/PatientPortalPage.jsx';
import PadViewPage from './modules/public/PadViewPage.jsx';
import DashboardPage from './modules/dashboard/DashboardPage.jsx';
import TokenQueuePage from './modules/queue/TokenQueuePage.jsx';
import PatientsListPage from './modules/patients/PatientsListPage.jsx';
import PatientProfilePage from './modules/patients/PatientProfilePage.jsx';
import VisitComparePage from './modules/patients/VisitComparePage.jsx';
import ConsultationPage from './modules/clinical/ConsultationPage.jsx';
import VisitDetailPage from './modules/clinical/VisitDetailPage.jsx';
import FollowUpsPage from './modules/clinical/FollowUpsPage.jsx';
import RegisterPage from './modules/clinical/RegisterPage.jsx';
import PharmacyModule from './modules/pharmacy/PharmacyModule.jsx';
import RemedyDetailPage from './modules/pharmacy/RemedyDetailPage.jsx';
import FinanceModule from './modules/finance/FinanceModule.jsx';
import SettingsModule from './modules/settings/SettingsModule.jsx';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || '' };
  }
  componentDidCatch(error, info) {
    console.error('App ErrorBoundary caught:', error, info);
  }
  render() {
    if (this.state.hasError) {
      const isUr = typeof document !== 'undefined' && document.documentElement.getAttribute('lang') === 'ur';
      return (
        <div className="min-h-[100dvh] flex items-center justify-center p-4 bg-[var(--surface-canvas)]">
          <SingleSurface className="max-w-md w-full p-6 sm:p-8 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-red-50 text-red-700 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">
              {isUr ? 'اس صفحے پر ایک تکنیکی خرابی پیش آ گئی' : 'Something went wrong on this screen'}
            </h1>
            {this.state.message && (
              <p className="text-xs font-mono text-slate-500 break-words">{this.state.message}</p>
            )}
            <div className="flex justify-center gap-2 pt-2">
              <Button
                variant="secondary"
                onClick={() => {
                  this.setState({ hasError: false, message: '' });
                  navigateTo('/dashboard');
                }}
              >
                {isUr ? 'ڈیش بورڈ' : 'Dashboard'}
              </Button>
              <Button onClick={() => window.location.reload()}>
                {isUr ? 'ایپ ری لوڈ کریں' : 'Reload'}
              </Button>
            </div>
          </SingleSurface>
        </div>
      );
    }
    return this.props.children;
  }
}

function GlobalToast({ toast, dismissToast, t }) {
  const touchStartRef = React.useRef(null);
  if (!toast) return null;

  const toastStyles =
    toast.type === 'error'
      ? 'bg-red-700 border-red-800 text-white'
      : toast.type === 'warning'
      ? 'bg-amber-600 border-amber-700 text-white'
      : 'bg-emerald-700 border-emerald-800 text-white';

  const ToastIcon =
    toast.type === 'error'
      ? AlertCircle
      : toast.type === 'warning'
      ? AlertTriangle
      : CheckCircle2;

  return (
    <div
      role={toast.type === 'error' ? 'alert' : 'status'}
      aria-live={toast.type === 'error' ? 'assertive' : 'polite'}
      onTouchStart={e => {
        const pt = e.touches[0];
        if (pt) touchStartRef.current = { x: pt.clientX, y: pt.clientY };
      }}
      onTouchEnd={e => {
        const start = touchStartRef.current;
        touchStartRef.current = null;
        const pt = e.changedTouches[0];
        if (!start || !pt) return;
        const dx = Math.abs(pt.clientX - start.x);
        const dy = start.y - pt.clientY;
        if (dx > 50 || dy > 32) dismissToast();
      }}
      style={{ top: 'max(0.75rem, env(safe-area-inset-top))' }}
      className={`no-print fixed lg:!top-auto lg:bottom-6 inset-x-3 sm:inset-x-auto sm:end-4 mx-auto sm:mx-0 z-[80] max-w-sm ps-4 pe-1.5 py-1.5 rounded-xl shadow-xl border flex items-center gap-2 text-sm font-semibold ${toastStyles}`}
    >
      <ToastIcon className="w-4 h-4 shrink-0" />
      <span className="flex-1 py-1.5">{toast.message}</span>
      <button
        type="button"
        onClick={dismissToast}
        title={t('close')}
        aria-label={t('close')}
        className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg hover:bg-white/15 shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

function RouterView() {
  const {
    user,
    authReady,
    authRole,
    pinLocked,
    toast,
    dismissToast,
    pendingNavPath,
    confirmLeave,
    cancelLeave,
    t
  } = useClinic();
  const [path, setPath] = useState(() => getCurrentPath());

  useEffect(() => {
    const onNav = () => setPath(getCurrentPath());
    window.addEventListener('hashchange', onNav);
    window.addEventListener('popstate', onNav);
    return () => {
      window.removeEventListener('hashchange', onNav);
      window.removeEventListener('popstate', onNav);
    };
  }, []);

  const route = parseRoute(path);

  useEffect(() => {
    if (route.name === 'staff_login' && user) {
      navigateTo('/dashboard');
    }
  }, [route.name, user]);

  const wrapWithToast = node => (
    <>
      {node}
      <GlobalToast toast={toast} dismissToast={dismissToast} t={t} />
    </>
  );

  if (route.name === 'public_home') return wrapWithToast(<PublicClinicPage />);
  if (route.name === 'patient_portal') {
    return wrapWithToast(<PatientPortalPage token={route.params.token} />);
  }
  if (route.name === 'public_pad') {
    return wrapWithToast(<PadViewPage token={route.params.token} />);
  }
  if (route.name === 'staff_login') {
    if (user) return null;
    return wrapWithToast(<StaffAuthPage />);
  }

  if (!authReady) {
    return wrapWithToast(
      <div className="min-h-[100dvh] flex items-center justify-center bg-[var(--surface-canvas)] text-sm text-slate-500">
        {t('loading')}
      </div>
    );
  }

  if (!user) return wrapWithToast(<StaffAuthPage />);
  if (pinLocked) return wrapWithToast(<PinLockScreen />);

  const renderStaffScreen = () => {
    if (!canRoleAccessRoute(authRole, route.name)) {
      return (
        <SingleSurface className="p-8 text-center space-y-4 max-w-md mx-auto">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-bold">{t('restrictedArea')}</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">{t('restrictedAreaDesc')}</p>
          <Button variant="secondary" onClick={() => navigateTo('/dashboard')}>
            {t('navHome')}
          </Button>
        </SingleSurface>
      );
    }

    switch (route.name) {
      case 'dashboard':
        return <DashboardPage />;
      case 'queue':
        return <TokenQueuePage />;
      case 'patients':
        return <PatientsListPage />;
      case 'patient_profile':
        return <PatientProfilePage patientId={route.params.id} />;
      case 'patient_compare':
        return <VisitComparePage patientId={route.params.id} />;
      case 'consultation':
        return <ConsultationPage patientId={route.params.patientId || ''} />;
      case 'visit_detail':
        return <VisitDetailPage visitId={route.params.visitId} />;
      case 'visit_edit':
        return <ConsultationPage visitId={route.params.visitId} />;
      case 'followups':
        return <FollowUpsPage />;
      case 'register':
        return <RegisterPage />;
      case 'pharmacy':
        return <PharmacyModule initialTab={route.params.tab || 'remedies'} />;
      case 'remedy_detail':
        return <RemedyDetailPage slug={route.params.slug} />;
      case 'finance':
        return <FinanceModule initialTab={route.params.tab || 'billing'} />;
      case 'settings':
        return <SettingsModule initialTab={route.params.tab || 'clinic'} />;
      default:
        return <DashboardPage />;
    }
  };

  return (
    <AppShell route={route}>
      <ErrorBoundary key={route.path}>
        {renderStaffScreen()}
      </ErrorBoundary>

      {/* Global Unsaved Changes Confirmation Modal */}
      <ConfirmDialog
        open={Boolean(pendingNavPath)}
        onClose={cancelLeave}
        onConfirm={confirmLeave}
        title={t('unsavedTitle')}
        description={t('unsavedDesc')}
        confirmLabel={t('leavePage')}
        cancelLabel={t('stayOnPage')}
        tone="warning"
      />

      <GlobalToast toast={toast} dismissToast={dismissToast} t={t} />
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ClinicProvider>
        <RouterView />
      </ClinicProvider>
    </ErrorBoundary>
  );
}
