import React, { useState, useMemo, useEffect } from 'react';
import { useClinic } from '../../context/ClinicContext.jsx';
import { navigateTo } from '../../services/router.js';
import { sortVisitsDesc, formatRxLine } from '../../domain/index.js';
import { SingleSurface, PageHeader, Field, inputClass } from '../../design-system/primitives.jsx';

export default function VisitComparePage({ patientId, embedded = false }) {
  const { visits, lang, t } = useClinic();

  const patientVisits = useMemo(
    () => sortVisitsDesc(visits.filter(v => v.patientId === patientId)),
    [visits, patientId]
  );

  const [leftId, setLeftId] = useState(
    patientVisits[1]?.id || patientVisits[0]?.id || ''
  );
  const [rightId, setRightId] = useState(patientVisits[0]?.id || '');

  useEffect(() => {
    setLeftId(patientVisits[1]?.id || patientVisits[0]?.id || '');
    setRightId(patientVisits[0]?.id || '');
  }, [patientId]);

  const leftVisit = patientVisits.find(v => v.id === leftId) || patientVisits[1] || patientVisits[0];
  const rightVisit = patientVisits.find(v => v.id === rightId) || patientVisits[0];

  const content =
    patientVisits.length < 2 ? (
      <p className="text-sm text-slate-500 py-8 text-center">{t('needTwoVisits')}</p>
    ) : (
      <div className="space-y-5">
        <div className="grid grid-cols-2 items-end gap-3 sm:gap-4">
          <Field label={t('selectFirstVisit')}>
            <select
              value={leftVisit?.id || ''}
              onChange={e => setLeftId(e.target.value)}
              className={inputClass}
            >
              {patientVisits.map(v => (
                <option key={v.id} value={v.id}>
                  {v.date} ({v.caseMode || 'opd'})
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('selectSecondVisit')}>
            <select
              value={rightVisit?.id || ''}
              onChange={e => setRightId(e.target.value)}
              className={inputClass}
            >
              {patientVisits.map(v => (
                <option key={v.id} value={v.id}>
                  {v.date} ({v.caseMode || 'opd'})
                </option>
              ))}
            </select>
          </Field>
        </div>

        {/* Compact Mobile Side-by-Side Comparison Table */}
        <div className="md:hidden overflow-x-auto rounded-xl border border-[var(--border-hairline)] bg-slate-50/60 dark:bg-slate-900/40">
          <table className="w-full text-xs border-collapse table-fixed">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-slate-100/80 dark:bg-slate-800/60">
                <th className="p-2.5 text-start tabular-nums font-bold brand-text w-1/2 border-e border-[var(--border-hairline)]">
                  {leftVisit?.date || '—'}
                </th>
                <th className="p-2.5 text-start tabular-nums font-bold brand-text w-1/2">
                  {rightVisit?.date || '—'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {(leftVisit?.diagnosis || leftVisit?.impression || rightVisit?.diagnosis || rightVisit?.impression) && (
                <tr>
                  {[leftVisit, rightVisit].map((v, idx) => (
                    <td
                      key={`diag-${idx}`}
                      className={`p-2.5 align-top break-words ${idx === 0 ? 'border-e border-[var(--border-hairline)]' : ''}`}
                    >
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                        {t('diagnosis')}
                      </div>
                      <div className="space-y-1">
                        {v?.diagnosis && (
                          <div className="font-semibold text-slate-800 dark:text-slate-200">{v.diagnosis}</div>
                        )}
                        {v?.impression && (
                          <span className="inline-block text-[11px] font-bold px-2 py-0.5 rounded-full brand-soft-bg">
                            {v.impression}
                          </span>
                        )}
                        {!v?.diagnosis && !v?.impression && <span className="text-slate-400">—</span>}
                      </div>
                    </td>
                  ))}
                </tr>
              )}
              {(leftVisit?.vitals || rightVisit?.vitals) && (
                <tr>
                  {[leftVisit, rightVisit].map((v, idx) => {
                    const vit = v?.vitals || {};
                    const items = [
                      vit.bp && `${t('bp')}: ${vit.bp}`,
                      vit.pulse && `${t('pulse')}: ${vit.pulse}`,
                      vit.temp && `${t('temp')}: ${vit.temp}`,
                      vit.weight && `${t('weight')}: ${vit.weight}`,
                      vit.bsr && `${t('bsr')}: ${vit.bsr}`
                    ].filter(Boolean);
                    return (
                      <td
                        key={`vit-${idx}`}
                        className={`p-2.5 align-top tabular-nums text-[11px] text-slate-700 dark:text-slate-300 ${idx === 0 ? 'border-e border-[var(--border-hairline)]' : ''}`}
                      >
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                          {t('latestVitals')}
                        </div>
                        {items.length > 0 ? (
                          <div className="space-y-0.5">
                            {items.map((line, i) => (
                              <div key={i}>{line}</div>
                            ))}
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              )}
              <tr>
                {[leftVisit, rightVisit].map((v, idx) => (
                  <td
                    key={`sym-${idx}`}
                    className={`p-2.5 align-top break-words text-slate-800 dark:text-slate-200 ${idx === 0 ? 'border-e border-[var(--border-hairline)]' : ''}`}
                  >
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                      {t('chiefComplaints')}
                    </div>
                    <p>{v?.symptoms || '—'}</p>
                  </td>
                ))}
              </tr>
              <tr>
                {[leftVisit, rightVisit].map((v, idx) => (
                  <td
                    key={`rx-${idx}`}
                    className={`p-2.5 align-top break-words text-slate-800 dark:text-slate-200 ${idx === 0 ? 'border-e border-[var(--border-hairline)]' : ''}`}
                  >
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                      {t('prescriptionTitle')}
                    </div>
                    {Array.isArray(v?.rx) && v.rx.length > 0 ? (
                      <ul className="space-y-1">
                        {v.rx.map((m, i) => (
                          <li key={m._uid || i}>
                            {i + 1}. {formatRxLine({ ...m, remedy: m.remedy || m.name })}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>

        {/* Desktop Side-by-Side Cards */}
        <div className="hidden md:grid md:grid-cols-2 gap-4">
          {[leftVisit, rightVisit].map((v, idx) => (
            <div
              key={`${v?.id}-${idx}`}
              className="rounded-xl border border-[var(--border-hairline)] p-4 space-y-3 bg-slate-50/60 dark:bg-slate-900/40"
            >
              <div className="tabular-nums text-sm font-bold brand-text">{v?.date}</div>
              {(v?.diagnosis || v?.impression) && (
                <div className="flex flex-wrap items-center gap-2">
                  {v.diagnosis && <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('diagnosis')}: {v.diagnosis}</span>}
                  {v.impression && <span className="text-xs font-bold px-2 py-0.5 rounded-full brand-soft-bg">{v.impression}</span>}
                </div>
              )}
              {v?.vitals && (v.vitals.bp || v.vitals.pulse || v.vitals.temp || v.vitals.weight || v.vitals.bsr) && (
                <div className="flex flex-wrap gap-2 text-xs tabular-nums text-slate-600 dark:text-slate-400">
                  {v.vitals.bp && <span>{t('bp')}: {v.vitals.bp}</span>}
                  {v.vitals.pulse && <span>{t('pulse')}: {v.vitals.pulse}</span>}
                  {v.vitals.temp && <span>{t('temp')}: {v.vitals.temp}</span>}
                  {v.vitals.weight && <span>{t('weight')}: {v.vitals.weight}</span>}
                  {v.vitals.bsr && <span>{t('bsr')}: {v.vitals.bsr}</span>}
                </div>
              )}
              <div>
                <div className="text-xs font-semibold text-slate-500">{t('chiefComplaints')}</div>
                <p className="text-sm text-slate-800 dark:text-slate-200 mt-0.5">
                  {v?.symptoms || '—'}
                </p>
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-500">{t('prescriptionTitle')}</div>
                {Array.isArray(v?.rx) && v.rx.length > 0 ? (
                  <ul className="mt-1 space-y-1 text-sm text-slate-800 dark:text-slate-200">
                    {v.rx.map((m, i) => (
                      <li key={m._uid || i}>
                        {i + 1}. {formatRxLine({ ...m, remedy: m.remedy || m.name })}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-slate-500">—</p>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    );

  if (embedded) return content;

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('compareVisitsTitle')}
        dir={lang === 'ur' ? 'rtl' : 'ltr'}
        onBack={() => navigateTo(`/patients/${encodeURIComponent(patientId)}`)}
      />
      <SingleSurface className="p-4 sm:p-6">{content}</SingleSurface>
    </div>
  );
}
