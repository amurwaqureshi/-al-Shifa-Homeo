import React, { useMemo } from 'react';
import { Plus, Trash2, FileText, Copy, BookmarkPlus, ArrowUp, ArrowDown, RotateCcw, AlertTriangle } from 'lucide-react';
import {
  POTENCY_OPTIONS,
  DOSE_FORM_OPTIONS,
  TIMING_OPTIONS,
  DURATION_OPTIONS,
  makeMedicineKey,
  formatPKR
} from '../../services/seed.js';
import {
  SurfaceSection,
  Button,
  Badge,
  Field,
  SearchSelect,
  QuickDateButtons,
  inputClass
} from '../../design-system/primitives.jsx';
import { computeDiscountedFee, reconcileBillAmounts } from '../../domain/index.js';

export default function RxBuilderSection({
  rx,
  updateRxRow,
  addRxRow,
  removeRxRow,
  onMoveRxRow,
  remedyOptions,
  medicines = [],
  medicinesByKey,
  previousPatientVisits,
  handleRepeatLastRx,
  onOpenSaveTemplate,
  existingVisit,
  notes,
  setNotes,
  followUpDate,
  setFollowUpDate,
  fee,
  setFee,
  discountPercent = 0,
  setDiscountPercent,
  paidAmount,
  setPaidAmount,
  preprinted,
  setPreprinted,
  deductStock,
  setDeductStock,
  lang = 'en',
  t
}) {
  const pricing = computeDiscountedFee(fee, discountPercent);
  const reconciled = reconcileBillAmounts(pricing.netFee, paidAmount);

  // Pre-index available in-stock potencies by normalized remedy name (O(M) once, O(1) per row)
  const inStockPotenciesByName = useMemo(() => {
    const map = new Map();
    for (const m of medicines || []) {
      if (!m?.name || Number(m.qty || 0) <= 0) continue;
      const key = String(m.name).trim().toLowerCase();
      const list = map.get(key) || [];
      if (m.potency && !list.includes(m.potency)) list.push(m.potency);
      map.set(key, list);
    }
    return map;
  }, [medicines]);

  // Detect duplicate (name, potency) rows (flagging 2nd+ occurrences)
  const duplicateRowIndices = useMemo(() => {
    const seen = new Set();
    const dupes = new Set();
    rx.forEach((row, idx) => {
      if (!row?.name || !row.name.trim()) return;
      const key = makeMedicineKey(row.name, row.potency);
      if (seen.has(key)) dupes.add(idx);
      else seen.add(key);
    });
    return dupes;
  }, [rx]);

  const handlePotencyChange = (idx, row, val) => {
    updateRxRow(idx, 'potency', val);
    const trimmed = String(val || '').trim();
    if (trimmed === 'Q' || trimmed === 'Q (Mother Tincture)') {
      if (!row.doseForm || row.doseForm === '4 Globules (Pills)') {
        updateRxRow(idx, 'doseForm', '10 Drops in ½ cup water');
      }
    } else if (trimmed === '1M' || trimmed === '10M') {
      if (!row.doseForm || row.doseForm === '4 Globules (Pills)') {
        updateRxRow(idx, 'doseForm', '1 Single Dose');
      }
      if (!row.timing || row.timing === '3 times a day (Morning, Afternoon, Night)') {
        updateRxRow(idx, 'timing', 'Once a week');
      }
      if (!row.duration || row.duration === 'for 7 days') {
        updateRxRow(idx, 'duration', 'Single Dose');
      }
    }
  };

  const handleClearFirstRow = idx => {
    updateRxRow(idx, 'name', '');
    updateRxRow(idx, 'note', '');
    updateRxRow(idx, 'sealedPack', false);
  };
  return (
    <SurfaceSection className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="w-5 h-5 brand-text shrink-0" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
            {t('prescriptionTitle')}
          </h2>
        </div>
        <div className="flex flex-nowrap items-center gap-1.5 shrink-0">
          {previousPatientVisits.some(v => Array.isArray(v.rx) && v.rx.length > 0) && (
            <Button
              size="sm"
              variant="secondary"
              onClick={handleRepeatLastRx}
              title={t('repeatLastRx')}
              aria-label={t('repeatLastRx')}
              className="min-w-[44px] min-h-[44px] !px-0 sm:!px-3.5"
            >
              <Copy className="w-4 h-4 brand-text" />
              <span className="hidden sm:inline">{t('repeatLastRx')}</span>
            </Button>
          )}
          {rx.some(m => m && m.name && m.name.trim()) && (
            <Button
              size="sm"
              variant="ghost"
              onClick={onOpenSaveTemplate}
              title={t('saveAsTemplate')}
              aria-label={t('saveAsTemplate')}
              className="min-w-[44px] min-h-[44px] !px-0 sm:!px-3.5"
            >
              <BookmarkPlus className="w-4 h-4 brand-text" />
              <span className="hidden sm:inline">{t('saveAsTemplate')}</span>
            </Button>
          )}
        </div>
      </div>

      <div className="space-y-3">
        {rx.map((row, idx) => {
          const isDuplicate = duplicateRowIndices.has(idx);
          return (
          <div
            key={row._uid || idx}
            className={`p-4 rounded-xl border bg-slate-50/60 dark:bg-slate-900/40 space-y-3 ${
              isDuplicate
                ? 'border-amber-400 dark:border-amber-600'
                : 'border-[var(--border-hairline)]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wide brand-text tabular-nums">
                #{idx + 1}
              </span>
              <div className="flex flex-nowrap items-center gap-1 shrink-0">
                {rx.length > 1 && onMoveRxRow && (
                  <>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onMoveRxRow(idx, -1)}
                      title={t('moveUp')}
                      aria-label={t('moveUp')}
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === rx.length - 1}
                      onClick={() => onMoveRxRow(idx, 1)}
                      title={t('moveDown')}
                      aria-label={t('moveDown')}
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                  </>
                )}
                {rx.length === 1 && (row.name || row.note) && (
                  <button
                    type="button"
                    onClick={() => handleClearFirstRow(idx)}
                    title={t('clearRow')}
                    aria-label={t('clearRow')}
                    className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:underline inline-flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px] px-0 sm:px-3 rounded-xl hover:bg-slate-200/60 dark:hover:bg-slate-800"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span className="hidden sm:inline">{t('clearRow')}</span>
                  </button>
                )}
                {rx.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeRxRow(idx)}
                    title={t('removeMedicine')}
                    aria-label={t('removeMedicine')}
                    className="text-xs font-semibold text-red-600 hover:underline inline-flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px] px-0 sm:px-3 rounded-xl hover:bg-red-50 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span className="hidden sm:inline">{t('removeMedicine')}</span>
                  </button>
                )}
              </div>
            </div>

            {isDuplicate && (
              <div className="px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs font-semibold text-amber-800 dark:text-amber-200 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>{t('duplicateRemedyWarn')}</span>
              </div>
            )}

            <div className="grid grid-cols-12 items-end gap-2.5 sm:gap-3">
              <Field label={t('remedyName')} className="col-span-12 sm:col-span-8">
                <SearchSelect
                  value={row.name}
                  onChange={val => updateRxRow(idx, 'name', val)}
                  options={remedyOptions}
                  placeholder={t('remedyName')}
                  allowCustom={true}
                />
              </Field>
              <Field label={t('potency')} className="col-span-12 sm:col-span-4">
                <SearchSelect
                  value={row.potency}
                  onChange={val => handlePotencyChange(idx, row, val)}
                  options={POTENCY_OPTIONS}
                  placeholder={t('potency')}
                  allowCustom={true}
                  compact={true}
                />
              </Field>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 items-end gap-2.5 sm:gap-3">
              <Field label={t('dosage')}>
                <SearchSelect
                  value={row.doseForm}
                  onChange={val => updateRxRow(idx, 'doseForm', val)}
                  options={DOSE_FORM_OPTIONS}
                  placeholder={t('dosage')}
                  allowCustom={true}
                  compact={true}
                />
              </Field>
              <Field label={t('duration')}>
                <SearchSelect
                  value={row.duration}
                  onChange={val => updateRxRow(idx, 'duration', val)}
                  options={DURATION_OPTIONS}
                  placeholder={t('duration')}
                  allowCustom={true}
                  compact={true}
                />
              </Field>
              <Field label={t('frequency')} className="col-span-2 sm:col-span-1">
                <SearchSelect
                  value={row.timing}
                  onChange={val => updateRxRow(idx, 'timing', val)}
                  options={TIMING_OPTIONS}
                  placeholder={t('frequency')}
                  allowCustom={true}
                  compact={true}
                />
              </Field>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <input
                type="text"
                value={row.note || ''}
                onChange={e => updateRxRow(idx, 'note', e.target.value)}
                placeholder={t('rxItemNotePlaceholder')}
                enterKeyHint="done"
                className={`${inputClass} flex-1`}
              />
              {(() => {
                const invMatch = row.name
                  ? medicinesByKey.get(makeMedicineKey(row.name, row.potency)) || null
                  : null;
                const qty = invMatch ? Number(invMatch.qty || 0) : null;
                const reorder = invMatch ? Number(invMatch.reorderLevel || 5) : 5;
                const otherPotencies = !invMatch && row.name
                  ? inStockPotenciesByName.get(String(row.name).trim().toLowerCase()) || []
                  : [];
                return (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {invMatch && (
                      <span
                        className={`px-2 py-0.5 rounded-lg text-[11px] tabular-nums font-bold ${
                          qty === 0
                            ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                            : qty <= reorder
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            : 'bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {invMatch.shelf ? `[${invMatch.shelf}] ` : ''}
                        {qty === 0
                          ? t('outOfStockBadge')
                          : qty <= reorder
                          ? `${t('lowStockShort')}: ${qty}`
                          : `${t('qtyLabel')}: ${qty}`}
                      </span>
                    )}
                    {!invMatch && otherPotencies.length > 0 && (
                      <span className="px-2 py-0.5 rounded-lg text-[11px] tabular-nums font-medium bg-sky-50 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300 border border-sky-200/70 dark:border-sky-800">
                        {t('otherPotenciesInStock')} {otherPotencies.join(', ')}
                      </span>
                    )}
                    {!existingVisit && (
                      <label className="min-h-[44px] inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer whitespace-nowrap">
                        <input
                          type="checkbox"
                          checked={Boolean(row.sealedPack)}
                          onChange={e => updateRxRow(idx, 'sealedPack', e.target.checked)}
                          className="w-4 h-4 rounded border-slate-300"
                        />
                        <span>{t('sealedPackDeduct')}</span>
                      </label>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>
          );
        })}

        <div>
          <Button variant="secondary" onClick={addRxRow} className="w-full sm:w-auto">
            <Plus className="w-4 h-4 brand-text" />
            <span>{t('addMedicine')}</span>
          </Button>
        </div>
      </div>

      <div className="space-y-2 pt-2">
        <div className="grid sm:grid-cols-3 items-end gap-4">
          <Field label={t('dietaryAdvice')} className="sm:col-span-2">
            <input
              type="text"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label={t('followUpDate')}>
            <input
              type="date"
              value={followUpDate}
              onChange={e => setFollowUpDate(e.target.value)}
              className={inputClass}
            />
          </Field>
        </div>
        <div className="flex sm:justify-end">
          <QuickDateButtons onSelect={setFollowUpDate} lang={lang} />
        </div>
      </div>

      <div className="space-y-3 pt-2">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="grid grid-cols-3 items-end gap-2 sm:gap-3 w-full lg:max-w-lg">
            <Field
              label={
                <span className="whitespace-nowrap">
                  <span className="sm:hidden">{lang === 'ur' ? 'فیس' : 'Fee'}</span>
                  <span className="hidden sm:inline">{t('consultationFee')}</span>
                </span>
              }
            >
              <input
                type="number"
                min="0"
                inputMode="numeric"
                enterKeyHint="next"
                onFocus={e => e.target.select()}
                value={fee}
                onChange={e => {
                  const val = e.target.value;
                  const prevNet = computeDiscountedFee(fee, discountPercent).netFee;
                  const nextNet = computeDiscountedFee(val, discountPercent).netFee;
                  if (String(paidAmount) === String(prevNet)) setPaidAmount(nextNet);
                  setFee(val);
                }}
                className={inputClass}
              />
            </Field>
            <Field
              label={
                <span className="whitespace-nowrap">
                  <span className="sm:hidden">{lang === 'ur' ? 'رعایت %' : 'Disc %'}</span>
                  <span className="hidden sm:inline">{t('discountPercent')}</span>
                </span>
              }
            >
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                inputMode="numeric"
                enterKeyHint="next"
                onFocus={e => e.target.select()}
                dir="ltr"
                value={discountPercent}
                onChange={e => {
                  const raw = e.target.value;
                  if (raw === '') {
                    const prevNet = computeDiscountedFee(fee, discountPercent).netFee;
                    const nextNet = computeDiscountedFee(fee, 0).netFee;
                    if (String(paidAmount) === String(prevNet)) setPaidAmount(nextNet);
                    setDiscountPercent?.('');
                    return;
                  }
                  const clamped = Math.min(100, Math.max(0, Math.trunc(Number(raw) || 0)));
                  const prevNet = computeDiscountedFee(fee, discountPercent).netFee;
                  const nextNet = computeDiscountedFee(fee, clamped).netFee;
                  if (String(paidAmount) === String(prevNet)) setPaidAmount(nextNet);
                  setDiscountPercent?.(clamped);
                }}
                className={inputClass}
              />
            </Field>
            <Field
              label={
                <span className="whitespace-nowrap">
                  <span className="sm:hidden">{lang === 'ur' ? 'ادا شدہ' : 'Paid'}</span>
                  <span className="hidden sm:inline">{t('paidAmount')}</span>
                </span>
              }
            >
              <input
                type="number"
                min="0"
                max={pricing.netFee}
                inputMode="numeric"
                enterKeyHint="done"
                onFocus={e => e.target.select()}
                value={paidAmount}
                onChange={e => setPaidAmount(e.target.value)}
                className={inputClass}
              />
            </Field>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="min-h-[44px] inline-flex items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={preprinted}
                onChange={e => setPreprinted(e.target.checked)}
                className="w-5 h-5 rounded border-slate-300"
              />
              <span>{t('preprintedPad')}</span>
            </label>
            {!existingVisit && (
              <label className="min-h-[44px] inline-flex items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={deductStock}
                  onChange={e => setDeductStock(e.target.checked)}
                  className="w-5 h-5 rounded border-slate-300"
                />
                <span>{t('deductStock')}</span>
              </label>
            )}
          </div>
        </div>

        {/* Live Fee / Discount / Balance Summary Strip */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums">
            {pricing.discountPercent > 0 && (
              <>
                <span className="text-slate-500 dark:text-slate-400">
                  {t('grossFee')}: <strong>{formatPKR(pricing.grossFee)}</strong>
                </span>
                <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                  {t('discountAmount')} ({pricing.discountPercent}%): -{formatPKR(pricing.discountAmount)}
                </span>
              </>
            )}
            <span className="text-slate-800 dark:text-slate-100">
              {t('netPayable')}: <strong className="brand-text">{formatPKR(pricing.netFee)}</strong>
            </span>
            {reconciled.dueAmount > 0 && (
              <span className="text-red-600 dark:text-red-400 font-bold">
                {t('balanceDue')}: {formatPKR(reconciled.dueAmount)}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {pricing.discountPercent === 100 ? (
              <Badge tone="brand">{t('freeVisit')}</Badge>
            ) : (
              <Badge
                tone={
                  reconciled.status === 'paid'
                    ? 'success'
                    : reconciled.status === 'partial'
                    ? 'warning'
                    : 'danger'
                }
              >
                {t(reconciled.status)}
              </Badge>
            )}
            {pricing.netFee > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setPaidAmount(pricing.netFee)}
                  className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                >
                  {t('fullPaid')}
                </button>
                <button
                  type="button"
                  onClick={() => setPaidAmount(0)}
                  className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                >
                  {t('markUnpaid')}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </SurfaceSection>
  );
}
