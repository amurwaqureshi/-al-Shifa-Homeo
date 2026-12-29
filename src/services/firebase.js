// ============================================================================
// FIREBASE SERVICES BARREL — 100% BACKWARD-COMPATIBLE PUBLIC API
// Re-exports all symbols from modular core, sync engine, and portal service.
// ============================================================================

export {
  MASTER_OWNER_EMAIL,
  WRITE_TIMEOUT_MS,
  READ_TIMEOUT_MS,
  withTimeout,
  stripUndefined,
  auth,
  googleProvider,
  hashPin,
  updateActiveAuthSessionRole,
  loadActiveAuthSession,
  clearActiveAuthSession,
  loadPinLockState,
  savePinLockState,
  touchPinActivity,
  markPinSessionUnlocked,
  isPinSessionValid,
  clearPinSessionUnlocked,
  ensureRootUserDocument,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  loadUserLocalCache,
  clearUserLocalCache,
  getLocalCacheUsageBytes
} from './firebaseCore.js';

export {
  mergeTokenQueues,
  appendRemedyToSharedCatalog,
  syncDeltaWithFirestore,
  commitAtomicMutations,
  subscribeToClinicPulse
} from './syncEngine.js';

export {
  publishPatientPortalLink,
  revokePatientPortalLink,
  publishClinicLandingPage,
  fetchClinicLandingPage,
  fetchPublicPortalPad,
  normalizePhoneLast10,
  hashPatientPhone,
  publishPatientPortalRecord,
  revokePatientPortalRecord,
  fetchPublicPatientPortal,
  verifyStaffAccess,
  permanentlyDeleteRecord
} from './portalService.js';
