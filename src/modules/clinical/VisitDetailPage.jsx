import React, { useMemo, useState } from 'react';
import { Pencil, FileText } from 'lucide-react';
import { useClinic } from '../../context/ClinicContext.jsx';
import { navigateTo, canRoleAccessRoute } from '../../services/router.js';
import {
  DEFAULT_WHATSAPP_TEMPLATES,
  renderWhatsAppTemplate,
  formatPKR
} from '../../services/seed.js';
import {
  buildExportFilename,
  DEFAULT_CLINIC_NAME,
  parseFirstNumeric,
  computeDiscountedFee,
  reconcileBillAmounts,
  formatRxLine
} from '../../domain/index.js';
import {
  SingleSurface,
  PageHeader,
  Button,
  Badge,
  CollapsibleSection,
  EmptyState
} from '../../design-system/primitives.jsx';
import PrescriptionPadViewer from './PrescriptionPadViewer.jsx';

export default function VisitDetailPage({ visitId }) {
  const { visits, patientsById, settings, authRole, lang, t } = useClinic();
  const [preprintedMode, setPreprintedMode] = useState(() => Boolean(settings?.defaultPreprinted));

  const visit = useMemo(() => visits.find(v => v.id === visitId), [visits, visitId]);
  const patient = useMemo(
    () => (visit ? patientsById.get(visit.patientId) : null),
    [patientsById, visit]
  );

  if (!visit) {
    return (
      <SingleSurface>
        <EmptyState
          icon={FileText}
          title={t('noResults')}
          action={
            <Button variant="secondary" onClick={() => navigateTo('/patients')}>
              {t('back')}
            </Button>
          }
        />
      </SingleSurface>
    );
  }

  const fileBase = buildExportFilename(
    'prescription',
    patient?.name || visit.patientName || patient?.id || visit.patientId,
    visit.date
  );
  const greeting = renderWhatsAppTemplate(
    settings?.whatsappTemplates?.whatsappPadGreeting || DEFAULT_WHATSAPP_TEMPLATES.whatsappPadGreeting,
    {
      patient: patient?.name || visit.patientName || '',
      clinic: settings?.clinicName || DEFAULT_CLINIC_NAME,
      date: visit.date,
      followUpDate: visit.followUpDate || ''
    }
  );

  const isDoctor = authRole !== 'receptionist';
  const vitals = visit.vitals || {};
  const wNum = parseFirstNumeric(vitals.weight);
  const hNum = parseFirstNumeric(vitals.heightCm);
  const bmi =
    wNum && hNum && hNum >= 30 && hNum <= 260 && wNum > 0 && wNum <= 400
      ? Number((wNum / ((hNum / 100) * (hNum / 100))).toFixed(1))
      : null;
  const hasVitals = Boolean(
    vitals.bp || vitals.pulse || vitals.temp || vitals.weight || vitals.bsr || vitals.heightCm
  );

  const grossFee = visit.grossFee !== undefined ? visit.grossFee : visit.fee || 0;
  const discountPct = visit.discountPercent || 0;
  const pricing = computeDiscountedFee(grossFee, discountPct);
  const paidRaw = visit.paidAmount !== undefined ? visit.paidAmount : visit.fee || 0;
  const reconciled = reconcileBillAmounts(pricing.netFee, paidRaw);

  const impressionTone =
    visit.impression === 'Better'
      ? 'success'
      : visit.impression === 'Aggravated'
      ? 'danger'
      : 'warning';

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('visitDetailTitle')}
        subtitle={`${patient?.name || visit.patientName || ''} · ${visit.date}`}
        dir={lang === 'ur' ? 'rtl' : 'ltr'}
        onBack={() =>
          navigateTo(
            visit.patientId ? `/patients/${encodeURIComponent(visit.patientId)}` : '/patients'
          )
        }
        actions={
          <div className="flex flex-nowrap items-center gap-1.5">
            <label
              title={t('preprintedPad')}
              className="min-h-[44px] px-2.5 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-[var(--surface-card)] inline-flex items-center gap-1.5 sm:gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer select-none whitespace-nowrap shrink-0"
            >
              <input
                type="checkbox"
                checked={preprintedMode}
                onChange={e => setPreprintedMode(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300"
              />
              <span className="sm:hidden">{lang === 'ur' ? 'پیڈ' : 'Pad'}</span>
              <span className="hidden sm:inline">{t('preprintedPad')}</span>
            </label>
            {canRoleAccessRoute(authRole, 'visit_edit') && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => navigateTo(`/visits/${encodeURIComponent(visit.id)}/edit`)}
                title={t('edit')}
                aria-label={t('edit')}
                className="min-w-[44px] min-h-[44px] !px-0 sm:!px-3.5 shrink-0"
              >
                <Pencil className="w-4 h-4" />
                <span className="hidden sm:inline">{t('edit')}</span>
              </Button>
            )}
          </div>
        }
      />

      {/* Collapsible Clinical / Medical Summary Panel */}
      <SingleSurface className="no-print">
        <CollapsibleSection title={t('quickSummary')} defaultOpen={false}>
          <div className="space-y-3 text-sm">
            {isDoctor && visit.impression && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {t('doctorImpression')}:
                </span>
                <Badge tone={impressionTone}>{visit.impression}</Badge>
              </div>
            )}

            {visit.symptoms && (
              <div>
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-0.5">
                  {t('symptoms')}
                </div>
                <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                  {visit.symptoms}
                </p>
              </div>
            )}

            {(visit.diagnosis || visit.findings) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {visit.diagnosis && (
                  <div>
                    <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-0.5">
                      {t('diagnosis')}
                    </div>
                    <p className="text-sm font-medium text-slate-900 dark:text-white whitespace-pre-wrap">
                      {visit.diagnosis}
                    </p>
                  </div>
                )}
                {visit.findings && (
                  <div>
                    <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-0.5">
                      {t('findings')}
                    </div>
                    <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                      {visit.findings}
                    </p>
                  </div>
                )}
              </div>
            )}

            {hasVitals && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 me-1">
                  {t('latestVitals')}:
                </span>
                {vitals.bp && <Badge tone="info">{t('bp')}: {vitals.bp}</Badge>}
                {vitals.pulse && <Badge tone="neutral">{t('pulse')}: {vitals.pulse}</Badge>}
                {vitals.temp && <Badge tone="neutral">{t('temp')}: {vitals.temp}</Badge>}
                {vitals.weight && <Badge tone="neutral">{t('weight')}: {vitals.weight}</Badge>}
                {vitals.heightCm && <Badge tone="neutral">{t('heightCm')}: {vitals.heightCm}</Badge>}
                {vitals.bsr && <Badge tone="info">{t('bsr')}: {vitals.bsr}</Badge>}
                {bmi !== null && <Badge tone="brand">{t('liveBmi')}: {bmi}</Badge>}
              </div>
            )}

            {((Array.isArray(visit.rx) && visit.rx.length > 0) || visit.prescription) && (
              <div>
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  {t('prescription')}
                </div>
                {Array.isArray(visit.rx) && visit.rx.length > 0 ? (
                  <ul className="space-y-1 text-sm text-slate-800 dark:text-slate-200">
                    {visit.rx.map((m, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="brand-text font-bold tabular-nums shrink-0">{idx + 1}.</span>
                        <span>
                          {formatRxLine({ ...m, remedy: m.remedy || m.name })}
                          {m.note ? ` — ${m.note}` : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                    {visit.prescription}
                  </p>
                )}
              </div>
            )}

            {(visit.notes || visit.followUpDate) && (
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                {visit.notes && (
                  <span>
                    <strong className="text-slate-500 dark:text-slate-400 font-semibold">{t('dietaryAdvice')}:</strong>{' '}
                    {visit.notes}
                  </span>
                )}
                {visit.followUpDate && (
                  <span className="tabular-nums">
                    <strong className="text-slate-500 dark:text-slate-400 font-semibold">{t('followUpDate')}:</strong>{' '}
                    <span className="brand-text font-semibold">{visit.followUpDate}</span>
                  </span>
                )}
              </div>
            )}

            {isDoctor && visit.privateNotes && (
              <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900">
                <div className="text-xs font-semibold text-amber-900 dark:text-amber-200 mb-1">
                  {t('clinicalNotes')}
                </div>
                <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                  {visit.privateNotes}
                </p>
              </div>
            )}

            {(pricing.grossFee > 0 || reconciled.paidAmount > 0 || reconciled.dueAmount > 0) && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-2.5 border-t border-[var(--border-hairline)] text-xs tabular-nums text-slate-500 dark:text-slate-400">
                <span>
                  {t('consultationFee')}: <strong className="text-slate-700 dark:text-slate-200">{formatPKR(pricing.grossFee)}</strong>
                </span>
                {pricing.discountPercent > 0 && (
                  <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                    {t('discountAmount')} ({pricing.discountPercent}%): -{formatPKR(pricing.discountAmount)}
                  </span>
                )}
                <span>
                  {t('paidAmount')}: <strong className="text-slate-700 dark:text-slate-200">{formatPKR(reconciled.paidAmount)}</strong>
                </span>
                {reconciled.dueAmount > 0 && (
                  <span className="text-red-600 dark:text-red-400 font-semibold">
                    {t('balanceDue')}: {formatPKR(reconciled.dueAmount)}
                  </span>
                )}
              </div>
            )}
          </div>
        </CollapsibleSection>
      </SingleSurface>

      <PrescriptionPadViewer
        mode="inline"
        visit={visit}
        patient={patient}
        settings={settings}
        preprintedMode={preprintedMode}
        filename={fileBase}
        phone={patient?.phone || ''}
        whatsappText={greeting}
      />
    </div>
  );
}
