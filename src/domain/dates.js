/**
 * Local-timezone date helpers (avoids UTC off-by-one bugs between 00:00 and 05:00 PKT).
 */

export function localDateStr(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addLocalDays(days, baseDate = new Date()) {
  const d = baseDate instanceof Date ? new Date(baseDate.getTime()) : new Date(baseDate);
  d.setDate(d.getDate() + Number(days || 0));
  return localDateStr(d);
}

/**
 * Sorts visits newest-first by visit `date` (YYYY-MM-DD), breaking ties by `createdAt`.
 */
export function sortVisitsDesc(visits = []) {
  return [...visits].sort((a, b) => {
    const dateCmp = String(b?.date || '').localeCompare(String(a?.date || ''));
    if (dateCmp !== 0) return dateCmp;
    return Number(b?.createdAt || 0) - Number(a?.createdAt || 0);
  });
}

/**
 * Sorts bills newest-first by `date` (YYYY-MM-DD), breaking ties by `createdAt` or `updatedAt`.
 */
export function sortBillsDesc(bills = []) {
  return [...bills].sort((a, b) => {
    const dateCmp = String(b?.date || '').localeCompare(String(a?.date || ''));
    if (dateCmp !== 0) return dateCmp;
    const bTs = Number(b?.createdAt || b?.updatedAt || 0);
    const aTs = Number(a?.createdAt || a?.updatedAt || 0);
    return bTs - aTs;
  });
}
