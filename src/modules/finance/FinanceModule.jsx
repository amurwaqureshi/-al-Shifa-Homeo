import React, { useState, useEffect, useCallback } from 'react';
import { Receipt, TrendingDown, BarChart3, Plus } from 'lucide-react';
import { useClinic } from '../../context/ClinicContext.jsx';
import { navigateTo } from '../../services/router.js';
import {
  SingleSurface,
  PageHeader,
  TabBar,
  Button
} from '../../design-system/primitives.jsx';
import BillingTab, { InvoiceModal } from './BillingTab.jsx';
import ExpensesTab from './ExpensesTab.jsx';
import ReportsTab from './ReportsTab.jsx';
import ReceiptModal from './ReceiptModal.jsx';

export default function FinanceModule({ initialTab = 'billing' }) {
  const { bills, expenses, authRole, lang, t } = useClinic();
  const isOwner = authRole === 'owner_doctor';
  const isReceptionist = authRole === 'receptionist';

  const isRestrictedTab = (initialTab === 'reports' || initialTab === 'expenses') && !isOwner;
  const safeInitialTab = isRestrictedTab ? 'billing' : initialTab;
  const [tab, setTab] = useState(safeInitialTab);

  useEffect(() => {
    if (isRestrictedTab) {
      setTab('billing');
      if (typeof window !== 'undefined' && window.history?.replaceState) {
        window.history.replaceState(null, '', '#/finance/billing');
      } else {
        navigateTo('/finance/billing');
      }
      return;
    }
    setTab(initialTab);
  }, [initialTab, isRestrictedTab]);

  // Invoice Modal state (shared across header action on billing/reports & edit row button)
  const [billOpen, setBillOpen] = useState(false);
  const [editingBill, setEditingBill] = useState(null);

  // Trigger for ExpensesTab Add Expense modal
  const [triggerAddExp, setTriggerAddExp] = useState(false);
  const clearTriggerAddExp = useCallback(() => setTriggerAddExp(false), []);

  // Receipt Export Modal state
  const [receiptBill, setReceiptBill] = useState(null);

  const openNewBill = () => {
    setEditingBill(null);
    setBillOpen(true);
  };

  const openEditBill = b => {
    setEditingBill(b);
    setBillOpen(true);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('financeTitle')}
        dir={lang === 'ur' ? 'rtl' : 'ltr'}
        onBack={() => navigateTo('/dashboard')}
        actions={
          tab === 'expenses' && isOwner ? (
            <Button
              title={t('addExpense')}
              aria-label={t('addExpense')}
              className="min-w-[44px] min-h-[44px] !px-0 sm:!px-4"
              onClick={() => setTriggerAddExp(true)}
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">{t('addExpense')}</span>
            </Button>
          ) : tab === 'billing' ? (
            <Button
              title={t('createInvoice')}
              aria-label={t('createInvoice')}
              className="min-w-[44px] min-h-[44px] !px-0 sm:!px-4"
              onClick={openNewBill}
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">{t('createInvoice')}</span>
            </Button>
          ) : null
        }
      />

      <SingleSurface>
        <TabBar
          activeTab={tab}
          onChange={next => {
            setTab(next);
            navigateTo(next === 'billing' ? '/finance' : `/finance/${next}`);
          }}
          tabs={[
            { id: 'billing', label: t('tabBilling'), icon: Receipt, count: bills.length },
            ...(isOwner
              ? [
                  { id: 'expenses', label: t('tabExpenses'), icon: TrendingDown, count: expenses.length },
                  { id: 'reports', label: t('tabReports'), icon: BarChart3 }
                ]
              : [])
          ]}
        />

        {tab === 'billing' && (
          <BillingTab
            isReceptionist={isReceptionist}
            onEditBill={openEditBill}
            onOpenReceipt={setReceiptBill}
          />
        )}

        {tab === 'expenses' && isOwner && (
          <ExpensesTab
            isReceptionist={isReceptionist}
            triggerAdd={triggerAddExp}
            onClearTriggerAdd={clearTriggerAddExp}
          />
        )}

        {tab === 'reports' && isOwner && <ReportsTab />}
      </SingleSurface>

      <InvoiceModal
        open={billOpen}
        onClose={() => setBillOpen(false)}
        editingBill={editingBill}
      />

      <ReceiptModal
        receiptBill={receiptBill}
        onClose={() => setReceiptBill(null)}
      />
    </div>
  );
}
