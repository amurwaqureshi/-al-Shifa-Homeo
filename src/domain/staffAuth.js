/**
 * Pure staff authorization, hashing, and secure token helpers.
 * Deduplicates logic shared between ClinicContext, firebaseCore, and portalService.
 */

const _env = (typeof import.meta !== 'undefined' && import.meta.env) ? import.meta.env : {};
export const MASTER_OWNER_EMAIL_LOWER = String(_env.VITE_MASTER_OWNER_EMAIL || 'owner@example.com').trim().toLowerCase();

/**
 * Builds normalized `authorizedEmails` (string[]) and `staffRoles` (Record<email, role>)
 * from clinic settings and optional owner email.
 */
export function buildStaffAuthMaps(settings = {}, ownerEmail = '') {
  const emailSet = new Set();
  const staffRoles = {};

  const addEntry = (rawEmail, role = 'receptionist') => {
    const email = String(rawEmail || '').trim().toLowerCase();
    if (!email) return;
    emailSet.add(email);
    staffRoles[email] = role;
  };

  // Preserve any existing staffRoles first
  if (settings?.staffRoles && typeof settings.staffRoles === 'object') {
    Object.entries(settings.staffRoles).forEach(([k, v]) => {
      const email = String(k || '').trim().toLowerCase();
      if (email && v) {
        emailSet.add(email);
        staffRoles[email] = v;
      }
    });
  }

  // Apply active staffAccounts (excluding soft-deleted accounts)
  const accounts = Array.isArray(settings?.staffAccounts) ? settings.staffAccounts : [];
  const activeEmails = new Set();
  accounts.forEach(acc => {
    if (!acc || acc._deleted) return;
    const email = String(acc.email || '').trim().toLowerCase();
    if (!email) return;
    activeEmails.add(email);
    addEntry(email, acc.role || 'receptionist');
  });

  // Remove soft-deleted staff accounts ONLY if no active re-invited entry exists for that same email
  accounts.forEach(acc => {
    if (acc && acc._deleted && acc.email) {
      const email = String(acc.email).trim().toLowerCase();
      if (
        !activeEmails.has(email) &&
        email !== MASTER_OWNER_EMAIL_LOWER &&
        email !== String(ownerEmail || '').trim().toLowerCase()
      ) {
        emailSet.delete(email);
        delete staffRoles[email];
      }
    }
  });

  // Always guarantee master owner & active owner email have owner_doctor role
  addEntry(MASTER_OWNER_EMAIL_LOWER, 'owner_doctor');
  if (ownerEmail) {
    addEntry(ownerEmail, 'owner_doctor');
  }

  return {
    authorizedEmails: Array.from(emailSet),
    staffRoles
  };
}

/**
 * SHA-256 hex digest with deterministic djb2 fallback for non-secure (HTTP LAN) contexts.
 */
export async function sha256Hex(input) {
  const str = String(input ?? '');
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
      return Array.from(new Uint8Array(buf))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fall through to deterministic fallback
  }
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) + hash) ^ str.charCodeAt(i);
  }
  return `fb_${(hash >>> 0).toString(16)}`;
}

/**
 * Generates an unguessable URL-safe alphanumeric token.
 */
export function generateSecureToken(length = 20) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  let out = '';
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const bytes = new Uint8Array(length);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < length; i++) {
      out += chars[bytes[i] % chars.length];
    }
    return out;
  }
  for (let i = 0; i < length; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}
