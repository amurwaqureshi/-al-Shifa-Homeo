import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  MessageCircle,
  Search,
  Stethoscope,
  Calendar,
  CheckCircle2,
  ListOrdered
} from 'lucide-react';
import { useClinic } from '../../context/ClinicContext.jsx';
import { navigateTo, canRoleAccessRoute } from '../../services/router.js';
import {
  nowTimeStr,
  DEFAULT_WHATSAPP_TEMPLATES,
  renderWhatsAppTemplate
} from '../../services/seed.js';
import {
  localDateStr,
  normalizePhoneDigits,
  DEFAULT_CLINIC_NAME,
  DEFAULT_DOCTOR_NAME
} from '../../domain/index.js';
import { normalizeWhatsAppPhone } from '../../services/exportShare.js';
import {
  SingleSurface,
  PageHeader,
  Badge,
  EmptyState,
  Button,
  ActionMenu,
  FullScreenForm,
  QuickDateButtons,
  ConfirmDialog,
  Field,
  FilterChip,
  inputClass
} from '../../design-system/primitives.jsx';

function getRelativeDaysLabel(targetDateStr, todayStr, lang = 'en') {
  if (!targetDateStr || !todayStr || targetDateStr === todayStr) return '';
  const a = new Date(`${todayStr}T00:00:00`);
  const b = new Date(`${targetDateStr}T00:00:00`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return '';
  const diffDays = Math.round((b.getTime() - a.getTime()) / 86400000);
  if (diffDays < 0) {
    const abs = Math.abs(diffDays);
    return lang === 'ur' ? `${abs} دن تاخیر` : `${abs}d overdue`;
  }
  if (diffDays > 0) {
    return lang === 'ur' ? `${diffDays} دن میں` : `in ${diffDays}d`;
  }
  return '';
}

export default function FollowUpsPage() {
  const {
    activeFollowUps,
    tokenQueue,
    saveVisit,
    saveTokenQueue,
    settings,
    authRole,
    lang,
    showToast,
    t
  } = useClinic();
  const [filter, setFilter] = useState('all');
  const [doctorFilter, setDoctorFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [nextDate, setNextDate] = useState('');
  const [dismissTarget, setDismissTarget] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const today = localDateStr();
  const isReceptionist = authRole === 'receptionist';
  const canEditVisit = canRoleAccessRoute(authRole, 'consultation');

  const doctorOptions = useMemo(() => {
    const names = new Set();
    if (settings?.doc1Name) names.add(settings.doc1Name);
    if (settings?.doc2Name) names.add(settings.doc2Name);
    (activeFollowUps || []).forEach(item => {
      if (item.doctorName) names.add(item.doctorName);
    });
    return Array.from(names);
  }, [settings?.doc1Name, settings?.doc2Name, activeFollowUps]);

  const doctorScopedItems = useMemo(() => {
    if (doctorFilter === 'all') return activeFollowUps || [];
    return (activeFollowUps || []).filter(item => item.doctorName === doctorFilter);
  }, [activeFollowUps, doctorFilter]);

  const bucketCounts = useMemo(() => {
    const counts = { all: doctorScopedItems.length, overdue: 0, today: 0, upcoming: 0 };
    for (const item of doctorScopedItems) {
      if (item.bucket === 'overdue') counts.overdue += 1;
      else if (item.bucket === 'today') counts.today += 1;
      else if (item.bucket === 'upcoming') counts.upcoming += 1;
    }
    return counts;
  }, [doctorScopedItems]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qDigits = normalizePhoneDigits(query);
    return doctorScopedItems
      .filter(item => filter === 'all' || item.bucket === filter)
      .filter(item => {
        if (!q) return true;
        if (
          String(item.patient?.name || '').toLowerCase().includes(q) ||
          String(item.patient?.phone || '').includes(q) ||
          String(item.patientId || '').toLowerCase().includes(q)
        ) {
          return true;
        }
        if (qDigits.length >= 3) {
          return normalizePhoneDigits(item.patient?.phone).includes(qDigits);
        }
        return false;
      });
  }, [doctorScopedItems, filter, query]);

  const handleQuickIssueToken = async item => {
    if (isSaving) return;
    const todayTokens = (tokenQueue || []).filter(q => q.date === today);
    const existingActive = todayTokens.find(
      q =>
        q.patientId === item.patientId &&
        (q.status === 'waiting' ||
          q.status === 'in_consultation' ||
          q.status === 'dispensing' ||
          q.status === 'skipped')
    );
    if (existingActive) {
      showToast(`${t('duplicateTokenWarning')} #${existingActive.tokenNo}`, 'warning');
      navigateTo('/queue');
      return;
    }
    setIsSaving(true);
    try {
      let storedSeq = 0;
      try {
        storedSeq = Number(localStorage.getItem(`alshifa_token_seq_${today}`) || 0);
      } catch {}
      const queueMax = todayTokens.reduce((max, q) => Math.max(max, Number(q.tokenNo || 0)), 0);
      const nextNo = Math.max(queueMax, storedSeq) + 1;
      const newEntry = {
        id: `tok_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        date: today,
        time: nowTimeStr(),
        tokenNo: nextNo,
        patientId: item.patientId,
        patientName: item.patient?.name || item.patientName || item.patientId,
        patientPhone: item.patient?.phone || '',
        doctorName: item.doctorName || settings?.doc1Name || DEFAULT_DOCTOR_NAME,
        reason: t('navFollowUps'),
        vitals: null,
        priority: false,
        status: 'waiting',
        updatedAt: Date.now()
      };
      await saveTokenQueue([...(tokenQueue || []), newEntry]);
      try {
        localStorage.setItem(`alshifa_token_seq_${today}`, String(nextNo));
      } catch {}
      showToast(`${t('tokenNumber')} #${nextNo}`);
      navigateTo('/queue');
    } catch {
      showToast(t('actionFailed'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveReschedule = async e => {
    e.preventDefault();
    if (!rescheduleTarget || !nextDate || isSaving) return;
    setIsSaving(true);
    try {
      const { bucket: _bucket, patient: _patient, ...cleanVisit } = rescheduleTarget;
      await saveVisit(
        { ...cleanVisit, followUpDate: nextDate, followUpDismissed: false },
        { autoInvoice: false }
      );
      setRescheduleTarget(null);
      setNextDate('');
      showToast(t('followUpRescheduledMsg'));
    } catch {
      showToast(t('actionFailed'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDismiss = async () => {
    if (!dismissTarget || isSaving) return;
    setIsSaving(true);
    try {
      const { bucket: _bucket, patient: _patient, ...cleanVisit } = dismissTarget;
      await saveVisit(
        { ...cleanVisit, followUpDismissed: true },
        { autoInvoice: false }
      );
      setDismissTarget(null);
      showToast(t('followUpDismissedMsg'));
    } catch {
      showToast(t('actionFailed'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('followUpsTitle')}
        dir={lang === 'ur' ? 'rtl' : 'ltr'}
        onBack={() => navigateTo('/dashboard')}
      />

      <SingleSurface>
        <div className="p-4 sm:px-6 flex flex-col gap-3 border-b border-[var(--border-hairline)]">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5" />
              <input
                type="search"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder={t('searchPlaceholder')}
                className={`${inputClass} ps-10`}
              />
            </div>
            {doctorOptions.length > 1 && (
              <select
                value={doctorFilter}
                onChange={e => setDoctorFilter(e.target.value)}
                aria-label={t('allDoctors')}
                className={`${inputClass} sm:w-auto sm:min-w-[180px]`}
              >
                <option value="all">{t('allDoctors')}</option>
                {doctorOptions.map(doc => (
                  <option key={doc} value={doc}>
                    {doc}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="flex flex-nowrap overflow-x-auto no-scrollbar items-center gap-1.5">
            {[
              { id: 'all', label: t('all'), count: bucketCounts.all },
              { id: 'overdue', label: t('overdue'), count: bucketCounts.overdue },
              { id: 'today', label: t('today'), count: bucketCounts.today },
              { id: 'upcoming', label: t('upcoming'), count: bucketCounts.upcoming }
            ].map(tab => (
              <FilterChip
                key={tab.id}
                active={filter === tab.id}
                label={tab.label}
                count={tab.count}
                onClick={() => setFilter(tab.id)}
              />
            ))}
          </div>
        </div>

        {items.length === 0 ? (
          <EmptyState icon={CalendarClock} title={t('noFollowUpsDue')} />
        ) : (
          <div className="divide-y divide-[var(--border-hairline)]">
            {items.map(item => {
              const waPhone = normalizeWhatsAppPhone(item.patient?.phone);
              const msg = renderWhatsAppTemplate(
                settings?.whatsappTemplates?.whatsappFollowUpTemplate ||
                  DEFAULT_WHATSAPP_TEMPLATES.whatsappFollowUpTemplate,
                {
                  patient: item.patient?.name || item.patientName || '',
                  clinic: settings?.clinicName || DEFAULT_CLINIC_NAME,
                  date: item.followUpDate
                }
              );
              const accent =
                item.bucket === 'overdue'
                  ? 'border-s-4 border-s-red-500 bg-red-50/15 dark:bg-red-950/10'
                  : item.bucket === 'today'
                  ? 'border-s-4 border-s-amber-500 bg-amber-50/15 dark:bg-amber-950/10'
                  : 'border-s-4 border-s-sky-500';
              const relDays = getRelativeDaysLabel(item.followUpDate, today, lang);
              const overflowItems = [
                canEditVisit && {
                  key: 'issue-token',
                  label: t('issueTokenQuick'),
                  icon: ListOrdered,
                  tone: 'brand',
                  disabled: isSaving,
                  onClick: () => handleQuickIssueToken(item)
                },
                !isReceptionist && {
                  key: 'reschedule',
                  label: t('rescheduleFollowUp'),
                  icon: Calendar,
                  onClick: () => {
                    setRescheduleTarget(item);
                    setNextDate(item.followUpDate && item.followUpDate >= today ? item.followUpDate : today);
                  }
                },
                waPhone && {
                  key: 'whatsapp',
                  label: t('sendReminder'),
                  icon: MessageCircle,
                  href: `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`,
                  external: true
                },
                !isReceptionist && {
                  key: 'dismiss',
                  label: t('dismissFollowUp'),
                  icon: CheckCircle2,
                  onClick: () => setDismissTarget(item)
                }
              ].filter(Boolean);
              return (
                <div
                  key={item.id}
                  className={`p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${accent}`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      navigateTo(`/patients/${encodeURIComponent(item.patientId)}`)
                    }
                    className="text-start min-w-0"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-bold text-slate-900 dark:text-white">
                        {item.patient?.name || item.patientName || item.patientId}
                      </span>
                      <Badge
                        tone={
                          item.bucket === 'overdue'
                            ? 'danger'
                            : item.bucket === 'today'
                            ? 'warning'
                            : 'info'
                        }
                      >
                        {t(item.bucket)}
                      </Badge>
                      {relDays && (
                        <span className="text-[11px] tabular-nums font-semibold text-slate-500 dark:text-slate-400">
                          ({relDays})
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                      {item.followUpDate}
                      {item.patient?.phone ? ` · ${item.patient.phone}` : ''}
                      {item.doctorName ? ` · ${item.doctorName}` : ''}
                    </div>
                  </button>

                  <div className="flex flex-nowrap items-center gap-1.5 shrink-0">
                    {canEditVisit ? (
                      <Button
                        size="sm"
                        onClick={() =>
                          navigateTo(`/consultation/new/${encodeURIComponent(item.patientId)}`)
                        }
                        title={t('newConsultation')}
                        aria-label={t('newConsultation')}
                        className="min-w-[44px] min-h-[44px] !px-0 sm:!px-3.5"
                      >
                        <Stethoscope className="w-4 h-4" />
                        <span className="hidden sm:inline">{t('newConsultation')}</span>
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        onClick={() => handleQuickIssueToken(item)}
                        disabled={isSaving}
                        title={t('issueTokenQuick')}
                        aria-label={t('issueTokenQuick')}
                        className="min-w-[44px] min-h-[44px] !px-0 sm:!px-3.5"
                      >
                        <ListOrdered className="w-4 h-4" />
                        <span className="hidden sm:inline">{t('issueTokenQuick')}</span>
                      </Button>
                    )}
                    <ActionMenu items={overflowItems} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SingleSurface>

      {/* Reschedule Follow-Up Full-Screen Form */}
      <FullScreenForm
        open={Boolean(rescheduleTarget)}
        onClose={() => {
          setRescheduleTarget(null);
          setNextDate('');
        }}
        title={t('rescheduleFollowUp')}
        subtitle={rescheduleTarget?.patient?.name || rescheduleTarget?.patientName || ''}
        isDirty={Boolean(rescheduleTarget && nextDate !== (rescheduleTarget.followUpDate || today))}
        maxWidth="max-w-lg"
        footer={({ requestClose }) => (
          <>
            <Button variant="secondary" onClick={requestClose} disabled={isSaving}>
              {t('cancel')}
            </Button>
            <Button type="submit" form="reschedule-followup-form" loading={isSaving}>
              {isSaving ? t('saving') : t('save')}
            </Button>
          </>
        )}
      >
        <form id="reschedule-followup-form" onSubmit={handleSaveReschedule} className="space-y-4">
          <div className="text-sm font-bold text-slate-900 dark:text-white">
            {rescheduleTarget?.patient?.name || rescheduleTarget?.patientName}
          </div>
          <Field label={t('followUpDate')}>
            <input
              type="date"
              required
              min={today}
              value={nextDate}
              onChange={e => setNextDate(e.target.value)}
              className={inputClass}
            />
            <QuickDateButtons onSelect={setNextDate} lang={lang} />
          </Field>
        </form>
      </FullScreenForm>

      {/* Dismiss Follow-Up Confirmation */}
      <ConfirmDialog
        open={Boolean(dismissTarget)}
        onClose={() => setDismissTarget(null)}
        onConfirm={handleConfirmDismiss}
        title={t('dismissFollowUp')}
        description={t('dismissFollowUpDesc')}
        confirmLabel={t('dismissFollowUp')}
        cancelLabel={t('cancel')}
        tone="warning"
        loading={isSaving}
      />
    </div>
  );
}
