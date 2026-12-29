import React, { useState, useRef, useMemo } from 'react';
import { Save, Download, Upload, RotateCcw, Trash2 } from 'lucide-react';
import { loadUserLocalCache } from '../../services/firebase.js';
import { localDateStr } from '../../domain/index.js';
import {
  Button,
  Field,
  ConfirmDialog,
  inputClass
} from '../../design-system/primitives.jsx';

function isValidBackupPayload(parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
  const recognizedKeys = ['patients', 'visits', 'medicines', 'bills', 'expenses', 'rxTemplates', 'settings'];
  const hasAnyRecognized = recognizedKeys.some(k => k in parsed);
  if (!hasAnyRecognized) return false;
  const arrayKeys = ['patients', 'visits', 'medicines', 'bills', 'expenses', 'rxTemplates'];
  for (const k of arrayKeys) {
    if (k in parsed && parsed[k] !== undefined && !Array.isArray(parsed[k])) return false;
  }
  if ('settings' in parsed && parsed.settings !== undefined && (typeof parsed.settings !== 'object' || Array.isArray(parsed.settings))) {
    return false;
  }
  return true;
}

function TrashSection({
  items,
  col,
  getTitle,
  getSubtitle,
  getDeleteLabel,
  isMonoTitle = false,
  isMonoSubtitle = false,
  authRole,
  busyId,
  onRestore,
  onRequestPermDelete,
  t
}) {
  return items.map(item => {
    const key = `${col}:${item.id}`;
    const isRowBusy = busyId === key;
    return (
      <div key={item.id} className="p-3.5 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className={`text-sm font-bold truncate ${isMonoTitle ? 'font-mono' : ''}`}>
            {getTitle(item)}
          </div>
          <div className={`text-xs text-slate-500 truncate ${isMonoSubtitle ? 'font-mono' : ''}`}>
            {getSubtitle(item)}
          </div>
        </div>
        <div className="flex items-center gap-1.5 flex-nowrap shrink-0">
          <Button
            size="sm"
            variant="secondary"
            title={t('restoreRecord')}
            aria-label={t('restoreRecord')}
            className="min-w-[44px] min-h-[44px] !px-0 sm:!px-3.5"
            loading={isRowBusy}
            disabled={Boolean(busyId) && !isRowBusy}
            onClick={() => onRestore(col, item)}
          >
            {!isRowBusy && <RotateCcw className="w-4 h-4" />}
            <span className="hidden sm:inline">{t('restoreRecord')}</span>
          </Button>
          {authRole === 'owner_doctor' && (
            <Button
              size="sm"
              variant="dangerOutline"
              title={t('deletePermanently')}
              aria-label={t('deletePermanently')}
              className="min-w-[44px] min-h-[44px] !px-0 sm:!px-3.5"
              disabled={Boolean(busyId)}
              onClick={() =>
                onRequestPermDelete({
                  col,
                  id: item.id,
                  label: getDeleteLabel(item)
                })
              }
            >
              <Trash2 className="w-4 h-4" />
              <span className="hidden sm:inline">{t('deletePermanently')}</span>
            </Button>
          )}
        </div>
      </div>
    );
  });
}

export default function SecurityDataTab({
  user,
  workspaceUid,
  authRole,
  isPinEnabled = false,
  settings,
  patients,
  visits,
  medicines,
  bills,
  expenses,
  rxTemplates,
  deletedPatients,
  deletedMedicines,
  deletedVisits,
  deletedBills,
  appearanceDraft,
  setAppearanceDraft,
  pinError,
  isSaving,
  onSaveAppearanceAndSecurity,
  importBackupJson,
  restoreDeletedRecord,
  permanentlyDelete,
  saveExpensesList,
  saveRxTemplatesList,
  updateSettings,
  getCacheUsage,
  setIsDirty,
  showToast,
  t
}) {
  const fileInputRef = useRef(null);
  const [pendingRestore, setPendingRestore] = useState(null);
  const [permDeleteTarget, setPermDeleteTarget] = useState(null);
  const [isDataBusy, setIsDataBusy] = useState(false);
  const [restoringKey, setRestoringKey] = useState('');

  const isOwner = authRole === 'owner_doctor';

  const rawTrashMeta = useMemo(() => {
    const rawCache = loadUserLocalCache(workspaceUid || user?.uid) || {};
    const rawExpenses = Array.isArray(rawCache.expenses) ? rawCache.expenses : [];
    const rawTemplates = Array.isArray(rawCache.rxTemplates) ? rawCache.rxTemplates : [];
    const rawOrders = Array.isArray(settings?.stockOrders) ? settings.stockOrders : [];
    const rawSuppliers = Array.isArray(settings?.suppliers) ? settings.suppliers : [];
    const rawStaff = Array.isArray(settings?.staffAccounts) ? settings.staffAccounts : [];
    return {
      rawExpenses,
      rawTemplates,
      rawOrders,
      rawSuppliers,
      rawStaff,
      deletedExpenses: isOwner ? rawExpenses.filter(x => x && x._deleted) : [],
      deletedTemplates: rawTemplates.filter(x => x && x._deleted),
      deletedOrders: isOwner ? rawOrders.filter(x => x && x._deleted) : [],
      deletedSuppliers: isOwner ? rawSuppliers.filter(x => x && x._deleted) : [],
      deletedStaff: isOwner ? rawStaff.filter(x => x && x._deleted) : []
    };
  }, [workspaceUid, user?.uid, settings, expenses, rxTemplates, isOwner]);

  const handleDownloadBackup = () => {
    const payload = {
      version: '1.1.0',
      exportedAt: new Date().toISOString(),
      user,
      settings,
      patients,
      visits,
      medicines,
      bills,
      expenses,
      rxTemplates
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `al-shifa-backup-${localDateStr()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(t('backupDownloaded'));
  };

  const handleRestoreBackup = async e => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!isValidBackupPayload(parsed)) {
        showToast(t('actionFailed'), 'error');
        return;
      }
      setPendingRestore(parsed);
    } catch {
      showToast(t('actionFailed'), 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleRestoreTrashItem = async (col, record) => {
    const key = `${col}:${record.id}`;
    if (restoringKey || isDataBusy) return;
    setRestoringKey(key);
    try {
      const res = await restoreDeletedRecord(col, record);
      showToast(res?.restoredParent ? t('parentPatientAlsoRestored') : t('recordRestored'));
    } catch {
      showToast(t('actionFailed'), 'error');
    } finally {
      setRestoringKey('');
    }
  };

  const handleRestoreMetaTrash = async (kind, record) => {
    const key = `meta:${kind}:${record.id}`;
    if (restoringKey || isDataBusy) return;
    setRestoringKey(key);
    try {
      const now = Date.now();
      const restoreItem = list =>
        list.map(x =>
          x && x.id === record.id
            ? { ...x, _deleted: false, deletedAt: null, updatedAt: now }
            : x
        );
      if (kind === 'expenses' && saveExpensesList) {
        await saveExpensesList(restoreItem(rawTrashMeta.rawExpenses));
      } else if (kind === 'rxTemplates' && saveRxTemplatesList) {
        await saveRxTemplatesList(restoreItem(rawTrashMeta.rawTemplates));
      } else if (kind === 'stockOrders' && updateSettings) {
        await updateSettings({ stockOrders: restoreItem(rawTrashMeta.rawOrders) });
      } else if (kind === 'suppliers' && updateSettings) {
        await updateSettings({ suppliers: restoreItem(rawTrashMeta.rawSuppliers) });
      } else if (kind === 'staffAccounts' && updateSettings) {
        await updateSettings({ staffAccounts: restoreItem(rawTrashMeta.rawStaff) });
      }
      showToast(t('recordRestored'));
    } catch {
      showToast(t('actionFailed'), 'error');
    } finally {
      setRestoringKey('');
    }
  };

  const usage = getCacheUsage ? getCacheUsage() : { cacheBytes: 0, limitBytes: 5 * 1024 * 1024 };
  const kb = Math.max(1, Math.round((usage.cacheBytes || 0) / 1024));
  const limitKb = Math.round((usage.limitBytes || 5 * 1024 * 1024) / 1024);
  const pct = Math.min(100, Math.round((kb / limitKb) * 100));

  const hasDeleted =
    deletedPatients.length > 0 ||
    deletedMedicines.length > 0 ||
    deletedVisits.length > 0 ||
    deletedBills.length > 0 ||
    rawTrashMeta.deletedExpenses.length > 0 ||
    rawTrashMeta.deletedTemplates.length > 0 ||
    rawTrashMeta.deletedOrders.length > 0 ||
    rawTrashMeta.deletedSuppliers.length > 0 ||
    rawTrashMeta.deletedStaff.length > 0;

  return (
    <div className="space-y-6 max-w-3xl">
      <form onSubmit={onSaveAppearanceAndSecurity} className="space-y-6">
        <div className="space-y-3">
          <h2 className="text-base font-bold">{t('colorPalette')}</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {[
              { id: 'teal', label: t('paletteTeal'), swatch: '#0f766e' },
              { id: 'navy', label: t('paletteNavy'), swatch: '#1b1f5c' },
              { id: 'emerald', label: t('paletteEmerald'), swatch: '#047857' },
              { id: 'slate', label: t('paletteSlate'), swatch: '#334155' }
            ].map(p => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setIsDirty(true);
                  setAppearanceDraft(d => ({ ...d, theme: p.id }));
                }}
                className={`min-h-[48px] px-3 rounded-xl border text-sm font-semibold flex items-center gap-2 ${
                  appearanceDraft.theme === p.id
                    ? 'brand-border brand-soft-bg'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <span
                  className="w-4 h-4 rounded-full shrink-0"
                  style={{ backgroundColor: p.swatch }}
                />
                <span className="truncate">{p.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 items-end pt-4 border-t border-[var(--border-hairline)]">
          <Field label={t('languageLabel')}>
            <select
              value={appearanceDraft.language}
              onChange={e => {
                setIsDirty(true);
                setAppearanceDraft(d => ({ ...d, language: e.target.value }));
              }}
              className={inputClass}
            >
              <option value="en">English</option>
              <option value="ur">اردو</option>
            </select>
          </Field>
          <Field label={t('appearanceMode')}>
            <select
              value={appearanceDraft.colorMode}
              onChange={e => {
                setIsDirty(true);
                setAppearanceDraft(d => ({ ...d, colorMode: e.target.value }));
              }}
              className={inputClass}
            >
              <option value="light">{t('lightMode')}</option>
              <option value="dark">{t('darkMode')}</option>
            </select>
          </Field>
        </div>

        <div className="space-y-3 pt-4 border-t border-[var(--border-hairline)]">
          <h2 className="text-base font-bold">{t('pinLockTitle')}</h2>
          <label className="min-h-[44px] inline-flex items-center gap-2.5 text-sm font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={appearanceDraft.pinEnabled}
              onChange={e => {
                setIsDirty(true);
                setAppearanceDraft(d => ({ ...d, pinEnabled: e.target.checked }));
              }}
              className="w-5 h-5 rounded"
            />
            <span>{t('enablePinLock')}</span>
          </label>
          {appearanceDraft.pinEnabled && (
            <div className="grid grid-cols-2 items-end gap-3 max-w-lg">
              <Field label={t('pinCodeLabel')} error={pinError}>
                <input
                  type="password"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="new-password"
                  enterKeyHint="next"
                  maxLength={6}
                  value={appearanceDraft.pinCode}
                  onChange={e => {
                    setIsDirty(true);
                    setAppearanceDraft(d => ({ ...d, pinCode: e.target.value }));
                  }}
                  placeholder={isPinEnabled ? t('leaveBlankKeepPin') : '1234'}
                  className={`${inputClass} font-mono`}
                />
              </Field>
              <Field label={t('confirmPinPlaceholder')}>
                <input
                  type="password"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="new-password"
                  enterKeyHint="done"
                  maxLength={6}
                  value={appearanceDraft.confirmPin || ''}
                  onChange={e => {
                    setIsDirty(true);
                    setAppearanceDraft(d => ({ ...d, confirmPin: e.target.value }));
                  }}
                  placeholder={t('confirmPinPlaceholder')}
                  className={`${inputClass} font-mono`}
                />
              </Field>
            </div>
          )}
        </div>

        <Button type="submit" loading={isSaving}>
          <Save className="w-4 h-4" />
          <span>{isSaving ? t('saving') : t('saveChanges')}</span>
        </Button>
      </form>

      {authRole === 'owner_doctor' && (
        <div className="pt-4 border-t border-[var(--border-hairline)] space-y-3">
          <h2 className="text-base font-bold">{t('backupTitle')}</h2>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={handleDownloadBackup}>
              <Download className="w-4 h-4" />
              <span>{t('downloadBackup')}</span>
            </Button>
            <Button variant="secondary" onClick={() => fileInputRef.current?.click()}>
              <Upload className="w-4 h-4" />
              <span>{t('restoreBackup')}</span>
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              aria-label={`${t('restoreBackup')} (.json)`}
              onChange={handleRestoreBackup}
              className="hidden"
            />
          </div>
        </div>
      )}

      <div className="p-3.5 rounded-xl border border-[var(--border-hairline)] bg-slate-50/60 dark:bg-slate-900/40 space-y-1.5">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
          <span>{t('cacheUsageLabel')}</span>
          <span className="font-mono" dir="ltr">
            {kb} KB / {limitKb} KB ({pct}%)
          </span>
        </div>
        <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full rounded-full bg-emerald-600 transition-all"
            style={{ width: `${Math.max(2, pct)}%` }}
          />
        </div>
      </div>

      <div className="pt-4 border-t border-[var(--border-hairline)] space-y-3">
        <h2 className="text-base font-bold">{t('trashTitle')}</h2>
        {!hasDeleted ? (
          <p className="text-sm text-slate-500">{t('noDeletedRecords')}</p>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)] rounded-xl">
            <TrashSection
              items={deletedPatients}
              col="patients"
              getTitle={p => p.name}
              getSubtitle={p => p.id}
              getDeleteLabel={p => `${p.name} (${p.id})`}
              isMonoSubtitle={true}
              authRole={authRole}
              busyId={restoringKey}
              onRestore={handleRestoreTrashItem}
              onRequestPermDelete={setPermDeleteTarget}
              t={t}
            />
            <TrashSection
              items={deletedVisits}
              col="visits"
              getTitle={v => `${v.patientName || v.patientId} · ${v.date}`}
              getSubtitle={() => t('visitDetailTitle')}
              getDeleteLabel={v => `${v.patientName || v.patientId} (${v.date})`}
              authRole={authRole}
              busyId={restoringKey}
              onRestore={handleRestoreTrashItem}
              onRequestPermDelete={setPermDeleteTarget}
              t={t}
            />
            <TrashSection
              items={deletedBills}
              col="bills"
              getTitle={b => `${b.id} · ${b.patientName || b.patientId}`}
              getSubtitle={() => t('tabBilling')}
              getDeleteLabel={b => `${b.id} · ${b.patientName || b.patientId}`}
              isMonoTitle={true}
              authRole={authRole}
              busyId={restoringKey}
              onRestore={handleRestoreTrashItem}
              onRequestPermDelete={setPermDeleteTarget}
              t={t}
            />
            <TrashSection
              items={deletedMedicines}
              col="medicines"
              getTitle={m => `${m.name} ${m.potency || ''}`.trim()}
              getSubtitle={() => t('tabRemedies')}
              getDeleteLabel={m => `${m.name} ${m.potency || ''}`.trim()}
              authRole={authRole}
              busyId={restoringKey}
              onRestore={handleRestoreTrashItem}
              onRequestPermDelete={setPermDeleteTarget}
              t={t}
            />
            {[
              {
                kind: 'expenses',
                label: t('trashExpenses'),
                items: rawTrashMeta.deletedExpenses,
                getTitle: x => `${x.title || '—'}${x.date ? ` · ${x.date}` : ''}`
              },
              {
                kind: 'rxTemplates',
                label: t('trashTemplates'),
                items: rawTrashMeta.deletedTemplates,
                getTitle: x => x.name || '—'
              },
              {
                kind: 'stockOrders',
                label: t('trashOrders'),
                items: rawTrashMeta.deletedOrders,
                getTitle: x => `${x.supplierName || '—'}${x.date ? ` · ${x.date}` : ''}`
              },
              {
                kind: 'suppliers',
                label: t('trashSuppliers'),
                items: rawTrashMeta.deletedSuppliers,
                getTitle: x => x.name || '—'
              },
              {
                kind: 'staffAccounts',
                label: t('trashStaff'),
                items: rawTrashMeta.deletedStaff,
                getTitle: x => `${x.name || x.email || '—'}${x.email ? ` (${x.email})` : ''}`
              }
            ].flatMap(group =>
              group.items.map(item => {
                const key = `meta:${group.kind}:${item.id}`;
                const isRowBusy = restoringKey === key;
                return (
                  <div
                    key={key}
                    className="p-3.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold truncate">{group.getTitle(item)}</div>
                      <div className="text-xs text-slate-500 truncate">{group.label}</div>
                    </div>
                    <div className="flex items-center gap-1.5 flex-nowrap shrink-0">
                      <Button
                        size="sm"
                        variant="secondary"
                        title={t('restoreRecord')}
                        aria-label={t('restoreRecord')}
                        className="min-w-[44px] min-h-[44px] !px-0 sm:!px-3.5"
                        loading={isRowBusy}
                        disabled={Boolean(restoringKey) && !isRowBusy}
                        onClick={() => handleRestoreMetaTrash(group.kind, item)}
                      >
                        {!isRowBusy && <RotateCcw className="w-4 h-4" />}
                        <span className="hidden sm:inline">{t('restoreRecord')}</span>
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Confirm Restore Backup */}
      <ConfirmDialog
        open={Boolean(pendingRestore)}
        onClose={() => setPendingRestore(null)}
        onConfirm={async () => {
          if (!pendingRestore || isDataBusy) return;
          setIsDataBusy(true);
          try {
            const ok = await importBackupJson(pendingRestore);
            setPendingRestore(null);
            if (ok) showToast(t('backupRestored'));
            else showToast(t('actionFailed'), 'error');
          } catch {
            showToast(t('actionFailed'), 'error');
          } finally {
            setIsDataBusy(false);
          }
        }}
        title={t('confirmRestoreTitle')}
        description={
          pendingRestore
            ? `${t('confirmRestoreDesc')} (${t('navPatients')}: ${(pendingRestore.patients || []).length}, ${t('tabVisits')}: ${(pendingRestore.visits || []).length}, ${t('tabRemedies')}: ${(pendingRestore.medicines || []).length}, ${t('tabBilling')}: ${(pendingRestore.bills || []).length})`
            : ''
        }
        confirmLabel={t('restoreBackup')}
        cancelLabel={t('cancel')}
        tone="warning"
        loading={isDataBusy}
      />

      {/* Confirm Permanent Delete (Owner Doctor Only) */}
      <ConfirmDialog
        open={Boolean(permDeleteTarget)}
        onClose={() => setPermDeleteTarget(null)}
        onConfirm={async () => {
          if (!permDeleteTarget || isDataBusy) return;
          setIsDataBusy(true);
          try {
            const ok = await permanentlyDelete(permDeleteTarget.col, permDeleteTarget.id);
            setPermDeleteTarget(null);
            if (ok) showToast(t('recordPermanentlyDeleted'));
            else showToast(t('actionFailed'), 'error');
          } catch {
            showToast(t('actionFailed'), 'error');
          } finally {
            setIsDataBusy(false);
          }
        }}
        title={t('confirmPermanentDeleteTitle')}
        description={
          permDeleteTarget
            ? `${permDeleteTarget.label} — ${t('confirmPermanentDeleteMsg')}`
            : ''
        }
        confirmLabel={t('deletePermanently')}
        cancelLabel={t('cancel')}
        tone="danger"
        loading={isDataBusy}
      />
    </div>
  );
}
