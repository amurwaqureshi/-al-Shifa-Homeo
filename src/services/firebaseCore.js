// ============================================================================
// FIREBASE CORE: INITIALIZATION, AUTH, PIN SECURITY, TIMEOUT & LOCAL CACHE
// ============================================================================
import { DEFAULT_SETTINGS, INITIAL_MEDICINES } from './seed.js';

const env = (typeof import.meta !== 'undefined' && import.meta.env) ? import.meta.env : {};

const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || "YOUR_FIREBASE_API_KEY",
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || "your-project.firebaseapp.com",
  projectId: env.VITE_FIREBASE_PROJECT_ID || "your-project-id",
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || "your-project.firebasestorage.app",
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || "000000000000",
  appId: env.VITE_FIREBASE_APP_ID || "1:000000000000:web:0000000000000000000000",
  measurementId: env.VITE_FIREBASE_MEASUREMENT_ID || "G-XXXXXXXXXX"
};

export const MASTER_OWNER_EMAIL = env.VITE_MASTER_OWNER_EMAIL || 'owner@example.com';
export const WRITE_TIMEOUT_MS = 5000;
export const READ_TIMEOUT_MS = 8000;

export const LS_KEYS = {
  AUTH_SESSION: 'shc_auth_session_v6',
  PIN_LOCK_STATE: 'shc_pin_lock_state_v6',
  SHARED_CATALOG_CACHE: 'shc_shared_catalog_v1',
  PIN_SESSION: 'shc_pin_session_unlocked_v1',
  PIN_LAST_ACTIVE: 'shc_pin_last_active_v1',
  CACHE_PREFIX: 'alshifa_v3_user_',
  FULLSYNC_PREFIX: 'alshifa_v1_fullsync_r2_'
};

export const COLLECTIONS = ['patients', 'visits', 'medicines', 'bills'];

/**
 * Races any Firestore/Auth promise against a hard timeout so weak internet ('lie-fi')
 * can NEVER leave buttons disabled or spinners spinning indefinitely.
 */
export function withTimeout(promise, ms = WRITE_TIMEOUT_MS, label = 'network_timeout') {
  let timerId = null;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      const err = new Error(label);
      err.code = 'timeout';
      reject(err);
    }, ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timerId) clearTimeout(timerId);
  });
}

/**
 * Recursively strips `undefined` values (and NaN) before Firestore writes so
 * a single undefined field can never poison or crash a bulk WriteBatch.
 */
export function stripUndefined(value) {
  if (value === undefined) return null;
  if (value === null || typeof value !== 'object') {
    return typeof value === 'number' && Number.isNaN(value) ? 0 : value;
  }
  if (Array.isArray(value)) {
    return value.filter(v => v !== undefined).map(v => stripUndefined(v));
  }
  // Preserve Firestore FieldValue sentinels
  if (value.constructor && value.constructor.name !== 'Object') {
    return value;
  }
  const out = {};
  Object.keys(value).forEach(k => {
    const v = value[k];
    if (v !== undefined) {
      out[k] = stripUndefined(v);
    }
  });
  return out;
}

const GOOGLE_OAUTH_CLIENT_ID =
  env.VITE_GOOGLE_OAUTH_CLIENT_ID || "YOUR_GOOGLE_OAUTH_CLIENT_ID.apps.googleusercontent.com";

export const fb = typeof window !== 'undefined' ? window.firebase : null;
const app = fb ? (fb.apps.length ? fb.app() : fb.initializeApp(firebaseConfig)) : null;

export const auth = app ? fb.auth() : null;
export const firestore = app ? fb.firestore() : null;

if (auth && fb?.auth?.Auth?.Persistence?.LOCAL) {
  auth.setPersistence(fb.auth.Auth.Persistence.LOCAL).catch(() => {});
}

if (firestore && fb?.firestore?.CACHE_SIZE_UNLIMITED) {
  try {
    firestore.settings({ cacheSizeBytes: fb.firestore.CACHE_SIZE_UNLIMITED, merge: true });
    if (typeof firestore.enablePersistence === 'function') {
      firestore.enablePersistence({ synchronizeTabs: true }).catch(() => {});
    }
  } catch (e) {}
}

export const googleProvider = fb ? new fb.auth.GoogleAuthProvider() : null;
if (googleProvider) {
  googleProvider.setCustomParameters({
    client_id: GOOGLE_OAUTH_CLIENT_ID,
    prompt: 'select_account'
  });
}

// ----------------------------------------------------------------------------
// Active Session, PIN Hash & Shared Catalog Local Cache
// ----------------------------------------------------------------------------
const AUTH_SESSION_KEY = LS_KEYS.AUTH_SESSION;
const PIN_LOCK_STATE_KEY = LS_KEYS.PIN_LOCK_STATE;
const SHARED_CATALOG_CACHE_KEY = LS_KEYS.SHARED_CATALOG_CACHE;
const PIN_SESSION_KEY = LS_KEYS.PIN_SESSION;
const PIN_LAST_ACTIVE_KEY = LS_KEYS.PIN_LAST_ACTIVE;
const CACHE_PREFIX = LS_KEYS.CACHE_PREFIX;

/**
 * Hashes a 4-digit PIN with SHA-256 salted by user UID so plaintext PINs are
 * never persisted in localStorage or Firestore.
 */
export async function hashPin(pin, uid) {
  const clean = String(pin || '').trim();
  if (!clean) return '';
  const payload = `shc_pin_v1:${uid || 'clinic'}:${clean}`;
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
  return 'f_' + (h >>> 0).toString(16);
}

function saveActiveAuthSession(userObj, extra = {}) {
  try {
    if (!userObj || !userObj.uid) return;
    const prev = loadActiveAuthSession() || {};
    localStorage.setItem(
      AUTH_SESSION_KEY,
      JSON.stringify({
        uid: userObj.uid,
        displayName: userObj.displayName || prev.displayName || 'Doctor',
        email: userObj.email || prev.email || '',
        role: extra.role || prev.role || 'owner_doctor',
        clinicOwnerUid: extra.clinicOwnerUid || prev.clinicOwnerUid || userObj.uid,
        savedAt: Date.now()
      })
    );
  } catch (e) {}
}

export function updateActiveAuthSessionRole(role, clinicOwnerUid) {
  try {
    const prev = loadActiveAuthSession();
    if (!prev || !prev.uid) return;
    localStorage.setItem(
      AUTH_SESSION_KEY,
      JSON.stringify({
        ...prev,
        role: role || prev.role || 'owner_doctor',
        clinicOwnerUid: clinicOwnerUid || prev.clinicOwnerUid || prev.uid,
        savedAt: Date.now()
      })
    );
  } catch (e) {}
}

export function loadActiveAuthSession() {
  try {
    const raw = localStorage.getItem(AUTH_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && parsed.uid ? parsed : null;
  } catch (e) {
    return null;
  }
}

export function clearActiveAuthSession() {
  try {
    localStorage.removeItem(AUTH_SESSION_KEY);
  } catch (e) {}
}

export function loadPinLockState(uid) {
  try {
    const raw = localStorage.getItem(`${PIN_LOCK_STATE_KEY}_${uid || 'global'}`);
    if (!raw) return { failedAttempts: 0, lockedOut: false };
    return JSON.parse(raw);
  } catch (e) {
    return { failedAttempts: 0, lockedOut: false };
  }
}

export function savePinLockState(uid, state) {
  try {
    localStorage.setItem(`${PIN_LOCK_STATE_KEY}_${uid || 'global'}`, JSON.stringify(state));
  } catch (e) {}
}

export function touchPinActivity(uid) {
  if (!uid) return;
  try {
    localStorage.setItem(`${PIN_LAST_ACTIVE_KEY}_${uid}`, String(Date.now()));
  } catch (e) {}
}

export function markPinSessionUnlocked(uid) {
  if (!uid) return;
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(`${PIN_SESSION_KEY}_${uid}`, '1');
    }
    touchPinActivity(uid);
  } catch (e) {}
}

export function isPinSessionValid(uid, idleMinutes = 15) {
  if (!uid) return false;
  try {
    if (typeof sessionStorage === 'undefined') return false;
    if (sessionStorage.getItem(`${PIN_SESSION_KEY}_${uid}`) !== '1') return false;
    const mins = Number(idleMinutes);
    if (mins === 0) return true; // Manual Lock Only
    const lastActive = Number(localStorage.getItem(`${PIN_LAST_ACTIVE_KEY}_${uid}`) || 0);
    if (!lastActive) return false;
    return Date.now() - lastActive < (mins > 0 ? mins : 15) * 60 * 1000;
  } catch (e) {
    return false;
  }
}

export function clearPinSessionUnlocked(uid) {
  if (!uid) return;
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(`${PIN_SESSION_KEY}_${uid}`);
    }
    localStorage.removeItem(`${PIN_LAST_ACTIVE_KEY}_${uid}`);
  } catch (e) {}
}

export function loadSharedCatalogCache() {
  try {
    const raw = localStorage.getItem(SHARED_CATALOG_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed?.items) ? parsed.items : [];
  } catch (e) {
    return [];
  }
}

export function saveSharedCatalogCache(items) {
  try {
    localStorage.setItem(
      SHARED_CATALOG_CACHE_KEY,
      JSON.stringify({ items: items || [], fetchedAt: Date.now() })
    );
  } catch (e) {}
}

/**
 * Ensures the root `users/{uid}` document exists in Firestore at most once per
 * browser session (saves Spark writes on page reloads).
 */
export async function ensureRootUserDocument(userObj, force = false) {
  if (!userObj?.uid || !firestore || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return;
  }
  const sessionFlagKey = `shc_root_doc_verified_${userObj.uid}`;
  try {
    if (!force && typeof sessionStorage !== 'undefined' && sessionStorage.getItem(sessionFlagKey)) {
      return;
    }
    const userRef = firestore.collection('users').doc(userObj.uid);
    await userRef.set(
      {
        uid: userObj.uid,
        email: userObj.email || '',
        displayName: userObj.displayName || 'Doctor',
        role: 'doctor',
        clinic: 'Al - Shifa Homoeo Care',
        lastLoginAt: Date.now(),
        updatedAt: Date.now()
      },
      { merge: true }
    );
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(sessionFlagKey, '1');
    }
  } catch (e) {}
}

export async function signInWithPopup(authInstance, provider) {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('You are currently offline. Please connect to the internet to sign in.');
  }
  if (!authInstance || !provider) throw new Error('Firebase Auth SDK not loaded');
  const res = await authInstance.signInWithPopup(provider);
  if (res?.user) {
    const u = {
      uid: res.user.uid,
      displayName: res.user.displayName || 'Doctor',
      email: res.user.email || ''
    };
    saveActiveAuthSession(u);
  }
  return res;
}

export async function signOut(authInstance) {
  clearActiveAuthSession();
  if (!authInstance) return;
  try {
    await authInstance.signOut();
  } catch (e) {}
}

export function onAuthStateChanged(authInstance, callback) {
  if (!authInstance) {
    callback(loadActiveAuthSession());
    return () => {};
  }
  return authInstance.onAuthStateChanged(fbUser => {
    if (fbUser) {
      const u = {
        uid: fbUser.uid,
        displayName: fbUser.displayName || 'Doctor',
        email: fbUser.email || ''
      };
      saveActiveAuthSession(u);
      callback(u);
    } else {
      const cachedSession = loadActiveAuthSession();
      if (typeof navigator !== 'undefined' && !navigator.onLine && cachedSession) {
        callback(cachedSession);
      } else {
        callback(null);
      }
    }
  });
}

// ----------------------------------------------------------------------------
// Per-User Local Cache Helpers
// ----------------------------------------------------------------------------
export function normalizeDoctorSettings(rawSettings) {
  const merged = { ...DEFAULT_SETTINGS, ...(rawSettings || {}) };
  return merged;
}

export function loadUserLocalCache(uid) {
  const sharedCatalog = loadSharedCatalogCache();
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + uid);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        settings: normalizeDoctorSettings(parsed.settings),
        patients: Array.isArray(parsed.patients) ? parsed.patients : [],
        visits: Array.isArray(parsed.visits) ? parsed.visits : [],
        medicines: Array.isArray(parsed.medicines) ? parsed.medicines : INITIAL_MEDICINES,
        bills: Array.isArray(parsed.bills) ? parsed.bills : [],
        rxTemplates: Array.isArray(parsed.rxTemplates) ? parsed.rxTemplates : [],
        expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
        tokenQueue: Array.isArray(parsed.tokenQueue) ? parsed.tokenQueue : (Array.isArray(parsed.settings?.tokenQueue) ? parsed.settings.tokenQueue : []),
        catalogRemedies: sharedCatalog,
        lastSyncAt: parsed.lastSyncAt || 0,
        pendingWrites: parsed.pendingWrites || []
      };
    }
  } catch (e) {}
  return {
    settings: normalizeDoctorSettings({}),
    patients: [],
    visits: [],
    medicines: INITIAL_MEDICINES,
    bills: [],
    rxTemplates: [],
    expenses: [],
    tokenQueue: [],
    catalogRemedies: sharedCatalog,
    lastSyncAt: 0,
    pendingWrites: []
  };
}

export function clearUserLocalCache(uid) {
  if (!uid) return;
  try {
    localStorage.removeItem(CACHE_PREFIX + uid);
    localStorage.removeItem(LS_KEYS.FULLSYNC_PREFIX + uid);
  } catch (e) {}
}

export function saveUserLocalCache(uid, stateObj) {
  try {
    const { catalogRemedies, ...rest } = stateObj;
    localStorage.setItem(CACHE_PREFIX + uid, JSON.stringify(rest));
  } catch (e) {}
}

export function getLocalCacheUsageBytes(uid) {
  try {
    if (typeof localStorage === "undefined") return { cacheBytes: 0, totalBytes: 0, limitBytes: 5 * 1024 * 1024 };
    const key = uid ? (CACHE_PREFIX + uid) : "";
    const cacheStr = key ? localStorage.getItem(key) || "" : "";
    let total = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      const v = localStorage.getItem(k) || "";
      total += (k.length + v.length) * 2;
    }
    return {
      cacheBytes: cacheStr.length * 2,
      totalBytes: total,
      limitBytes: 5 * 1024 * 1024
    };
  } catch {
    return { cacheBytes: 0, totalBytes: 0, limitBytes: 5 * 1024 * 1024 };
  }
}
