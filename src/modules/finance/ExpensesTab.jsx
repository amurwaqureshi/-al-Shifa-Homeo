import React, { useState, useEffect, useMemo, useRef } from 'react';
import { TrendingDown, Pencil, Trash2, Search } from 'lucide-react';
import { useClinic } from '../../context/ClinicContext.jsx';
import { formatPKR } from '../../services/seed.js';
import { localDateStr, parseNonNegativeNumber } from '../../domain/index.js';
import {
  Button,
  FullScreenForm,
  ConfirmDialog,
  Field,
  SearchSelect,
  EmptyState,
  inputClass
} from '../../design-system/primitives.jsx';

const STANDARD_EXPENSE_CATEGORIES = [
  'Rent',
  'Utilities',
  'Medicines',
  'Staff Salary',
  'Maintenance',
  'Supplies',
  'Misc'
];

export default function ExpensesTab({ isReceptionist, triggerAdd, onClearTriggerAdd }) {
  const { expenses, saveExpensesList, showToast, t } = useClinic();
  const [query, setQuery] = useState('');
  const [expOpen, setExpOpen] = useState(false);
  const [editingExp, setEditingExp] = useState(null);
  const [expForm, setExpForm] = useState({
    title: '',
    category: 'Supplies',
    amount: 0,
    date: localDateStr()
  });
  const [deleteExpTarget, setDeleteExpTarget] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const initialSnapshotRef = useRef('');

  const visibleExpenses = useMemo(
    () =>
      (expenses || [])
        .filter(x => x && !x._deleted)
        .slice()
        .sort((a, b) => {
          const da = String(a.date || '');
          const db = String(b.date || '');
          if (db !== da) return db.localeCompare(da);
          return Number(b.updatedAt || 0) - Number(a.updatedAt || 0);
        }),
    [expenses]
  );

  const filteredExpenses = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return visibleExpenses;
    return visibleExpenses.filter(
      ex =>
        String(ex.title || '').toLowerCase().includes(q) ||
        String(ex.category || '').toLowerCase().includes(q) ||
        String(ex.date || '').toLowerCase().includes(q)
    );
  }, [visibleExpenses, query]);

  const totalFilteredExpenses = useMemo(
    () => filteredExpenses.reduce((sum, ex) => sum + parseNonNegativeNumber(ex.amount, 0), 0),
    [filteredExpenses]
  );

  const categoryOptions = useMemo(() => {
    const set = new Set(STANDARD_EXPENSE_CATEGORIES);
    visibleExpenses.forEach(ex => {
      const cat = String(ex.category || '').trim();
      if (cat) set.add(cat);
    });
    return Array.from(set);
  }, [visibleExpenses]);

  const isDirty = expOpen && JSON.stringify(expForm) !== initialSnapshotRef.current;

  const openNewExp = () => {
    setEditingExp(null);
    const next = { title: '', category: 'Supplies', amount: 0, date: localDateStr() };
    initialSnapshotRef.current = JSON.stringify(next);
    setExpForm(next);
    setExpOpen(true);
  };

  useEffect(() => {
    if (triggerAdd) {
      openNewExp();
      onClearTriggerAdd?.();
    }
  }, [triggerAdd, onClearTriggerAdd]);

  const openEditExp = ex => {
    setEditingExp(ex);
    const next = {
      title: ex.title || '',
      category: ex.category || 'Supplies',
      amount: ex.amount ?? 0,
      date: ex.date || localDateStr()
    };
    initialSnapshotRef.current = JSON.stringify(next);
    setExpForm(next);
    setExpOpen(true);
  };

  const handleSaveExpense = async e => {
    e.preventDefault();
    const cleanTitle = expForm.title.trim();
    if (!cleanTitle || isSaving) return;
    const amountVal = parseNonNegativeNumber(expForm.amount, 0);
    if (amountVal <= 0) {
      showToast(t('invalidNumber'), 'error');
      return;
    }
    setIsSaving(true);
    try {
      const now = Date.now();
      const next = editingExp
        ? (expenses || []).map(x =>
            x && x.id === editingExp.id
              ? {
                  ...x,
                  title: cleanTitle,
                  category: (expForm.category || 'Supplies').trim(),
                  amount: amountVal,
                  date: expForm.date || localDateStr(),
                  updatedAt: now
                }
              : x
          )
        : [
            {
              id: `exp_${now}`,
              title: cleanTitle,
              category: (expForm.category || 'Supplies').trim(),
              amount: amountVal,
              date: expForm.date || localDateStr(),
              updatedAt: now
            },
            ...(expenses || [])
          ];
      await saveExpensesList(next);
      setExpOpen(false);
      showToast(t('save'));
    } catch {
      showToast(t('actionFailed'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const deleteExpense = async expId => {
    const now = Date.now();
    const next = (expenses || []).map(x =>
      x && x.id === expId ? { ...x, _deleted: true, deletedAt: now, updatedAt: now } : x
    );
    await saveExpensesList(next);
  };

  return (
    <div>
      {visibleExpenses.length > 0 && (
        <>
          <div className="p-4 sm:px-6 border-b border-[var(--border-hairline)]">
            <div className="relative max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5" />
              <input
                type="search"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder={t('searchPlaceholder')}
                className={`${inputClass} ps-10`}
              />
            </div>
          </div>
          <div className="px-4 sm:px-6 py-2.5 border-b border-[var(--border-hairline)] bg-slate-50/70 dark:bg-slate-900/50 flex items-center justify-between text-xs tabular-nums">
            <span className="text-slate-600 dark:text-slate-300 font-semibold">
              {t('totalExpenses')} ({filteredExpenses.length})
            </span>
            <span className="font-bold text-red-600 dark:text-red-400">
              {formatPKR(totalFilteredExpenses)}
            </span>
          </div>
        </>
      )}
      {filteredExpenses.length === 0 ? (
        <EmptyState icon={TrendingDown} title={t('noResults')} />
      ) : (
        <div className="divide-y divide-[var(--border-hairline)]">
          {filteredExpenses.map(ex => (
            <div key={ex.id} className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4">
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900 dark:text-white break-words">
                  {ex.title}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {ex.date} · {ex.category}
                </div>
              </div>
              <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                <span className="text-sm font-bold text-red-600 tabular-nums">
                  {formatPKR(ex.amount)}
                </span>
                {!isReceptionist && (
                  <div className="flex items-center gap-1.5 flex-nowrap shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditExp(ex)}
                      title={t('edit')}
                      aria-label={t('edit')}
                      className="touch-target min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteExpTarget(ex)}
                      title={t('delete')}
                      aria-label={t('delete')}
                      className="touch-target min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Expense FullScreenForm */}
      <FullScreenForm
        open={expOpen}
        onClose={() => setExpOpen(false)}
        title={editingExp ? t('editExpense') : t('addExpense')}
        isDirty={isDirty}
        footer={({ requestClose }) => (
          <>
            <Button variant="secondary" onClick={requestClose} disabled={isSaving}>
              {t('cancel')}
            </Button>
            <Button
              type="submit"
              form="expense-form"
              loading={isSaving}
              disabled={!expForm.title.trim() || parseNonNegativeNumber(expForm.amount, 0) <= 0}
            >
              {isSaving ? t('saving') : t('save')}
            </Button>
          </>
        )}
      >
        <form id="expense-form" onSubmit={handleSaveExpense} className="space-y-4">
          <Field label={t('expenseTitle')}>
            <input
              type="text"
              required
              enterKeyHint="next"
              value={expForm.title}
              onChange={e => setExpForm(f => ({ ...f, title: e.target.value }))}
              className={inputClass}
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <Field label={t('expenseCategory')}>
              <SearchSelect
                value={expForm.category}
                onChange={val => setExpForm(f => ({ ...f, category: val }))}
                options={categoryOptions}
                placeholder={t('expenseCategory')}
                allowCustom={true}
                compact={true}
              />
            </Field>
            <Field label={t('amount')}>
              <input
                type="number"
                inputMode="decimal"
                enterKeyHint="done"
                min="0.01"
                step="any"
                required
                value={expForm.amount}
                onFocus={e => e.target.select()}
                onChange={e => setExpForm(f => ({ ...f, amount: e.target.value }))}
                className={inputClass}
              />
            </Field>
          </div>
          <Field label={t('date')}>
            <input
              type="date"
              value={expForm.date}
              onChange={e => setExpForm(f => ({ ...f, date: e.target.value }))}
              className={inputClass}
            />
          </Field>
        </form>
      </FullScreenForm>

      <ConfirmDialog
        open={Boolean(deleteExpTarget)}
        onClose={() => setDeleteExpTarget(null)}
        onConfirm={async () => {
          if (!deleteExpTarget || isSaving) return;
          setIsSaving(true);
          try {
            await deleteExpense(deleteExpTarget.id);
            setDeleteExpTarget(null);
            showToast(t('deleteSuccess'));
          } catch {
            showToast(t('actionFailed'), 'error');
          } finally {
            setIsSaving(false);
          }
        }}
        title={t('confirmDelete')}
        description={deleteExpTarget?.title || ''}
        confirmLabel={t('delete')}
        cancelLabel={t('cancel')}
        loading={isSaving}
      />
    </div>
  );
}
