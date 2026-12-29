// ============================================================================
// PUBLIC PORTAL, LANDING PAGE, STAFF RBAC GUARD & PERMANENT RECORD DELETION
// - Public Read-Only Prescription Pads (`public_pads`)
// - Unified Patient Profile Portal (`public_patients` + SHA-256 Phone Gate)
// - Clinic Landing Page (`public_pads/clinic_landing`)
// - RBAC & Unauthorized Google Account Auto-Signout Guard
// - Owner-only Permanent Record Deletion + Portal Cleanup
// ============================================================================
import {
  DEFAULT_SETTINGS,
  DEFAULT_PATIENT_BANNERS,
  DEFAULT_WEEKLY_SCHEDULE
} from './seed.js';
import {
  auth,
  firestore,
  MASTER_OWNER_EMAIL,
  WRITE_TIMEOUT_MS,
  READ_TIMEOUT_MS,
  withTimeout,
  stripUndefined,
  signOut,
  clearActiveAuthSession,
  loadActiveAuthSession,
  loadUserLocalCache,
  saveUserLocalCache
} from './firebaseCore.js';

// ----------------------------------------------------------------------------
// Public Read-Only Patient Portal Helpers (v1.0.5)
// 1 Write only when doctor shares a link; 1 Read when patient opens `/p/:token`.
// ----------------------------------------------------------------------------
function generatePortalToken() {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let out = 'shc';
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const buf = new Uint8Array(12);
    crypto.getRandomValues(buf);
    for (let i = 0; i < buf.length; i++) out += chars[buf[i] % chars.length];
    return out;
  }
  for (let i = 0; i < 12; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export async function publishPatientPortalLink(uid, visit, patient, settings = {}) {
  if (!uid || !visit || !firestore || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return null;
  }
  const token = visit.portalToken || generatePortalToken();
  const doctorsLabel =
    settings.activeDoctor === 'doc1'
      ? settings.doc1Name || 'Dr. A. Khan'
      : settings.activeDoctor === 'doc2'
      ? settings.doc2Name || 'Dr. B. Ahmed'
      : `${settings.doc1Name || 'Dr. A. Khan'} & ${settings.doc2Name || 'Dr. B. Ahmed'}`;

  const snapshot = {
    token,
    doctorUid: uid,
    revoked: false,
    visitId: visit.id,
    patientId: patient?.id || visit.patientId || '',
    date: visit.date || '',
    time: visit.time || '',
    patientName: patient?.name || visit.patient || 'Patient',
    patientAge: patient?.age || '',
    patientGender: patient?.gender || '',
    allergies: patient?.allergies || '',
    symptoms: visit.symptoms || '',
    diagnosis: visit.diagnosis || visit.findings || '',
    findings: visit.findings || visit.diagnosis || '',
    vitals: visit.vitals || null,
    rx: Array.isArray(visit.rx) ? visit.rx : [],
    prescription: visit.prescription || '',
    notes: visit.notes || '',
    followUpDate: visit.followUpDate || '',
    clinicName: settings.clinicName || 'AL - SHIFA HOMOEO CARE',
    clinicSubtitle: settings.clinicSubtitle || 'FAMILY HEALTH & WELLNESS CENTER',
    nch: settings.nch || 'NCH# 000000',
    doc1Name: settings.doc1Name || 'Dr. A. Khan',
    doc2Name: settings.doc2Name || 'Dr. B. Ahmed',
    activeDoctor: settings.activeDoctor || 'both',
    doctorsLabel,
    timingsUrdu: settings.timingsUrdu || '',
    phone: settings.phone || '0300-0000000',
    address: settings.address || '123 Main Street, Medical Plaza, City',
    updatedAt: Date.now()
  };

  try {
    await firestore.collection('public_pads').doc(token).set(snapshot, { merge: true });
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(`shc_portal_cache_${token}`, JSON.stringify(snapshot));
    }
    return token;
  } catch (e) {
    return null;
  }
}

export async function revokePatientPortalLink(uid, token, settings = {}) {
  const clean = String(token || '').trim();
  if (!uid || !clean || !firestore || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return false;
  }
  const revokedSnapshot = {
    token: clean,
    doctorUid: uid,
    revoked: true,
    revokedAt: Date.now(),
    rx: [],
    symptoms: '',
    notes: '',
    followUpDate: '',
    clinicName: settings.clinicName || 'AL - SHIFA HOMOEO CARE',
    phone: settings.phone || '0300-0000000',
    updatedAt: Date.now()
  };
  try {
    await firestore.collection('public_pads').doc(clean).set(revokedSnapshot, { merge: true });
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(`shc_portal_cache_${clean}`, JSON.stringify(revokedSnapshot));
    }
    return true;
  } catch (e) {
    return false;
  }
}

export async function publishClinicLandingPage(uid, settings = {}) {
  if (!uid || !firestore || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return false;
  }
  const s = { ...DEFAULT_SETTINGS, ...(settings || {}) };
  const payload = {
    token: 'clinic_landing',
    doctorUid: uid,
    clinicName: s.clinicName || 'AL - SHIFA HOMOEO CARE',
    clinicSubtitle: s.clinicSubtitle || 'FAMILY HEALTH & WELLNESS CENTER',
    nch: s.nch || 'NCH# 000000',
    doc1Title: s.doc1Title || 'Homoeopath',
    doc1Name: s.doc1Name || 'Dr. A. Khan',
    doc1Degrees1: s.doc1Degrees1 || 'D.H.M.S (Punjab)',
    doc1Degrees2: s.doc1Degrees2 || 'R.H.M.P',
    doc2Title: s.doc2Title || 'Classical Homoeopath',
    doc2Name: s.doc2Name || 'Dr. B. Ahmed',
    doc2Degrees1: s.doc2Degrees1 || 'D.H.M.S (Punjab)',
    doc2Degrees2: s.doc2Degrees2 || 'B.H.M.S (P.U. KPK)',
    activeDoctor: s.activeDoctor || 'both',
    timingsUrdu: s.timingsUrdu || 'جمعہ شام 4 سے 8 بجے تک',
    phone: s.phone || '0300-0000000',
    address: s.address || '123 Main Street, Medical Plaza, City',
    patientBanners:
      Array.isArray(s.patientBanners) && s.patientBanners.length > 0
        ? s.patientBanners
        : DEFAULT_PATIENT_BANNERS,
    authorizedEmails: Array.isArray(s.authorizedEmails) ? s.authorizedEmails : [],
    staffRoles: s.staffRoles || {},
    weeklySchedule:
      Array.isArray(s.weeklySchedule) && s.weeklySchedule.length > 0
        ? s.weeklySchedule
        : DEFAULT_WEEKLY_SCHEDULE,
    updatedAt: Date.now()
  };

  try {
    const cleanPayload = stripUndefined(payload);
    await withTimeout(
      firestore.collection('public_pads').doc('clinic_landing').set(cleanPayload, { merge: true }),
      WRITE_TIMEOUT_MS,
      'publish_landing_timeout'
    );
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem('shc_clinic_landing_v1', JSON.stringify(cleanPayload));
    }
    return true;
  } catch (e) {
    console.error('publishClinicLandingPage failed:', e?.message || e);
    return false;
  }
}

export async function fetchClinicLandingPage(fallbackSettings = {}) {
  const s = { ...DEFAULT_SETTINGS, ...(fallbackSettings || {}) };
  const buildFallback = raw => ({
    clinicName: raw?.clinicName || s.clinicName || 'AL - SHIFA HOMOEO CARE',
    clinicSubtitle: raw?.clinicSubtitle || s.clinicSubtitle || 'FAMILY HEALTH & WELLNESS CENTER',
    nch: raw?.nch || s.nch || 'NCH# 000000',
    doc1Title: raw?.doc1Title || s.doc1Title || 'Homoeopath',
    doc1Name: raw?.doc1Name || s.doc1Name || 'Dr. A. Khan',
    doc1Degrees1: raw?.doc1Degrees1 || s.doc1Degrees1 || 'D.H.M.S (Punjab)',
    doc1Degrees2: raw?.doc1Degrees2 || s.doc1Degrees2 || 'R.H.M.P',
    doc2Title: raw?.doc2Title || s.doc2Title || 'Classical Homoeopath',
    doc2Name: raw?.doc2Name || s.doc2Name || 'Dr. B. Ahmed',
    doc2Degrees1: raw?.doc2Degrees1 || s.doc2Degrees1 || 'D.H.M.S (Punjab)',
    doc2Degrees2: raw?.doc2Degrees2 || s.doc2Degrees2 || 'B.H.M.S (P.U. KPK)',
    activeDoctor: raw?.activeDoctor || s.activeDoctor || 'both',
    timingsUrdu: raw?.timingsUrdu || s.timingsUrdu || 'جمعہ شام 4 سے 8 بجے تک',
    phone: raw?.phone || s.phone || '0300-0000000',
    address: raw?.address || s.address || '123 Main Street, Medical Plaza, City',
    patientBanners:
      Array.isArray(raw?.patientBanners) && raw.patientBanners.length > 0
        ? raw.patientBanners
        : Array.isArray(s.patientBanners) && s.patientBanners.length > 0
        ? s.patientBanners
        : DEFAULT_PATIENT_BANNERS,
    weeklySchedule:
      Array.isArray(raw?.weeklySchedule) && raw.weeklySchedule.length > 0
        ? raw.weeklySchedule
        : Array.isArray(s.weeklySchedule) && s.weeklySchedule.length > 0
        ? s.weeklySchedule
        : DEFAULT_WEEKLY_SCHEDULE
  });

  const readSessionFallback = () => {
    try {
      if (typeof sessionStorage !== 'undefined') {
        const cached = sessionStorage.getItem('shc_clinic_landing_v1');
        if (cached) return buildFallback(JSON.parse(cached));
      }
    } catch (e) {}
    return buildFallback(null);
  };

  if (!firestore || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return readSessionFallback();
  }
  try {
    const snap = await withTimeout(
      firestore.collection('public_pads').doc('clinic_landing').get(),
      READ_TIMEOUT_MS,
      'landing_fetch_timeout'
    );
    if (snap.exists) {
      const data = snap.data();
      try {
        if (typeof sessionStorage !== 'undefined') {
          sessionStorage.setItem('shc_clinic_landing_v1', JSON.stringify(data));
        }
      } catch (e) {}
      return buildFallback(data);
    }
  } catch (e) {
    return readSessionFallback();
  }
  return readSessionFallback();
}

export async function fetchPublicPortalPad(token) {
  const clean = String(token || '').trim();
  if (!clean) return null;
  const cacheKey = `shc_portal_cache_${clean}`;

  const readSessionFallback = () => {
    try {
      if (typeof sessionStorage !== 'undefined') {
        const cached = sessionStorage.getItem(cacheKey);
        if (cached) return JSON.parse(cached);
      }
    } catch (e) {}
    return null;
  };

  if (!firestore || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return readSessionFallback() || { _networkError: true };
  }
  try {
    const snap = await withTimeout(
      firestore.collection('public_pads').doc(clean).get(),
      READ_TIMEOUT_MS,
      'pad_fetch_timeout'
    );
    if (snap.exists) {
      const data = snap.data();
      try {
        if (typeof sessionStorage !== 'undefined') {
          sessionStorage.setItem(cacheKey, JSON.stringify(data));
        }
      } catch (e) {}
      return data;
    }
    try {
      if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(cacheKey);
    } catch (e) {}
    return null;
  } catch (e) {
    return readSessionFallback() || { _networkError: true };
  }
}

// ----------------------------------------------------------------------------
// Unified Patient Profile Portal (v1.1.0 — QR Token + SHA-256 Phone Gate)
// 1 Write on publish/sync; 1 Read when patient opens `/p/:token`.
// Raw patient phone numbers are NEVER stored in the public document.
// ----------------------------------------------------------------------------
export function normalizePhoneLast10(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length < 7) return '';
  return digits.slice(-10);
}

export async function hashPatientPhone(phone, token) {
  const clean = normalizePhoneLast10(phone);
  if (!clean || !token) return '';
  const payload = `shc_pt_phone_v1:${token}:${clean}`;
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const data = new TextEncoder().encode(payload);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h = 5381;
  for (let i = 0; i < payload.length; i++) {
    h = (h * 33) ^ payload.charCodeAt(i);
  }
  return 'fp_' + (h >>> 0).toString(16);
}

function generatePatientPortalToken() {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let out = 'pt';
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const buf = new Uint8Array(12);
    crypto.getRandomValues(buf);
    for (let i = 0; i < buf.length; i++) out += chars[buf[i] % chars.length];
    return out;
  }
  for (let i = 0; i < 12; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export async function publishPatientPortalRecord(uid, patient, visits = [], bills = [], settings = {}, forceNewToken = false) {
  if (!uid || !patient) {
    return { ok: false, error: "Missing clinic session or patient record." };
  }
  if (!firestore || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return { ok: false, error: "Internet connection is required to publish Patient Portal QR." };
  }
  const previousToken = forceNewToken && patient.portalToken ? String(patient.portalToken).trim() : '';
  const token = forceNewToken || !patient.portalToken ? generatePatientPortalToken() : patient.portalToken;
  const s = { ...DEFAULT_SETTINGS, ...(settings || {}) };
  const phoneKey = normalizePhoneLast10(patient.phone);
  const phoneHash = phoneKey ? await hashPatientPhone(phoneKey, token) : '';
  const phoneHint = phoneKey ? `••••-${phoneKey.slice(-4)}` : '';

  const patientVisits = (visits || [])
    .filter(v => (v.patientId || v.patient || v.pid) === patient.id)
    .sort(
      (a, b) =>
        String(b.date || '').localeCompare(String(a.date || '')) ||
        String(b.id || '').localeCompare(String(a.id || ''))
    )
    .map(v => ({
      id: v.id,
      date: v.date || '',
      time: v.time || '',
      tokenNumber: v.tokenNumber || null,
      symptoms: v.symptoms || '',
      findings: v.diagnosis || v.findings || '',
      diagnosis: v.diagnosis || v.findings || '',
      rx: Array.isArray(v.rx) ? v.rx : [],
      prescription: v.prescription || '',
      notes: v.notes || '',
      followUpDate: v.followUpDate || '',
      vitals: v.vitals || null
    }));

  const patientBills = (bills || [])
    .filter(b => (b.patientId || b.patient || b.pid) === patient.id)
    .sort(
      (a, b) =>
        String(b.date || '').localeCompare(String(a.date || '')) ||
        String(b.id || '').localeCompare(String(a.id || ''))
    )
    .map(b => {
      const amt = Number(b.amount ?? b.total ?? 0);
      const paid = Number(b.paidAmount ?? b.paid ?? 0);
      const due = Math.max(0, Number.isFinite(amt - paid) ? amt - paid : Number(b.due || 0));
      return {
        id: b.id,
        date: b.date || '',
        grossAmount: b.grossAmount !== undefined ? Number(b.grossAmount) : amt,
        discountPercent: Number(b.discountPercent || 0),
        discountAmount: Number(b.discountAmount || 0),
        amount: amt,
        total: amt,
        paidAmount: paid,
        paid,
        due,
        status: b.status || (due === 0 ? 'paid' : paid > 0 ? 'partial' : 'unpaid')
      };
    });

  const patientLabs = (Array.isArray(patient.labs) ? patient.labs : Array.isArray(patient.labRecords) ? patient.labRecords : [])
    .slice()
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

  const snapshot = {
    type: 'patient_portal',
    token,
    doctorUid: uid,
    revoked: false,
    requiresPhone: Boolean(phoneHash),
    phoneHash,
    phoneHint,
    patient: {
      id: patient.id,
      name: patient.name || 'Patient',
      guardian: patient.guardian || '',
      age: patient.age || '',
      gender: patient.gender || '',
      phoneHint,
      allergies: patient.allergies || '',
      labs: patientLabs
    },
    patientSummary: {
      id: patient.id,
      name: patient.name || 'Patient',
      guardian: patient.guardian || '',
      age: patient.age || '',
      gender: patient.gender || '',
      phoneHint,
      allergies: patient.allergies || ''
    },
    visits: patientVisits,
    labRecords: patientLabs,
    bills: patientBills,
    // Clinic details, weekly schedule & banners live ONCE in `public_pads/clinic_landing` (Single Source of Truth — zero duplication!)
    updatedAt: Date.now()
  };

  try {
    const cleanSnapshot = JSON.parse(JSON.stringify(snapshot));
    await withTimeout(
      firestore.collection('public_patients').doc(token).set(cleanSnapshot),
      WRITE_TIMEOUT_MS,
      'portal_publish_timeout'
    );
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(`shc_patient_portal_${token}`);
    }
    if (previousToken && previousToken !== token) {
      await revokePatientPortalRecord(uid, previousToken).catch(() => false);
    }
    return { ok: true, token };
  } catch (e) {
    console.error("publishPatientPortalRecord failed:", e);
    return { ok: false, error: e?.message || "Failed to publish portal record to Firestore." };
  }
}

export async function revokePatientPortalRecord(uid, token) {
  const clean = String(token || '').trim();
  if (!uid || !clean || !firestore || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return false;
  }
  const revokedDoc = {
    type: 'patient_portal',
    token: clean,
    doctorUid: uid,
    revoked: true,
    revokedAt: Date.now(),
    phoneHash: '',
    phoneHint: '',
    patient: null,
    patientSummary: null,
    visits: [],
    labRecords: [],
    bills: [],
    updatedAt: Date.now()
  };
  try {
    await withTimeout(
      firestore.collection('public_patients').doc(clean).set(revokedDoc),
      WRITE_TIMEOUT_MS,
      'portal_revoke_timeout'
    );
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(`shc_patient_portal_${clean}`, JSON.stringify(revokedDoc));
    }
    return true;
  } catch (e) {
    return false;
  }
}

export async function fetchPublicPatientPortal(token) {
  const clean = String(token || '').trim();
  if (!clean) return null;
  const cacheKey = `shc_patient_portal_${clean}`;

  const readSessionFallback = () => {
    try {
      if (typeof sessionStorage !== 'undefined') {
        const cached = sessionStorage.getItem(cacheKey);
        if (cached) return JSON.parse(cached);
      }
    } catch (e) {}
    return null;
  };

  if (!firestore || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return readSessionFallback() || { _networkError: true };
  }

  try {
    // 1. Fetch patient portal doc AND shared canonical `public_pads/clinic_landing` in parallel (Single Source of Truth)
    const [ptSnap, landingData] = await Promise.all([
      withTimeout(firestore.collection('public_patients').doc(clean).get(), READ_TIMEOUT_MS, 'portal_fetch_timeout'),
      withTimeout(fetchClinicLandingPage(), READ_TIMEOUT_MS, 'landing_fetch_timeout').catch(() => null)
    ]);
    if (ptSnap.exists) {
      const rawData = ptSnap.data();
      // Reuse canonical clinic profile/schedule/banners from clinic_landing (100% backward compatible fallback to legacy embedded clinic)
      const sharedClinic = landingData
        ? {
            clinicName: landingData.clinicName || DEFAULT_SETTINGS.clinicName,
            clinicSubtitle: landingData.clinicSubtitle || DEFAULT_SETTINGS.clinicSubtitle,
            nch: landingData.nch || DEFAULT_SETTINGS.nch,
            activeDoctor: landingData.activeDoctor || 'both',
            doc1Title: landingData.doc1Title || DEFAULT_SETTINGS.doc1Title,
            doc1Name: landingData.doc1Name || DEFAULT_SETTINGS.doc1Name,
            doc1Degrees1: landingData.doc1Degrees1 || DEFAULT_SETTINGS.doc1Degrees1,
            doc1Degrees2: landingData.doc1Degrees2 || DEFAULT_SETTINGS.doc1Degrees2,
            doc2Title: landingData.doc2Title || DEFAULT_SETTINGS.doc2Title,
            doc2Name: landingData.doc2Name || DEFAULT_SETTINGS.doc2Name,
            doc2Degrees1: landingData.doc2Degrees1 || DEFAULT_SETTINGS.doc2Degrees1,
            doc2Degrees2: landingData.doc2Degrees2 || DEFAULT_SETTINGS.doc2Degrees2,
            timingsUrdu: landingData.timingsUrdu || DEFAULT_SETTINGS.timingsUrdu,
            phone: landingData.phone || DEFAULT_SETTINGS.phone,
            address: landingData.address || DEFAULT_SETTINGS.address,
            weeklySchedule:
              Array.isArray(landingData.weeklySchedule) && landingData.weeklySchedule.length > 0
                ? landingData.weeklySchedule
                : DEFAULT_WEEKLY_SCHEDULE,
            patientBanners:
              Array.isArray(landingData.patientBanners) && landingData.patientBanners.length > 0
                ? landingData.patientBanners
                : DEFAULT_PATIENT_BANNERS
          }
        : rawData.clinic || DEFAULT_SETTINGS;
      const merged = { ...rawData, clinic: sharedClinic };
      try {
        if (typeof sessionStorage !== 'undefined') {
          sessionStorage.setItem(cacheKey, JSON.stringify(merged));
        }
      } catch (e) {}
      return merged;
    }
    // 2. Fallback to legacy per-pad collection for backward compatibility
    const padSnap = await withTimeout(
      firestore.collection('public_pads').doc(clean).get(),
      READ_TIMEOUT_MS,
      'legacy_pad_fetch_timeout'
    );
    if (padSnap.exists) {
      const legacy = { type: 'legacy_pad', ...padSnap.data() };
      try {
        if (typeof sessionStorage !== 'undefined') {
          sessionStorage.setItem(cacheKey, JSON.stringify(legacy));
        }
      } catch (e) {}
      return legacy;
    }
    try {
      if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(cacheKey);
    } catch (e) {}
    return null;
  } catch (e) {
    return readSessionFallback() || { _networkError: true };
  }
}

// ============================================================================
// V1.0.0 RBAC & UNAUTHORIZED GOOGLE ACCOUNT AUTO-SIGNOUT GUARD
// Verifies whether a signed-in Google account is an authorized clinic owner or
// registered staff member (doctor / receptionist). Unauthorized accounts are
// immediately signed out WITHOUT writing any Firestore document.
// ============================================================================
export async function verifyStaffAccess(user, localSettings = null) {
  if (!user || !user.uid) {
    return { authorized: false, role: null, clinicOwnerUid: null, reason: 'no_user' };
  }
  const email = String(user.email || '').trim().toLowerCase();
  const isMasterOwnerEmail = email === MASTER_OWNER_EMAIL;

  // Online check against Firestore without writing any doc first
  if (firestore && typeof navigator !== 'undefined' && navigator.onLine !== false) {
    try {
      // 1. Check published clinic landing doc FIRST from server (never stale offline cache) for canonical clinicOwnerUid and authorized staff allowlist
      const landingRef = firestore.collection('public_pads').doc('clinic_landing');
      let publicDoc;
      try {
        publicDoc = await withTimeout(
          landingRef.get({ source: 'server' }),
          WRITE_TIMEOUT_MS,
          'verify_staff_timeout'
        );
      } catch {
        publicDoc = await withTimeout(
          landingRef.get(),
          WRITE_TIMEOUT_MS,
          'verify_staff_timeout'
        );
      }
      if (publicDoc.exists) {
        const pub = publicDoc.data() || {};
        const ownerUid = pub.doctorUid || null;
        if (isMasterOwnerEmail) {
          const canonicalUid = ownerUid || user.uid;
          if (!ownerUid) {
            await publishClinicLandingPage(user.uid, {
              ...(localSettings || DEFAULT_SETTINGS),
              authorizedEmails: [MASTER_OWNER_EMAIL],
              staffRoles: { [MASTER_OWNER_EMAIL]: 'owner_doctor' }
            });
          }
          return { authorized: true, role: 'owner_doctor', clinicOwnerUid: canonicalUid, staff: null };
        }
        if (ownerUid && ownerUid === user.uid) {
          return { authorized: true, role: 'owner_doctor', clinicOwnerUid: ownerUid, staff: null };
        }
        const allowList = Array.isArray(pub.authorizedEmails)
          ? pub.authorizedEmails.map(e => String(e || '').trim().toLowerCase()).filter(Boolean)
          : [];
        if (email && allowList.includes(email)) {
          const rawRole = (pub.staffRoles && pub.staffRoles[email]) || 'receptionist';
          const assignedRole =
            rawRole === 'owner_doctor' ? 'owner_doctor' : rawRole === 'doctor' ? 'doctor' : 'receptionist';
          return { authorized: true, role: assignedRole, clinicOwnerUid: ownerUid || user.uid, staff: null };
        }
        // Any account not in allowList and not MASTER_OWNER_EMAIL is strictly rejected (NEVER allowed to bootstrap a separate clinic!)
        await signOut(auth);
        clearActiveAuthSession();
        return { authorized: false, role: null, clinicOwnerUid: null, reason: 'unauthorized' };
      }

      // 2. If clinic_landing does not exist yet, ONLY MASTER_OWNER_EMAIL is allowed to bootstrap the canonical clinic!
      if (isMasterOwnerEmail) {
        await publishClinicLandingPage(user.uid, {
          ...(localSettings || DEFAULT_SETTINGS),
          authorizedEmails: [MASTER_OWNER_EMAIL],
          staffRoles: { [MASTER_OWNER_EMAIL]: 'owner_doctor' }
        });
        return { authorized: true, role: 'owner_doctor', clinicOwnerUid: user.uid, staff: null };
      }

      // Reject any random Google account when clinic_landing is not initialized
      await signOut(auth);
      clearActiveAuthSession();
      return { authorized: false, role: null, clinicOwnerUid: null, reason: 'unauthorized' };
    } catch (e) {
      console.warn('Staff verification fallback:', e?.message || e);
    }
  }

  // Offline / local check
  const savedSession = loadActiveAuthSession();
  const ownerUidCandidate = savedSession?.clinicOwnerUid || user.uid;
  if (isMasterOwnerEmail) {
    return { authorized: true, role: 'owner_doctor', clinicOwnerUid: ownerUidCandidate, staff: null };
  }
  // Preserve offline access for a previously verified clinic owner whose UID matches the saved clinic owner
  if (
    savedSession?.role === 'owner_doctor' &&
    savedSession?.clinicOwnerUid &&
    (savedSession.clinicOwnerUid === user.uid ||
      String(savedSession.email || '').trim().toLowerCase() === email)
  ) {
    return { authorized: true, role: 'owner_doctor', clinicOwnerUid: savedSession.clinicOwnerUid, staff: null };
  }
  const ownerCache = loadUserLocalCache(ownerUidCandidate);
  const effectiveSettings = ownerCache?.settings || localSettings;
  const staffList = Array.isArray(effectiveSettings?.staffAccounts) ? effectiveSettings.staffAccounts : [];
  const matched = staffList.find(
    s => s && !s._deleted && String(s.email || '').trim().toLowerCase() === email
  );
  if (matched) {
    const safeRole =
      matched.role === 'owner_doctor' ? 'owner_doctor' : matched.role === 'doctor' ? 'doctor' : 'receptionist';
    return { authorized: true, role: safeRole, clinicOwnerUid: ownerUidCandidate, staff: matched };
  }
  // Fallback: if local ownerCache exists for user.uid and has authorizedEmails/staffRoles matching email
  const cachedRole = effectiveSettings?.staffRoles?.[email];
  if (cachedRole) {
    return { authorized: true, role: cachedRole, clinicOwnerUid: ownerUidCandidate, staff: null };
  }

  return { authorized: false, role: null, clinicOwnerUid: null, reason: 'unauthorized' };
}

export async function permanentlyDeleteRecord(uid, col, id, currentCache) {
  const allowedCols = ["patients", "visits", "medicines", "bills"];
  if (!uid || !allowedCols.includes(col) || !id) {
    return currentCache;
  }
  const strId = String(id);
  const now = Date.now();
  const targetRec = ((currentCache && currentCache[col]) || []).find(
    item => String(item?.id) === strId
  );
  const portalToken = col === 'patients' ? String(targetRec?.portalToken || '').trim() : '';

  if (firestore && typeof navigator !== "undefined" && navigator.onLine !== false) {
    try {
      const batch = firestore.batch();
      const targetRef = firestore.collection("users").doc(uid).collection(col).doc(strId);
      const pulseRef = firestore.collection("users").doc(uid).collection("meta").doc("queue");
      batch.delete(targetRef);
      const fv = typeof window !== "undefined" && window.firebase?.firestore?.FieldValue;
      const pulseUpdate = fv
        ? { lastMutationAt: now, hardDeletes: fv.arrayUnion({ col, id: strId, at: now }) }
        : { lastMutationAt: now };
      batch.set(pulseRef, pulseUpdate, { merge: true });
      await withTimeout(batch.commit(), WRITE_TIMEOUT_MS, 'permanent_delete_timeout');

      // If permanently deleting a patient who had a public QR portal, permanently delete (or revoke) their public_patients/{token} doc too!
      if (portalToken) {
        try {
          const ptRef = firestore.collection('public_patients').doc(portalToken);
          const ptSnap = await withTimeout(ptRef.get(), WRITE_TIMEOUT_MS, 'portal_check_timeout');
          if (ptSnap.exists) {
            try {
              await withTimeout(ptRef.delete(), WRITE_TIMEOUT_MS, 'portal_delete_timeout');
            } catch {
              // Fallback if updated firestore.rules not yet deployed: revoke immediately
              await withTimeout(
                ptRef.set({ revoked: true, updatedAt: now }, { merge: true }),
                WRITE_TIMEOUT_MS
              );
            }
          }
          try { sessionStorage.removeItem('shc_patient_portal_' + portalToken); } catch {}
        } catch (portalErr) {
          console.warn('Public portal cleanup warning:', portalErr?.message || portalErr);
        }
      }
    } catch (e) {
      console.error("Permanent delete error:", e);
      throw e;
    }
  }
  const next = {
    ...(currentCache || {}),
    [col]: ((currentCache && currentCache[col]) || []).filter(item => String(item?.id) !== strId),
    pendingWrites: ((currentCache && currentCache.pendingWrites) || []).filter(
      q => !(q?.col === col && String(q?.id) === strId)
    ),
    _lastPulseAt: now
  };
  saveUserLocalCache(uid, next);
  return next;
}
