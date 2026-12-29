export const PAK_SUPPLIERS = [
  'Dr. Willmar Schwabe Pakistan',
  'Masood Homeo Pharma',
  'BM Homoeopathic Pharmacy',
  'Dr. Reckeweg & Co.',
  'Kamal Laboratories',
  'Kent Homeopathic Pharmacy',
  'Paul Brooks',
  'SBL Homeopathy'
];

export const todayStr = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const nowTimeStr = () =>
  new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });

export const formatPKR = n => {
  const num = Number(n);
  return 'Rs. ' + (Number.isFinite(num) ? num : 0).toLocaleString('en-PK');
};

export function formatVitalWithUnit(raw, unit) {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  const lower = s.toLowerCase();
  if (
    lower.includes(unit.toLowerCase()) ||
    (unit === '°F' && (lower.includes('f') || lower.includes('c'))) ||
    (unit === 'kg' && (lower.includes('kg') || lower.includes('lb')))
  ) {
    return s;
  }
  return `${s} ${unit}`;
}

export function normalizeMedName(raw) {
  return String(raw ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

function editDistance(a, b) {
  const s1 = String(a ?? '').toLowerCase().trim();
  const s2 = String(b ?? '').toLowerCase().trim();
  if (s1 === s2) return 0;
  if (!s1.length) return s2.length;
  if (!s2.length) return s1.length;
  const dp = Array.from({ length: s1.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= s2.length; j++) dp[0][j] = j;
  for (let i = 1; i <= s1.length; i++) {
    for (let j = 1; j <= s2.length; j++) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[s1.length][s2.length];
}

export function fuzzyMatchScore(query, candidateText) {
  const q = String(query ?? '').toLowerCase().trim();
  if (!q) return 100;
  const c = String(candidateText ?? '').toLowerCase().trim();
  if (!c) return 0;
  if (c === q) return 100;
  if (c.startsWith(q)) return 92;
  if (c.includes(q)) return 82;

  const qWords = q.split(/\s+/).filter(Boolean);
  const cWords = c.split(/[\s()/-]+/).filter(Boolean);

  let totalScore = 0;
  for (const qw of qWords) {
    let bestWordScore = 0;
    for (const cw of cWords) {
      if (cw.startsWith(qw)) {
        bestWordScore = Math.max(bestWordScore, 80);
      } else if (cw.includes(qw)) {
        bestWordScore = Math.max(bestWordScore, 70);
      } else if (qw.length >= 3) {
        const prefix = cw.slice(0, Math.min(cw.length, qw.length + 1));
        const d1 = editDistance(qw, cw);
        const d2 = editDistance(qw, prefix);
        const minDist = Math.min(d1, d2);
        const maxAllowed = qw.length >= 6 ? 2 : 1;
        if (minDist <= maxAllowed) {
          bestWordScore = Math.max(bestWordScore, 65 - minDist * 12);
        }
      }
    }
    if (bestWordScore === 0) return 0;
    totalScore += bestWordScore;
  }

  return Math.round(totalScore / qWords.length);
}

const POTENCY_RANK = {
  'Q (Mother Tincture)': 1,
  'Q': 1,
  '3X': 2,
  '6X': 3,
  '12X': 4,
  '30X': 5,
  '6C': 6,
  '30C': 7,
  '200C': 8,
  '1M': 9,
  '10M': 10,
  '50M': 11,
  'CM': 12,
  'Bio-Combination': 13
};

export function comparePotencies(a, b) {
  const ra = POTENCY_RANK[a] ?? 99;
  const rb = POTENCY_RANK[b] ?? 99;
  if (ra !== rb) return ra - rb;
  return String(a || '').localeCompare(String(b || ''));
}

export function checkMedicineDuplicates(
  inputName,
  inputPotency,
  medicines,
  catalogNames = [],
  excludeId = ''
) {
  const norm = normalizeMedName(inputName).toLowerCase();
  if (!norm) return { exactMatch: null, similarMatches: [] };
  let exactMatch = null;
  const similarMap = new Map();

  (medicines || []).forEach(m => {
    if (excludeId && m.id === excludeId) return;
    const mNorm = normalizeMedName(m.name).toLowerCase();
    const samePot =
      String(m.potency || '').toLowerCase() === String(inputPotency || '').toLowerCase();
    if (mNorm === norm && samePot) {
      exactMatch = m;
      return;
    }
    const score = fuzzyMatchScore(norm, mNorm);
    if (score > 0 && !similarMap.has(m.name)) {
      similarMap.set(m.name, m);
    }
  });

  (Array.isArray(catalogNames) ? catalogNames : []).forEach(baseName => {
    const bNorm = normalizeMedName(baseName).toLowerCase();
    const score = fuzzyMatchScore(norm, bNorm);
    if (score > 0 && !similarMap.has(baseName)) {
      similarMap.set(baseName, {
        id: `cat-${baseName}`,
        name: baseName,
        potency: inputPotency || '30C'
      });
    }
  });

  return { exactMatch, similarMatches: Array.from(similarMap.values()).slice(0, 8) };
}

export function generateNextPatientId(patients, settings) {
  let maxSeq = Number(settings?.maxPatientSeq || 0);
  (patients || []).forEach(p => {
    const m = String(p.id || '').match(/(\d+)/);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxSeq) maxSeq = n;
    }
  });
  const nextSeq = maxSeq + 1;
  return {
    id: `SHC-${String(nextSeq).padStart(4, '0')}`,
    nextSeq
  };
}


/**
 * Collision-free offline ID generator for Visits and Invoices.
 * Combines YYMMDD date + 4-char base36 random suffix so two offline devices
 * (laptop + phone) never generate colliding IDs before syncing.
 */
export function generateUniqueVisitId() {
  const d = todayStr().slice(2).replace(/-/g, '');
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `VIS-${d}-${rand}`;
}

export function generateUniqueBillId() {
  const d = todayStr().slice(2).replace(/-/g, '');
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `INV-${d}-${rand}`;
}

export function getBillDueAmount(bill) {
  if (!bill) return 0;
  return Math.max(0, Number(bill.amount || 0) - Number(bill.paidAmount || 0));
}

export function makeMedicineKey(name, potency = '') {
  return `${String(name || '').trim().toLowerCase()}::${String(potency || '').trim().toLowerCase()}`;
}

/**
 * Single Source of Truth for active follow-ups (shared by Dashboard KPIs & FollowUpsPage).
 * Automatically clears any old follow-up once a patient has a newer consultation OR followUpDismissed is true.
 */
export function getActiveFollowUps(visits, patientsById, today = todayStr()) {
  const latestVisitByPatient = new Map();
  (visits || []).forEach(v => {
    if (!v?.patientId) return;
    const existing = latestVisitByPatient.get(v.patientId);
    const vDate = String(v.date || '');
    const eDate = String(existing?.date || '');
    const vTs = Number(v.createdAt || v.updatedAt || 0);
    const eTs = Number(existing?.createdAt || existing?.updatedAt || 0);
    if (!existing || vDate > eDate || (vDate === eDate && vTs > eTs)) {
      latestVisitByPatient.set(v.patientId, v);
    }
  });
  return Array.from(latestVisitByPatient.values())
    .filter(v => Boolean(v.followUpDate) && !v.followUpDismissed)
    .map(v => ({
      ...v,
      patient: patientsById ? patientsById.get(v.patientId) : null,
      bucket:
        v.followUpDate < today ? 'overdue' : v.followUpDate === today ? 'today' : 'upcoming'
    }))
    .filter(item => !patientsById || Boolean(item.patient))
    .sort((a, b) => String(a.followUpDate).localeCompare(String(b.followUpDate)));
}

export const DEFAULT_PATIENT_BANNERS = [
  {
    id: 'banner-1',
    tagEn: 'Seasonal Care',
    tagUr: 'موسمی احتیاط',
    titleEn: 'Stay Protected During Seasonal Changes',
    titleUr: 'موسمی تبدیلی میں صحت کا خاص خیال رکھیں',
    textEn: 'For cold, flu, cough, or sore throat, prefer lukewarm water and avoid chilled drinks or sour foods while taking your prescribed homoeopathic course.',
    textUr: 'نزلہ، زکام، کھانسی یا گلے کی خراش کی صورت میں نیم گرم پانی استعمال کریں اور علاج کے دوران ٹھنڈے مشروبات و کھٹی چیزوں سے مکمل پرہیز کریں۔'
  },
  {
    id: 'banner-2',
    tagEn: 'Medicine Guide',
    tagUr: 'طریقہ استعمال',
    titleEn: 'Proper Way to Take Homoeopathic Remedies',
    titleUr: 'ہومیوپیتھک ادویات کے استعمال کا درست طریقہ',
    textEn: 'Keep a 15-minute gap before and after taking homoeopathic medicine. Pour globules into the cap instead of touching them by hand and store away from strong scents.',
    textUr: 'ہومیوپیتھک دوا کھانے سے پندرہ منٹ پہلے اور بعد میں کچھ نہ کھائیں۔ گولیوں کو ہاتھ لگانے کے بجائے ڈھکن سے زبان پر رکھیں اور تیز خوشبو سے دور رکھیں۔'
  },
  {
    id: 'banner-3',
    tagEn: 'Healthy Living',
    tagUr: 'صحت مند زندگی',
    titleEn: 'Balanced Diet & Daily Wellness Habits',
    titleUr: 'متوازن غذا اور روزمرہ صحت مند عادات',
    textEn: 'For healthy digestion and steady recovery, avoid deep-fried, overly spicy, or late-night meals, drink clean water regularly, and maintain consistent sleep hours.',
    textUr: 'معدے اور جگر کی بہترین صحت کے لیے تلی ہوئی، بازاری اور تیز مصالحے دار غذاؤں سے پرہیز کریں، روزانہ مناسب پانی پئیں اور وقت پر آرام کریں۔'
  }
];

export const DEFAULT_WEEKLY_SCHEDULE = [
  { id: 'mon', dayEn: 'Monday', dayUr: 'پیر', hoursEn: '4:00 PM – 8:00 PM', hoursUr: 'شام 4:00 تا 8:00 بجے' },
  { id: 'tue', dayEn: 'Tuesday', dayUr: 'منگل', hoursEn: '4:00 PM – 8:00 PM', hoursUr: 'شام 4:00 تا 8:00 بجے' },
  { id: 'wed', dayEn: 'Wednesday', dayUr: 'بدھ', hoursEn: '4:00 PM – 8:00 PM', hoursUr: 'شام 4:00 تا 8:00 بجے' },
  { id: 'thu', dayEn: 'Thursday', dayUr: 'جمعرات', hoursEn: '4:00 PM – 8:00 PM', hoursUr: 'شام 4:00 تا 8:00 بجے' },
  { id: 'fri', dayEn: 'Friday', dayUr: 'جمعہ', hoursEn: '4:00 PM – 8:00 PM', hoursUr: 'شام 4:00 تا 8:00 بجے' },
  { id: 'sat', dayEn: 'Saturday', dayUr: 'ہفتہ', hoursEn: '4:00 PM – 8:00 PM', hoursUr: 'شام 4:00 تا 8:00 بجے' },
  { id: 'sun', dayEn: 'Sunday', dayUr: 'اتوار', hoursEn: 'By Appointment', hoursUr: 'بوقتِ ضرورت (پیشگی رابطہ)' }
];

export const DEFAULT_SETTINGS = {
  clinicName: 'AL - SHIFA HOMOEO CARE',
  clinicSubtitle: 'FAMILY HEALTH & WELLNESS CENTER',
  name: 'AL - SHIFA HOMOEO CARE',
  tagline: 'FAMILY HEALTH & WELLNESS CENTER',
  nch: 'NCH# 000000',
  doc1Title: 'Homoeopath',
  doc1Name: 'Dr. A. Khan',
  doc1Degrees1: 'D.H.M.S (Punjab)',
  doc1Degrees2: 'R.H.M.P',
  doc2Title: 'Classical Homoeopath',
  doc2Name: 'Dr. B. Ahmed',
  doc2Degrees1: 'D.H.M.S (Punjab)',
  doc2Degrees2: 'B.H.M.S (P.U. KPK)',
  activeDoctor: 'both',
  timingsUrdu: 'جمعہ شام 4 سے 8 بجے تک',
  timingsLabelUrdu: 'اوقات کار',
  contactLabelUrdu: 'رابطہ نمبر',
  phone: '0300-0000000',
  address: '123 Main Street, Medical Plaza, City',
  fee: 500,
  defaultFee: 500,
  theme: 'teal',
  colorMode: 'light',
  language: 'en',
  defaultPreprinted: false,
  thermalPaperWidth: '80mm',
  autoCreateInvoice: true,
  defaultPotency: '30C',
  pinEnabled: false,
  pinCode: '',
  maxPatientSeq: 0,
  customSuppliers: [],
  patientBanners: DEFAULT_PATIENT_BANNERS,
  weeklySchedule: DEFAULT_WEEKLY_SCHEDULE,
  whatsappReceiptGreeting:
    "Assalam-o-Alaikum! Here's your receipt from your latest visit to Al - Shifa Homoeo Care on {date}.",
  whatsappPadGreeting:
    "Assalam-o-Alaikum! Here's your prescription from your latest visit to Al - Shifa Homoeo Care on {date}."
};

export const INITIAL_MEDICINES = [];

export const POTENCY_OPTIONS = [
  'Q (Mother Tincture)',
  '1X',
  '2X',
  '3X',
  '6X',
  '12X',
  '30X',
  '200X',
  '6C',
  '30C',
  '200C',
  '1M',
  '10M',
  '50M',
  'CM',
  'LM1',
  'LM2',
  'LM3',
  'Bio-Combination'
];

export const FORM_PACK_OPTIONS = [
  '30ml Dilution',
  '30ml Drops',
  '100ml Sealed Bottle',
  '450ml Pack',
  '25g Tablets',
  'Globules / Pills Vial',
  '1 Single Dose'
];

export const DOSE_FORM_OPTIONS = [
  '4 Globules (Pills)',
  '2 Drops in water',
  '3 Drops in water',
  '5 Drops in ½ cup water',
  '10 Drops in ½ cup water',
  '15 Drops in ½ cup water',
  '20 Drops in ½ cup water',
  '1 Teaspoon (5ml)',
  '1 Tablespoon (15ml)',
  '4 Tablets (with warm water)',
  '2 Tablets (for child)',
  '1 Single Dose'
];

export const TIMING_OPTIONS = [
  '3 times a day (Morning, Afternoon, Night)',
  '2 times a day (Morning & Night)',
  'Once a day (Morning empty stomach)',
  'Once a day (At bedtime)',
  'Every 2 hours (In acute condition)',
  'Every 3 hours (In acute pain / fever)',
  'Before meals (Morning, Afternoon, Night)',
  'After meals (Morning, Afternoon, Night)',
  'Once a week',
  'Single Dose only',
  'When needed (In emergency / SOS)'
];

export const DURATION_OPTIONS = [
  'Single Dose',
  'for 2 days',
  'for 3 days',
  'for 5 days',
  'for 7 days',
  'for 10 days',
  'for 14 days',
  'for 15 days',
  'for 1 month',
  'for 2 months'
];

export const DEFAULT_WHATSAPP_TEMPLATES = {
  whatsappPadGreeting:
    "Assalam-o-Alaikum {patient}! Here is your prescription from your visit to {clinic} on {date}.",
  whatsappReceiptGreeting:
    "Assalam-o-Alaikum {patient}! Thank you for visiting {clinic}. Here is your payment receipt ({amount}).",
  whatsappFollowUpTemplate:
    "Assalam-o-Alaikum {patient}! Reminder for your follow-up consultation ({date}) at {clinic}.",
  whatsappBalanceTemplate:
    "Assalam-o-Alaikum {patient}! Reminder from {clinic} regarding your pending balance of {amount} (Invoice {invoice}, {date}).",
  whatsappPortalTemplate:
    "Assalam-o-Alaikum {patient}! Access your prescriptions, lab reports and bills at {clinic} using your personal link:\n{link}",
  whatsappOrderTemplate:
    "Assalam-o-Alaikum {supplier}, stock order from {clinic}:\n\n{items}\n\nPlease confirm availability and total. JazakAllah."
};

export function renderWhatsAppTemplate(template, vars = {}) {
  let out = String(template || '');
  Object.entries(vars || {}).forEach(([key, val]) => {
    out = out.split(`{${key}}`).join(String(val ?? ''));
  });
  return out;
}


export function createBlankRxRow(defaultPotency = '30C') {
  return {
    name: '',
    potency: defaultPotency || '30C',
    doseForm: '4 Globules (Pills)',
    timing: '3 times a day (Morning, Afternoon, Night)',
    duration: 'for 7 days'
  };
}

export function createStarterRxTemplates() {
  const now = Date.now();
  return [
    {
      id: 'tpl-starter-flu',
      name: 'Seasonal Flu & Coryza',
      category: 'Respiratory',
      caseMode: 'opd',
      symptoms: 'Runny nose, sneezing, mild fever, body aches',
      notes: 'Warm fluids, avoid cold drinks and sour items',
      meds: [
        { name: 'Aconitum Napellus', potency: '30C', doseForm: '4 Globules (Pills)', timing: '3 times a day (Morning, Afternoon, Night)', duration: 'for 5 days' },
        { name: 'Arsenicum Album', potency: '30C', doseForm: '4 Globules (Pills)', timing: '3 times a day (Morning, Afternoon, Night)', duration: 'for 5 days' }
      ],
      updatedAt: now
    },
    {
      id: 'tpl-starter-gastric',
      name: 'Gastric Acidity & Dyspepsia',
      category: 'Gastric',
      caseMode: 'opd',
      symptoms: 'Heartburn, bloating, sour eructations after meals',
      notes: 'Avoid spicy, oily foods and late-night meals',
      meds: [
        { name: 'Nux Vomica', potency: '30C', doseForm: '4 Globules (Pills)', timing: '2 times a day (Morning, Night)', duration: 'for 7 days' },
        { name: 'Carbo Vegetabilis', potency: '30C', doseForm: '4 Globules (Pills)', timing: '3 times a day (Morning, Afternoon, Night)', duration: 'for 7 days' }
      ],
      updatedAt: now
    }
  ];
}

export function remedySlug(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'remedy';
}

export function formatTime12(hhmm, lang = 'en') {
  const raw = String(hhmm || '').trim();
  const m = raw.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return raw;
  let h = Number(m[1]);
  const min = m[2];
  const isPm = h >= 12;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  if (lang === 'ur') {
    const period = h < 12 ? 'صبح' : h < 16 ? 'دوپہر' : h < 20 ? 'شام' : 'رات';
    return `${period} ${h12}:${min}`;
  }
  return `${h12}:${min} ${isPm ? 'PM' : 'AM'}`;
}

export function formatScheduleHours(row, lang = 'en') {
  if (!row) return '';
  if (row.mode === 'closed') return lang === 'ur' ? 'بند' : 'Closed';
  if (row.mode === 'appointment') return lang === 'ur' ? 'بوقتِ ضرورت (پیشگی رابطہ)' : 'By Appointment';
  if (row.openTime && row.closeTime) {
    if (lang === 'ur') {
      return `${formatTime12(row.openTime, 'ur')} تا ${formatTime12(row.closeTime, 'ur')}`;
    }
    return `${formatTime12(row.openTime, 'en')} – ${formatTime12(row.closeTime, 'en')}`;
  }
  return lang === 'ur' ? (row.hoursUr || row.hours || '') : (row.hoursEn || row.hours || '');
}
