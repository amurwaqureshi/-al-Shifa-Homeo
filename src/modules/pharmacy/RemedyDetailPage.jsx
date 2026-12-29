import React, { useState, useMemo, useRef } from 'react';
import { Plus, Minus, Pencil, Trash2, Pill } from 'lucide-react';
import { useClinic } from '../../context/ClinicContext.jsx';
import { navigateTo } from '../../services/router.js';
import {
  FORM_PACK_OPTIONS,
  comparePotencies,
  formatPKR,
  remedySlug
} from '../../services/seed.js';
import { parseNonNegativeNumber } from '../../domain/index.js';
import {
  SingleSurface,
  PageHeader,
  Button,
  Badge,
  FullScreenForm,
  ConfirmDialog,
  EmptyState
} from '../../design-system/primitives.jsx';
import { RemedyVariantFields, getExpiryStatus } from './RemediesTab.jsx';

export default function RemedyDetailPage({ slug }) {
  const { medicines, saveMedicine, deleteMedicine, authRole, lang, showToast, t } = useClinic();
  const isReceptionist = authRole === 'receptionist';

  const variants = useMemo(
    () =>
      medicines
        .filter(m => remedySlug(m?.name) === slug)
        .sort((a, b) => comparePotencies(a.potency, b.potency)),
    [medicines, slug]
  );

  const remedyName = variants[0]?.name || slug;
  const totalQty = variants.reduce((s, v) => s + parseNonNegativeNumber(v.qty, 0), 0);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [form, setForm] = useState({
    potency: '30C',
    form: FORM_PACK_OPTIONS[0] || '30ml Dilution',
    qty: 10,
    reorderLevel: 5,
    unitPrice: 0,
    shelf: '',
    expiryDate: '',
    batchNo: ''
  });
  const initialFormSnapshotRef = useRef('');

  const isDirty = modalOpen && JSON.stringify(form) !== initialFormSnapshotRef.current;

  const dupWarning = useMemo(() => {
    const cleanPotency = String(form.potency || '').trim().toLowerCase();
    if (!cleanPotency) return false;
    return variants.some(
      v =>
        v.id !== editing?.id &&
        String(v.potency || '').trim().toLowerCase() === cleanPotency
    );
  }, [form.potency, variants, editing?.id]);

  const openAddPotency = () => {
    setEditing(null);
    const nextForm = {
      potency: '200C',
      form: variants[0]?.form || FORM_PACK_OPTIONS[0] || '30ml Dilution',
      qty: 10,
      reorderLevel: 5,
      unitPrice: variants[0]?.unitPrice ?? 0,
      shelf: variants[0]?.shelf || '',
      expiryDate: '',
      batchNo: ''
    };
    initialFormSnapshotRef.current = JSON.stringify(nextForm);
    setForm(nextForm);
    setModalOpen(true);
  };

  const openEditVariant = v => {
    setEditing(v);
    const nextForm = {
      potency: v.potency || '30C',
      form: v.form || FORM_PACK_OPTIONS[0] || '30ml Dilution',
      qty: v.qty ?? 0,
      reorderLevel: v.reorderLevel ?? 5,
      unitPrice: v.unitPrice ?? 0,
      shelf: v.shelf || '',
      expiryDate: v.expiryDate || '',
      batchNo: v.batchNo || ''
    };
    initialFormSnapshotRef.current = JSON.stringify(nextForm);
    setForm(nextForm);
    setModalOpen(true);
  };

  const handleQuickAdjust = async (v, delta) => {
    if (isSaving) return;
    const currentQty = parseNonNegativeNumber(v.qty, 0);
    const nextQty = Math.max(0, currentQty + delta);
    if (nextQty === currentQty) return;
    setIsSaving(true);
    try {
      await saveMedicine({ ...v, qty: nextQty });
    } catch {
      showToast(t('actionFailed'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = async e => {
    e.preventDefault();
    if (isSaving) return;
    if (dupWarning) {
      showToast(t('duplicateWarning'), 'error');
      return;
    }
    setIsSaving(true);
    try {
      await saveMedicine({
        ...(editing || {}),
        name: remedyName,
        potency: (form.potency || '30C').trim(),
        form: form.form,
        qty: parseNonNegativeNumber(form.qty, 0),
        reorderLevel: parseNonNegativeNumber(form.reorderLevel, 5),
        unitPrice: parseNonNegativeNumber(form.unitPrice, 0),
        shelf: (form.shelf || '').trim(),
        expiryDate: (form.expiryDate || '').trim(),
        batchNo: (form.batchNo || '').trim()
      });
      setModalOpen(false);
      showToast(t('save'));
    } catch {
      showToast(t('actionFailed'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={remedyName}
        subtitle={`${t('potenciesCount')}: ${variants.length} · ${t('totalStock')}: ${totalQty}`}
        dir={lang === 'ur' ? 'rtl' : 'ltr'}
        onBack={() => navigateTo('/pharmacy')}
        actions={
          !isReceptionist && (
            <Button
              title={t('addPotency')}
              aria-label={t('addPotency')}
              className="min-w-[44px] min-h-[44px] !px-0 sm:!px-4"
              onClick={openAddPotency}
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">{t('addPotency')}</span>
            </Button>
          )
        }
      />

      <SingleSurface>
        {variants.length === 0 ? (
          <EmptyState
            icon={Pill}
            title={t('noResults')}
            action={
              <Button variant="secondary" onClick={() => navigateTo('/pharmacy')}>
                {t('back')}
              </Button>
            }
          />
        ) : (
          <div className="divide-y divide-[var(--border-hairline)]">
            {variants.map(v => {
              const qtyVal = parseNonNegativeNumber(v.qty, 0);
              const reorderVal = parseNonNegativeNumber(v.reorderLevel, 5);
              const isOut = qtyVal <= 0;
              const isLow = !isOut && qtyVal <= reorderVal;
              const expiryInfo = getExpiryStatus(v.expiryDate);
              return (
                <div
                  key={v.id}
                  className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="tabular-nums text-base font-bold brand-text">{v.potency}</span>
                      {v.shelf && (
                        <Badge tone="brand">{t('shelfLocation')}: {v.shelf}</Badge>
                      )}
                      <Badge tone={isOut ? 'danger' : isLow ? 'warning' : 'success'}>
                        {isOut
                          ? t('outOfStockBadge')
                          : isLow
                          ? t('lowStockBadge')
                          : t('inStockBadge')}
                      </Badge>
                      {expiryInfo && (expiryInfo.level === 'expired' || expiryInfo.level === 'expiring') && (
                        <Badge tone={expiryInfo.level === 'expired' ? 'danger' : 'warning'}>
                          {t('expiryDate')}: {v.expiryDate}
                        </Badge>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {v.form} · {t('reorderLevel')}: {reorderVal} · {formatPKR(v.unitPrice)}
                      {v.batchNo ? ` · ${t('batchNo')}: ${v.batchNo}` : ''}
                      {v.expiryDate && expiryInfo?.level === 'ok'
                        ? ` · ${t('expiryDate')}: ${v.expiryDate}`
                        : ''}
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 w-full sm:w-auto flex-nowrap">
                    {!isReceptionist ? (
                      <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 overflow-hidden shrink-0">
                        <button
                          type="button"
                          disabled={isSaving || qtyVal <= 0}
                          onClick={() => handleQuickAdjust(v, -1)}
                          title={`${t('stockQty')} -1`}
                          aria-label={`${t('stockQty')} -1`}
                          className="touch-target min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="text-sm font-bold px-3 text-slate-900 dark:text-white tabular-nums">
                          {qtyVal}
                        </span>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleQuickAdjust(v, 1)}
                          title={`${t('stockQty')} +1`}
                          aria-label={`${t('stockQty')} +1`}
                          className="touch-target min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <span className="tabular-nums text-sm font-bold px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800">
                        {t('stockQty')}: {qtyVal}
                      </span>
                    )}
                    {!isReceptionist && (
                      <div className="flex items-center gap-1.5 ps-2 sm:ps-3 border-s border-slate-200 dark:border-slate-700 shrink-0 flex-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditVariant(v)}
                          title={t('edit')}
                          aria-label={t('edit')}
                          className="touch-target min-w-[44px] min-h-[44px] px-0 sm:px-3 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-600 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <Pencil className="w-4 h-4" />
                          <span className="hidden sm:inline">{t('edit')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(v)}
                          title={t('delete')}
                          aria-label={t('delete')}
                          className="touch-target min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SingleSurface>

      <FullScreenForm
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t('editRemedy') : t('addPotency')}
        subtitle={remedyName}
        isDirty={isDirty}
        footer={({ requestClose }) => (
          <>
            <Button variant="secondary" onClick={requestClose} disabled={isSaving}>
              {t('cancel')}
            </Button>
            <Button
              type="submit"
              form="remedy-variant-form"
              loading={isSaving}
              disabled={dupWarning}
            >
              {isSaving ? t('saving') : t('saveChanges')}
            </Button>
          </>
        )}
      >
        <form id="remedy-variant-form" onSubmit={handleSave} className="space-y-4">
          {dupWarning && (
            <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
              {t('duplicateWarning')}
            </p>
          )}
          <RemedyVariantFields form={form} setForm={setForm} t={t} />
        </form>
      </FullScreenForm>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget || isSaving) return;
          setIsSaving(true);
          try {
            await deleteMedicine(deleteTarget.id);
            setDeleteTarget(null);
            showToast(t('deleteSuccess'));
          } catch {
            showToast(t('actionFailed'), 'error');
          } finally {
            setIsSaving(false);
          }
        }}
        title={t('confirmDelete')}
        description={deleteTarget ? `${remedyName} ${deleteTarget.potency}` : ''}
        confirmLabel={t('delete')}
        cancelLabel={t('cancel')}
        loading={isSaving}
      />
    </div>
  );
}
