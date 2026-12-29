import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  auth,
  googleProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  ensureRootUserDocument,
  loadActiveAuthSession,
  updateActiveAuthSessionRole,
  clearActiveAuthSession,
  loadUserLocalCache,
  clearUserLocalCache,
  syncDeltaWithFirestore,
  commitAtomicMutations,
  verifyStaffAccess,
  loadPinLockState,
  savePinLockState,
  hashPin,
  isPinSessionValid,
  markPinSessionUnlocked,
  clearPinSessionUnlocked,
  touchPinActivity,
  publishPatientPortalRecord,
  revokePatientPortalRecord,
  publishClinicLandingPage,
  appendRemedyToSharedCatalog,
  permanentlyDeleteRecord,
  getLocalCacheUsageBytes,
  MASTER_OWNER_EMAIL,
  subscribeToClinicPulse,
  mergeTokenQueues
} from '../services/firebase.js';
import {
  DEFAULT_SETTINGS,
  DEFAULT_PATIENT_BANNERS,
  DEFAULT_WEEKLY_SCHEDULE,
  DEFAULT_WHATSAPP_TEMPLATES,
  PAK_SUPPLIERS,
  createStarterRxTemplates,
  todayStr,
  generateNextPatientId,
  generateUniqueVisitId,
  generateUniqueBillId,
  makeMedicineKey,
  getActiveFollowUps
} from '../services/seed.js';
import { playNewTokenSound, playDispenseReadySound } from '../services/sound.js';
import { createTranslator } from '../i18n/index.js';
import { navigateTo } from '../services/router.js';
import {
  buildStaffAuthMaps,
  parseNonNegativeNumber,
  reconcileBillAmounts
} from '../domain/index.js';


// Legacy v2.x -> V1.0.0 Read Adapters (guarantees 100% immediate backward compatibility)
function normalizePatientRecord(p) {
  if (!p) return null;
  const rawLabs = Array.isArray(p.labs) ? p.labs : Array.isArray(p.labRecords) ? p.labRecords : [];
  const labs = rawLabs.map((l, idx) => ({
    ...l,
    id: l.id || `lab_${idx}`,
    name: l.name || l.type || l.label || 'Reading',
    value: l.value ?? '',
    unit: l.unit || '',
    range: l.range || '',
    date: l.date || '',
    notes: l.notes || ''
  }));
  const rawFam = Array.isArray(p.familyLinks) ? p.familyLinks : [];
  const familyLinks = rawFam.map(f => ({
    ...f,
    patientId: f.patientId || f.id || '',
    relationship: f.relationship || f.relation || '',
    name: f.name || ''
  })).filter(f => f.patientId);
  return {
    ...p,
    guardian: p.guardian || p.fatherName || p.guardianName || '',
    careType: p.careType || 'opd',
    labs,
    familyLinks
  };
}

function normalizeVisitRecord(v) {
  if (!v) return null;
  const pid = v.patientId || v.patient || v.pid || '';
  const pname = v.patientName || (v.patient && v.patient !== pid ? v.patient : '') || '';
  return {
    ...v,
    patientId: pid,
    patientName: pname,
    diagnosis: v.diagnosis || v.findings || '',
    findings: v.findings || v.diagnosis || '',
    followUpDate: v.followUpDate || v.followup || v.followUp || '',
    rx: Array.isArray(v.rx) ? v.rx : Array.isArray(v.meds) ? v.meds : []
  };
}

function normalizeMedicineRecord(m) {
  if (!m) return null;
  return {
    ...m,
    qty: m.qty !== undefined ? Number(m.qty) : Number(m.stock || 0),
    unitPrice: m.unitPrice !== undefined ? Number(m.unitPrice) : Number(m.price || 0),
    reorderLevel: m.reorderLevel !== undefined ? Number(m.reorderLevel) : Number(m.minStock || 5)
  };
}

function normalizeBillRecord(b) {
  if (!b) return null;
  const amount = b.amount !== undefined ? Number(b.amount) : Number(b.total || 0);
  const paidAmount = b.paidAmount !== undefined ? Number(b.paidAmount) : Number(b.paid || 0);
  const status = b.status || (paidAmount >= amount && amount > 0 ? 'paid' : paidAmount > 0 ? 'partial' : 'unpaid');
  return {
    ...b,
    patientId: b.patientId || b.patient || b.pid || '',
    amount,
    paidAmount,
    status
  };
}

const ClinicContext = createContext(null);

export function useClinic() {
  const ctx = useContext(ClinicContext);
  if (!ctx) throw new Error('useClinic must be used within ClinicProvider');
  return ctx;
}

function emptyCache() {
  return {
    patients: [],
    visits: [],
    medicines: [],
    bills: [],
    expenses: [],
    rxTemplates: createStarterRxTemplates(),
    catalogRemedies: [],
    pendingWrites: [],
    settings: {
      ...DEFAULT_SETTINGS,
      patientBanners: DEFAULT_PATIENT_BANNERS,
      weeklySchedule: DEFAULT_WEEKLY_SCHEDULE,
      whatsappTemplates: DEFAULT_WHATSAPP_TEMPLATES,
      staffAccounts: [],
      authorizedEmails: [],
      tokenQueue: [],
      suppliers: [],
      stockOrders: []
    },
    lastSyncAt: 0
  };
}

// One-time browser storage hygiene: removes obsolete v1/v2 keys while preserving active v3 clinic data
function purgeLegacyBrowserKeys() {
  try {
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (
        (k.startsWith('alshifa_v1_') && !k.startsWith('alshifa_v1_fullsync_')) ||
        k.startsWith('alshifa_v2_') ||
        k.startsWith('shc_auth_session_v1') ||
        k.startsWith('shc_auth_session_v2') ||
        k.startsWith('shc_auth_session_v3') ||
        k.startsWith('shc_auth_session_v4') ||
        k.startsWith('shc_auth_session_v5')
      ) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach(k => localStorage.removeItem(k));
  } catch {}
}

export function ClinicProvider({ children }) {
  const [user, setUser] = useState(() => loadActiveAuthSession());
  const [workspaceUid, setWorkspaceUid] = useState(() => {
    const s = loadActiveAuthSession();
    return s?.clinicOwnerUid || s?.uid || '';
  });
  const [authReady, setAuthReady] = useState(false);
  const [authRole, setAuthRole] = useState(() => loadActiveAuthSession()?.role || 'owner_doctor');
  const [unauthorizedNotice, setUnauthorizedNotice] = useState(false);
  const [pinLocked, setPinLocked] = useState(false);
  const [pinResetRequired, setPinResetRequired] = useState(false);
  const [syncState, setSyncState] = useState('idle');
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [toast, setToast] = useState(null);
  const [isDirty, setIsDirty] = useState(false);
  const [pendingNavPath, setPendingNavPath] = useState(null);

  const [cache, setCache] = useState(() => {
    purgeLegacyBrowserKeys();
    const saved = loadActiveAuthSession();
    const targetCacheUid = saved?.clinicOwnerUid || saved?.uid;
    if (targetCacheUid) {
      const local = loadUserLocalCache(targetCacheUid);
      if (local) return { ...emptyCache(), ...local };
    }
    return emptyCache();
  });

  const [publicLang, setPublicLang] = useState(() => {
    try {
      return localStorage.getItem('alshifa_ui_lang') || 'en';
    } catch {
      return 'en';
    }
  });

  const [localPalette, setLocalPalette] = useState(() => {
    try { return localStorage.getItem('alshifa_ui_theme') || 'teal'; } catch { return 'teal'; }
  });
  const [localColorMode, setLocalColorMode] = useState(() => {
    try { return localStorage.getItem('alshifa_ui_color_mode') || 'light'; } catch { return 'light'; }
  });

  const lang = user
    ? (authRole === 'owner_doctor' ? (cache.settings?.language || publicLang || 'en') : (publicLang || cache.settings?.language || 'en'))
    : publicLang;
  const palette = authRole === 'owner_doctor'
    ? (cache.settings?.theme || localPalette || 'teal')
    : (localPalette || cache.settings?.theme || 'teal');
  const colorMode = authRole === 'owner_doctor'
    ? (cache.settings?.colorMode || localColorMode || 'light')
    : (localColorMode || cache.settings?.colorMode || 'light');

  const t = useMemo(() => createTranslator(lang), [lang]);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() });
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);

  // Browser tab close / refresh guard when unsaved changes exist
  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = e => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  const requestNavigation = useCallback(
    path => {
      if (isDirty) {
        setPendingNavPath(path);
        return;
      }
      navigateTo(path);
    },
    [isDirty]
  );

  const confirmLeave = useCallback(() => {
    const dest = pendingNavPath;
    setIsDirty(false);
    setPendingNavPath(null);
    if (dest) navigateTo(dest);
  }, [pendingNavPath]);

  const cancelLeave = useCallback(() => {
    setPendingNavPath(null);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('lang', lang === 'ur' ? 'ur' : 'en');
    root.setAttribute('dir', lang === 'ur' ? 'rtl' : 'ltr');
    root.setAttribute('data-palette', palette);
    if (colorMode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      const paletteHex =
        colorMode === 'dark'
          ? '#0b1120'
          : palette === 'navy'
          ? '#1b1f5c'
          : palette === 'emerald'
          ? '#047857'
          : palette === 'slate'
          ? '#334155'
          : '#0f766e';
      metaTheme.setAttribute('content', paletteHex);
    }
  }, [lang, palette, colorMode]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => {
      setIsOnline(false);
      setSyncState('offline');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const lastAutoSyncRef = useRef(0);
  const cacheRef = useRef(cache);
  useEffect(() => {
    cacheRef.current = cache;
  }, [cache]);

  // Live Staff Access & Role Reconciliation:
  // Whenever clinic settings sync from Firestore, check if current non-owner staff was removed or had their role changed!
  const reconcileLiveStaffSession = useCallback(
    async (syncedSettings, currentUser, currentWorkspaceUid) => {
      if (!currentUser?.uid || !currentWorkspaceUid) {
        return true;
      }
      const email = String(currentUser.email || '').trim().toLowerCase();
      if (currentUser.uid === currentWorkspaceUid || email === MASTER_OWNER_EMAIL) {
        return true; // Primary Master Owner Doctor is never revoked
      }
      const activeStaff = (syncedSettings?.staffAccounts || []).find(
        s => s && !s._deleted && String(s.email || '').trim().toLowerCase() === email
      );
      if (!activeStaff) {
        // Staff member was deleted by Owner Doctor! Immediately wipe local clinic cache and sign out.
        clearUserLocalCache(currentWorkspaceUid);
        clearUserLocalCache(currentUser.uid);
        clearPinSessionUnlocked(currentUser.uid);
        clearActiveAuthSession();
        if (auth) await signOut(auth);
        setCache(emptyCache());
        setUser(null);
        setWorkspaceUid('');
        setPinLocked(false);
        setUnauthorizedNotice(true);
        navigateTo('/');
        return false;
      }
      const assignedRole =
        activeStaff.role === 'owner_doctor'
          ? 'owner_doctor'
          : activeStaff.role === 'doctor'
          ? 'doctor'
          : 'receptionist';
      setAuthRole(prev => {
        if (prev !== assignedRole) {
          updateActiveAuthSessionRole(assignedRole, currentWorkspaceUid);
        }
        return assignedRole;
      });
      return true;
    },
    []
  );

  const lastPulseRef = useRef(0);
  const lastOwnPulseRef = useRef(0);
  const isSyncingRef = useRef(false);
  const lastPinTouchRef = useRef(0);
  const [isPinEnabled, setIsPinEnabled] = useState(false);

  // Merges incoming synced cache with any mutations committed while sync was in-flight
  // Tracks per-item timestamps so re-editing an already-queued record while sync is in-flight is never lost.
  const mergeSyncedCacheSafely = useCallback((nextCache, preSyncPendingMap) => {
    const livePending = Array.isArray(cacheRef.current.pendingWrites) ? cacheRef.current.pendingWrites : [];
    const syncedPending = Array.isArray(nextCache.pendingWrites) ? nextCache.pendingWrites : [];
    const syncedMap = new Map(syncedPending.map(p => [`${p.col}:${p.id}`, Number(p.updatedAt || p.data?.updatedAt || 0)]));
    const inFlightAdded = livePending.filter(p => {
      const k = `${p.col}:${p.id}`;
      const liveTs = Number(p.updatedAt || p.data?.updatedAt || 0);
      const preTs = preSyncPendingMap instanceof Map ? preSyncPendingMap.get(k) : undefined;
      const isNewOrUpdatedDuringSync = preTs === undefined || liveTs > preTs;
      if (!isNewOrUpdatedDuringSync) return false;
      const syncedTs = syncedMap.get(k);
      return syncedTs === undefined || liveTs > syncedTs;
    });
    const inFlightKeys = new Set(inFlightAdded.map(p => `${p.col}:${p.id}`));
    const merged = {
      ...cacheRef.current,
      ...nextCache,
      pendingWrites: [
        ...syncedPending.filter(p => !inFlightKeys.has(`${p.col}:${p.id}`)),
        ...inFlightAdded
      ]
    };
    // Re-apply in-flight collection/meta records so newer local writes are never overwritten by stale sync snapshot
    if (inFlightAdded.length > 0) {
      inFlightAdded.forEach(item => {
        if (['patients', 'visits', 'medicines', 'bills'].includes(item.col)) {
          const liveRec = (cacheRef.current[item.col] || []).find(r => String(r?.id) === String(item.id));
          if (liveRec) {
            const list = Array.isArray(merged[item.col]) ? [...merged[item.col]] : [];
            const idx = list.findIndex(r => String(r?.id) === String(item.id));
            if (idx >= 0) list[idx] = liveRec;
            else list.push(liveRec);
            merged[item.col] = list;
          }
        } else if (item.col === 'meta' && item.id === 'queue') {
          merged.tokenQueue = cacheRef.current.tokenQueue;
        } else if (item.col === 'meta' && item.id === 'settings') {
          merged.settings = cacheRef.current.settings;
        } else if (item.col === 'meta' && item.id === 'expenses') {
          merged.expenses = cacheRef.current.expenses;
        } else if (item.col === 'meta' && item.id === 'templates') {
          merged.rxTemplates = cacheRef.current.rxTemplates;
        } else if (item.col === 'meta' && item.id === 'pharmacy') {
          merged.settings = {
            ...(merged.settings || DEFAULT_SETTINGS),
            suppliers: cacheRef.current.settings?.suppliers || [],
            stockOrders: cacheRef.current.settings?.stockOrders || [],
            hiddenDefaultSuppliers: cacheRef.current.settings?.hiddenDefaultSuppliers || []
          };
        }
      });
    }
    return merged;
  }, []);

  const runSafeBackgroundSync = useCallback(
    async (forceFull = false) => {
      const targetUid = workspaceUid || user?.uid;
      if (!user?.uid || !targetUid || !isOnline || isSyncingRef.current) return null;
      isSyncingRef.current = true;
      setSyncState('syncing');
      const preSyncPendingKeys = new Map(
        (cacheRef.current.pendingWrites || []).map(p => [
          `${p.col}:${p.id}`,
          Number(p.updatedAt || p.data?.updatedAt || 0)
        ])
      );
      try {
        const synced = await syncDeltaWithFirestore(targetUid, cacheRef.current, user, {
          forceFull,
          isOwner: authRole === 'owner_doctor'
        });
        const nextCache = synced?.cache;
        if (nextCache && typeof nextCache === 'object') {
          const stillAllowed = await reconcileLiveStaffSession(nextCache.settings, user, targetUid);
          if (!stillAllowed) return null;
          cacheRef.current = mergeSyncedCacheSafely(nextCache, preSyncPendingKeys);
          setCache(cacheRef.current);
        }
        setSyncState(synced?.status === 'synced' ? 'synced' : 'offline');
        return synced;
      } catch {
        setSyncState('offline');
        return null;
      } finally {
        isSyncingRef.current = false;
      }
    },
    [user, workspaceUid, isOnline, authRole, reconcileLiveStaffSession, mergeSyncedCacheSafely]
  );

  // Automatic Reconnect Flush + 30s Background Retry whenever pendingWrites exist
  useEffect(() => {
    if (!authReady || !user?.uid || !isOnline) return;
    if ((cacheRef.current.pendingWrites || []).length > 0) {
      runSafeBackgroundSync(false);
    }
    const intervalId = setInterval(() => {
      if (navigator.onLine && (cacheRef.current.pendingWrites || []).length > 0 && !isSyncingRef.current) {
        runSafeBackgroundSync(false);
      }
    }, 30000);
    return () => clearInterval(intervalId);
  }, [authReady, user?.uid, isOnline, runSafeBackgroundSync]);

  // Real-Time Single-Clinic Pulse Listener (1 lightweight document: users/{clinicOwnerUid}/meta/queue)
  // Streams live OPD token queue changes AND triggers automatic delta sync across all clinic devices whenever any record is mutated.
  useEffect(() => {
    const targetUid = workspaceUid || user?.uid;
    if (!authReady || !user?.uid || !targetUid || !isOnline) return;
    const unsub = subscribeToClinicPulse(targetUid, async pulse => {
      if (Array.isArray(pulse.queue)) {
        const prevQueue = Array.isArray(cacheRef.current.tokenQueue) ? cacheRef.current.tokenQueue : [];
        const hasPendingQueue = (cacheRef.current.pendingWrites || []).some(
          p => p?.col === 'meta' && p?.id === 'queue'
        );
        const nextQueue = hasPendingQueue
          ? mergeTokenQueues(pulse.queue, prevQueue)
          : pulse.queue;

        // Play Al-Shifa built-in signature clinical chimes on live remote queue arrivals/dispensing transitions
        if (!pulse.isInitial && Number(pulse.lastMutationAt || 0) !== lastOwnPulseRef.current) {
          const prevById = new Map(prevQueue.map(q => [String(q?.id), q]));
          const today = todayStr();
          let hasNewWaiting = false;
          let hasNewDispensing = false;
          nextQueue.forEach(q => {
            if (!q?.id || q.date !== today) return;
            const prev = prevById.get(String(q.id));
            if (!prev && q.status === 'waiting') hasNewWaiting = true;
            if (prev && prev.status !== 'dispensing' && q.status === 'dispensing') hasNewDispensing = true;
          });
          if (hasNewDispensing) playDispenseReadySound();
          else if (hasNewWaiting) playNewTokenSound();
        }

        cacheRef.current = { ...cacheRef.current, tokenQueue: nextQueue };
        setCache(prev => ({ ...prev, tokenQueue: nextQueue }));
      }
      const incomingPulse = Number(pulse.lastMutationAt || 0);
      if (pulse.isInitial) {
        lastPulseRef.current = incomingPulse;
        if ((cacheRef.current.pendingWrites || []).length > 0) {
          runSafeBackgroundSync(false);
        }
        return;
      }
      if (
        incomingPulse > 0 &&
        incomingPulse !== lastPulseRef.current &&
        incomingPulse !== lastOwnPulseRef.current
      ) {
        lastPulseRef.current = incomingPulse;
        await runSafeBackgroundSync(false);
      }
    });
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, [authReady, user, workspaceUid, isOnline, runSafeBackgroundSync]);

  useEffect(() => {
    const onVisibility = async () => {
      if (document.visibilityState !== "visible") return;
      if (!user?.uid || !isOnline || isSyncingRef.current) return;
      const now = Date.now();
      const hasPending = (cacheRef.current.pendingWrites || []).length > 0;
      if (!hasPending && now - lastAutoSyncRef.current < 30000) return;
      lastAutoSyncRef.current = now;
      await runSafeBackgroundSync(false);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [user, isOnline, runSafeBackgroundSync]);


  // Firebase Auth Listener with RBAC & Unauthorized Auto-Signout Guard
  useEffect(() => {
    if (!auth) {
      // Fail-closed PIN lock enforcement even when Firebase Auth CDN fails to load or is blocked
      const cachedSess = loadActiveAuthSession();
      const cachedUid = cachedSess?.uid || cachedSess?.user?.uid;
      if (cachedUid) {
        const pinState = loadPinLockState(cachedUid);
        setIsPinEnabled(Boolean(pinState?.enabled && pinState?.pinHash));
        if (pinState?.lockedOut) {
          setPinResetRequired(true);
          setPinLocked(true);
        } else if (pinState?.enabled && pinState?.pinHash && !isPinSessionValid(cachedUid, 15)) {
          setPinLocked(true);
        }
      }
      setAuthReady(true);
      return;
    }
    const unsub = onAuthStateChanged(auth, async fbUser => {
      if (!fbUser) {
        setUser(null);
        setWorkspaceUid('');
        setPinLocked(false);
        setAuthReady(true);
        return;
      }

      const prevSess = loadActiveAuthSession();
      const local = loadUserLocalCache(prevSess?.clinicOwnerUid || fbUser.uid);
      const access = await verifyStaffAccess(fbUser, local?.settings || null);

      if (!access.authorized) {
        const prevSession = loadActiveAuthSession();
        if (prevSession?.clinicOwnerUid) clearUserLocalCache(prevSession.clinicOwnerUid);
        clearUserLocalCache(fbUser.uid);
        clearActiveAuthSession();
        setCache(emptyCache());
        setUser(null);
        setWorkspaceUid('');
        setUnauthorizedNotice(true);
        setAuthReady(true);
        navigateTo('/');
        return;
      }

      const targetUid = access.clinicOwnerUid || fbUser.uid;
      const isMasterEmail = String(fbUser.email || '').trim().toLowerCase() === MASTER_OWNER_EMAIL;
      const resolvedRole =
        targetUid === fbUser.uid || isMasterEmail || access.role === 'owner_doctor'
          ? 'owner_doctor'
          : access.role === 'doctor'
          ? 'doctor'
          : 'receptionist';
      setUnauthorizedNotice(false);
      setAuthRole(resolvedRole);
      setWorkspaceUid(targetUid);
      updateActiveAuthSessionRole(resolvedRole, targetUid);

      const userObj = {
        uid: fbUser.uid,
        email: fbUser.email || '',
        displayName: fbUser.displayName || 'Doctor',
        photoURL: fbUser.photoURL || ''
      };
      setUser(userObj);
      if (targetUid === fbUser.uid) {
        ensureRootUserDocument(userObj);
      }

      const targetLocal = loadUserLocalCache(targetUid);
      const mergedLocal = targetLocal ? { ...emptyCache(), ...targetLocal } : emptyCache();
      cacheRef.current = mergedLocal;
      setCache(mergedLocal);

      const pinState = loadPinLockState(fbUser.uid);
      setIsPinEnabled(Boolean(pinState?.enabled && pinState?.pinHash));
      if (pinState?.lockedOut) {
        setPinResetRequired(true);
        setPinLocked(true);
      } else {
        setPinResetRequired(false);
        // PIN Lock is strictly per-user/per-device (never forces one user's UID-salted PIN onto other staff devices)
        const needsPin =
          Boolean(pinState?.enabled && pinState?.pinHash) &&
          !isPinSessionValid(fbUser.uid, 15);
        setPinLocked(Boolean(needsPin));
      }

      setAuthReady(true);

      if (navigator.onLine !== false) {
        isSyncingRef.current = true;
        setSyncState('syncing');
        const preSyncPendingKeys = new Set(
          (cacheRef.current.pendingWrites || []).map(p => `${p.col}:${p.id}`)
        );
        try {
          const synced = await syncDeltaWithFirestore(targetUid, mergedLocal, userObj, {
            isOwner: resolvedRole === 'owner_doctor'
          });
          const nextCache = synced?.cache || synced;
          if (nextCache && typeof nextCache === 'object') {
            const stillAllowed = await reconcileLiveStaffSession(nextCache.settings, userObj, targetUid);
            if (!stillAllowed) return;
            cacheRef.current = mergeSyncedCacheSafely(nextCache, preSyncPendingKeys);
            setCache(cacheRef.current);

            // Auto-anchor canonical clinic_landing & backfill staffRoles if Master/Co-Owner logs in and settings lack staffRoles or authorizedEmails
            if (resolvedRole === 'owner_doctor') {
              const s = nextCache.settings || DEFAULT_SETTINGS;
              const activeStaffList = (s.staffAccounts || []).filter(x => x && !x._deleted && x.email);
              const existingRoles = s.staffRoles && typeof s.staffRoles === 'object' ? s.staffRoles : null;
              const existingAuth = Array.isArray(s.authorizedEmails) ? s.authorizedEmails : [];
              const missingRoleMapping =
                !existingRoles ||
                !existingRoles[MASTER_OWNER_EMAIL] ||
                !existingAuth.includes(MASTER_OWNER_EMAIL) ||
                activeStaffList.some(x => {
                  const em = String(x.email).trim().toLowerCase();
                  return !existingAuth.includes(em) || !existingRoles[em];
                });
              if (missingRoleMapping) {
                const { authorizedEmails, staffRoles } = buildStaffAuthMaps(s, userObj.email);
                const patchedSettings = { ...s, authorizedEmails, staffRoles, updatedAt: Date.now() };
                const res = await commitAtomicMutations(targetUid, cacheRef.current, [
                  { col: 'meta', id: 'settings', data: patchedSettings }
                ]);
                if (res?.cache) {
                  const pulseTs = res.pulseAt || res.cache._lastPulseAt;
                  if (pulseTs) {
                    lastOwnPulseRef.current = pulseTs;
                    lastPulseRef.current = pulseTs;
                  }
                  cacheRef.current = res.cache;
                  setCache(res.cache);
                }
                await publishClinicLandingPage(targetUid, patchedSettings);
              }
            }
          }
          setSyncState(synced?.status === 'synced' ? 'synced' : 'offline');
        } catch {
          setSyncState('idle');
        } finally {
          isSyncingRef.current = false;
        }
      } else {
        setSyncState('offline');
      }
    });
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, []);

  // Throttled PIN activity tracker (max once per 15s) + live 30s idle auto-lock check
  useEffect(() => {
    if (!user?.uid || pinLocked) return;
    const handler = () => {
      const now = Date.now();
      if (now - lastPinTouchRef.current >= 15000) {
        lastPinTouchRef.current = now;
        touchPinActivity(user.uid);
      }
    };
    window.addEventListener('pointerdown', handler, { passive: true });
    window.addEventListener('keydown', handler, { passive: true });
    const idleInterval = setInterval(() => {
      const pinState = loadPinLockState(user.uid);
      if (pinState?.enabled && pinState?.pinHash && !isPinSessionValid(user.uid, 15)) {
        setPinLocked(true);
      }
    }, 30000);
    return () => {
      window.removeEventListener('pointerdown', handler);
      window.removeEventListener('keydown', handler);
      clearInterval(idleInterval);
    };
  }, [user?.uid, pinLocked]);

  // Core atomic mutation helper — matches firebase.js { col, id, data, deleted } contract
  // Uses cacheRef.current so sequential await commit(...) calls in the same handler never use stale closures.
  const commit = useCallback(
    async mutations => {
      const uid = workspaceUid || user?.uid;
      const latestCache = cacheRef.current;
      if (!uid) return latestCache;
      setSyncState(isOnline ? 'syncing' : 'offline');
      try {
        const res = await commitAtomicMutations(uid, latestCache, mutations);
        if (res?.pulseAt) {
          lastOwnPulseRef.current = res.pulseAt;
          lastPulseRef.current = res.pulseAt;
        }
        const nextCache = res?.cache || res;
        if (nextCache && typeof nextCache === 'object') {
          cacheRef.current = { ...latestCache, ...nextCache };
          setCache(cacheRef.current);
        }
        setSyncState(res?.status === 'synced' ? 'synced' : 'offline');
        if (res?.timedOut) {
          showToast(t('savedOfflineNotice'), 'warning');
        }
        return cacheRef.current;
      } catch (e) {
        console.error('Commit error:', e);
        setSyncState('idle');
        showToast(t('actionFailed'), 'error');
        return latestCache;
      }
    },
    [workspaceUid, user?.uid, isOnline, showToast, t]
  );

  const setLanguage = useCallback(
    async nextLang => {
      const safe = nextLang === 'ur' ? 'ur' : 'en';
      setPublicLang(safe);
      try {
        localStorage.setItem('alshifa_ui_lang', safe);
      } catch {}
      if (user?.uid) {
        if (authRole !== 'owner_doctor') {
          setCache(prev => ({
            ...prev,
            settings: { ...(prev.settings || DEFAULT_SETTINGS), language: safe }
          }));
          return;
        }
        const nextSettings = {
          ...(cacheRef.current.settings || DEFAULT_SETTINGS),
          language: safe,
          updatedAt: Date.now()
        };
        await commit([{ col: 'meta', id: 'settings', data: nextSettings }]);
      }
    },
    [user?.uid, authRole, commit]
  );

  const updateSettings = useCallback(
    async patch => {
      if (patch.theme) {
        setLocalPalette(patch.theme);
        try { localStorage.setItem('alshifa_ui_theme', patch.theme); } catch {}
      }
      if (patch.colorMode) {
        setLocalColorMode(patch.colorMode);
        try { localStorage.setItem('alshifa_ui_color_mode', patch.colorMode); } catch {}
      }
      const merged = { ...(cacheRef.current.settings || DEFAULT_SETTINGS), ...patch, updatedAt: Date.now() };
      // Keep authorizedEmails AND staffRoles synchronized inside settings for Firestore security rules
      const { authorizedEmails, staffRoles } = buildStaffAuthMaps(
        merged,
        authRole === 'owner_doctor' ? user?.email : ''
      );
      merged.authorizedEmails = authorizedEmails;
      merged.staffRoles = staffRoles;
      // Optimistic immediate React state update (0ms UI feedback)
      cacheRef.current = { ...cacheRef.current, settings: merged };
      setCache(cacheRef.current);

      const muts = [];
      const hasPharmacyMetaPatch =
        patch.suppliers !== undefined ||
        patch.stockOrders !== undefined ||
        patch.hiddenDefaultSuppliers !== undefined;

      if (hasPharmacyMetaPatch && (authRole === 'owner_doctor' || authRole === 'doctor')) {
        muts.push({
          col: 'meta',
          id: 'pharmacy',
          data: {
            suppliers: merged.suppliers || [],
            stockOrders: merged.stockOrders || [],
            hiddenDefaultSuppliers: merged.hiddenDefaultSuppliers || [],
            updatedAt: Date.now()
          }
        });
      }

      if (authRole === 'owner_doctor') {
        muts.push({ col: 'meta', id: 'settings', data: merged });
      }

      if (muts.length > 0) {
        await commit(muts);
      }

      if (authRole === 'owner_doctor' && patch.staffAccounts !== undefined) {
        // Immediately sync public_pads/clinic_landing so login/revocation/co-owner handover takes effect instantaneously!
        const targetOwnerUid = workspaceUid || user?.uid;
        let published = await publishClinicLandingPage(targetOwnerUid, merged);
        if (!published) {
          // One automatic retry in case of transient network blip
          published = await publishClinicLandingPage(targetOwnerUid, merged);
        }
        if (!published) {
          showToast(t('actionFailed'), 'error');
        }
      }
      return merged;
    },
    [user?.email, user?.uid, workspaceUid, authRole, commit, showToast, t]
  );

  const importBackupJson = useCallback(
    async payload => {
      if (authRole !== 'owner_doctor') {
        showToast(t('actionFailed'), 'error');
        return false;
      }
      if (!payload || typeof payload !== 'object') return false;
      const muts = [];
      let restoredSettings = null;
      if (payload.settings && typeof payload.settings === 'object') {
        const { authorizedEmails, staffRoles } = buildStaffAuthMaps(payload.settings, user?.email);
        restoredSettings = {
          ...payload.settings,
          authorizedEmails,
          staffRoles,
          updatedAt: Date.now()
        };
        muts.push({ col: 'meta', id: 'settings', data: restoredSettings });
        if (
          Array.isArray(payload.settings.suppliers) ||
          Array.isArray(payload.settings.stockOrders) ||
          Array.isArray(payload.settings.hiddenDefaultSuppliers)
        ) {
          muts.push({
            col: 'meta',
            id: 'pharmacy',
            data: {
              suppliers: payload.settings.suppliers || [],
              stockOrders: payload.settings.stockOrders || [],
              hiddenDefaultSuppliers: payload.settings.hiddenDefaultSuppliers || [],
              updatedAt: Date.now()
            }
          });
        }
      }
      if (Array.isArray(payload.patients)) {
        payload.patients.forEach(p => p?.id && muts.push({ col: 'patients', id: p.id, data: p }));
      }
      if (Array.isArray(payload.visits)) {
        payload.visits.forEach(v => v?.id && muts.push({ col: 'visits', id: v.id, data: v }));
      }
      if (Array.isArray(payload.medicines)) {
        payload.medicines.forEach(m => m?.id && muts.push({ col: 'medicines', id: m.id, data: m }));
      }
      if (Array.isArray(payload.bills)) {
        payload.bills.forEach(b => b?.id && muts.push({ col: 'bills', id: b.id, data: b }));
      }
      if (Array.isArray(payload.expenses)) {
        muts.push({ col: 'meta', id: 'expenses', data: { expenses: payload.expenses } });
      }
      if (Array.isArray(payload.rxTemplates)) {
        muts.push({ col: 'meta', id: 'templates', data: { templates: payload.rxTemplates } });
      }
      if (muts.length === 0) return false;
      await commit(muts);
      if (restoredSettings) {
        const targetOwnerUid = workspaceUid || user?.uid;
        if (targetOwnerUid) {
          await publishClinicLandingPage(targetOwnerUid, restoredSettings);
        }
      }
      return true;
    },
    [authRole, user?.email, user?.uid, workspaceUid, commit, showToast, t]
  );

  const handleGoogleSignIn = useCallback(async () => {
    if (!auth || !googleProvider) return { ok: false, error: 'Firebase Auth unavailable' };
    try {
      setUnauthorizedNotice(false);
      await signInWithPopup(auth, googleProvider);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e?.message || 'Sign-in cancelled' };
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    if (user?.uid) clearPinSessionUnlocked(user.uid);
    clearActiveAuthSession();
    if (auth) await signOut(auth);
    setUser(null);
    setWorkspaceUid('');
    setPinLocked(false);
    navigateTo('/');
  }, [user?.uid]);

  const handleUnlockPin = useCallback(
    async enteredPin => {
      if (!user?.uid) return { ok: false, remaining: 0, signedOut: false };
      const currentPinState = loadPinLockState(user.uid);
      const savedHash = currentPinState?.pinHash || '';
      const candidateHash = await hashPin(enteredPin, user.uid);
      const valid = Boolean(savedHash && candidateHash === savedHash);
      if (valid) {
        savePinLockState(user.uid, { ...currentPinState, failedAttempts: 0, lockedOut: false });
        markPinSessionUnlocked(user.uid);
        setPinLocked(false);
        setPinResetRequired(false);
        return { ok: true, remaining: 3, signedOut: false };
      }
      const nextAttempts = Number(currentPinState?.failedAttempts || 0) + 1;
      if (nextAttempts >= 3) {
        savePinLockState(user.uid, {
          ...currentPinState,
          enabled: true,
          failedAttempts: nextAttempts,
          lockedOut: true
        });
        await handleSignOut();
        return { ok: false, remaining: 0, signedOut: true };
      }
      savePinLockState(user.uid, {
        ...currentPinState,
        failedAttempts: nextAttempts,
        lockedOut: false
      });
      return { ok: false, remaining: 3 - nextAttempts, signedOut: false };
    },
    [user?.uid, cache.settings, handleSignOut]
  );

  const handleLockNow = useCallback(() => {
    if (user?.uid) clearPinSessionUnlocked(user.uid);
    setPinLocked(true);
  }, [user?.uid]);

  const triggerManualSync = useCallback(async () => {
    const uid = workspaceUid || user?.uid;
    if (!uid || !isOnline || isSyncingRef.current) return;
    isSyncingRef.current = true;
    setSyncState('syncing');
    const preSyncPendingKeys = new Set(
      (cacheRef.current.pendingWrites || []).map(p => `${p.col}:${p.id}`)
    );
    try {
      const synced = await syncDeltaWithFirestore(uid, cacheRef.current, user, {
        forceFull: true,
        isOwner: authRole === 'owner_doctor'
      });
      const nextCache = synced?.cache || synced;
      if (nextCache && typeof nextCache === 'object') {
        const stillAllowed = await reconcileLiveStaffSession(nextCache.settings, user, uid);
        if (!stillAllowed) return;
        cacheRef.current = mergeSyncedCacheSafely(nextCache, preSyncPendingKeys);
        setCache(cacheRef.current);
      }
      setSyncState(synced?.status === 'synced' ? 'synced' : 'offline');
      showToast(synced?.status === 'synced' ? t('syncedStatus') : (synced?.error || t('offlineMode')));
    } catch {
      setSyncState('idle');
    } finally {
      isSyncingRef.current = false;
    }
  }, [workspaceUid, user, isOnline, authRole, showToast, t, reconcileLiveStaffSession, mergeSyncedCacheSafely]);

  // Active lists (soft-delete aware + 100% v2.x backward-compatible read adapters + O(1) lookup Maps)
  const patients = useMemo(() => (cache.patients || []).filter(p => p && !p._deleted).map(normalizePatientRecord), [cache.patients]);
  const patientsById = useMemo(() => new Map(patients.map(p => [p.id, p])), [patients]);
  const visits = useMemo(() => (cache.visits || []).filter(v => v && !v._deleted).map(normalizeVisitRecord), [cache.visits]);
  const visitCountByPatient = useMemo(() => {
    const map = new Map();
    visits.forEach(v => {
      if (!v?.patientId) return;
      map.set(v.patientId, (map.get(v.patientId) || 0) + 1);
    });
    return map;
  }, [visits]);
  const medicines = useMemo(() => (cache.medicines || []).filter(m => m && !m._deleted).map(normalizeMedicineRecord), [cache.medicines]);
  const medicinesByKey = useMemo(() => {
    const map = new Map();
    medicines.forEach(m => {
      const k = makeMedicineKey(m.name, m.potency);
      if (k && !map.has(k)) map.set(k, m);
    });
    return map;
  }, [medicines]);
  const activeFollowUps = useMemo(() => getActiveFollowUps(visits, patientsById), [visits, patientsById]);
  const bills = useMemo(() => (cache.bills || []).filter(b => b && !b._deleted).map(normalizeBillRecord), [cache.bills]);
  const expenses = useMemo(() => (cache.expenses || []).filter(e => e && !e._deleted), [cache.expenses]);
  const deletedPatients = useMemo(() => (cache.patients || []).filter(p => p && p._deleted).map(normalizePatientRecord), [cache.patients]);
  const deletedMedicines = useMemo(() => (cache.medicines || []).filter(m => m && m._deleted).map(normalizeMedicineRecord), [cache.medicines]);
  const deletedVisits = useMemo(() => (cache.visits || []).filter(v => v && v._deleted).map(normalizeVisitRecord), [cache.visits]);
  const deletedBills = useMemo(() => (cache.bills || []).filter(b => b && b._deleted).map(normalizeBillRecord), [cache.bills]);
  const rxTemplates = useMemo(
    () => {
      const raw = cache.rxTemplates;
      if (Array.isArray(raw) && raw.length > 0) {
        return raw.filter(x => x && !x._deleted);
      }
      return raw === undefined || raw === null ? createStarterRxTemplates() : [];
    },
    [cache.rxTemplates]
  );

  const tokenQueue = useMemo(() => (Array.isArray(cache.tokenQueue) ? cache.tokenQueue : []).filter(q => q && !q._deleted), [cache.tokenQueue]);
  const suppliers = useMemo(() => {
    const custom = (cache.settings?.suppliers || []).filter(s => s && !s._deleted);
    const hiddenDefaults = new Set(cache.settings?.hiddenDefaultSuppliers || []);
    const customNames = new Set(custom.map(s => String(s.name || '').trim().toLowerCase()));
    const builtIn = PAK_SUPPLIERS.filter(
      name => !hiddenDefaults.has(name) && !customNames.has(name.toLowerCase())
    ).map((name, i) => ({
      id: `pak_sup_${i}`,
      name,
      city: 'Pakistan',
      phone: '',
      isDefault: true
    }));
    return [...custom, ...builtIn];
  }, [cache.settings]);
  const stockOrders = useMemo(() => (cache.settings?.stockOrders || []).filter(o => o && !o._deleted), [cache.settings]);
  const staffAccounts = useMemo(() => (cache.settings?.staffAccounts || []).filter(s => s && !s._deleted), [cache.settings]);

  // Entity CRUD Helpers using exact { col, id, data, deleted } contract
  const savePatient = useCallback(
    async data => {
      const isNew = !data.id;
      const now = Date.now();
      const latestPatients = cacheRef.current.patients || [];
      const latestSettings = cacheRef.current.settings || {};
      const seqInfo = isNew ? generateNextPatientId(latestPatients, latestSettings) : null;
      const record = {
        ...data,
        id: data.id || seqInfo.id,
        careType: data.careType || 'opd',
        labs: Array.isArray(data.labs) ? data.labs : [],
        familyLinks: Array.isArray(data.familyLinks) ? data.familyLinks : [],
        createdAt: data.createdAt || now,
        updatedAt: now
      };
      const muts = [{ col: 'patients', id: record.id, data: record, isNew }];
      if (isNew && seqInfo?.nextSeq && authRole === 'owner_doctor') {
        muts.push({
          col: 'meta',
          id: 'settings',
          data: { ...latestSettings, maxPatientSeq: seqInfo.nextSeq, updatedAt: now }
        });
      }
      await commit(muts);
      return record;
    },
    [authRole, commit]
  );

  // Zero-Internet Offline QR Handoff Receiver (Receptionist -> Doctor without internet!)
  // Parses compact pipe payload: SHC1|pid|name|phone|age|gender|tokenNo|bp|wt|temp|bsr|tid
  const importOfflineHandoff = useCallback(
    async rawCode => {
      const clean = String(rawCode || '').trim();
      if (!clean.startsWith('SHC1|')) {
        return { ok: false, error: t('invalidHandoffCode') };
      }
      const parts = clean.split('|');
      if (parts.length < 7) {
        return { ok: false, error: t('invalidHandoffCode') };
      }
      const [, rawPid, rawName, phone, age, gender, tokenNoStr, bp, wt, temp, bsr, tid] = parts;
      const pid = String(rawPid || '').trim();
      const name = String(rawName || '').trim();
      if (!pid || !name || pid.includes('/') || pid === '.' || pid === '..' || pid.length > 64) {
        return { ok: false, error: t('invalidHandoffCode') };
      }
      const now = Date.now();
      const today = todayStr();
      const muts = [];

      const existingPt = (cacheRef.current.patients || []).find(p => p && String(p.id) === String(pid));
      if (!existingPt) {
        muts.push({
          col: 'patients',
          id: pid,
          isNew: true,
          data: {
            id: pid,
            name: name.trim(),
            phone: (phone || '').trim(),
            age: (age || '').trim(),
            gender: (gender || 'Male').trim(),
            careType: 'opd',
            labs: [],
            familyLinks: [],
            createdAt: now,
            updatedAt: now
          }
        });
      }

      const hasVitals = Boolean((bp || '').trim() || (wt || '').trim() || (temp || '').trim() || (bsr || '').trim());
      const tokenId = (tid || `tok_${now}_${Math.random().toString(36).slice(2, 6)}`).trim();
      const tokenNo = Math.max(1, parseInt(tokenNoStr || '1', 10) || 1);
      const incomingToken = {
        id: tokenId,
        date: today,
        time: new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        tokenNo,
        patientId: pid,
        patientName: name.trim(),
        patientPhone: (phone || '').trim(),
        doctorName: cacheRef.current.settings?.doc1Name || 'Dr. A. Khan',
        reason: 'Offline Handoff',
        vitals: hasVitals
          ? { bp: (bp || '').trim(), weight: (wt || '').trim(), temp: (temp || '').trim(), bsr: (bsr || '').trim() }
          : null,
        priority: false,
        status: 'in_consultation',
        updatedAt: now
      };
      const mergedQ = mergeTokenQueues(cacheRef.current.tokenQueue || [], [incomingToken]);
      muts.push({ col: 'meta', id: 'queue', data: { queue: mergedQ, updatedAt: now } });
      await commit(muts);
      return { ok: true, patientId: pid, patientName: name.trim(), tokenNo };
    },
    [commit, t]
  );

  const deletePatient = useCallback(
    async patientId => {
      await commit([{ col: 'patients', id: patientId, deleted: true }]);
    },
    [commit]
  );

  const saveVisit = useCallback(
    async (visitData, { autoInvoice = true, callNextTokenId = null } = {}) => {
      const now = Date.now();
      const isNew = !visitData.id;
      const pt = patientsById.get(visitData.patientId);
      const resolvedPatientName =
        visitData.patientName || pt?.name || visitData.patient || '';
      const record = {
        ...visitData,
        id: visitData.id || generateUniqueVisitId(),
        patientName: resolvedPatientName,
        patient: resolvedPatientName || visitData.patientId || '',
        findings: visitData.diagnosis || visitData.findings || '',
        date: visitData.date || todayStr(),
        time:
          visitData.time ||
          new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        createdAt: visitData.createdAt || now,
        updatedAt: now
      };
      const muts = [{ col: 'visits', id: record.id, data: record }];

      const grossNum = parseNonNegativeNumber(
        visitData.grossFee !== undefined ? visitData.grossFee : record.fee,
        0
      );
      const discPct = Math.min(100, Math.max(0, Math.trunc(Number(visitData.discountPercent || 0) || 0)));
      const discAmt = parseNonNegativeNumber(visitData.discountAmount, 0);

      if (isNew && autoInvoice && (Number(record.fee) > 0 || grossNum > 0)) {
        const feeNum = parseNonNegativeNumber(record.fee, 0);
        const reconciled = reconcileBillAmounts(
          feeNum,
          visitData.paidAmount !== undefined && visitData.paidAmount !== '' ? visitData.paidAmount : feeNum
        );
        const bill = {
          id: generateUniqueBillId(),
          patientId: record.patientId,
          patientName: resolvedPatientName,
          visitId: record.id,
          date: record.date,
          grossAmount: grossNum,
          discountPercent: discPct,
          discountAmount: discAmt,
          amount: reconciled.amount,
          paidAmount: reconciled.paidAmount,
          status: reconciled.status,
          notes: record.doctorName ? `Consultation Fee (${record.doctorName})` : 'Consultation Fee',
          createdAt: now,
          updatedAt: now
        };
        muts.push({ col: 'bills', id: bill.id, data: bill });
      } else if (!isNew && Number(record.fee) >= 0) {
        const existingBill = (cacheRef.current.bills || []).find(
          b => b && !b._deleted && b.visitId === record.id
        );
        if (existingBill) {
          const feeNum = parseNonNegativeNumber(record.fee, 0);
          const reconciled = reconcileBillAmounts(
            feeNum,
            visitData.paidAmount !== undefined && visitData.paidAmount !== ''
              ? visitData.paidAmount
              : existingBill.paidAmount
          );
          muts.push({
            col: 'bills',
            id: existingBill.id,
            data: {
              ...existingBill,
              grossAmount: grossNum,
              discountPercent: discPct,
              discountAmount: discAmt,
              amount: reconciled.amount,
              paidAmount: reconciled.paidAmount,
              status: reconciled.status,
              updatedAt: now
            }
          });
        }
      }

      if (Array.isArray(record.rx)) {
        record.rx.forEach(item => {
          const rName = item?.name || item?.remedy;
          if (rName) {
            appendRemedyToSharedCatalog(rName, item.potency || '30C')
              .then(updatedCatalog => {
                if (Array.isArray(updatedCatalog) && updatedCatalog.length > 0) {
                  cacheRef.current = { ...cacheRef.current, catalogRemedies: updatedCatalog };
                  setCache(prev => ({ ...prev, catalogRemedies: updatedCatalog }));
                }
              })
              .catch(() => {});
          }
        });
      }

      // Atomically advance today's active OPD token for this patient to 'dispensing' (and optionally call next waiting token)
      const today = todayStr();
      const currentQueue = Array.isArray(cacheRef.current.tokenQueue) ? cacheRef.current.tokenQueue : [];
      const hasActiveToken = currentQueue.some(
        q => q && q.date === today && q.patientId === record.patientId && (q.status === 'waiting' || q.status === 'in_consultation')
      );
      const hasNextToken = Boolean(callNextTokenId && currentQueue.some(q => q && q.id === callNextTokenId));
      if ((isNew && hasActiveToken) || hasNextToken) {
        const nextQueue = currentQueue.map(q => {
          if (isNew && q && q.date === today && q.patientId === record.patientId && (q.status === 'waiting' || q.status === 'in_consultation')) {
            return { ...q, status: 'dispensing', updatedAt: now };
          }
          if (callNextTokenId && q && q.id === callNextTokenId) {
            return { ...q, status: 'in_consultation', updatedAt: now };
          }
          return q;
        });
        muts.push({ col: 'meta', id: 'queue', data: { queue: nextQueue, updatedAt: now } });
      }

      await commit(muts);
      return record;
    },
    [commit, patientsById]
  );

  const deleteVisit = useCallback(
    async visitId => {
      const muts = [{ col: 'visits', id: visitId, deleted: true }];
      // Atomically soft-delete any active invoice auto-linked to this visit so Finance never retains orphaned bills
      const linkedBills = (cacheRef.current.bills || []).filter(
        b => b && !b._deleted && b.visitId === visitId
      );
      linkedBills.forEach(b => {
        muts.push({ col: 'bills', id: b.id, deleted: true });
      });
      await commit(muts);
    },
    [commit]
  );

  const saveMedicine = useCallback(
    async med => {
      const now = Date.now();
      const record = {
        ...med,
        id: med.id || `med_${now}_${Math.random().toString(36).slice(2, 6)}`,
        qty: parseNonNegativeNumber(med.qty, 0),
        reorderLevel: parseNonNegativeNumber(med.reorderLevel, 5),
        unitPrice: parseNonNegativeNumber(med.unitPrice, 0),
        updatedAt: now
      };
      await commit([{ col: 'medicines', id: record.id, data: record }]);
      return record;
    },
    [commit]
  );

  // Atomic stock order receipt: updates all medicine docs + marks order received in ONE batch
  const receiveStockOrderAtomic = useCallback(
    async (medicineRecords, nextOrders) => {
      const now = Date.now();
      const muts = [];
      (medicineRecords || []).forEach(med => {
        const record = {
          ...med,
          id: med.id || `med_${now}_${Math.random().toString(36).slice(2, 6)}`,
          qty: parseNonNegativeNumber(med.qty, 0),
          reorderLevel: parseNonNegativeNumber(med.reorderLevel, 5),
          unitPrice: parseNonNegativeNumber(med.unitPrice, 0),
          updatedAt: now
        };
        muts.push({ col: 'medicines', id: record.id, data: record });
      });

      const mergedSettings = {
        ...(cacheRef.current.settings || DEFAULT_SETTINGS),
        stockOrders: nextOrders,
        updatedAt: now
      };
      muts.push({
        col: 'meta',
        id: 'pharmacy',
        data: {
          suppliers: mergedSettings.suppliers || [],
          stockOrders: nextOrders,
          hiddenDefaultSuppliers: mergedSettings.hiddenDefaultSuppliers || [],
          updatedAt: now
        }
      });
      if (authRole === 'owner_doctor') {
        muts.push({ col: 'meta', id: 'settings', data: mergedSettings });
      }
      await commit(muts);
    },
    [authRole, commit]
  );

  const deleteMedicine = useCallback(
    async medId => {
      await commit([{ col: 'medicines', id: medId, deleted: true }]);
    },
    [commit]
  );

  const deleteBill = useCallback(
    async billId => {
      await commit([{ col: 'bills', id: billId, deleted: true }]);
    },
    [commit]
  );

  const saveBill = useCallback(
    async bill => {
      const now = Date.now();
      const reconciled = reconcileBillAmounts(
        bill.amount,
        bill.paidAmount,
        bill.status === 'paid' || bill.status === 'unpaid' ? bill.status : null
      );
      const record = {
        ...bill,
        id: bill.id || generateUniqueBillId(),
        date: bill.date || todayStr(),
        createdAt: bill.createdAt || now,
        amount: reconciled.amount,
        paidAmount: reconciled.paidAmount,
        status: reconciled.status,
        updatedAt: now
      };
      await commit([{ col: 'bills', id: record.id, data: record }]);
      return record;
    },
    [commit]
  );

  const saveExpensesList = useCallback(
    async nextExpenses => {
      await commit([{ col: 'meta', id: 'expenses', data: { expenses: nextExpenses } }]);
    },
    [commit]
  );

  const saveRxTemplatesList = useCallback(
    async nextTemplates => {
      await commit([{ col: 'meta', id: 'templates', data: { templates: nextTemplates } }]);
    },
    [commit]
  );

  const saveTokenQueue = useCallback(
    async nextQueue => {
      const clean = Array.isArray(nextQueue) ? nextQueue : [];
      const currentSettings = cacheRef.current.settings || DEFAULT_SETTINGS;
      const nextSettings = { ...currentSettings, tokenQueue: [] };
      cacheRef.current = { ...cacheRef.current, tokenQueue: clean, settings: nextSettings };
      setCache(cacheRef.current);
      const muts = [{ col: 'meta', id: 'queue', data: { queue: clean, updatedAt: Date.now() } }];
      if (authRole === 'owner_doctor' && Array.isArray(currentSettings.tokenQueue) && currentSettings.tokenQueue.length > 0) {
        muts.push({ col: 'meta', id: 'settings', data: nextSettings });
      }
      await commit(muts);
    },
    [authRole, commit]
  );

  const restoreDeletedRecord = useCallback(
    async (col, record) => {
      if (!record?.id) return { restoredParent: false };
      const now = Date.now();
      const restored = { ...record, _deleted: false, deletedAt: null, updatedAt: now };
      const muts = [{ col, id: record.id, data: restored }];
      let restoredParent = false;
      if (col === "visits" || col === "bills") {
        const pid = record.patientId || record.patient;
        const deletedParent = (cacheRef.current.patients || []).find(p => p && p._deleted && String(p.id) === String(pid));
        if (deletedParent) {
          muts.push({
            col: "patients",
            id: deletedParent.id,
            data: { ...deletedParent, _deleted: false, deletedAt: null, updatedAt: now }
          });
          restoredParent = true;
        }
      }
      await commit(muts);
      return { restoredParent };
    },
    [commit]
  );

  const permanentlyDelete = useCallback(
    async (col, id) => {
      if (authRole !== "owner_doctor") {
        showToast(t("ownerOnlyPermanentDelete"), "error");
        return false;
      }
      const targetUid = workspaceUid || user?.uid;
      if (!targetUid || !id) return false;
      try {
        const nextCache = await permanentlyDeleteRecord(targetUid, col, id, cacheRef.current);
        if (nextCache?._lastPulseAt) {
          lastOwnPulseRef.current = nextCache._lastPulseAt;
          lastPulseRef.current = nextCache._lastPulseAt;
        }
        cacheRef.current = nextCache;
        setCache(nextCache);
        return true;
      } catch {
        showToast(t("actionFailed"), "error");
        return false;
      }
    },
    [authRole, workspaceUid, user?.uid, cache, showToast, t]
  );

  const generateOrSyncPortal = useCallback(
    async (patient, forceNew = false) => {
      const uid = workspaceUid || user?.uid;
      if (!uid || !patient) return null;
      const pVisits = (cacheRef.current.visits || []).filter(v => v && !v._deleted).map(normalizeVisitRecord).filter(v => v.patientId === patient.id);
      const pBills = (cacheRef.current.bills || []).filter(b => b && !b._deleted).map(normalizeBillRecord).filter(b => b.patientId === patient.id);
      const res = await publishPatientPortalRecord(
        uid,
        patient,
        pVisits,
        pBills,
        cacheRef.current.settings || DEFAULT_SETTINGS,
        forceNew
      );
      const token = typeof res === 'string' ? res : res?.ok !== false ? res?.token : null;
      if (token) {
        const updatedPatient = { ...patient, portalToken: token, portalSyncedAt: Date.now() };
        await savePatient(updatedPatient);
        return { ok: true, token };
      }
      const errMsg = (res && typeof res === 'object' && res.error) ? res.error : t('actionFailed');
      showToast(errMsg, 'error');
      return { ok: false, error: errMsg };
    },
    [workspaceUid, user?.uid, savePatient, showToast, t]
  );

  const revokePortal = useCallback(
    async patient => {
      const uid = workspaceUid || user?.uid;
      if (!uid || !patient?.portalToken) return false;
      const ok = await revokePatientPortalRecord(
        uid,
        patient.portalToken,
        cacheRef.current.settings || DEFAULT_SETTINGS
      );
      if (!ok) {
        showToast(t('actionFailed'), 'error');
        return false;
      }
      await savePatient({ ...patient, portalToken: '', portalSyncedAt: 0 });
      return true;
    },
    [workspaceUid, user?.uid, savePatient, showToast, t]
  );

  const publishPublicWebsite = useCallback(
    async (overrideSettings = null) => {
      if (authRole !== 'owner_doctor') {
        showToast(t('actionFailed'), 'error');
        return false;
      }
      const uid = workspaceUid || user?.uid;
      if (!uid) return false;
      const s = overrideSettings || cacheRef.current.settings || DEFAULT_SETTINGS;
      const { authorizedEmails, staffRoles } = buildStaffAuthMaps(s, user?.email);
      const ok = await publishClinicLandingPage(uid, { ...s, authorizedEmails, staffRoles });
      if (ok) {
        showToast(t('publishedSuccess'));
      } else {
        showToast(t('actionFailed'), 'error');
      }
      return Boolean(ok);
    },
    [workspaceUid, user?.email, authRole, showToast, t]
  );

  const getCacheUsage = useCallback(
    () => getLocalCacheUsageBytes(workspaceUid || user?.uid),
    [workspaceUid, user?.uid]
  );

  const savePinConfig = useCallback(
    async (enabled, pinCode) => {
      if (!user?.uid) return { ok: false };
      const existingPinState = loadPinLockState(user.uid);
      const pinHash = pinCode ? await hashPin(pinCode, user.uid) : existingPinState?.pinHash || '';
      const nextEnabled = Boolean(enabled && pinHash);
      savePinLockState(user.uid, { enabled: nextEnabled, pinHash, failedAttempts: 0, lockedOut: false });
      setIsPinEnabled(nextEnabled);
      markPinSessionUnlocked(user.uid);
      setPinResetRequired(false);
      setPinLocked(false);
      return { ok: true, enabled: nextEnabled };
    },
    [user?.uid]
  );

  const value = useMemo(
    () => ({
      user,
      workspaceUid,
      authReady,
      authRole,
      unauthorizedNotice,
      setUnauthorizedNotice,
      pinLocked,
      pinResetRequired,
      isPinEnabled,
      syncState,
      isOnline,
      toast,
      showToast,
      dismissToast,
      isDirty,
      setIsDirty,
      pendingNavPath,
      requestNavigation,
      confirmLeave,
      cancelLeave,
      pendingWritesCount: (cache.pendingWrites || []).length,
      lang,
      setLanguage,
      palette,
      colorMode,
      t,
      settings: cache.settings || DEFAULT_SETTINGS,
      catalogRemedies: cache.catalogRemedies || [],
      patients,
      patientsById,
      visitCountByPatient,
      visits,
      activeFollowUps,
      medicines,
      medicinesByKey,
      bills,
      expenses,
      rxTemplates,
      tokenQueue,
      suppliers,
      stockOrders,
      staffAccounts,
      handleGoogleSignIn,
      handleSignOut,
      handleUnlockPin,
      handleLockNow,
      triggerManualSync,
      updateSettings,
      savePatient,
      deletePatient,
      saveVisit,
      deleteVisit,
      saveMedicine,
      receiveStockOrderAtomic,
      deleteMedicine,
      saveBill,
      deleteBill,
      saveExpensesList,
      saveRxTemplatesList,
      saveTokenQueue,
      restoreDeletedRecord,
      permanentlyDelete,
      getCacheUsage,
      deletedPatients,
      deletedMedicines,
      deletedVisits,
      deletedBills,
      generateOrSyncPortal,
      revokePortal,
      publishPublicWebsite,
      importBackupJson,
      importOfflineHandoff,
      savePinConfig
    }),
    [
      user, workspaceUid, authReady, authRole, unauthorizedNotice, pinLocked, pinResetRequired,
      isPinEnabled, syncState, isOnline, toast, showToast, dismissToast, isDirty, pendingNavPath,
      requestNavigation, confirmLeave, cancelLeave, cache.pendingWrites, cache.settings,
      cache.catalogRemedies, lang, setLanguage, palette, colorMode, t, patients, patientsById,
      visitCountByPatient, visits, activeFollowUps, medicines, medicinesByKey, bills, expenses,
      rxTemplates, tokenQueue, suppliers, stockOrders, staffAccounts, handleGoogleSignIn,
      handleSignOut, handleUnlockPin, handleLockNow, triggerManualSync, updateSettings,
      savePatient, deletePatient, saveVisit, deleteVisit, saveMedicine, receiveStockOrderAtomic,
      deleteMedicine, saveBill, deleteBill, saveExpensesList, saveRxTemplatesList, saveTokenQueue,
      restoreDeletedRecord, permanentlyDelete, getCacheUsage, deletedPatients, deletedMedicines,
      deletedVisits, deletedBills, generateOrSyncPortal, revokePortal, publishPublicWebsite,
      importBackupJson, importOfflineHandoff, savePinConfig
    ]
  );

  return <ClinicContext.Provider value={value}>{children}</ClinicContext.Provider>;
}
