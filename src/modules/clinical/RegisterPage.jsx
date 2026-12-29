import React, { useState, useMemo, useRef } from 'react';
import { BookOpen, Download, Eye, Pencil, Trash2, Search } from 'lucide-react';
import { useClinic } from '../../context/ClinicContext.jsx';
import { navigateTo, canRoleAccessRoute } from '../../services/router.js';
import { formatPKR } from '../../services/seed.js';
import {
  localDateStr,
  sortVisitsDesc,
  formatRxLine,
  sanitizeCsvCell
} from '../../domain/index.js';
import {
  SingleSurface,
  PageHeader,
  Button,
  ActionMenu,
  EmptyState,
  ConfirmDialog,
  inputClass
} from '../../design-system/primitives.jsx';
import ExportShareBar from '../../design-system/ExportShareBar.jsx';

export default function RegisterPage() {
  const { visits, patientsById, settings, deleteVisit, authRole, lang, showToast, t } = useClinic();
  const isReceptionist = authRole === 'receptionist';
  const today = localDateStr();
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [doctorFilter, setDoctorFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const registerRef = useRef(null);

  const doctorOptions = useMemo(() => {
    const names = new Set();
    if (settings?.doc1Name) names.add(settings.doc1Name);
    if (settings?.doc2Name) names.add(settings.doc2Name);
    visits.forEach(v => {
      if (v.doctorName) names.add(v.doctorName);
    });
    return Array.from(names);
  }, [settings?.doc1Name, settings?.doc2Name, visits]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sortVisitsDesc(
      visits.filter(v => {
        if (fromDate && String(v.date || '') < fromDate) return false;
        if (toDate && String(v.date || '') > toDate) return false;
        if (doctorFilter !== 'all' && v.doctorName !== doctorFilter) return false;
        if (!q) return true;
        const p = patientsById.get(v.patientId);
        const haystackParts = [p?.name, v.patientName, v.patientId, v.doctorName];
        if (!isReceptionist) {
          const rxText = (v.rx || [])
            .map(m => `${m.remedy || m.name || ''} ${m.potency || ''}`)
            .join(' ');
          haystackParts.push(v.diagnosis, v.findings, v.symptoms, v.prescription, rxText);
        }
        const haystack = haystackParts
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
    );
  }, [visits, patientsById, fromDate, toDate, doctorFilter, query, isReceptionist]);

  const totals = useMemo(() => {
    let feeSum = 0;
    let paidSum = 0;
    let dueSum = 0;
    for (const v of rows) {
      const f = Number(v.fee || 0);
      const p = v.paidAmount !== undefined ? Number(v.paidAmount || 0) : f;
      feeSum += f;
      paidSum += p;
      dueSum += Math.max(0, f - p);
    }
    return { feeSum, paidSum, dueSum };
  }, [rows]);

  const dateTag =
    fromDate && toDate
      ? fromDate === toDate
        ? fromDate
        : `${fromDate}_to_${toDate}`
      : fromDate || toDate || 'all';

  const exportCsv = () => {
    const header = ['Date', 'Patient ID', 'Patient Name', 'Doctor', 'Symptoms', 'Diagnosis', 'Remedies', 'Fee', 'Paid']
      .map(sanitizeCsvCell)
      .join(',');
    const lines = rows.map(v => {
      const p = patientsById.get(v.patientId);
      const meds =
        (v.rx || [])
          .map(m => formatRxLine({ ...m, remedy: m.remedy || m.name }, { includeDuration: false }))
          .filter(Boolean)
          .join('; ') ||
        v.prescription ||
        '';
      const paidVal = v.paidAmount !== undefined ? v.paidAmount : v.fee || 0;
      return [
        v.date,
        v.patientId,
        p?.name || v.patientName || '',
        v.doctorName || '',
        v.symptoms || '',
        v.diagnosis || v.findings || '',
        meds,
        v.fee || 0,
        paidVal
      ]
        .map(sanitizeCsvCell)
        .join(',');
    });
    const blob = new Blob([`\uFEFF${[header, ...lines].join('\n')}`], {
      type: 'text/csv;charset=utf-8;'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `al-shifa-register-${dateTag}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('registerTitle')}
        subtitle={t('registerAutoNote')}
        dir={lang === 'ur' ? 'rtl' : 'ltr'}
        onBack={() => navigateTo('/dashboard')}
        actions={
          !isReceptionist && (
            <div className="flex flex-nowrap items-center gap-1.5">
              {rows.length > 0 && (
                <ExportShareBar
                  targetRef={registerRef}
                  filename={`al-shifa-register-${dateTag}`}
                  pdfFormat="a4"
                  showWhatsApp={false}
                />
              )}
              <Button
                variant="secondary"
                size="sm"
                onClick={exportCsv}
                disabled={rows.length === 0}
                title={t('exportCsv')}
                aria-label={t('exportCsv')}
                className="min-w-[44px] min-h-[44px] !px-0 sm:!px-3.5 shrink-0"
              >
                <Download className="w-4 h-4" />
                <span className="hidden sm:inline">{t('exportCsv')}</span>
              </Button>
            </div>
          )
        }
      />

      <SingleSurface>
        <div className="p-4 sm:px-6 space-y-3 border-b border-[var(--border-hairline)]">
          <div className="flex flex-col lg:flex-row lg:items-end gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5" />
              <input
                type="search"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder={t('searchPlaceholder')}
                className={`${inputClass} ps-10`}
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-end gap-2">
              <div className="grid grid-cols-2 items-end gap-2">
                <label className="space-y-1 min-w-0">
                  <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 truncate sm:sr-only">
                    {t('fromDate')}
                  </span>
                  <input
                    type="date"
                    aria-label={t('fromDate')}
                    title={t('fromDate')}
                    value={fromDate}
                    onChange={e => setFromDate(e.target.value)}
                    className={inputClass}
                  />
                </label>
                <label className="space-y-1 min-w-0">
                  <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 truncate sm:sr-only">
                    {t('toDate')}
                  </span>
                  <input
                    type="date"
                    aria-label={t('toDate')}
                    title={t('toDate')}
                    value={toDate}
                    onChange={e => setToDate(e.target.value)}
                    className={inputClass}
                  />
                </label>
              </div>
              {(doctorOptions.length > 1 || fromDate || toDate) && (
                <div className="flex items-center gap-2">
                  {doctorOptions.length > 1 && (
                    <select
                      value={doctorFilter}
                      onChange={e => setDoctorFilter(e.target.value)}
                      aria-label={t('allDoctors')}
                      className={`${inputClass} min-w-0 flex-1 sm:w-auto sm:min-w-[160px]`}
                    >
                      <option value="all">{t('allDoctors')}</option>
                      {doctorOptions.map(doc => (
                        <option key={doc} value={doc}>
                          {doc}
                        </option>
                      ))}
                    </select>
                  )}
                  {(fromDate || toDate) && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="shrink-0"
                      onClick={() => {
                        setFromDate('');
                        setToDate('');
                      }}
                    >
                      {t('all')}
                    </Button>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-slate-600 dark:text-slate-400 pt-1 tabular-nums">
            <span>
              {t('total')}: <strong className="text-slate-900 dark:text-white">{rows.length}</strong>
            </span>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                {t('consultationFee')}: <strong className="text-slate-900 dark:text-white">{formatPKR(totals.feeSum)}</strong>
              </span>
              <span>
                {t('paid')}: <strong className="text-emerald-700 dark:text-emerald-400">{formatPKR(totals.paidSum)}</strong>
              </span>
              {totals.dueSum > 0 && (
                <span>
                  {t('pendingDues')}: <strong className="text-red-600 dark:text-red-400">{formatPKR(totals.dueSum)}</strong>
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="bg-[var(--surface-card)]">
          {rows.length === 0 ? (
            <EmptyState icon={BookOpen} title={t('noResults')} />
          ) : (
            <div className="divide-y divide-[var(--border-hairline)]">
              {rows.map(v => {
                const p = patientsById.get(v.patientId);
                const rxSummary =
                  (v.rx || [])
                    .map(m => formatRxLine({ ...m, remedy: m.remedy || m.name }, { includeDuration: false }))
                    .filter(Boolean)
                    .join(' · ') ||
                  v.prescription ||
                  v.diagnosis ||
                  v.symptoms ||
                  '—';
                return (
                  <div
                    key={v.id}
                    className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <button
                      type="button"
                      onClick={() => navigateTo(`/patients/${encodeURIComponent(v.patientId)}`)}
                      className="text-start min-w-0 flex-1"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs brand-text font-semibold tabular-nums">{v.date}</span>
                        <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {p?.name || v.patientName || v.patientId}
                        </span>
                        {v.doctorName && (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            · {v.doctorName}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {isReceptionist
                          ? [v.followUpDate ? `${t('followUpDate')}: ${v.followUpDate}` : '', v.time || ''].filter(Boolean).join(' · ') || '—'
                          : rxSummary}
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-sm font-bold tabular-nums text-slate-900 dark:text-white me-2">
                        {formatPKR(v.fee || 0)}
                      </span>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => navigateTo(`/visits/${encodeURIComponent(v.id)}`)}
                        title={t('viewPad')}
                        aria-label={t('viewPad')}
                        className="no-print min-w-[44px] min-h-[44px] !px-0 sm:!px-3"
                      >
                        <Eye className="w-4 h-4 brand-text" />
                        <span className="hidden sm:inline">{t('viewPad')}</span>
                      </Button>
                      {canRoleAccessRoute(authRole, 'visit_edit') && (
                        <ActionMenu
                          items={[
                            {
                              key: 'edit',
                              label: t('edit'),
                              icon: Pencil,
                              onClick: () => navigateTo(`/visits/${encodeURIComponent(v.id)}/edit`)
                            },
                            {
                              key: 'delete',
                              label: t('delete'),
                              icon: Trash2,
                              tone: 'danger',
                              onClick: () =>
                                setDeleteTarget({ visit: v, name: p?.name || v.patientName || v.patientId })
                            }
                          ]}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </SingleSurface>

      {/* Dedicated Formal Printable / Exportable Register Report Sheet (Zero UI Chrome / Zero Action Icons) */}
      {rows.length > 0 && !isReceptionist && (
        <div
          aria-hidden="true"
          className="fixed -left-[9999px] top-0 pointer-events-none"
        >
          <div
            ref={registerRef}
            dir={lang === 'ur' ? 'rtl' : 'ltr'}
            className="w-[794px] bg-white text-slate-900 p-8 space-y-5"
          >
            <div className="border-b-2 border-slate-900 pb-4 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
                  {settings?.clinicName || t('clinicName')}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  {[settings?.nch, settings?.phone, settings?.address].filter(Boolean).join(' · ')}
                </p>
              </div>
              <div className="text-end text-xs text-slate-600 space-y-0.5 shrink-0">
                <div className="text-sm font-bold text-slate-900">{t('registerTitle')}</div>
                <div className="tabular-nums">
                  {fromDate || toDate
                    ? fromDate === toDate
                      ? fromDate
                      : `${fromDate || '…'} — ${toDate || '…'}`
                    : t('all')}
                </div>
                {doctorFilter !== 'all' && <div>{doctorFilter}</div>}
              </div>
            </div>

            <div className="grid grid-cols-4 gap-3 text-xs tabular-nums">
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <div className="text-slate-500">{t('total')}</div>
                <div className="text-base font-bold text-slate-900 mt-0.5">{rows.length}</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <div className="text-slate-500">{t('consultationFee')}</div>
                <div className="text-base font-bold text-slate-900 mt-0.5">{formatPKR(totals.feeSum)}</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <div className="text-slate-500">{t('paid')}</div>
                <div className="text-base font-bold text-emerald-700 mt-0.5">{formatPKR(totals.paidSum)}</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <div className="text-slate-500">{t('pendingDues')}</div>
                <div className="text-base font-bold text-red-700 mt-0.5">{formatPKR(totals.dueSum)}</div>
              </div>
            </div>

            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 border-y border-slate-300 text-slate-700">
                  <th className="py-2 px-2 text-start font-bold w-8">#</th>
                  <th className="py-2 px-2 text-start font-bold w-24">{t('date')}</th>
                  <th className="py-2 px-2 text-start font-bold w-36">{t('patientName')}</th>
                  <th className="py-2 px-2 text-start font-bold">{t('prescription')}</th>
                  <th className="py-2 px-2 text-end font-bold w-24">{t('consultationFee')}</th>
                  <th className="py-2 px-2 text-end font-bold w-24">{t('paid')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {rows.map((v, idx) => {
                  const p = patientsById.get(v.patientId);
                  const rxSummary =
                    (v.rx || [])
                      .map(m => formatRxLine({ ...m, remedy: m.remedy || m.name }, { includeDuration: false }))
                      .filter(Boolean)
                      .join(' · ') ||
                    v.prescription ||
                    v.diagnosis ||
                    v.symptoms ||
                    '—';
                  const feeNum = Number(v.fee || 0);
                  const paidNum = v.paidAmount !== undefined ? Number(v.paidAmount) : feeNum;
                  return (
                    <tr key={v.id} className={idx % 2 === 1 ? 'bg-slate-50/60' : ''}>
                      <td className="py-2 px-2 text-slate-500 tabular-nums align-top">{idx + 1}</td>
                      <td className="py-2 px-2 text-slate-700 tabular-nums whitespace-nowrap align-top">{v.date}</td>
                      <td className="py-2 px-2 align-top">
                        <div className="font-semibold text-slate-900">{p?.name || v.patientName || v.patientId}</div>
                        {v.doctorName && <div className="text-[10px] text-slate-500">{v.doctorName}</div>}
                      </td>
                      <td className="py-2 px-2 text-slate-700 align-top leading-snug">{rxSummary}</td>
                      <td className="py-2 px-2 text-end font-semibold text-slate-900 tabular-nums whitespace-nowrap align-top">
                        {formatPKR(feeNum)}
                      </td>
                      <td className="py-2 px-2 text-end font-semibold text-emerald-700 tabular-nums whitespace-nowrap align-top">
                        {formatPKR(paidNum)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-900 bg-slate-100 font-bold text-slate-900 tabular-nums">
                  <td colSpan={4} className="py-2.5 px-2 text-end">{t('total')}</td>
                  <td className="py-2.5 px-2 text-end whitespace-nowrap">{formatPKR(totals.feeSum)}</td>
                  <td className="py-2.5 px-2 text-end text-emerald-700 whitespace-nowrap">{formatPKR(totals.paidSum)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget || isDeleting) return;
          setIsDeleting(true);
          try {
            await deleteVisit(deleteTarget.visit.id);
            setDeleteTarget(null);
            showToast(t('deleteSuccess'));
          } catch {
            showToast(t('actionFailed'), 'error');
          } finally {
            setIsDeleting(false);
          }
        }}
        title={t('confirmDelete')}
        description={deleteTarget ? `${deleteTarget.name} · ${deleteTarget.visit.date}` : ''}
        confirmLabel={t('delete')}
        cancelLabel={t('cancel')}
        loading={isDeleting}
      />
    </div>
  );
}
