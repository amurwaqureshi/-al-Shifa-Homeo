import test from 'node:test';
import assert from 'node:assert/strict';
import {
  localDateStr,
  addLocalDays,
  sortVisitsDesc,
  sortBillsDesc,
  formatRxLine,
  normalizePhoneDigits,
  normalizePkWhatsAppPhone,
  escapeHtml,
  sanitizeCsvCell,
  extractPortalToken,
  buildStaffAuthMaps,
  parseNonNegativeNumber,
  parseDiscountPercent,
  computeDiscountedFee,
  reconcileBillAmounts,
  computeRemedyStockStatus,
  computeLatestBmi
} from '../src/domain/index.js';
import { generateQrSvgData } from '../src/services/qrcode.js';
import { parseRoute } from '../src/services/router.js';
import { formatPKR } from '../src/services/seed.js';

test('localDateStr & addLocalDays avoid UTC off-by-one bug', () => {
  const localMidnight = new Date(2026, 11, 3, 0, 30, 0); // 00:30 local time
  assert.equal(localDateStr(localMidnight), '2026-12-03');
  assert.equal(addLocalDays(7, localMidnight), '2026-12-10');
  assert.equal(addLocalDays(30, localMidnight), '2027-01-02');
});

test('sortVisitsDesc & sortBillsDesc sort by date then timestamp', () => {
  const visits = [
    { id: 'v1', date: '2026-12-01', createdAt: 300 },
    { id: 'v2', date: '2026-12-03', createdAt: 100 },
    { id: 'v3', date: '2026-12-03', createdAt: 200 }
  ];
  assert.deepEqual(
    sortVisitsDesc(visits).map(v => v.id),
    ['v3', 'v2', 'v1']
  );

  const bills = [
    { id: 'b1', date: '2026-12-03', createdAt: 100 },
    { id: 'b2', date: '2026-12-03', updatedAt: 500 }
  ];
  assert.deepEqual(
    sortBillsDesc(bills).map(b => b.id),
    ['b2', 'b1']
  );
});

test('formatRxLine produces clean strings with zero dangling punctuation', () => {
  assert.equal(
    formatRxLine({ remedy: 'Arnica', potency: '30C', doseForm: '5 drops', timing: 'TDS', duration: '7 days' }),
    'Arnica 30C — 5 drops, TDS (7 days)'
  );
  assert.equal(formatRxLine({ remedy: 'Arnica', potency: '30C' }), 'Arnica 30C');
  assert.equal(formatRxLine({ remedy: 'Arnica', potency: '30C', timing: 'TDS' }), 'Arnica 30C — TDS');
  assert.equal(formatRxLine({ remedy: 'Arnica', duration: '5d' }), 'Arnica (5d)');
});

test('phone normalization, CSV sanitization, HTML escaping & portal token extraction', () => {
  assert.equal(normalizePhoneDigits('0300-123 4567'), '03001234567');
  assert.equal(normalizePkWhatsAppPhone('0300-0000000'), '923000000000');
  assert.equal(normalizePkWhatsAppPhone(''), '');
  assert.equal(escapeHtml('<script>"x"</script>'), '&lt;script&gt;&quot;x&quot;&lt;/script&gt;');
  assert.equal(sanitizeCsvCell('=SUM(A1:A5)'), '"\'=SUM(A1:A5)"');
  assert.equal(extractPortalToken('https://alshifa.web.app/#/p/abc123XYZ/'), 'abc123XYZ');
  assert.equal(extractPortalToken('abc123XYZ'), 'abc123XYZ');
});

test('buildStaffAuthMaps strips soft-deleted staff and keeps master owner', () => {
  const res = buildStaffAuthMaps(
    {
      staffAccounts: [
        { email: 'doc@clinic.pk', role: 'doctor' },
        { email: 'old@clinic.pk', role: 'receptionist', _deleted: true }
      ]
    },
    'owner@clinic.pk'
  );
  assert.equal(res.staffRoles['doc@clinic.pk'], 'doctor');
  assert.equal(res.staffRoles['old@clinic.pk'], undefined);
  assert.equal(res.staffRoles['owner@clinic.pk'], 'owner_doctor');
  assert.equal(res.staffRoles['owner@example.com'], 'owner_doctor');
  assert.ok(!res.authorizedEmails.includes('old@clinic.pk'));
});

test('parseNonNegativeNumber preserves explicit 0 and clamps invalid/negative', () => {
  assert.equal(parseNonNegativeNumber(0, 5), 0);
  assert.equal(parseNonNegativeNumber('0', 500), 0);
  assert.equal(parseNonNegativeNumber('', 5), 5);
  assert.equal(parseNonNegativeNumber(-10, 0), 0);
});

test('reconcileBillAmounts handles unpaid, partial, overpayment & empty paidAmount', () => {
  assert.deepEqual(reconcileBillAmounts(500, ''), { amount: 500, paidAmount: 0, dueAmount: 500, status: 'unpaid' });
  assert.deepEqual(reconcileBillAmounts(500, 200), { amount: 500, paidAmount: 200, dueAmount: 300, status: 'partial' });
  assert.deepEqual(reconcileBillAmounts(500, 900), { amount: 500, paidAmount: 500, dueAmount: 0, status: 'paid' });
  assert.deepEqual(reconcileBillAmounts(-50, -10), { amount: 0, paidAmount: 0, dueAmount: 0, status: 'paid' });
});

test('computeRemedyStockStatus is consistent across mixed variants', () => {
  assert.equal(computeRemedyStockStatus([{ qty: 0, reorderLevel: 5 }]).status, 'out_of_stock');
  assert.equal(
    computeRemedyStockStatus([
      { qty: 10, reorderLevel: 5 },
      { qty: 0, reorderLevel: 5 }
    ]).status,
    'low_stock'
  );
  assert.equal(
    computeRemedyStockStatus([
      { qty: 10, reorderLevel: 5 },
      { qty: 8, reorderLevel: 5 }
    ]).status,
    'in_stock'
  );
});

test('computeLatestBmi falls back to earlier visit height & parses messy strings', () => {
  const bmi = computeLatestBmi([
    { vitals: { weight: '70 kg / 154 lbs' } },
    { vitals: { heightCm: '175 cm' } }
  ]);
  assert.equal(bmi, 22.9);
});

test('QR generator supports Version 6 multi-block payloads (120+ bytes)', () => {
  const longPayload = 'SHC1|SHC-0123|Sample Patient Full Name Clinic Record|03000000000|34|Male|12|120/80|72|98.6|110|tok_987654321098';
  assert.ok(longPayload.length > 106 && longPayload.length <= 134);
  const qr = generateQrSvgData(longPayload);
  assert.ok(qr, 'QR V6 should generate successfully');
  assert.equal(qr.viewSize, 45);
  assert.ok(qr.pathD.length > 100);
});

test('re-adding a previously soft-deleted staff member preserves access in buildStaffAuthMaps', () => {
  const res = buildStaffAuthMaps(
    {
      staffAccounts: [
        { email: 'reinvited@clinic.pk', role: 'receptionist', _deleted: true },
        { email: 'reinvited@clinic.pk', role: 'doctor', _deleted: false }
      ]
    },
    'owner@clinic.pk'
  );
  assert.equal(res.staffRoles['reinvited@clinic.pk'], 'doctor');
  assert.ok(res.authorizedEmails.includes('reinvited@clinic.pk'));
});

test('parseRoute handles malformed percent-encoding without throwing URIError', () => {
  assert.equal(parseRoute('/patients/%ZZ').name, 'patient_profile');
  assert.equal(parseRoute('/patients/%ZZ').params.id, '%ZZ');
  assert.equal(parseRoute('/p/%E0%A4%A').name, 'patient_portal');
});

test('sanitizeCsvCell blocks leading-whitespace formula injection & formatPKR never returns NaN', () => {
  assert.equal(sanitizeCsvCell(' =CMD|calc'), '"\' =CMD|calc"');
  assert.equal(sanitizeCsvCell('\n+123'), '"\'\n+123"');
  assert.equal(formatPKR(NaN), 'Rs. 0');
  assert.equal(formatPKR('500 PKR'), 'Rs. 0');
  assert.equal(formatPKR(1500), 'Rs. 1,500');
});

test('parseDiscountPercent & computeDiscountedFee clamp strictly to integer 0..100', () => {
  assert.equal(parseDiscountPercent(''), 0);
  assert.equal(parseDiscountPercent(-15), 0);
  assert.equal(parseDiscountPercent(150), 100);
  assert.equal(parseDiscountPercent(12.9), 12);

  assert.deepEqual(computeDiscountedFee(1000, 0), {
    grossFee: 1000,
    discountPercent: 0,
    discountAmount: 0,
    netFee: 1000
  });
  assert.deepEqual(computeDiscountedFee(1000, 25), {
    grossFee: 1000,
    discountPercent: 25,
    discountAmount: 250,
    netFee: 750
  });
  assert.deepEqual(computeDiscountedFee(500, 100), {
    grossFee: 500,
    discountPercent: 100,
    discountAmount: 500,
    netFee: 0
  });
  assert.deepEqual(computeDiscountedFee(500, 140), {
    grossFee: 500,
    discountPercent: 100,
    discountAmount: 500,
    netFee: 0
  });
});
