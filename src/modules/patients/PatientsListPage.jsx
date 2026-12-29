import React, { useState, useMemo, useEffect } from 'react';
import { Users, Plus, Search, ChevronRight, ChevronLeft } from 'lucide-react';
import { useClinic } from '../../context/ClinicContext.jsx';
import { navigateTo } from '../../services/router.js';
import { normalizePhoneDigits } from '../../domain/index.js';
import {
  SingleSurface,
  PageHeader,
  Button,
  Badge,
  FullScreenForm,
  FilterChip,
  Field,
  EmptyState,
  inputClass
} from '../../design-system/primitives.jsx';

const buildPatientFormState = initial => ({
  name: initial?.name || '',
  guardian: initial?.guardian || '',
  age: initial?.age || '',
  gender: initial?.gender || 'Male',
  phone: initial?.phone || '',
  address: initial?.address || '',
  careType: initial?.careType || 'opd',
  allergies: initial?.allergies || '',
  medicalHistory: initial?.medicalHistory || ''
});

export function PatientFormModal({ open, onClose, initial = null, onSaved, zIndexClass = 'z-[60]' }) {
  const { patients, savePatient, authRole, lang, showToast, t } = useClinic();
  const isReceptionist = authRole === 'receptionist';
  const [form, setForm] = useState(() => buildPatientFormState(initial));
  const [initialSnapshot, setInitialSnapshot] = useState(() => buildPatientFormState(initial));
  const [isSaving, setIsSaving] = useState(false);
  const [nameError, setNameError] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [autoLinkFamily, setAutoLinkFamily] = useState(true);

  React.useEffect(() => {
    if (open) {
      const next = buildPatientFormState(initial);
      setForm(next);
      setInitialSnapshot(next);
      setNameError('');
      setPhoneError('');
      setAutoLinkFamily(true);
    }
  }, [open, initial]);

  const isDirty = useMemo(
    () =>
      form.name !== initialSnapshot.name ||
      form.guardian !== initialSnapshot.guardian ||
      form.age !== initialSnapshot.age ||
      form.gender !== initialSnapshot.gender ||
      form.phone !== initialSnapshot.phone ||
      form.address !== initialSnapshot.address ||
      form.careType !== initialSnapshot.careType ||
      form.allergies !== initialSnapshot.allergies ||
      form.medicalHistory !== initialSnapshot.medicalHistory,
    [form, initialSnapshot]
  );

  const phoneByDigits = useMemo(() => {
    const map = new Map();
    patients.forEach(p => {
      if (!p || p.id === initial?.id) return;
      const d = normalizePhoneDigits(p.phone).slice(-10);
      if (d.length === 10 && !map.has(d)) map.set(d, p);
    });
    return map;
  }, [patients, initial?.id]);

  const phoneMatch = useMemo(() => {
    const digits = normalizePhoneDigits(form.phone).slice(-10);
    if (digits.length < 10) return null;
    return phoneByDigits.get(digits) || null;
  }, [form.phone, phoneByDigits]);

  const handleSubmit = async e => {
    e.preventDefault();
    if (isSaving) return;
    if (!form.name.trim()) {
      setNameError(lang === 'ur' ? 'مریض کا نام لازمی ہے' : 'Patient name is required');
      return;
    }
    setNameError('');
    const digits = normalizePhoneDigits(form.phone);
    if (form.phone.trim() && digits.length < 10) {
      setPhoneError(t('invalidPhone'));
      return;
    }
    setPhoneError('');
    setIsSaving(true);
    try {
      const extraLinks = !initial && phoneMatch && autoLinkFamily
        ? [{ patientId: phoneMatch.id, name: phoneMatch.name, relationship: 'Family' }]
        : (initial?.familyLinks || []);
      const saved = await savePatient({ ...(initial || {}), ...form, name: form.name.trim(), familyLinks: extraLinks });
      showToast(initial ? t('update') : t('addPatient'));
      onClose();
      if (onSaved) onSaved(saved);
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
      title={initial ? t('editPatient') : t('addPatient')}
      subtitle={initial ? `${initial.name} · ${initial.id}` : ''}
      isDirty={isDirty}
      zIndexClass={zIndexClass}
      maxWidth="max-w-xl"
      footer={({ requestClose }) => (
        <>
          <Button variant="secondary" onClick={requestClose} disabled={isSaving}>
            {t('cancel')}
          </Button>
          <Button type="submit" form="patient-editor-form" loading={isSaving}>
            {isSaving ? t('saving') : t('save')}
          </Button>
        </>
      )}
    >
      <form id="patient-editor-form" noValidate onSubmit={handleSubmit} className="space-y-4">
        <div className="grid sm:grid-cols-2 items-end gap-4">
          <Field label={t('patientName')} error={nameError}>
            <input
              type="text"
              autoComplete="name"
              enterKeyHint="next"
              value={form.name}
              onChange={e => {
                setForm(f => ({ ...f, name: e.target.value }));
                if (nameError) setNameError('');
              }}
              className={inputClass}
            />
          </Field>
          <Field label={t('guardianName')}>
            <input
              type="text"
              enterKeyHint="next"
              value={form.guardian}
              onChange={e => setForm(f => ({ ...f, guardian: e.target.value }))}
              className={inputClass}
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 items-end gap-3">
          <Field label={t('age')}>
            <input
              type="text"
              inputMode="text"
              enterKeyHint="next"
              placeholder="28 / 6m"
              value={form.age}
              onChange={e => setForm(f => ({ ...f, age: e.target.value }))}
              className={inputClass}
            />
          </Field>
          <Field label={t('gender')}>
            <select
              value={form.gender}
              onChange={e => setForm(f => ({ ...f, gender: e.target.value }))}
              className={inputClass}
            >
              <option value="Male">{t('male')}</option>
              <option value="Female">{t('female')}</option>
              <option value="Other">{t('other')}</option>
            </select>
          </Field>
          <Field label={t('patientType')}>
            <select
              value={form.careType}
              onChange={e => setForm(f => ({ ...f, careType: e.target.value }))}
              className={inputClass}
            >
              <option value="opd">{t('opdType')}</option>
              <option value="chronic">{t('chronicType')}</option>
            </select>
          </Field>
        </div>

        <div className="grid sm:grid-cols-2 items-end gap-4">
          <Field label={t('phone')} error={phoneError}>
            <input
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              enterKeyHint="next"
              dir="ltr"
              value={form.phone}
              onChange={e => {
                setPhoneError('');
                setForm(f => ({ ...f, phone: e.target.value }));
              }}
              placeholder="03XX-XXXXXXX"
              className={inputClass}
            />
          </Field>
          <Field label={t('address')}>
            <input
              type="text"
              autoComplete="street-address"
              enterKeyHint="next"
              value={form.address}
              onChange={e => setForm(f => ({ ...f, address: e.target.value }))}
              className={inputClass}
            />
          </Field>
        </div>

        {!initial && phoneMatch && (
          <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900 space-y-2 text-xs">
            <div className="font-semibold text-sky-900 dark:text-sky-200">
              {t('duplicatePhoneNotice')}: {phoneMatch.name} ({phoneMatch.id})
            </div>
            <label className="min-h-[44px] inline-flex items-center gap-2 cursor-pointer text-sky-800 dark:text-sky-300">
              <input
                type="checkbox"
                checked={autoLinkFamily}
                onChange={e => setAutoLinkFamily(e.target.checked)}
                className="w-4 h-4 rounded"
              />
              <span>{t('autoLinkFamily')}</span>
            </label>
          </div>
        )}

        {!isReceptionist && (
          <>
            <Field label={t('allergies')}>
              <input
                type="text"
                enterKeyHint="next"
                value={form.allergies}
                onChange={e => setForm(f => ({ ...f, allergies: e.target.value }))}
                className={inputClass}
              />
            </Field>

            <Field label={t('medicalHistory')}>
              <textarea
                rows={3}
                value={form.medicalHistory}
                onChange={e => setForm(f => ({ ...f, medicalHistory: e.target.value }))}
                className={inputClass}
              />
            </Field>
          </>
        )}
      </form>
    </FullScreenForm>
  );
}

export default function PatientsListPage() {
  const { patients, visitCountByPatient, lang, t } = useClinic();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [addOpen, setAddOpen] = useState(false);
  const [pageSize, setPageSize] = useState(25);

  useEffect(() => {
    setPageSize(25);
  }, [query, filter, sortBy]);

  const ArrowIcon = lang === 'ur' ? ChevronLeft : ChevronRight;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qDigits = normalizePhoneDigits(query);
    return patients
      .filter(p => {
        if (filter !== 'all' && (p.careType || 'opd') !== filter) return false;
        if (!q) return true;
        if (
          String(p.name || '').toLowerCase().includes(q) ||
          String(p.id || '').toLowerCase().includes(q) ||
          String(p.phone || '').includes(q) ||
          String(p.guardian || '').toLowerCase().includes(q) ||
          String(p.address || '').toLowerCase().includes(q)
        ) {
          return true;
        }
        if (qDigits.length >= 3) {
          return normalizePhoneDigits(p.phone).includes(qDigits);
        }
        return false;
      })
      .sort((a, b) => {
        if (sortBy === 'name') {
          return String(a.name || '').localeCompare(String(b.name || ''));
        }
        if (sortBy === 'id') {
          return String(a.id || '').localeCompare(String(b.id || ''));
        }
        return Number(b.updatedAt || 0) - Number(a.updatedAt || 0);
      });
  }, [patients, query, filter, sortBy]);

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('patientsTitle')}
        dir={lang === 'ur' ? 'rtl' : 'ltr'}
        onBack={() => navigateTo('/dashboard')}
        actions={
          <Button
            onClick={() => setAddOpen(true)}
            title={t('addPatient')}
            aria-label={t('addPatient')}
            className="min-w-[44px] min-h-[44px] !px-0 sm:!px-4"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">{t('addPatient')}</span>
          </Button>
        }
      />

      <SingleSurface>
        <div className="p-4 sm:px-6 flex flex-col sm:flex-row gap-3 sm:items-center justify-between border-b border-[var(--border-hairline)]">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5" />
            <input
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder={t('searchPlaceholder')}
              className={`${inputClass} ps-10`}
            />
          </div>

          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0 flex-1">
              {[
                { id: 'all', label: t('all') },
                { id: 'opd', label: t('opdType') },
                { id: 'chronic', label: t('chronicType') }
              ].map(tab => (
                <FilterChip
                  key={tab.id}
                  active={filter === tab.id}
                  label={tab.label}
                  onClick={() => setFilter(tab.id)}
                />
              ))}
            </div>
            <select
              value={sortBy}
              onChange={e => setSortBy(e.target.value)}
              aria-label={t('sort') || (lang === 'ur' ? 'ترتیب' : 'Sort')}
              className={`${inputClass} w-auto shrink-0 max-w-[130px] sm:max-w-none min-h-[44px] text-sm`}
            >
              <option value="newest">{lang === 'ur' ? 'تازہ ترین' : 'Newest'}</option>
              <option value="name">{t('sortByName')}</option>
              <option value="id">{lang === 'ur' ? 'آئی ڈی' : 'ID'}</option>
            </select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={Users}
            title={t('noResults')}
            action={
              <Button onClick={() => setAddOpen(true)}>
                <Plus className="w-4 h-4" />
                <span>{t('addPatient')}</span>
              </Button>
            }
          />
        ) : (
          <div className="divide-y divide-[var(--border-hairline)]">
            {filtered.slice(0, pageSize).map(p => {
              const visitCount = visitCountByPatient.get(p.id) || 0;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => navigateTo(`/patients/${encodeURIComponent(p.id)}`)}
                  className="w-full min-h-[64px] px-4 sm:px-6 py-3 flex items-center justify-between gap-3 text-start hover:bg-slate-50 dark:hover:bg-slate-800/50 transition"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded-md brand-soft-bg">
                        {p.id}
                      </span>
                      <span className="text-base font-bold text-slate-900 dark:text-white truncate">
                        {p.name}
                      </span>
                      <Badge tone={p.careType === 'chronic' ? 'warning' : 'neutral'}>
                        {p.careType === 'chronic' ? t('chronicType') : t('opdType')}
                      </Badge>
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      {[p.guardian, p.age, p.phone].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {visitCount} {lang === 'ur' ? 'معائنے' : visitCount === 1 ? 'visit' : 'visits'}
                    </span>
                    <ArrowIcon className="w-4 h-4 text-slate-400" />
                  </div>
                </button>
              );
            })}
            {filtered.length > pageSize && (
              <div className="p-4 text-center">
                <Button variant="secondary" size="sm" onClick={() => setPageSize(s => s + 25)}>
                  {t('loadMore')} ({filtered.length - pageSize})
                </Button>
              </div>
            )}
          </div>
        )}
      </SingleSurface>

      <PatientFormModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onSaved={p => navigateTo(`/patients/${encodeURIComponent(p.id)}`)}
      />
    </div>
  );
}
