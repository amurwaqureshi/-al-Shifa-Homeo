import React, { useState } from 'react';
import { Pill, Check, Banknote } from 'lucide-react';
import { formatPKR, getBillDueAmount, makeMedicineKey } from '../../services/seed.js';

const PAYMENT_METHODS = ['Cash', 'JazzCash', 'EasyPaisa', 'Bank'];

export default function DispensingChecklist({
  tokenId,
  rxList,
  packedMap,
  onTogglePacked,
  medicinesByKey,
  todayBill,
  onCollectFee,
  isCollecting = false,
  t
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState(todayBill?.paymentMethod || 'Cash');

  if (rxList.length === 0 && !todayBill) return null;

  const packedCount = rxList.filter((_, idx) => Boolean(packedMap[`${tokenId}:${idx}`])).length;
  const dueAmt = getBillDueAmount(todayBill);

  const handleConfirmCollect = async () => {
    if (isCollecting) return;
    await onCollectFee(todayBill, paymentMethod);
    setConfirmOpen(false);
  };

  return (
    <div className="rounded-2xl border border-sky-200/80 dark:border-sky-900/70 bg-white dark:bg-slate-900/70 overflow-hidden">
      {rxList.length > 0 && (
        <div className="divide-y divide-[var(--border-hairline)]">
          <div className="px-3.5 py-2 bg-sky-50/70 dark:bg-sky-950/40 flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-sky-900 dark:text-sky-200 flex items-center gap-1.5">
              <Pill className="w-3.5 h-3.5" />
              <span>{t('dispensingChecklist')}</span>
            </span>
            <span className="tabular-nums text-[11px] font-bold text-sky-700 dark:text-sky-300">
              {packedCount}/{rxList.length} {t('packedLabel')}
            </span>
          </div>
          {rxList.map((m, idx) => {
            const packKey = `${tokenId}:${idx}`;
            const isPacked = Boolean(packedMap[packKey]);
            const invMatch = medicinesByKey.get(makeMedicineKey(m.name, m.potency)) || null;
            return (
              <button
                key={packKey}
                type="button"
                role="checkbox"
                aria-checked={isPacked}
                onClick={() => onTogglePacked(packKey)}
                className={`w-full min-h-[48px] px-3.5 py-2.5 text-start flex items-start gap-3 transition hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                  isPacked ? 'bg-emerald-50/50 dark:bg-emerald-950/20' : ''
                }`}
              >
                <span
                  className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition ${
                    isPacked
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
                  }`}
                >
                  {isPacked && <Check className="w-3.5 h-3.5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-sm font-bold ${
                        isPacked
                          ? 'line-through text-slate-400 dark:text-slate-500'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {idx + 1}. {m.name}{' '}
                      <span className="tabular-nums brand-text">{m.potency || ''}</span>
                    </span>
                    {invMatch?.shelf && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 tabular-nums text-[11px] font-bold">
                        {invMatch.shelf}
                      </span>
                    )}
                    {invMatch && (
                      <span
                        className={`px-2 py-0.5 rounded-md tabular-nums text-[11px] font-bold ${
                          Number(invMatch.qty || 0) <= 0
                            ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                            : Number(invMatch.qty || 0) <= Number(invMatch.reorderLevel || 5)
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            : 'bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {t('qtyLabel')}: {Number(invMatch.qty || 0)}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    {[m.doseForm, m.timing, m.duration].filter(Boolean).join(' · ')}
                    {m.note ? ` — ${m.note}` : ''}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
      {todayBill && (
        <div className="px-3.5 py-2.5 bg-slate-50/80 dark:bg-slate-900/90 border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs tabular-nums text-slate-700 dark:text-slate-300">
            {t('consultationFee')}: <strong>{formatPKR(todayBill.amount)}</strong> · {t('paid')}:{' '}
            <strong>{formatPKR(todayBill.paidAmount)}</strong>
            {dueAmt > 0 && (
              <span className="text-red-600 dark:text-red-400 font-bold ms-1.5">
                ({t('pendingDues')}: {formatPKR(dueAmt)})
              </span>
            )}
          </div>
          {dueAmt > 0 && !confirmOpen && (
            <button
              type="button"
              disabled={isCollecting}
              onClick={() => setConfirmOpen(true)}
              className="min-h-[44px] sm:min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60"
            >
              <Banknote className="w-3.5 h-3.5" />
              <span>
                {t('collectFee')} ({formatPKR(dueAmt)})
              </span>
            </button>
          )}
          {dueAmt > 0 && confirmOpen && (
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                value={paymentMethod}
                onChange={e => setPaymentMethod(e.target.value)}
                disabled={isCollecting}
                aria-label={t('paymentMethod')}
                className="min-h-[44px] sm:min-h-[40px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100"
              >
                {PAYMENT_METHODS.map(m => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={isCollecting}
                onClick={handleConfirmCollect}
                className="min-h-[44px] sm:min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{isCollecting ? t('saving') : `${t('paid')} (${formatPKR(dueAmt)})`}</span>
              </button>
              <button
                type="button"
                disabled={isCollecting}
                onClick={() => setConfirmOpen(false)}
                className="min-h-[44px] sm:min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60"
              >
                {t('cancel')}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
