import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Pill, Search, ChevronRight, ChevronLeft } from 'lucide-react';
import { useClinic } from '../../context/ClinicContext.jsx';
import { navigateTo } from '../../services/router.js';
import {
  POTENCY_OPTIONS,
  FORM_PACK_OPTIONS,
  checkMedicineDuplicates
} from '../../services/seed.js';
import {
  computeRemedyStockStatus,
  parseNonNegativeNumber
} from '../../domain/index.js';
import {
  Button,
  Badge,
  FullScreenForm,
  Field,
  EmptyState,
  SearchSelect,
  FilterChip,
  inputClass
} from '../../design-system/primitives.jsx';

export function getExpiryStatus(expiryDate) {
  const raw = String(expiryDate || '').trim();
  if (!raw) return null;
  const exp = new Date(`${raw}T00:00:00`);
  if (Number.isNaN(exp.getTime())) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.floor((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return { level: 'expired', days: diffDays, date: raw };
  if (diffDays <= 30) return { level: 'expiring', days: diffDays, date: raw };
  return { level: 'ok', days: diffDays, date: raw };
}

export function RemedyVariantFields({ form, setForm, t }) {
  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
        <Field label={t('potency')}>
          <SearchSelect
            value={form.potency}
            onChange={val => setForm(f => ({ ...f, potency: val }))}
            options={POTENCY_OPTIONS}
            placeholder={t('potency')}
            allowCustom={true}
            compact={true}
          />
        </Field>
        <Field label={t('packForm')}>
          <select
            value={form.form}
            onChange={e => setForm(f => ({ ...f, form: e.target.value }))}
            className={inputClass}
          >
            {FORM_PACK_OPTIONS.map(o => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
        <Field label={t('stockQty')}>
          <input
            type="number"
            inputMode="numeric"
            enterKeyHint="next"
            min="0"
            value={form.qty}
            onFocus={e => e.target.select()}
            onChange={e => setForm(f => ({ ...f, qty: e.target.value }))}
            className={inputClass}
          />
        </Field>
        <Field label={t('reorderLevel')}>
          <input
            type="number"
            inputMode="numeric"
            enterKeyHint="next"
            min="0"
            value={form.reorderLevel}
            onFocus={e => e.target.select()}
            onChange={e => setForm(f => ({ ...f, reorderLevel: e.target.value }))}
            className={inputClass}
          />
        </Field>
        <Field label={t('unitPrice')}>
          <input
            type="number"
            inputMode="decimal"
            enterKeyHint="next"
            min="0"
            step="any"
            value={form.unitPrice}
            onFocus={e => e.target.select()}
            onChange={e => setForm(f => ({ ...f, unitPrice: e.target.value }))}
            className={inputClass}
          />
        </Field>
        <Field label={t('shelfLocation')}>
          <input
            type="text"
            enterKeyHint="next"
            placeholder="Rack A-2"
            value={form.shelf || ''}
            onChange={e => setForm(f => ({ ...f, shelf: e.target.value }))}
            className={inputClass}
          />
        </Field>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
        <Field label={t('expiryDate')}>
          <input
            type="date"
            dir="ltr"
            value={form.expiryDate || ''}
            onChange={e => setForm(f => ({ ...f, expiryDate: e.target.value }))}
            className={inputClass}
          />
        </Field>
        <Field label={t('batchNo')}>
          <input
            type="text"
            enterKeyHint="done"
            value={form.batchNo || ''}
            onChange={e => setForm(f => ({ ...f, batchNo: e.target.value }))}
            className={inputClass}
          />
        </Field>
      </div>
    </>
  );
}

export function AddRemedyModal({
  open,
  onClose,
  medForm,
  setMedForm,
  catalogNamesList
}) {
  const { medicines, catalogRemedies, saveMedicine, showToast, t } = useClinic();
  const [isSaving, setIsSaving] = useState(false);
  const initialSnapshotRef = useRef('');

  useEffect(() => {
    if (open) {
      initialSnapshotRef.current = JSON.stringify(medForm);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const isDirty = open && JSON.stringify(medForm) !== initialSnapshotRef.current;

  const dupWarning = useMemo(() => {
    if (!medForm.name.trim()) return false;
    const catNames = Array.isArray(catalogRemedies)
      ? catalogRemedies.map(r => (typeof r === 'string' ? r : r?.name)).filter(Boolean)
      : [];
    const res = checkMedicineDuplicates(medForm.name, medForm.potency, medicines, catNames, '');
    return Boolean(res?.exactMatch);
  }, [medForm.name, medForm.potency, medicines, catalogRemedies]);

  const handleSaveMed = async e => {
    e.preventDefault();
    if (!medForm.name.trim() || isSaving) return;
    if (dupWarning) {
      showToast(t('duplicateWarning'), 'error');
      return;
    }
    setIsSaving(true);
    try {
      await saveMedicine({
        ...medForm,
        name: medForm.name.trim(),
        potency: (medForm.potency || '30C').trim(),
        qty: parseNonNegativeNumber(medForm.qty, 0),
        reorderLevel: parseNonNegativeNumber(medForm.reorderLevel, 5),
        unitPrice: parseNonNegativeNumber(medForm.unitPrice, 0),
        shelf: (medForm.shelf || '').trim(),
        expiryDate: (medForm.expiryDate || '').trim(),
        batchNo: (medForm.batchNo || '').trim()
      });
      const resetForm = {
        name: '',
        potency: '30C',
        form: FORM_PACK_OPTIONS[0] || '30ml Dilution',
        qty: 10,
        reorderLevel: 5,
        unitPrice: 0,
        shelf: '',
        expiryDate: '',
        batchNo: ''
      };
      initialSnapshotRef.current = JSON.stringify(resetForm);
      setMedForm(resetForm);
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
      title={t('addRemedy')}
      isDirty={isDirty}
      footer={({ requestClose }) => (
        <>
          <Button variant="secondary" onClick={requestClose} disabled={isSaving}>
            {t('cancel')}
          </Button>
          <Button
            type="submit"
            form="add-remedy-form"
            loading={isSaving}
            disabled={!medForm.name.trim() || dupWarning}
          >
            {isSaving ? t('saving') : t('save')}
          </Button>
        </>
      )}
    >
      <form id="add-remedy-form" onSubmit={handleSaveMed} className="space-y-4">
        <Field label={t('remedyName')}>
          <SearchSelect
            value={medForm.name}
            onChange={val => setMedForm(f => ({ ...f, name: val }))}
            options={catalogNamesList}
            placeholder={t('remedyName')}
            allowCustom={true}
          />
        </Field>
        {dupWarning && (
          <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
            {t('duplicateWarning')}
          </p>
        )}
        <RemedyVariantFields form={medForm} setForm={setMedForm} t={t} />
      </form>
    </FullScreenForm>
  );
}

export default function RemediesTab({
  groupedRemedies,
  query,
  setQuery,
  stockFilter,
  setStockFilter,
  sortBy,
  setSortBy,
  pageSize,
  setPageSize
}) {
  const { lang, t } = useClinic();
  const ArrowIcon = lang === 'ur' ? ChevronLeft : ChevronRight;

  return (
    <div>
      <div className="p-4 sm:px-6 flex flex-col gap-3 border-b border-[var(--border-hairline)]">
        <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5" />
            <input
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder={t('remedyName')}
              className={`${inputClass} ps-10`}
            />
          </div>
          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value)}
            className={`${inputClass} sm:!w-auto sm:min-w-[180px]`}
          >
            <option value="name">{t('sortByName')}</option>
            <option value="low_stock">{t('sortByLowStock')}</option>
          </select>
        </div>
        <div className="flex flex-nowrap overflow-x-auto no-scrollbar items-center gap-1.5">
          {[
            { id: 'all', label: t('all') },
            { id: 'in_stock', label: t('inStockBadge') },
            { id: 'low_stock', label: t('lowStockBadge') },
            { id: 'out_of_stock', label: t('outOfStockBadge') }
          ].map(f => (
            <FilterChip
              key={f.id}
              active={stockFilter === f.id}
              label={f.label}
              onClick={() => setStockFilter(f.id)}
            />
          ))}
        </div>
      </div>
      {groupedRemedies.length === 0 ? (
        <EmptyState icon={Pill} title={t('noResults')} />
      ) : (
        <div className="divide-y divide-[var(--border-hairline)]">
          {groupedRemedies.slice(0, pageSize).map(group => {
            const computed =
              group.stockStatus && group.totalQty !== undefined
                ? { status: group.stockStatus, totalQty: group.totalQty }
                : computeRemedyStockStatus(group.variants);
            const isOutOfStock = computed.status === 'out_of_stock';
            const isLowStock = computed.status === 'low_stock';
            const expiryAlerts = group.variants
              .map(v => getExpiryStatus(v.expiryDate))
              .filter(info => info && (info.level === 'expired' || info.level === 'expiring'));
            const hasExpired = expiryAlerts.some(info => info.level === 'expired');
            const hasExpiringSoon = !hasExpired && expiryAlerts.length > 0;
            const borderAccent = isOutOfStock
              ? 'border-s-4 border-s-red-500 bg-red-50/15 dark:bg-red-950/10'
              : isLowStock
              ? 'border-s-4 border-s-amber-500 bg-amber-50/15 dark:bg-amber-950/10'
              : 'border-s-4 border-s-emerald-600/60';
            const visibleVariants = group.variants.slice(0, 3);
            const hiddenCount = Math.max(0, group.variants.length - visibleVariants.length);

            return (
              <button
                key={group.slug}
                type="button"
                onClick={() =>
                  navigateTo(`/pharmacy/remedies/${encodeURIComponent(group.slug)}`)
                }
                className={`w-full p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 text-start hover:bg-slate-50 dark:hover:bg-slate-800/40 transition ${borderAccent}`}
              >
                <div className="min-w-0 w-full sm:w-auto space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-bold text-slate-900 dark:text-white break-words">
                      {group.name}
                    </span>
                    <Badge tone={isOutOfStock ? 'danger' : isLowStock ? 'warning' : 'success'}>
                      {isOutOfStock
                        ? t('outOfStockBadge')
                        : isLowStock
                        ? t('lowStockBadge')
                        : t('inStockBadge')}
                    </Badge>
                    {(hasExpired || hasExpiringSoon) && (
                      <Badge tone={hasExpired ? 'danger' : 'warning'}>
                        {t('expiryDate')}: {expiryAlerts[0].date}
                      </Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {visibleVariants.map(v => {
                      const vQty = parseNonNegativeNumber(v.qty, 0);
                      const vReorder = parseNonNegativeNumber(v.reorderLevel, 5);
                      return (
                        <span
                          key={v.id}
                          className={`text-xs tabular-nums px-2 py-0.5 rounded-md border inline-flex items-center gap-1.5 ${
                            vQty <= vReorder
                              ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300'
                              : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          <span>{v.potency} ({vQty})</span>
                          {v.shelf && (
                            <span className="px-1.5 py-0 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 font-bold text-[10px]">
                              {v.shelf}
                            </span>
                          )}
                        </span>
                      );
                    })}
                    {hiddenCount > 0 && (
                      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-1.5">
                        +{hiddenCount} {t('more') || 'more'}
                      </span>
                    )}
                  </div>
                </div>
                <div className="w-full sm:w-auto flex items-center justify-between sm:justify-end gap-2 shrink-0 pt-1 sm:pt-0 border-t border-slate-100 dark:border-slate-800/60 sm:border-0">
                  <span className="text-sm font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                    {t('totalStock')}: {computed.totalQty}
                  </span>
                  <ArrowIcon className="w-4 h-4 text-slate-400" />
                </div>
              </button>
            );
          })}
          {groupedRemedies.length > pageSize && (
            <div className="p-4 text-center">
              <Button variant="secondary" size="sm" onClick={() => setPageSize(s => s + 25)}>
                {t('loadMore')} ({groupedRemedies.length - pageSize})
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
