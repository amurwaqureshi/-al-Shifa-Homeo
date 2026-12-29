/**
 * Pure domain calculations for Billing, Pharmacy Stock, and Clinical Vitals (BMI).
 */

/**
 * Parses a non-negative finite number, preserving explicit 0 (unlike `Number(v || fallback)`).
 */
export function parseNonNegativeNumber(value, fallback = 0) {
  if (value === '' || value === null || value === undefined) return fallback;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return n;
}

/**
 * Clamps a discount percentage strictly to an integer in [0, 100] and computes
 * grossFee, discountAmount, and netFee (100% backward-compatible with legacy records).
 */
export function parseDiscountPercent(raw) {
  if (raw === '' || raw === null || raw === undefined) return 0;
  const n = Math.trunc(Number(raw));
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(100, n);
}

export function computeDiscountedFee(rawGrossFee, rawDiscountPercent = 0) {
  const grossFee = parseNonNegativeNumber(rawGrossFee, 0);
  const discountPercent = parseDiscountPercent(rawDiscountPercent);
  const discountAmount = Math.round((grossFee * discountPercent) / 100);
  const netFee = Math.max(0, grossFee - discountAmount);
  return { grossFee, discountPercent, discountAmount, netFee };
}

/**
 * Reconciles invoice amount, paidAmount, and status consistently:
 * - Clamps negative numbers to 0
 * - Caps paidAmount at amount
 * - Preserves explicit 0 (or empty string '') as 0 unpaid instead of silently marking paid
 * - Reconciles status ('paid' | 'partial' | 'unpaid') with actual numbers
 */
export function reconcileBillAmounts(rawAmount, rawPaidAmount, requestedStatus = null) {
  const amount = parseNonNegativeNumber(rawAmount, 0);

  let paidAmount;
  if (requestedStatus === 'paid') {
    paidAmount = amount;
  } else if (requestedStatus === 'unpaid') {
    paidAmount = 0;
  } else {
    paidAmount = Math.min(amount, parseNonNegativeNumber(rawPaidAmount, 0));
  }

  let status;
  if (amount === 0) {
    status = 'paid';
    paidAmount = 0;
  } else if (paidAmount >= amount) {
    status = 'paid';
    paidAmount = amount;
  } else if (paidAmount > 0) {
    status = 'partial';
  } else {
    status = 'unpaid';
  }

  return { amount, paidAmount, dueAmount: Math.max(0, amount - paidAmount), status };
}

/**
 * Computes consistent stock status for a grouped remedy across both filter tabs and UI badges.
 * - 'out_of_stock': totalQty <= 0 (all variants empty)
 * - 'low_stock': totalQty > 0 AND at least one variant is at or below its reorderLevel (or empty)
 * - 'in_stock': totalQty > 0 AND all variants are above reorderLevel
 */
export function computeRemedyStockStatus(variants = []) {
  let totalQty = 0;
  let hasEmptyVariant = false;
  let hasLowVariant = false;

  for (const v of variants) {
    const qty = parseNonNegativeNumber(v?.qty, 0);
    const reorder = parseNonNegativeNumber(v?.reorderLevel, 5);
    totalQty += qty;
    if (qty <= 0) hasEmptyVariant = true;
    if (qty <= reorder) hasLowVariant = true;
  }

  const isOutOfStock = totalQty <= 0;
  const isLowStock = !isOutOfStock && (hasLowVariant || hasEmptyVariant);
  const status = isOutOfStock ? 'out_of_stock' : isLowStock ? 'low_stock' : 'in_stock';

  return { totalQty, isOutOfStock, isLowStock, hasEmptyVariant, status };
}

/**
 * Extracts the first valid decimal number from a vitals string (e.g. "70 kg / 154 lbs" => 70).
 */
export function parseFirstNumeric(raw) {
  const match = String(raw || '').match(/\d+(?:\.\d+)?/);
  if (!match) return null;
  const n = Number(match[0]);
  return Number.isFinite(n) ? n : null;
}

/**
 * Computes BMI from the latest recorded weight and height across patient visits
 * (falling back to earlier visits if height was recorded previously).
 */
export function computeLatestBmi(sortedVisits = []) {
  let weightKg = null;
  let heightCm = null;

  for (const v of sortedVisits) {
    if (weightKg === null && v?.vitals?.weight) {
      weightKg = parseFirstNumeric(v.vitals.weight);
    }
    if (heightCm === null && v?.vitals?.heightCm) {
      heightCm = parseFirstNumeric(v.vitals.heightCm);
    }
    if (weightKg !== null && heightCm !== null) break;
  }

  if (!weightKg || !heightCm || heightCm < 30 || heightCm > 260 || weightKg <= 0 || weightKg > 400) {
    return null;
  }
  const meters = heightCm / 100;
  return Number((weightKg / (meters * meters)).toFixed(1));
}
