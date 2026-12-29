import React, { useState, useMemo } from 'react';
import { useClinic } from '../../context/ClinicContext.jsx';
import { formatPKR } from '../../services/seed.js';
import { localDateStr, parseNonNegativeNumber } from '../../domain/index.js';
import { inputClass } from '../../design-system/primitives.jsx';

export default function ReportsTab() {
  const { visits, bills, expenses, settings, t } = useClinic();
  const [reportScope, setReportScope] = useState('month');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const today = localDateStr();
  const monthPrefix = today.slice(0, 7);

  const totals = useMemo(() => {
    const inScope = d => {
      const ds = String(d || '');
      if (reportScope === 'today') return ds === today;
      if (reportScope === 'month') return ds.startsWith(monthPrefix);
      if (reportScope === 'custom') {
        if (fromDate && ds < fromDate) return false;
        if (toDate && ds > toDate) return false;
        return true;
      }
      return true;
    };
    const scopedBills = bills.filter(b => b && !b._deleted && inScope(b.date));
    const scopedExp = expenses.filter(e => e && !e._deleted && inScope(e.date));
    const revenue = scopedBills.reduce((s, b) => s + parseNonNegativeNumber(b.paidAmount, 0), 0);
    const pending = scopedBills.reduce(
      (s, b) =>
        s + Math.max(0, parseNonNegativeNumber(b.amount, 0) - parseNonNegativeNumber(b.paidAmount, 0)),
      0
    );
    const totalExp = scopedExp.reduce((s, e) => s + parseNonNegativeNumber(e.amount, 0), 0);
    const visitDoctorById = new Map(visits.map(v => [v.id, v.doctorName || '']));
    const byDoctor = new Map();
    scopedBills.forEach(b => {
      const docName =
        String(b.doctorName || '').trim() ||
        (b.visitId && visitDoctorById.get(b.visitId)) ||
        settings?.doc1Name ||
        'Dr. A. Khan';
      byDoctor.set(docName, (byDoctor.get(docName) || 0) + parseNonNegativeNumber(b.paidAmount, 0));
    });
    const byCategory = new Map();
    scopedExp.forEach(e => {
      const cat = String(e.category || 'Misc').trim() || 'Misc';
      byCategory.set(cat, (byCategory.get(cat) || 0) + parseNonNegativeNumber(e.amount, 0));
    });
    const totalDiscounts = scopedBills.reduce(
      (s, b) => s + parseNonNegativeNumber(b.discountAmount, 0),
      0
    );
    return {
      revenue,
      pending,
      totalExp,
      totalDiscounts,
      net: revenue - totalExp,
      doctorSplit: Array.from(byDoctor.entries()),
      expenseByCategory: Array.from(byCategory.entries()).sort((a, b) => b[1] - a[1])
    };
  }, [bills, expenses, visits, settings?.doc1Name, reportScope, fromDate, toDate, today, monthPrefix]);

  return (
    <div>
      <div className="p-4 sm:px-6 border-b border-[var(--border-hairline)] flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3">
        <div className="grid grid-cols-2 sm:flex sm:items-center gap-1.5 w-full sm:w-auto">
          {[
            { id: 'today', label: t('today') },
            { id: 'month', label: t('thisMonth') },
            { id: 'all', label: t('allTime') },
            { id: 'custom', label: t('customRange') }
          ].map(s => (
            <button
              key={s.id}
              type="button"
              onClick={() => setReportScope(s.id)}
              className={`min-h-[44px] px-3.5 rounded-xl text-sm font-semibold text-center truncate transition ${
                reportScope === s.id
                  ? 'brand-soft-bg'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
        {reportScope === 'custom' && (
          <div className="grid grid-cols-2 items-end gap-2 w-full sm:w-auto">
            <label className="flex flex-col justify-end gap-1 min-w-0">
              <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 truncate">
                {t('fromDate')}
              </span>
              <input
                type="date"
                dir="ltr"
                aria-label={t('fromDate')}
                value={fromDate}
                onChange={e => setFromDate(e.target.value)}
                className={`${inputClass} text-base sm:text-sm`}
              />
            </label>
            <label className="flex flex-col justify-end gap-1 min-w-0">
              <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 truncate">
                {t('toDate')}
              </span>
              <input
                type="date"
                dir="ltr"
                aria-label={t('toDate')}
                value={toDate}
                onChange={e => setToDate(e.target.value)}
                className={`${inputClass} text-base sm:text-sm`}
              />
            </label>
          </div>
        )}
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[var(--border-hairline)]">
        {[
          { label: t('totalRevenue'), value: formatPKR(totals.revenue) },
          { label: t('totalExpenses'), value: formatPKR(totals.totalExp) },
          { label: t('netBalance'), value: formatPKR(totals.net) },
          { label: t('pendingDues'), value: formatPKR(totals.pending) }
        ].map(card => (
          <div key={card.label} className="p-4 sm:p-5 bg-white dark:bg-slate-900 min-w-0">
            <div className="text-xs font-semibold text-slate-500">{card.label}</div>
            <div className="text-base sm:text-xl font-bold text-slate-900 dark:text-white mt-1.5 break-words tabular-nums">
              {card.value}
            </div>
          </div>
        ))}
      </div>
      {totals.totalDiscounts > 0 && (
        <div className="px-5 py-3 border-t border-[var(--border-hairline)] bg-emerald-50/40 dark:bg-emerald-950/20 flex items-center justify-between text-sm">
          <span className="font-semibold text-emerald-800 dark:text-emerald-300">
            {t('totalDiscounts')}
          </span>
          <span className="tabular-nums font-bold text-emerald-700 dark:text-emerald-300">
            -{formatPKR(totals.totalDiscounts)}
          </span>
        </div>
      )}
      {totals.doctorSplit && totals.doctorSplit.length > 0 && (
        <div className="p-5 border-t border-[var(--border-hairline)] space-y-2.5">
          <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
            {t('doctorWiseCollection')}
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            {totals.doctorSplit.map(([docName, amt]) => (
              <div
                key={docName}
                className="p-3.5 rounded-xl border border-[var(--border-hairline)] bg-slate-50/50 dark:bg-slate-900/40 flex items-center justify-between gap-2"
              >
                <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {docName}
                </span>
                <span className="tabular-nums text-sm font-bold brand-text shrink-0">
                  {formatPKR(amt)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
      {totals.expenseByCategory && totals.expenseByCategory.length > 0 && (
        <div className="p-5 border-t border-[var(--border-hairline)] space-y-2.5">
          <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
            {t('categoryBreakdown')}
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            {totals.expenseByCategory.map(([cat, amt]) => (
              <div
                key={cat}
                className="p-3.5 rounded-xl border border-[var(--border-hairline)] bg-slate-50/50 dark:bg-slate-900/40 flex items-center justify-between gap-2"
              >
                <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {cat}
                </span>
                <span className="tabular-nums text-sm font-bold text-red-600 dark:text-red-400 shrink-0">
                  {formatPKR(amt)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
