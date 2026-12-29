/**
 * Pure formatting, sanitization, and WhatsApp helper functions.
 * Single source of truth across Clinical, Patients, Queue, Pharmacy, Finance, and Public modules.
 */

export const DEFAULT_CLINIC_NAME = 'Al - Shifa Homoeo Care';
export const DEFAULT_DOCTOR_NAME = 'Dr. A. Khan';

/**
 * Formats a single homeopathic prescription item cleanly without dangling punctuation.
 * Examples:
 *  - { remedy: 'Arnica', potency: '30C', doseForm: '5 drops', timing: 'TDS', duration: '7 days' }
 *    => "Arnica 30C — 5 drops, TDS (7 days)"
 *  - { remedy: 'Arnica', potency: '30C' }
 *    => "Arnica 30C"
 */
export function formatRxLine(item, { includeDuration = true } = {}) {
  if (!item) return '';
  const head = [item.remedy, item.potency].map(s => String(s || '').trim()).filter(Boolean).join(' ');
  const dosageParts = [item.doseForm, item.timing].map(s => String(s || '').trim()).filter(Boolean);
  const dosage = dosageParts.join(', ');
  const duration = includeDuration ? String(item.duration || '').trim() : '';

  let line = head;
  if (dosage) line += (line ? ' — ' : '') + dosage;
  if (duration) line += (line ? ' ' : '') + `(${duration})`;
  return line;
}

/**
 * Strips all non-digits for forgiving phone search matching (e.g. 0300-1234567 === 03001234567).
 */
export function normalizePhoneDigits(value) {
  return String(value || '').replace(/\D/g, '');
}

/**
 * Normalizes a Pakistani mobile/landline number for wa.me links.
 * Returns '' if no usable digits exist.
 */
export function normalizePkWhatsAppPhone(phone) {
  const digits = normalizePhoneDigits(phone);
  if (!digits) return '';
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.startsWith('0')) return `92${digits.slice(1)}`;
  if (digits.startsWith('92')) return digits;
  return digits;
}

/**
 * Escapes HTML special characters to prevent injection in print windows or templates.
 */
export function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Sanitizes a CSV cell against Excel formula injection (=, +, -, @, tab, CR) and quotes safely.
 */
export function sanitizeCsvCell(val) {
  let s = String(val ?? '');
  if (/^\s*[=+\-@]|^[\t\r\n]/.test(s)) {
    s = `'${s}`;
  }
  return `"${s.replace(/"/g, '""')}"`;
}

/**
 * Builds a clean filename for exported prescriptions/receipts.
 */
export function buildExportFilename(prefix, patientName, dateStr) {
  const slug = String(patientName || 'Patient')
    .trim()
    .replace(/[^a-zA-Z0-9\u0600-\u06FF]+/g, '_')
    .replace(/^_|_$/g, '') || 'Patient';
  return `${prefix}_${slug}_${dateStr || ''}`.replace(/_$/, '');
}

/**
 * Extracts a clean portal token from either a raw token or a pasted full URL (handles trailing slashes).
 */
export function extractPortalToken(rawInput) {
  const cleaned = String(rawInput || '').trim().replace(/\/+$/, '');
  if (!cleaned) return '';
  const parts = cleaned.split('/').filter(Boolean);
  return parts[parts.length - 1] || '';
}
