// ============================================================================
// CANONICAL HASH ROUTER, DETERMINISTIC BACK-NAVIGATION & SHORTCUT REGISTRY (V1.0.1)
// ============================================================================

export const ROUTES = {
  PUBLIC_HOME: '/',
  STAFF_LOGIN: '/staff',
  PATIENT_PORTAL: '/p/:token',
  PUBLIC_PAD: '/pad/:token',

  DASHBOARD: '/dashboard',
  QUEUE: '/queue',

  PATIENTS: '/patients',
  PATIENT_PROFILE: '/patients/:id',
  PATIENT_COMPARE: '/patients/:id/compare',

  CONSULTATION_NEW: '/consultation/new',
  CONSULTATION_PATIENT: '/consultation/new/:patientId',
  VISIT_DETAIL: '/visits/:visitId',
  VISIT_EDIT: '/visits/:visitId/edit',
  FOLLOWUPS: '/followups',
  REGISTER: '/register',

  PHARMACY: '/pharmacy',
  REMEDY_DETAIL: '/pharmacy/remedies/:slug',
  PHARMACY_SUPPLIERS: '/pharmacy/suppliers',
  PHARMACY_ORDERS: '/pharmacy/orders',

  FINANCE: '/finance',
  FINANCE_EXPENSES: '/finance/expenses',
  FINANCE_REPORTS: '/finance/reports',

  SETTINGS: '/settings',
  SETTINGS_STAFF: '/settings/staff',
  SETTINGS_TEMPLATES: '/settings/templates',
  SETTINGS_BANNERS: '/settings/banners',
  SETTINGS_SECURITY: '/settings/security'
};

export const KEYBOARD_SHORTCUTS = [
  { seq: 'g d', keys: 'G then D', routeId: 'dashboard', path: '/dashboard', labelKey: 'navHome' },
  { seq: 'g q', keys: 'G then Q', routeId: 'queue', path: '/queue', labelKey: 'navQueue' },
  { seq: 'g p', keys: 'G then P', routeId: 'patients', path: '/patients', labelKey: 'navPatients' },
  { seq: 'n', keys: 'N', routeId: 'consultation', path: '/consultation/new', labelKey: 'newConsultation' },
  { seq: 'g f', keys: 'G then F', routeId: 'followups', path: '/followups', labelKey: 'navFollowUps' },
  { seq: 'g r', keys: 'G then R', routeId: 'register', path: '/register', labelKey: 'navRegister' },
  { seq: 'g m', keys: 'G then M', routeId: 'pharmacy', path: '/pharmacy', labelKey: 'navPharmacy' },
  { seq: 'g b', keys: 'G then B', routeId: 'finance', path: '/finance', labelKey: 'navFinance' },
  { seq: 'g s', keys: 'G then S', routeId: 'settings', path: '/settings', labelKey: 'navSettings' }
];

function safeDecode(segment) {
  try {
    return decodeURIComponent(segment);
  } catch {
    return String(segment || '');
  }
}

export function parseRoute(rawPath) {
  const clean = String(rawPath || '/').split('?')[0].replace(/\/+$/, '') || '/';
  const parts = clean.split('/').filter(Boolean);

  if (clean === '/') return { name: 'public_home', path: '/', params: {} };
  if (clean === '/staff') return { name: 'staff_login', path: '/staff', params: {} };
  if (parts[0] === 'p' && parts[1]) {
    return { name: 'patient_portal', path: clean, params: { token: safeDecode(parts[1]) } };
  }
  if (parts[0] === 'pad' && parts[1]) {
    return { name: 'public_pad', path: clean, params: { token: safeDecode(parts[1]) } };
  }

  if (clean === '/dashboard') return { name: 'dashboard', path: '/dashboard', params: {} };
  if (clean === '/queue') return { name: 'queue', path: '/queue', params: {} };

  if (clean === '/patients') return { name: 'patients', path: '/patients', params: {} };
  if (parts[0] === 'patients' && parts[1] && parts[2] === 'compare') {
    return { name: 'patient_compare', path: clean, params: { id: safeDecode(parts[1]) } };
  }
  if (parts[0] === 'patients' && parts[1]) {
    return { name: 'patient_profile', path: clean, params: { id: safeDecode(parts[1]) } };
  }

  if (clean === '/consultation/new') return { name: 'consultation', path: clean, params: {} };
  if (parts[0] === 'consultation' && parts[1] === 'new' && parts[2]) {
    return {
      name: 'consultation',
      path: clean,
      params: { patientId: safeDecode(parts[2]) }
    };
  }
  if (parts[0] === 'visits' && parts[1] && parts[2] === 'edit') {
    return { name: 'visit_edit', path: clean, params: { visitId: safeDecode(parts[1]) } };
  }
  if (parts[0] === 'visits' && parts[1]) {
    return { name: 'visit_detail', path: clean, params: { visitId: safeDecode(parts[1]) } };
  }

  if (clean === '/followups') return { name: 'followups', path: '/followups', params: {} };
  if (clean === '/register') return { name: 'register', path: '/register', params: {} };

  if (parts[0] === 'pharmacy' && parts[1] === 'remedies' && parts[2]) {
    return {
      name: 'remedy_detail',
      path: clean,
      params: { slug: safeDecode(parts[2]) }
    };
  }
  if (parts[0] === 'pharmacy') {
    return { name: 'pharmacy', path: clean, params: { tab: parts[1] || 'remedies' } };
  }
  if (parts[0] === 'finance') {
    return { name: 'finance', path: clean, params: { tab: parts[1] || 'billing' } };
  }
  if (parts[0] === 'settings') {
    return { name: 'settings', path: clean, params: { tab: parts[1] || 'clinic' } };
  }

  return { name: 'dashboard', path: '/dashboard', params: {} };
}

export function getBackRoute(parsed, extra = {}) {
  if (!parsed) return '/dashboard';
  switch (parsed.name) {
    case 'patient_compare':
      return `/patients/${encodeURIComponent(parsed.params.id)}`;
    case 'patient_profile':
      return '/patients';
    case 'consultation':
      return parsed.params.patientId
        ? `/patients/${encodeURIComponent(parsed.params.patientId)}`
        : '/dashboard';
    case 'visit_detail':
    case 'visit_edit':
      return extra.patientId
        ? `/patients/${encodeURIComponent(extra.patientId)}`
        : '/patients';
    case 'remedy_detail':
      return '/pharmacy';
    case 'patients':
    case 'queue':
    case 'followups':
    case 'register':
    case 'pharmacy':
    case 'finance':
    case 'settings':
      return '/dashboard';
    case 'staff_login':
      return '/';
    default:
      return '/dashboard';
  }
}

export function getCurrentPath() {
  const hash = window.location.hash || '';
  if (hash.startsWith('#/')) {
    return hash.slice(1);
  }
  const pathname = window.location.pathname || '/';
  if (pathname && pathname !== '/' && !pathname.endsWith('.html')) {
    return pathname;
  }
  return '/';
}

export function navigateTo(path) {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  if (window.location.hash !== `#${normalized}`) {
    window.location.hash = `#${normalized}`;
  } else {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }
  window.scrollTo({ top: 0, behavior: 'instant' });
}

export function canRoleAccessRoute(role, routeName) {
  if (!role) return false;
  if (role === 'owner_doctor') return true;
  if (role === 'doctor') return true;
  if (role === 'receptionist') {
    const allowed = new Set([
      'dashboard',
      'queue',
      'patients',
      'patient_profile',
      'visit_detail',
      'followups',
      'register',
      'finance',
      'pharmacy',
      'remedy_detail'
    ]);
    return allowed.has(routeName);
  }
  return false;
}
