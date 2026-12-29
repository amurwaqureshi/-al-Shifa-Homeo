import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Truck, Pencil, Trash2, Search, Phone, MessageCircle } from 'lucide-react';
import { useClinic } from '../../context/ClinicContext.jsx';
import { normalizePkWhatsAppPhone } from '../../domain/index.js';
import {
  Button,
  ActionMenu,
  FullScreenForm,
  ConfirmDialog,
  Field,
  EmptyState,
  inputClass
} from '../../design-system/primitives.jsx';

export default function SuppliersTab({ isReceptionist, triggerAdd, onClearTriggerAdd }) {
  const { suppliers, settings, updateSettings, showToast, t } = useClinic();
  const [query, setQuery] = useState('');
  const [supOpen, setSupOpen] = useState(false);
  const [editingSup, setEditingSup] = useState(null);
  const [supForm, setSupForm] = useState({ name: '', phone: '', city: '' });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const initialSnapshotRef = useRef('');

  const filteredSuppliers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      s =>
        String(s.name || '').toLowerCase().includes(q) ||
        String(s.city || '').toLowerCase().includes(q) ||
        String(s.phone || '').toLowerCase().includes(q)
    );
  }, [suppliers, query]);

  const isDirty = supOpen && JSON.stringify(supForm) !== initialSnapshotRef.current;

  const openAddSup = () => {
    setEditingSup(null);
    const next = { name: '', phone: '', city: '' };
    initialSnapshotRef.current = JSON.stringify(next);
    setSupForm(next);
    setSupOpen(true);
  };

  useEffect(() => {
    if (triggerAdd) {
      openAddSup();
      onClearTriggerAdd?.();
    }
  }, [triggerAdd, onClearTriggerAdd]);

  const openEditSup = s => {
    setEditingSup(s);
    const next = { name: s.name || '', phone: s.phone || '', city: s.city || '' };
    initialSnapshotRef.current = JSON.stringify(next);
    setSupForm(next);
    setSupOpen(true);
  };

  const handleSaveSupplier = async e => {
    e.preventDefault();
    const cleanName = supForm.name.trim();
    if (!cleanName || isSaving) return;
    const isDuplicate = suppliers.some(
      s =>
        s.id !== editingSup?.id &&
        String(s.name || '').trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (isDuplicate) {
      showToast(t('duplicateWarning'), 'error');
      return;
    }
    setIsSaving(true);
    try {
      const now = Date.now();
      const rawCustom = Array.isArray(settings?.suppliers) ? settings.suppliers.filter(Boolean) : [];
      const payload = {
        name: cleanName,
        phone: (supForm.phone || '').trim(),
        city: (supForm.city || '').trim()
      };

      let nextSuppliers;
      let patch = {};

      if (editingSup && !editingSup.isDefault) {
        nextSuppliers = rawCustom.map(s =>
          s.id === editingSup.id ? { ...s, ...payload, updatedAt: now } : s
        );
        patch = { suppliers: nextSuppliers };
      } else {
        nextSuppliers = [...rawCustom, { id: `sup_${now}`, ...payload, updatedAt: now }];
        patch = { suppliers: nextSuppliers };
        if (editingSup?.isDefault && editingSup.name) {
          patch.hiddenDefaultSuppliers = Array.from(
            new Set([...(settings?.hiddenDefaultSuppliers || []), editingSup.name])
          );
        }
      }

      await updateSettings(patch);
      setSupOpen(false);
      showToast(t('save'));
    } catch {
      showToast(t('actionFailed'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const deleteSupplierItem = async sup => {
    const now = Date.now();
    if (sup.isDefault) {
      const hidden = Array.from(new Set([...(settings?.hiddenDefaultSuppliers || []), sup.name]));
      await updateSettings({ hiddenDefaultSuppliers: hidden });
    } else {
      const rawCustom = Array.isArray(settings?.suppliers) ? settings.suppliers.filter(Boolean) : [];
      const nextCustom = rawCustom.map(s =>
        s.id === sup.id ? { ...s, _deleted: true, deletedAt: now, updatedAt: now } : s
      );
      await updateSettings({ suppliers: nextCustom });
    }
  };

  return (
    <div>
      {suppliers.length > 0 && (
        <div className="p-4 sm:px-6 border-b border-[var(--border-hairline)]">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5" />
            <input
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder={t('supplierName')}
              className={`${inputClass} ps-10`}
            />
          </div>
        </div>
      )}
      {filteredSuppliers.length === 0 ? (
        <EmptyState icon={Truck} title={t('noResults')} />
      ) : (
        <div className="divide-y divide-[var(--border-hairline)]">
          {filteredSuppliers.map(s => {
            const waPhone = normalizePkWhatsAppPhone(s.phone);
            const cleanTel = String(s.phone || '').replace(/[^\d+]/g, '');
            return (
              <div key={s.id} className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 dark:text-white break-words">
                    {s.name}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {[s.city, s.phone].filter(Boolean).join(' · ') || 'Pakistan'}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 flex-nowrap shrink-0">
                  {cleanTel ? (
                    <a
                      href={`tel:${cleanTel}`}
                      title={t('phone')}
                      aria-label={t('phone')}
                      className="touch-target min-w-[44px] min-h-[44px] px-0 sm:px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
                    >
                      <Phone className="w-4 h-4" />
                      <span className="hidden sm:inline">{t('phone')}</span>
                    </a>
                  ) : (
                    !isReceptionist && (
                      <Button
                        size="sm"
                        variant="secondary"
                        title={t('edit')}
                        aria-label={t('edit')}
                        className="min-w-[44px] min-h-[44px] !px-0 sm:!px-3.5"
                        onClick={() => openEditSup(s)}
                      >
                        <Pencil className="w-4 h-4" />
                        <span className="hidden sm:inline">{t('edit')}</span>
                      </Button>
                    )
                  )}
                  <ActionMenu
                    items={[
                      waPhone && {
                        key: 'whatsapp',
                        label: t('whatsapp'),
                        icon: MessageCircle,
                        href: `https://wa.me/${waPhone}`,
                        external: true,
                        tone: 'brand'
                      },
                      !isReceptionist &&
                        cleanTel && {
                          key: 'edit',
                          label: t('edit'),
                          icon: Pencil,
                          onClick: () => openEditSup(s)
                        },
                      !isReceptionist && {
                        key: 'delete',
                        label: t('delete'),
                        icon: Trash2,
                        tone: 'danger',
                        onClick: () => setDeleteTarget(s)
                      }
                    ]}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Supplier FullScreenForm */}
      <FullScreenForm
        open={supOpen}
        onClose={() => setSupOpen(false)}
        title={editingSup ? t('editSupplier') : t('addSupplier')}
        isDirty={isDirty}
        footer={({ requestClose }) => (
          <>
            <Button variant="secondary" onClick={requestClose} disabled={isSaving}>
              {t('cancel')}
            </Button>
            <Button
              type="submit"
              form="supplier-form"
              loading={isSaving}
              disabled={!supForm.name.trim()}
            >
              {isSaving ? t('saving') : t('save')}
            </Button>
          </>
        )}
      >
        <form id="supplier-form" onSubmit={handleSaveSupplier} className="space-y-4">
          <Field label={t('supplierName')}>
            <input
              type="text"
              required
              autoComplete="organization"
              enterKeyHint="next"
              value={supForm.name}
              onChange={e => setSupForm(f => ({ ...f, name: e.target.value }))}
              className={inputClass}
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <Field label={t('phone')}>
              <input
                type="tel"
                dir="ltr"
                autoComplete="tel"
                enterKeyHint="next"
                value={supForm.phone}
                onChange={e => setSupForm(f => ({ ...f, phone: e.target.value }))}
                className={inputClass}
              />
            </Field>
            <Field label={t('city')}>
              <input
                type="text"
                autoComplete="address-level2"
                enterKeyHint="done"
                value={supForm.city}
                onChange={e => setSupForm(f => ({ ...f, city: e.target.value }))}
                className={inputClass}
              />
            </Field>
          </div>
        </form>
      </FullScreenForm>

      {/* Confirm Delete Supplier */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget || isSaving) return;
          setIsSaving(true);
          try {
            await deleteSupplierItem(deleteTarget);
            setDeleteTarget(null);
            showToast(t('deleteSuccess'));
          } catch {
            showToast(t('actionFailed'), 'error');
          } finally {
            setIsSaving(false);
          }
        }}
        title={t('confirmDelete')}
        description={deleteTarget?.name || ''}
        confirmLabel={t('delete')}
        cancelLabel={t('cancel')}
        loading={isSaving}
      />
    </div>
  );
}
