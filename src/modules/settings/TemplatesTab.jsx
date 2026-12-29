import React, { useState, useMemo, useRef } from 'react';
import { Plus, Trash2, Save, Pencil } from 'lucide-react';
import {
  DEFAULT_WHATSAPP_TEMPLATES,
  POTENCY_OPTIONS,
  DOSE_FORM_OPTIONS,
  TIMING_OPTIONS,
  DURATION_OPTIONS,
  createBlankRxRow
} from '../../services/seed.js';
import {
  Button,
  Badge,
  Field,
  FullScreenForm,
  ConfirmDialog,
  SearchSelect,
  inputClass
} from '../../design-system/primitives.jsx';

export default function TemplatesTab({
  authRole,
  rxTemplates,
  medicines = [],
  catalogRemedies = [],
  saveRxTemplatesList,
  waTemplates,
  setWaTemplates,
  onSaveWaTemplates,
  isSaving = false,
  setIsDirty,
  showToast,
  t
}) {
  const [tplOpen, setTplOpen] = useState(false);
  const [editingTpl, setEditingTpl] = useState(null);
  const [tplForm, setTplForm] = useState({
    name: '',
    symptoms: '',
    notes: '',
    meds: [createBlankRxRow('30C')]
  });
  const [confirmDeleteTpl, setConfirmDeleteTpl] = useState(null);
  const [isTplSaving, setIsTplSaving] = useState(false);
  const initialSnapshotRef = useRef('');

  const medicineNameOptions = useMemo(() => {
    const set = new Set();
    (medicines || []).forEach(m => {
      const n = String(m?.name || '').trim();
      if (n) set.add(n);
    });
    (catalogRemedies || []).forEach(r => {
      const n = typeof r === 'string' ? r : r?.name;
      if (n && String(n).trim()) set.add(String(n).trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [medicines, catalogRemedies]);

  const visibleTemplates = useMemo(
    () => (rxTemplates || []).filter(tpl => tpl && !tpl._deleted),
    [rxTemplates]
  );

  const isTplDirty = tplOpen && JSON.stringify(tplForm) !== initialSnapshotRef.current;

  const openNewTemplate = () => {
    setEditingTpl(null);
    const next = { name: '', symptoms: '', notes: '', meds: [createBlankRxRow('30C')] };
    initialSnapshotRef.current = JSON.stringify(next);
    setTplForm(next);
    setTplOpen(true);
  };

  const openEditTemplate = tpl => {
    setEditingTpl(tpl);
    const next = {
      name: tpl.name || '',
      symptoms: tpl.symptoms || '',
      notes: tpl.notes || '',
      meds:
        Array.isArray(tpl.meds) && tpl.meds.length > 0
          ? tpl.meds.map(m => ({ ...m }))
          : [createBlankRxRow('30C')]
    };
    initialSnapshotRef.current = JSON.stringify(next);
    setTplForm(next);
    setTplOpen(true);
  };

  const handleAddTemplate = async e => {
    e.preventDefault();
    if (!tplForm.name.trim() || isTplSaving) return;
    setIsTplSaving(true);
    try {
      const now = Date.now();
      const cleanMeds = (tplForm.meds || []).filter(m => m && m.name && m.name.trim());
      const entry = {
        ...(editingTpl || {}),
        id: editingTpl?.id || `tpl_${now}`,
        name: tplForm.name.trim(),
        symptoms: tplForm.symptoms.trim(),
        notes: tplForm.notes.trim(),
        meds: cleanMeds,
        updatedAt: now
      };
      const next = editingTpl
        ? (rxTemplates || []).map(x => (x && x.id === editingTpl.id ? entry : x))
        : [...(rxTemplates || []), entry];
      await saveRxTemplatesList(next);
      setTplOpen(false);
      showToast(t('save'));
    } catch {
      showToast(t('actionFailed'), 'error');
    } finally {
      setIsTplSaving(false);
    }
  };

  const handleDeleteTemplate = async tplId => {
    const now = Date.now();
    const next = (rxTemplates || []).map(x =>
      x && x.id === tplId ? { ...x, _deleted: true, deletedAt: now, updatedAt: now } : x
    );
    await saveRxTemplatesList(next);
  };

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold truncate">{t('rxTemplates')}</h2>
          <Button
            size="sm"
            title={t('addTemplate')}
            aria-label={t('addTemplate')}
            className="min-w-[44px] min-h-[44px] !px-0 sm:!px-3.5 shrink-0"
            onClick={openNewTemplate}
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">{t('addTemplate')}</span>
          </Button>
        </div>
        <div className="divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)] rounded-xl">
          {visibleTemplates.length === 0 ? (
            <p className="p-6 text-sm text-slate-500 text-center">{t('noResults')}</p>
          ) : (
            visibleTemplates.map(tpl => {
              const medList = Array.isArray(tpl.meds)
                ? tpl.meds.filter(m => m && m.name && m.name.trim())
                : [];
              const previewNames = medList
                .slice(0, 3)
                .map(m => `${m.name.trim()}${m.potency ? ` ${m.potency}` : ''}`)
                .join(', ');
              const extraCount = Math.max(0, medList.length - 3);
              return (
                <div key={tpl.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {tpl.name}
                      </span>
                      <Badge tone="brand">
                        {medList.length} {t('templateMeds')}
                      </Badge>
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      {tpl.symptoms || '—'}
                    </div>
                    {previewNames && (
                      <div className="text-xs text-slate-600 dark:text-slate-400 truncate">
                        {previewNames}
                        {extraCount > 0 ? ` +${extraCount} ${t('more')}` : ''}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1 flex-nowrap shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditTemplate(tpl)}
                      title={t('edit')}
                      aria-label={t('edit')}
                      className="touch-target min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteTpl(tpl)}
                      title={t('delete')}
                      aria-label={t('delete')}
                      className="touch-target min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {authRole === 'owner_doctor' && (
        <div className="space-y-3 pt-4 border-t border-[var(--border-hairline)]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold truncate">{t('whatsappTemplatesTitle')}</h2>
            <Button
              size="sm"
              title={t('saveChanges')}
              aria-label={t('saveChanges')}
              className="min-w-[44px] min-h-[44px] !px-0 sm:!px-3.5 shrink-0"
              onClick={onSaveWaTemplates}
              loading={isSaving}
            >
              <Save className="w-4 h-4" />
              <span className="hidden sm:inline">{isSaving ? t('saving') : t('saveChanges')}</span>
            </Button>
          </div>
          <div className="grid sm:grid-cols-2 gap-4 items-end">
            {Object.keys(DEFAULT_WHATSAPP_TEMPLATES).map(key => (
              <Field key={key} label={t(`waTpl_${key}`)}>
                <textarea
                  rows={3}
                  value={waTemplates[key] || ''}
                  onChange={e => {
                    setIsDirty?.(true);
                    setWaTemplates(prev => ({ ...prev, [key]: e.target.value }));
                  }}
                  className={inputClass}
                />
              </Field>
            ))}
          </div>
        </div>
      )}

      {/* Add / Edit Rx Template FullScreenForm with Medicine Builder */}
      <FullScreenForm
        open={tplOpen}
        onClose={() => setTplOpen(false)}
        title={editingTpl ? t('editTemplate') : t('addTemplate')}
        maxWidth="max-w-2xl"
        isDirty={isTplDirty}
        footer={({ requestClose }) => (
          <>
            <Button variant="secondary" onClick={requestClose} disabled={isTplSaving}>
              {t('cancel')}
            </Button>
            <Button
              type="submit"
              form="rx-template-form"
              loading={isTplSaving}
              disabled={!tplForm.name.trim()}
            >
              {isTplSaving ? t('saving') : t('saveChanges')}
            </Button>
          </>
        )}
      >
        <form id="rx-template-form" onSubmit={handleAddTemplate} className="space-y-4">
          <Field label={t('templateName')}>
            <input
              type="text"
              required
              value={tplForm.name}
              onChange={e => setTplForm(f => ({ ...f, name: e.target.value }))}
              className={inputClass}
            />
          </Field>
          <div className="grid sm:grid-cols-2 gap-3 items-end">
            <Field label={t('chiefComplaints')}>
              <textarea
                rows={2}
                value={tplForm.symptoms}
                onChange={e => setTplForm(f => ({ ...f, symptoms: e.target.value }))}
                className={inputClass}
              />
            </Field>
            <Field label={t('dietaryAdvice')}>
              <textarea
                rows={2}
                value={tplForm.notes}
                onChange={e => setTplForm(f => ({ ...f, notes: e.target.value }))}
                className={inputClass}
              />
            </Field>
          </div>
          <div className="space-y-2.5">
            <div className="text-sm font-bold text-slate-800 dark:text-slate-200">
              {t('templateMeds')}
            </div>
            {(tplForm.meds || []).map((m, idx) => (
              <div
                key={idx}
                className="p-3 rounded-xl border border-[var(--border-hairline)] bg-slate-50/50 dark:bg-slate-900/40 space-y-2"
              >
                <div className="flex items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <SearchSelect
                      value={m.name || ''}
                      onChange={val =>
                        setTplForm(f => ({
                          ...f,
                          meds: f.meds.map((row, i) =>
                            i === idx ? { ...row, name: val } : row
                          )
                        }))
                      }
                      options={medicineNameOptions}
                      allowCustom={true}
                      compact={true}
                      placeholder={t('remedyName')}
                    />
                  </div>
                  {(tplForm.meds || []).length > 1 && (
                    <button
                      type="button"
                      title={t('delete')}
                      aria-label={t('delete')}
                      onClick={() =>
                        setTplForm(f => ({
                          ...f,
                          meds: f.meds.filter((_, i) => i !== idx)
                        }))
                      }
                      className="touch-target min-w-[44px] min-h-[44px] shrink-0 inline-flex items-center justify-center rounded-xl text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
                  <Field label={t('potency')}>
                    <SearchSelect
                      value={m.potency ?? ''}
                      onChange={val =>
                        setTplForm(f => ({
                          ...f,
                          meds: f.meds.map((row, i) =>
                            i === idx ? { ...row, potency: val } : row
                          )
                        }))
                      }
                      options={POTENCY_OPTIONS}
                      allowCustom={true}
                      compact={true}
                      placeholder={t('potency')}
                    />
                  </Field>
                  <Field label={t('frequency')}>
                    <SearchSelect
                      value={m.timing ?? ''}
                      onChange={val =>
                        setTplForm(f => ({
                          ...f,
                          meds: f.meds.map((row, i) =>
                            i === idx ? { ...row, timing: val } : row
                          )
                        }))
                      }
                      options={TIMING_OPTIONS}
                      allowCustom={true}
                      compact={true}
                      placeholder={t('frequency')}
                    />
                  </Field>
                  <Field label={t('duration')}>
                    <SearchSelect
                      value={m.duration ?? ''}
                      onChange={val =>
                        setTplForm(f => ({
                          ...f,
                          meds: f.meds.map((row, i) =>
                            i === idx ? { ...row, duration: val } : row
                          )
                        }))
                      }
                      options={DURATION_OPTIONS}
                      allowCustom={true}
                      compact={true}
                      placeholder={t('duration')}
                    />
                  </Field>
                  <Field label={t('dosage')}>
                    <SearchSelect
                      value={m.doseForm ?? ''}
                      onChange={val =>
                        setTplForm(f => ({
                          ...f,
                          meds: f.meds.map((row, i) =>
                            i === idx ? { ...row, doseForm: val } : row
                          )
                        }))
                      }
                      options={DOSE_FORM_OPTIONS}
                      allowCustom={true}
                      compact={true}
                      placeholder={t('dosage')}
                    />
                  </Field>
                </div>
              </div>
            ))}
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                setTplForm(f => ({
                  ...f,
                  meds: [...(f.meds || []), createBlankRxRow('30C')]
                }))
              }
            >
              <Plus className="w-4 h-4" />
              <span>{t('addMedicine')}</span>
            </Button>
          </div>
        </form>
      </FullScreenForm>

      {/* Confirm Template Delete */}
      <ConfirmDialog
        open={Boolean(confirmDeleteTpl)}
        onClose={() => setConfirmDeleteTpl(null)}
        onConfirm={async () => {
          if (!confirmDeleteTpl || isTplSaving) return;
          setIsTplSaving(true);
          try {
            await handleDeleteTemplate(confirmDeleteTpl.id);
            setConfirmDeleteTpl(null);
            showToast(t('deleteSuccess'));
          } catch {
            showToast(t('actionFailed'), 'error');
          } finally {
            setIsTplSaving(false);
          }
        }}
        title={t('confirmDelete')}
        description={confirmDeleteTpl?.name || ''}
        confirmLabel={t('delete')}
        cancelLabel={t('cancel')}
        loading={isTplSaving}
      />
    </div>
  );
}
