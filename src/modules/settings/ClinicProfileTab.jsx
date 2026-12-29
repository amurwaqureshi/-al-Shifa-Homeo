import React from 'react';
import { Save } from 'lucide-react';
import { useVirtualKeyboard } from '../../hooks/useVirtualKeyboard.js';
import {
  isDirectThermalSupported,
  connectThermalPrinter,
  disconnectThermalPrinter
} from '../../services/printer.js';
import { POTENCY_OPTIONS } from '../../services/seed.js';
import {
  Button,
  Field,
  SearchSelect,
  inputClass
} from '../../design-system/primitives.jsx';

export default function ClinicProfileTab({
  clinicForm,
  setClinicForm,
  weeklySchedule,
  setWeeklySchedule,
  connectedPrinter,
  setConnectedPrinter,
  onSaveClinic,
  isSaving = false,
  isDirty = false,
  setIsDirty,
  lang,
  showToast,
  t
}) {
  const thermalSupported = isDirectThermalSupported();
  const { isKeyboardOpen } = useVirtualKeyboard();

  const hasInvalidScheduleRow = (weeklySchedule || []).some(row => {
    const mode = row.mode || (row.id === 'sun' ? 'appointment' : 'open');
    if (mode !== 'open') return false;
    const openTime = row.openTime || '16:00';
    const closeTime = row.closeTime || '20:00';
    return closeTime <= openTime;
  });

  const handleSubmit = e => {
    e.preventDefault();
    if (hasInvalidScheduleRow) {
      showToast(`${t('closingTime')} > ${t('openingTime')}`, 'error');
      return;
    }
    onSaveClinic(e);
  };

  return (
    <form id="clinic-profile-form" onSubmit={handleSubmit} className="space-y-6 max-w-3xl">
      <div className="grid sm:grid-cols-2 gap-4 items-end">
        <Field label={t('clinicIdentity')}>
          <input
            type="text"
            value={clinicForm.clinicName}
            onChange={e => {
              setIsDirty(true);
              setClinicForm(f => ({ ...f, clinicName: e.target.value }));
            }}
            className={inputClass}
          />
        </Field>
        <Field label={t('clinicSubtitleLabel')}>
          <input
            type="text"
            value={clinicForm.clinicSubtitle}
            onChange={e => {
              setIsDirty(true);
              setClinicForm(f => ({ ...f, clinicSubtitle: e.target.value }));
            }}
            className={inputClass}
          />
        </Field>
      </div>
      <div className="grid sm:grid-cols-3 gap-4 items-end">
        <Field label={t('nchReg')}>
          <input
            type="text"
            value={clinicForm.nch}
            onChange={e => {
              setIsDirty(true);
              setClinicForm(f => ({ ...f, nch: e.target.value }));
            }}
            className={inputClass}
          />
        </Field>
        <Field label={t('phone')}>
          <input
            type="tel"
            dir="ltr"
            value={clinicForm.phone}
            onChange={e => {
              setIsDirty(true);
              setClinicForm(f => ({ ...f, phone: e.target.value }));
            }}
            className={inputClass}
          />
        </Field>
        <Field label={t('consultationFee')}>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            value={clinicForm.defaultFee}
            onChange={e => {
              setIsDirty(true);
              setClinicForm(f => ({ ...f, defaultFee: e.target.value }));
            }}
            className={inputClass}
          />
        </Field>
      </div>
      <Field label={t('address')}>
        <input
          type="text"
          value={clinicForm.address}
          onChange={e => {
            setIsDirty(true);
            setClinicForm(f => ({ ...f, address: e.target.value }));
          }}
          className={inputClass}
        />
      </Field>
      <div className="grid sm:grid-cols-2 gap-4 pt-3 border-t border-[var(--border-hairline)]">
        <div className="space-y-3 p-3.5 rounded-xl border border-[var(--border-hairline)] bg-slate-50/40 dark:bg-slate-900/30">
          <Field label={`${t('doctorsProfiles')} #1`}>
            <input
              type="text"
              value={clinicForm.doc1Name}
              onChange={e => {
                setIsDirty(true);
                setClinicForm(f => ({ ...f, doc1Name: e.target.value }));
              }}
              className={inputClass}
            />
          </Field>
          <Field label={t('doc1TitleLabel')}>
            <input
              type="text"
              value={clinicForm.doc1Title || ''}
              onChange={e => {
                setIsDirty(true);
                setClinicForm(f => ({ ...f, doc1Title: e.target.value }));
              }}
              className={inputClass}
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
            <Field label={t('doc1Deg1Label')}>
              <input
                type="text"
                value={clinicForm.doc1Degrees1 || ''}
                onChange={e => {
                  setIsDirty(true);
                  setClinicForm(f => ({ ...f, doc1Degrees1: e.target.value }));
                }}
                className={inputClass}
              />
            </Field>
            <Field label={t('doc1Deg2Label')}>
              <input
                type="text"
                value={clinicForm.doc1Degrees2 || ''}
                onChange={e => {
                  setIsDirty(true);
                  setClinicForm(f => ({ ...f, doc1Degrees2: e.target.value }));
                }}
                className={inputClass}
              />
            </Field>
          </div>
        </div>
        <div className="space-y-3 p-3.5 rounded-xl border border-[var(--border-hairline)] bg-slate-50/40 dark:bg-slate-900/30">
          <Field label={`${t('doctorsProfiles')} #2`}>
            <input
              type="text"
              value={clinicForm.doc2Name}
              onChange={e => {
                setIsDirty(true);
                setClinicForm(f => ({ ...f, doc2Name: e.target.value }));
              }}
              className={inputClass}
            />
          </Field>
          <Field label={t('doc2TitleLabel')}>
            <input
              type="text"
              value={clinicForm.doc2Title || ''}
              onChange={e => {
                setIsDirty(true);
                setClinicForm(f => ({ ...f, doc2Title: e.target.value }));
              }}
              className={inputClass}
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
            <Field label={t('doc2Deg1Label')}>
              <input
                type="text"
                value={clinicForm.doc2Degrees1 || ''}
                onChange={e => {
                  setIsDirty(true);
                  setClinicForm(f => ({ ...f, doc2Degrees1: e.target.value }));
                }}
                className={inputClass}
              />
            </Field>
            <Field label={t('doc2Deg2Label')}>
              <input
                type="text"
                value={clinicForm.doc2Degrees2 || ''}
                onChange={e => {
                  setIsDirty(true);
                  setClinicForm(f => ({ ...f, doc2Degrees2: e.target.value }));
                }}
                className={inputClass}
              />
            </Field>
          </div>
        </div>
      </div>

      <div className="grid sm:grid-cols-3 gap-4 items-end">
        <Field label={t('activeDoctorOnPad')}>
          <select
            value={clinicForm.activeDoctor}
            onChange={e => {
              setIsDirty(true);
              setClinicForm(f => ({ ...f, activeDoctor: e.target.value }));
            }}
            className={inputClass}
          >
            <option value="both">{t('bothDoctors')}</option>
            <option value="doc1">{clinicForm.doc1Name || 'Doctor #1'}</option>
            <option value="doc2">{clinicForm.doc2Name || 'Doctor #2'}</option>
          </select>
        </Field>
        <Field label={t('potency')}>
          <SearchSelect
            value={clinicForm.defaultPotency}
            onChange={val => {
              setIsDirty(true);
              setClinicForm(f => ({ ...f, defaultPotency: val }));
            }}
            options={POTENCY_OPTIONS}
            allowCustom={true}
            compact={true}
            placeholder={t('potency')}
          />
        </Field>
        <Field label={t('padTimingsUrduLabel')}>
          <input
            type="text"
            dir="rtl"
            value={clinicForm.timingsUrdu}
            onChange={e => {
              setIsDirty(true);
              setClinicForm(f => ({ ...f, timingsUrdu: e.target.value }));
            }}
            className={`${inputClass} font-urdu-ui`}
          />
        </Field>
      </div>

      {thermalSupported && (
        <div className="p-4 rounded-xl border border-[var(--border-hairline)] bg-slate-50/60 dark:bg-slate-900/40 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {t('thermalPrinterTitle')}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {connectedPrinter
                  ? `${t('printerConnected')} ${connectedPrinter}`
                  : t('printerNotConnected')}
              </p>
            </div>
            {connectedPrinter ? (
              <Button
                size="sm"
                variant="dangerOutline"
                onClick={async () => {
                  await disconnectThermalPrinter();
                  setConnectedPrinter('');
                }}
              >
                {t('disconnectPrinter')}
              </Button>
            ) : (
              <Button
                size="sm"
                variant="secondary"
                onClick={async () => {
                  const res = await connectThermalPrinter();
                  if (res?.ok) {
                    setConnectedPrinter(res.name);
                    showToast(`${t('printerConnected')} ${res.name}`);
                  } else if (!res?.cancelled) {
                    showToast(res?.error || t('actionFailed'), 'error');
                  }
                }}
              >
                {t('connectThermalPrinter')}
              </Button>
            )}
          </div>
          <Field label={t('thermalPaperWidthLabel')} className="max-w-xs">
            <select
              value={clinicForm.thermalPaperWidth || '80mm'}
              onChange={e => {
                setIsDirty(true);
                setClinicForm(f => ({ ...f, thermalPaperWidth: e.target.value }));
              }}
              className={inputClass}
            >
              <option value="80mm">80mm (Standard POS)</option>
              <option value="58mm">58mm (Compact POS)</option>
            </select>
          </Field>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-5 pt-1">
        <label className="min-h-[44px] inline-flex items-center gap-2.5 text-sm font-medium cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(clinicForm.autoCreateInvoice)}
            onChange={e => {
              setIsDirty(true);
              setClinicForm(f => ({ ...f, autoCreateInvoice: e.target.checked }));
            }}
            className="w-5 h-5 rounded"
          />
          <span>{t('autoCreateInvoiceLabel')}</span>
        </label>
        <label className="min-h-[44px] inline-flex items-center gap-2.5 text-sm font-medium cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(clinicForm.defaultPreprinted)}
            onChange={e => {
              setIsDirty(true);
              setClinicForm(f => ({ ...f, defaultPreprinted: e.target.checked }));
            }}
            className="w-5 h-5 rounded"
          />
          <span>{t('preprintedPad')}</span>
        </label>
      </div>

      <div className="space-y-3 pt-4 border-t border-[var(--border-hairline)]">
        <h2 className="text-base font-bold">{t('weeklyScheduleTitle')}</h2>
        <div className="space-y-2">
          {weeklySchedule.map((row, idx) => {
            const mode = row.mode || (row.id === 'sun' ? 'appointment' : 'open');
            const openTime = row.openTime || '16:00';
            const closeTime = row.closeTime || '20:00';
            const isTimeInvalid = mode === 'open' && closeTime <= openTime;
            const updateRow = patch => {
              setIsDirty(true);
              setWeeklySchedule(prev =>
                prev.map((x, i) => (i === idx ? { ...x, ...patch } : x))
              );
            };
            return (
              <div
                key={row.id || idx}
                className={`p-3 rounded-xl border space-y-2 md:space-y-0 md:grid md:grid-cols-12 md:gap-2.5 md:items-center ${
                  isTimeInvalid
                    ? 'border-red-300 dark:border-red-800 bg-red-50/40 dark:bg-red-950/20'
                    : 'border-[var(--border-hairline)] bg-slate-50/50 dark:bg-slate-900/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2 md:contents">
                  <span className="md:col-span-3 text-sm font-bold text-slate-800 dark:text-slate-200 shrink-0">
                    {lang === 'ur' ? row.dayUr || row.day : row.dayEn || row.day}
                  </span>
                  <div className="w-40 sm:w-44 md:w-auto md:col-span-3">
                    <select
                      value={mode}
                      onChange={e => updateRow({ mode: e.target.value, openTime, closeTime })}
                      className={`${inputClass} text-base sm:text-sm`}
                    >
                      <option value="open">{t('scheduleOpen')}</option>
                      <option value="appointment">{t('scheduleAppointment')}</option>
                      <option value="closed">{t('scheduleClosed')}</option>
                    </select>
                  </div>
                </div>
                {mode === 'open' ? (
                  <>
                    <div className="grid grid-cols-2 items-end gap-2 md:contents">
                      <label className="md:col-span-3 flex flex-col justify-end gap-1 md:flex-row md:items-center md:gap-1.5 min-w-0">
                        <span className="block text-[11px] font-medium text-slate-500 shrink-0 truncate">
                          {t('openingTime')}
                        </span>
                        <input
                          type="time"
                          dir="ltr"
                          value={openTime}
                          onChange={e =>
                            updateRow({ mode: 'open', openTime: e.target.value, closeTime })
                          }
                          className={`${inputClass} text-base sm:text-sm`}
                        />
                      </label>
                      <label className="md:col-span-3 flex flex-col justify-end gap-1 md:flex-row md:items-center md:gap-1.5 min-w-0">
                        <span className="block text-[11px] font-medium text-slate-500 shrink-0 truncate">
                          {t('closingTime')}
                        </span>
                        <input
                          type="time"
                          dir="ltr"
                          value={closeTime}
                          onChange={e =>
                            updateRow({ mode: 'open', openTime, closeTime: e.target.value })
                          }
                          className={`${inputClass} text-base sm:text-sm`}
                        />
                      </label>
                    </div>
                    {isTimeInvalid && (
                      <div className="md:col-span-12 text-xs font-medium text-red-600 dark:text-red-400">
                        {t('closingTime')} &gt; {t('openingTime')}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="hidden md:block md:col-span-6 text-xs font-medium text-slate-500 px-2">
                    {mode === 'closed' ? t('scheduleClosed') : t('scheduleAppointment')}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <Button type="submit" loading={isSaving} disabled={hasInvalidScheduleRow}>
        <Save className="w-4 h-4" />
        <span>{isSaving ? t('saving') : t('saveChanges')}</span>
      </Button>

      {isDirty && !isKeyboardOpen && (
        <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] lg:bottom-4 z-30 flex items-center justify-between gap-3 p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-lg">
          <span className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 truncate">
            {t('unsavedChangesTitle') || 'Unsaved changes'}
          </span>
          <Button
            type="submit"
            size="sm"
            loading={isSaving}
            disabled={hasInvalidScheduleRow}
            className="shrink-0"
          >
            <Save className="w-4 h-4" />
            <span>{isSaving ? t('saving') : t('saveChanges')}</span>
          </Button>
        </div>
      )}
    </form>
  );
}
