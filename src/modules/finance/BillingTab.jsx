import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Receipt,
  CheckCircle2,
  Pencil,
  Trash2,
  FileText,
  Search,
  MessageCircle,
  SlidersHorizontal
} from 'lucide-react';
import { useClinic } from '../../context/ClinicContext.jsx';
import {
  formatPKR,
  DEFAULT_WHATSAPP_TEMPLATES,
  renderWhatsAppTemplate
} from '../../services/seed.js';
import {
  localDateStr,
  sortBillsDesc,
  normalizePkWhatsAppPhone,
  parseNonNegativeNumber,
  computeDiscountedFee,
  reconcileBillAmounts
} from '../../domain/index.js';
import {
  Button,
  Badge,
  ActionMenu,
  FullScreenForm,
  ConfirmDialog,
  Field,
  SearchSelect,
  EmptyState,
  FilterChip,
  inputClass
} from '../../design-system/primitives.jsx';

const PAYMENT_METHODS = ['cash', 'jazzcash', 'easypaisa', 'bank'];

export function InvoiceModal({ open, onClose, editingBill }) {
  const { patients, patientsById, settings, authRole, saveBill, showToast, t } = useClinic();
  const isReceptionist = authRole === 'receptionist';
  const [billForm, setBillForm] = useState({
    patientId: '',
    amount: 500,
    discountPercent: 0,
    paidAmount: 500,
    status: 'paid',
    paymentMethod: 'cash',
    doctorName: '',
    notes: '',
    date: localDateStr()
  });
  const [patientError, setPatientError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const initialSnapshotRef = useRef('');

  const doctorOptions = useMemo(() => {
    const list = [settings?.doc1Name, settings?.doc2Name, editingBill?.doctorName]
      .map(d => String(d || '').trim())
      .filter(Boolean);
    return Array.from(new Set(list));
  }, [settings?.doc1Name, settings?.doc2Name, editingBill?.doctorName]);

  useEffect(() => {
    if (!open) return;
    setPatientError('');
    const defaultFee = parseNonNegativeNumber(settings?.defaultFee, 500);
    const nextForm = editingBill
      ? {
          patientId: editingBill.patientId || '',
          amount:
            editingBill.grossAmount !== undefined ? editingBill.grossAmount : editingBill.amount ?? 0,
          discountPercent: editingBill.discountPercent ?? 0,
          paidAmount: editingBill.paidAmount ?? 0,
          status: editingBill.status || 'paid',
          paymentMethod: editingBill.paymentMethod || 'cash',
          doctorName: editingBill.doctorName || settings?.doc1Name || '',
          notes: editingBill.notes || '',
          date: editingBill.date || localDateStr()
        }
      : {
          patientId: '',
          amount: defaultFee,
          discountPercent: 0,
          paidAmount: defaultFee,
          status: 'paid',
          paymentMethod: 'cash',
          doctorName: settings?.doc1Name || '',
          notes: '',
          date: localDateStr()
        };
    initialSnapshotRef.current = JSON.stringify(nextForm);
    setBillForm(nextForm);
  }, [open, editingBill, settings?.defaultFee, settings?.doc1Name]);

  const isDirty = open && JSON.stringify(billForm) !== initialSnapshotRef.current;

  const patientOptions = useMemo(
    () => patients.map(p => ({ value: p.id, label: p.name, sublabel: p.id })),
    [patients]
  );

  const selectedPatient = billForm.patientId ? patientsById.get(billForm.patientId) : null;
  const effectiveDiscountPercent = isReceptionist
    ? editingBill?.discountPercent ?? 0
    : billForm.discountPercent;
  const pricing = computeDiscountedFee(billForm.amount, effectiveDiscountPercent);
  const liveReconciled = reconcileBillAmounts(
    pricing.netFee,
    billForm.paidAmount,
    billForm.status === 'paid' || billForm.status === 'unpaid' ? billForm.status : null
  );

  const handleSaveBill = async e => {
    e.preventDefault();
    if (isSaving) return;
    if (!billForm.patientId) {
      setPatientError(t('selectPatient'));
      return;
    }
    setPatientError('');
    setIsSaving(true);
    try {
      const p = patientsById.get(billForm.patientId);
      const disc = computeDiscountedFee(billForm.amount, effectiveDiscountPercent);
      const reconciled = reconcileBillAmounts(
        disc.netFee,
        billForm.paidAmount,
        billForm.status === 'paid' || billForm.status === 'unpaid' ? billForm.status : null
      );
      await saveBill({
        ...(editingBill || {}),
        patientId: billForm.patientId,
        patientName: p?.name || editingBill?.patientName || '',
        date: billForm.date || localDateStr(),
        paymentMethod: billForm.paymentMethod || 'cash',
        doctorName: (billForm.doctorName || '').trim(),
        notes: (billForm.notes || '').trim(),
        grossAmount: disc.grossFee,
        discountPercent: disc.discountPercent,
        discountAmount: disc.discountAmount,
        amount: reconciled.amount,
        paidAmount: reconciled.paidAmount,
        status: reconciled.status
      });
      onClose();
      showToast(t('save'));
    } catch {
      showToast(t('actionFailed'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <FullScreenForm
      open={open}
      onClose={onClose}
      title={editingBill ? t('editInvoice') : t('createInvoice')}
      isDirty={isDirty}
      footer={({ requestClose }) => (
        <>
          <Button variant="secondary" onClick={requestClose} disabled={isSaving}>
            {t('cancel')}
          </Button>
          <Button type="submit" form="invoice-form" loading={isSaving}>
            {isSaving ? t('saving') : t('save')}
          </Button>
        </>
      )}
    >
      <form id="invoice-form" onSubmit={handleSaveBill} className="space-y-4">
        <Field label={t('selectPatient')} error={patientError}>
          <SearchSelect
            value={selectedPatient?.name || (billForm.patientId ? editingBill?.patientName || '' : '')}
            onChange={(val, opt) => {
              if (opt?.value) {
                setBillForm(f => ({ ...f, patientId: opt.value }));
                setPatientError('');
              } else if (opt === null || !val) {
                setBillForm(f => ({ ...f, patientId: '' }));
              }
            }}
            options={patientOptions}
            allowCustom={false}
          />
        </Field>
        <div className="grid grid-cols-2 items-end gap-3">
          <Field label={t('date')}>
            <input
              type="date"
              dir="ltr"
              value={billForm.date}
              onChange={e => setBillForm(f => ({ ...f, date: e.target.value }))}
              className={inputClass}
            />
          </Field>
          <Field label={t('status')}>
            <select
              value={billForm.status}
              onChange={e => {
                const nextStatus = e.target.value;
                setBillForm(f => {
                  const nextNet = computeDiscountedFee(f.amount, f.discountPercent).netFee;
                  let nextPaid = f.paidAmount;
                  if (nextStatus === 'paid') nextPaid = nextNet;
                  else if (nextStatus === 'unpaid') nextPaid = 0;
                  else if (nextStatus === 'partial' && (Number(f.paidAmount) >= nextNet || Number(f.paidAmount) <= 0)) {
                    nextPaid = Math.round(nextNet / 2);
                  }
                  return { ...f, status: nextStatus, paidAmount: nextPaid };
                });
              }}
              className={inputClass}
            >
              <option value="paid">{t('paid')}</option>
              <option value="unpaid">{t('unpaid')}</option>
              <option value="partial">{t('partial')}</option>
            </select>
          </Field>
        </div>
        <div
          className={`grid ${
            !isReceptionist && billForm.status === 'partial'
              ? 'grid-cols-3'
              : !isReceptionist || billForm.status === 'partial'
              ? 'grid-cols-2'
              : 'grid-cols-1'
          } items-end gap-2`}
        >
          <Field label={t('amount')}>
            <input
              type="number"
              inputMode="decimal"
              enterKeyHint="next"
              min="0"
              step="any"
              required
              value={billForm.amount}
              onFocus={e => e.target.select()}
              onChange={e => setBillForm(f => ({ ...f, amount: e.target.value }))}
              className={inputClass}
            />
          </Field>
          {!isReceptionist && (
            <Field label={t('discountPercent')}>
              <input
                type="number"
                inputMode="numeric"
                enterKeyHint="next"
                min="0"
                max="100"
                step="1"
                dir="ltr"
                value={billForm.discountPercent}
                onFocus={e => e.target.select()}
                onChange={e => {
                  const raw = e.target.value;
                  if (raw === '') {
                    setBillForm(f => ({ ...f, discountPercent: '' }));
                    return;
                  }
                  const clamped = Math.min(100, Math.max(0, Math.trunc(Number(raw) || 0)));
                  setBillForm(f => ({ ...f, discountPercent: clamped }));
                }}
                className={inputClass}
              />
            </Field>
          )}
          {billForm.status === 'partial' && (
            <Field label={t('paidAmount')}>
              <input
                type="number"
                inputMode="decimal"
                enterKeyHint="next"
                min="0"
                max={pricing.netFee}
                step="any"
                value={billForm.paidAmount}
                onFocus={e => e.target.select()}
                onChange={e => setBillForm(f => ({ ...f, paidAmount: e.target.value }))}
                className={inputClass}
              />
            </Field>
          )}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {pricing.discountPercent > 0 && (
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                {t('discountAmount')} ({pricing.discountPercent}%): -{formatPKR(pricing.discountAmount)}
              </span>
            )}
            <span className="text-slate-800 dark:text-slate-100">
              {t('netPayable')}: <strong className="brand-text">{formatPKR(pricing.netFee)}</strong>
            </span>
            {liveReconciled.dueAmount > 0 && (
              <span className="text-red-600 dark:text-red-400 font-bold">
                {t('balanceDue')}: {formatPKR(liveReconciled.dueAmount)}
              </span>
            )}
          </div>
          {pricing.discountPercent === 100 && <Badge tone="brand">{t('freeVisit')}</Badge>}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
          <Field label={t('paymentMethod')}>
            <select
              value={billForm.paymentMethod || 'cash'}
              onChange={e => setBillForm(f => ({ ...f, paymentMethod: e.target.value }))}
              className={inputClass}
            >
              {PAYMENT_METHODS.map(pm => (
                <option key={pm} value={pm}>
                  {t(`pay_${pm}`)}
                </option>
              ))}
            </select>
          </Field>
          {doctorOptions.length > 0 && (
            <Field label={t('attendingDoctor')}>
              <select
                value={billForm.doctorName || ''}
                onChange={e => setBillForm(f => ({ ...f, doctorName: e.target.value }))}
                className={inputClass}
              >
                <option value="">—</option>
                {doctorOptions.map(doc => (
                  <option key={doc} value={doc}>
                    {doc}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>
        <Field label={t('notes')}>
          <input
            type="text"
            enterKeyHint="done"
            value={billForm.notes}
            onChange={e => setBillForm(f => ({ ...f, notes: e.target.value }))}
            className={inputClass}
          />
        </Field>
      </form>
    </FullScreenForm>
  );
}

export default function BillingTab({
  isReceptionist,
  onEditBill,
  onOpenReceipt
}) {
  const { patientsById, bills, settings, authRole, saveBill, deleteBill, showToast, t } =
    useClinic();
  const isRec = Boolean(isReceptionist || authRole === 'receptionist');
  const [billQuery, setBillQuery] = useState('');
  const [billStatusFilter, setBillStatusFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState(() => (isRec ? 'today' : 'all'));
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [billPageSize, setBillPageSize] = useState(25);
  const [collectTarget, setCollectTarget] = useState(null);
  const [collectAmount, setCollectAmount] = useState('');
  const [collectMethod, setCollectMethod] = useState('cash');
  const [deleteBillTarget, setDeleteBillTarget] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  const today = localDateStr();
  const monthPrefix = today.slice(0, 7);

  useEffect(() => {
    if (isRec) {
      setDateFilter(prev => (prev === 'all' ? 'today' : prev));
    }
  }, [isRec]);

  useEffect(() => {
    setBillPageSize(25);
  }, [billQuery, billStatusFilter, dateFilter, fromDate, toDate]);

  const filteredBills = useMemo(() => {
    const q = billQuery.trim().toLowerCase();
    return sortBillsDesc(
      bills.filter(b => {
        if (billStatusFilter !== 'all' && (b.status || 'paid') !== billStatusFilter) return false;
        const d = String(b.date || '');
        if (dateFilter === 'today' && d !== today) return false;
        if (dateFilter === 'month' && !d.startsWith(monthPrefix)) return false;
        if (dateFilter === 'custom') {
          if (fromDate && d < fromDate) return false;
          if (toDate && d > toDate) return false;
        }
        if (!q) return true;
        return (
          String(b.id || '').toLowerCase().includes(q) ||
          String(b.patientName || '').toLowerCase().includes(q) ||
          String(b.patientId || '').toLowerCase().includes(q)
        );
      })
    );
  }, [bills, billQuery, billStatusFilter, dateFilter, fromDate, toDate, today, monthPrefix]);

  const filteredTotals = useMemo(() => {
    let total = 0;
    let paid = 0;
    let due = 0;
    filteredBills.forEach(b => {
      const amt = parseNonNegativeNumber(b.amount, 0);
      const pd = parseNonNegativeNumber(b.paidAmount, 0);
      total += amt;
      paid += pd;
      due += Math.max(0, amt - pd);
    });
    return { total, paid, due };
  }, [filteredBills]);

  const openCollectModal = bill => {
    const dueAmt = Math.max(
      0,
      parseNonNegativeNumber(bill.amount, 0) - parseNonNegativeNumber(bill.paidAmount, 0)
    );
    setCollectTarget(bill);
    setCollectAmount(String(dueAmt));
    setCollectMethod(bill.paymentMethod || 'cash');
  };

  const handleCollectSubmit = async e => {
    e.preventDefault();
    if (!collectTarget || isSaving) return;
    const dueAmt = Math.max(
      0,
      parseNonNegativeNumber(collectTarget.amount, 0) -
        parseNonNegativeNumber(collectTarget.paidAmount, 0)
    );
    const addAmt = parseNonNegativeNumber(collectAmount, 0);
    if (addAmt <= 0) {
      showToast(t('invalidNumber'), 'error');
      return;
    }
    setIsSaving(true);
    try {
      const nextPaid = parseNonNegativeNumber(collectTarget.paidAmount, 0) + Math.min(addAmt, dueAmt);
      const reconciled = reconcileBillAmounts(collectTarget.amount, nextPaid, null);
      await saveBill({
        ...collectTarget,
        paidAmount: reconciled.paidAmount,
        status: reconciled.status,
        paymentMethod: collectMethod || 'cash'
      });
      setCollectTarget(null);
      showToast(reconciled.status === 'paid' ? t('paid') : t('save'));
    } catch {
      showToast(t('actionFailed'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const defaultDateFilter = isRec ? 'today' : 'all';
  const activeFilterCount =
    (billStatusFilter !== 'all' ? 1 : 0) + (dateFilter !== defaultDateFilter ? 1 : 0);

  return (
    <div>
      <div className="p-3.5 sm:px-6 sm:py-4 flex flex-col gap-2.5 sm:gap-3 border-b border-[var(--border-hairline)]">
        <div className="flex items-center gap-2 sm:gap-3 justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5" />
            <input
              type="search"
              value={billQuery}
              onChange={e => setBillQuery(e.target.value)}
              placeholder={t('searchPlaceholder')}
              className={`${inputClass} ps-10 text-base sm:text-sm`}
            />
          </div>
          <button
            type="button"
            onClick={() => setFiltersOpen(v => !v)}
            aria-expanded={filtersOpen}
            className={`sm:hidden touch-target min-h-[44px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition ${
              filtersOpen || activeFilterCount > 0
                ? 'brand-border brand-soft-bg'
                : 'border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>{t('filter') || 'Filters'}</span>
            {activeFilterCount > 0 && (
              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full text-[11px] font-bold bg-emerald-600 text-white">
                {activeFilterCount}
              </span>
            )}
          </button>
          <div className="hidden sm:flex flex-nowrap overflow-x-auto no-scrollbar items-center gap-1.5">
            {['all', 'paid', 'unpaid', 'partial'].map(st => (
              <FilterChip
                key={st}
                active={billStatusFilter === st}
                label={t(st)}
                onClick={() => setBillStatusFilter(st)}
              />
            ))}
          </div>
        </div>
        <div className={`${filtersOpen || activeFilterCount > 0 ? 'flex' : 'hidden'} sm:flex flex-col gap-2.5`}>
          <div className="sm:hidden flex flex-nowrap overflow-x-auto no-scrollbar items-center gap-1.5">
            {['all', 'paid', 'unpaid', 'partial'].map(st => (
              <FilterChip
                key={st}
                active={billStatusFilter === st}
                label={t(st)}
                onClick={() => setBillStatusFilter(st)}
              />
            ))}
          </div>
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 justify-between">
            <div className="flex flex-nowrap overflow-x-auto no-scrollbar items-center gap-1.5">
              {[
                { id: 'all', label: t('allTime') },
                { id: 'today', label: t('today') },
                { id: 'month', label: t('thisMonth') },
                { id: 'custom', label: t('customRange') }
              ].map(df => (
                <FilterChip
                  key={df.id}
                  active={dateFilter === df.id}
                  label={df.label}
                  onClick={() => setDateFilter(df.id)}
                />
              ))}
            </div>
            {dateFilter === 'custom' && (
              <div className="grid grid-cols-2 items-end gap-2 w-full sm:w-auto">
                <label className="flex flex-col justify-end gap-1 min-w-0">
                  <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 truncate">
                    {t('fromDate')}
                  </span>
                  <input
                    type="date"
                    dir="ltr"
                    aria-label={t('fromDate')}
                    value={fromDate}
                    onChange={e => setFromDate(e.target.value)}
                    className={`${inputClass} text-base sm:text-sm`}
                  />
                </label>
                <label className="flex flex-col justify-end gap-1 min-w-0">
                  <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 truncate">
                    {t('toDate')}
                  </span>
                  <input
                    type="date"
                    dir="ltr"
                    aria-label={t('toDate')}
                    value={toDate}
                    onChange={e => setToDate(e.target.value)}
                    className={`${inputClass} text-base sm:text-sm`}
                  />
                </label>
              </div>
            )}
          </div>
        </div>
      </div>

      {filteredBills.length > 0 && (!isRec || dateFilter !== 'all') && (
        <div className="px-4 sm:px-6 py-2.5 border-b border-[var(--border-hairline)] bg-slate-50/70 dark:bg-slate-900/50 flex flex-wrap items-center justify-between gap-x-5 gap-y-1 text-xs tabular-nums">
          <span className="text-slate-600 dark:text-slate-300">
            {t('amount')}: <strong className="text-slate-900 dark:text-white">{formatPKR(filteredTotals.total)}</strong>
          </span>
          <span className="text-emerald-700 dark:text-emerald-400">
            {t('paid')}: <strong>{formatPKR(filteredTotals.paid)}</strong>
          </span>
          <span className={filteredTotals.due > 0 ? 'text-red-600 dark:text-red-400 font-bold' : 'text-slate-500'}>
            {t('pendingDues')}: <strong>{formatPKR(filteredTotals.due)}</strong>
          </span>
        </div>
      )}

      {filteredBills.length === 0 ? (
        <EmptyState icon={Receipt} title={t('noResults')} />
      ) : (
        <div className="divide-y divide-[var(--border-hairline)]">
          {filteredBills.slice(0, billPageSize).map(b => {
            const status = b.status || 'paid';
            const badgeTone =
              status === 'paid' ? 'success' : status === 'partial' ? 'warning' : 'danger';
            const dueAmt = Math.max(
              0,
              parseNonNegativeNumber(b.amount, 0) - parseNonNegativeNumber(b.paidAmount, 0)
            );

            return (
              <div
                key={b.id}
                className={`p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-s-4 ${
                  status === 'paid'
                    ? 'border-s-emerald-600'
                    : status === 'partial'
                    ? 'border-s-amber-500 bg-amber-50/15 dark:bg-amber-950/10'
                    : 'border-s-red-500 bg-red-50/15 dark:bg-red-950/10'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold brand-text">{b.id}</span>
                    <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {b.patientName || b.patientId || '—'}
                    </span>
                    <Badge tone={badgeTone}>{t(status)}</Badge>
                    {Number(b.discountPercent || 0) > 0 && (
                      <Badge tone="brand">-{b.discountPercent}%</Badge>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {b.date}
                    {b.paymentMethod ? ` · ${t(`pay_${b.paymentMethod}`)}` : ''}
                    {b.doctorName ? ` · ${b.doctorName}` : ''}
                    {b.notes ? ` · ${b.notes}` : ''}
                  </div>
                </div>
                <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 w-full sm:w-auto">
                  <div className="text-start sm:text-end min-w-0">
                    <div className="text-sm font-bold tabular-nums">{formatPKR(b.amount)}</div>
                    {status === 'partial' && (
                      <div className="tabular-nums text-[11px] text-amber-700 dark:text-amber-400">
                        {t('paid')}: {formatPKR(b.paidAmount || 0)} · {t('pendingDues')}:{' '}
                        {formatPKR(dueAmt)}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 flex-nowrap shrink-0">
                    {status !== 'paid' ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        title={t('collectBalance')}
                        aria-label={t('collectBalance')}
                        className="min-w-[44px] min-h-[44px] !px-0 sm:!px-3.5"
                        onClick={() => openCollectModal(b)}
                      >
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        <span className="hidden sm:inline">{t('collectBalance')}</span>
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="secondary"
                        title={t('printReceipt')}
                        aria-label={t('printReceipt')}
                        className="min-w-[44px] min-h-[44px] !px-0 sm:!px-3.5"
                        onClick={() => onOpenReceipt(b)}
                      >
                        <FileText className="w-4 h-4" />
                        <span className="hidden sm:inline">{t('printReceipt')}</span>
                      </Button>
                    )}
                    {(() => {
                      let waReminderHref = null;
                      if (status !== 'paid') {
                        const pObj = patientsById.get(b.patientId);
                        const waP = normalizePkWhatsAppPhone(pObj?.phone);
                        if (waP) {
                          const balMsg = renderWhatsAppTemplate(
                            settings?.whatsappTemplates?.whatsappBalanceTemplate ||
                              DEFAULT_WHATSAPP_TEMPLATES.whatsappBalanceTemplate,
                            {
                              patient: b.patientName || pObj?.name || '',
                              clinic: settings?.clinicName || 'Al - Shifa Homoeo Care',
                              amount: formatPKR(dueAmt),
                              invoice: b.id,
                              date: b.date
                            }
                          );
                          waReminderHref = `https://wa.me/${waP}?text=${encodeURIComponent(balMsg)}`;
                        }
                      }
                      return (
                        <ActionMenu
                          items={[
                            status !== 'paid' && {
                              key: 'receipt',
                              label: t('printReceipt'),
                              icon: FileText,
                              onClick: () => onOpenReceipt(b)
                            },
                            waReminderHref && {
                              key: 'whatsapp',
                              label: t('balanceReminder'),
                              icon: MessageCircle,
                              href: waReminderHref,
                              external: true,
                              tone: 'brand'
                            },
                            (!isRec || status !== 'paid') && {
                              key: 'edit',
                              label: t('edit'),
                              icon: Pencil,
                              onClick: () => onEditBill(b)
                            },
                            !isRec && {
                              key: 'delete',
                              label: t('delete'),
                              icon: Trash2,
                              tone: 'danger',
                              onClick: () => setDeleteBillTarget(b)
                            }
                          ]}
                        />
                      );
                    })()}
                  </div>
                </div>
              </div>
            );
          })}
          {filteredBills.length > billPageSize && (
            <div className="p-4 text-center">
              <Button variant="secondary" size="sm" onClick={() => setBillPageSize(s => s + 25)}>
                {t('loadMore')} ({filteredBills.length - billPageSize})
              </Button>
            </div>
          )}
        </div>
      )}

      <FullScreenForm
        open={Boolean(collectTarget)}
        onClose={() => setCollectTarget(null)}
        title={t('collectBalance')}
        subtitle={
          collectTarget
            ? `${collectTarget.id} · ${collectTarget.patientName || collectTarget.patientId || ''}`
            : ''
        }
        maxWidth="max-w-lg"
        footer={({ requestClose }) => (
          <>
            <Button variant="secondary" onClick={requestClose} disabled={isSaving}>
              {t('cancel')}
            </Button>
            <Button type="submit" form="collect-balance-form" loading={isSaving}>
              {isSaving ? t('saving') : t('collectBalance')}
            </Button>
          </>
        )}
      >
        {collectTarget && (() => {
          const dueAmt = Math.max(
            0,
            parseNonNegativeNumber(collectTarget.amount, 0) -
              parseNonNegativeNumber(collectTarget.paidAmount, 0)
          );
          return (
            <form id="collect-balance-form" onSubmit={handleCollectSubmit} className="space-y-4">
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/50 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                <span>
                  {t('amount')}: <strong>{formatPKR(collectTarget.amount)}</strong>
                </span>
                <span>
                  {t('paid')}: <strong>{formatPKR(collectTarget.paidAmount || 0)}</strong>
                </span>
                <span className="text-red-600 dark:text-red-400 font-bold">
                  {t('balanceDue')}: {formatPKR(dueAmt)}
                </span>
              </div>
              <Field label={t('paidAmount')}>
                <input
                  type="number"
                  inputMode="decimal"
                  enterKeyHint="done"
                  min="1"
                  max={dueAmt}
                  step="any"
                  required
                  value={collectAmount}
                  onFocus={e => e.target.select()}
                  onChange={e => setCollectAmount(e.target.value)}
                  className={inputClass}
                />
              </Field>
              <Field label={t('paymentMethod')}>
                <select
                  value={collectMethod}
                  onChange={e => setCollectMethod(e.target.value)}
                  className={inputClass}
                >
                  {PAYMENT_METHODS.map(pm => (
                    <option key={pm} value={pm}>
                      {t(`pay_${pm}`)}
                    </option>
                  ))}
                </select>
              </Field>
            </form>
          );
        })()}
      </FullScreenForm>

      <ConfirmDialog
        open={Boolean(deleteBillTarget)}
        onClose={() => setDeleteBillTarget(null)}
        onConfirm={async () => {
          if (!deleteBillTarget || isSaving) return;
          setIsSaving(true);
          try {
            await deleteBill(deleteBillTarget.id);
            setDeleteBillTarget(null);
            showToast(t('deleteSuccess'));
          } catch {
            showToast(t('actionFailed'), 'error');
          } finally {
            setIsSaving(false);
          }
        }}
        title={t('confirmDelete')}
        description={
          deleteBillTarget
            ? `${deleteBillTarget.id} · ${deleteBillTarget.patientName || ''} (${formatPKR(deleteBillTarget.amount)})`
            : ''
        }
        confirmLabel={t('delete')}
        cancelLabel={t('cancel')}
        loading={isSaving}
      />
    </div>
  );
}
