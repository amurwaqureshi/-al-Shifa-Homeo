import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { Pill, Truck, PackageCheck, Plus, BookOpen } from 'lucide-react';
import { useClinic } from '../../context/ClinicContext.jsx';
import { navigateTo } from '../../services/router.js';
import {
  FORM_PACK_OPTIONS,
  comparePotencies,
  formatPKR,
  remedySlug
} from '../../services/seed.js';
import {
  computeRemedyStockStatus,
  parseNonNegativeNumber
} from '../../domain/index.js';
import {
  SingleSurface,
  PageHeader,
  TabBar,
  Button
} from '../../design-system/primitives.jsx';
import RemediesTab, { AddRemedyModal } from './RemediesTab.jsx';
import SuppliersTab from './SuppliersTab.jsx';
import StockOrdersTab, { StockOrderModal } from './StockOrdersTab.jsx';
import CatalogTab from './CatalogTab.jsx';

export default function PharmacyModule({ initialTab = 'remedies' }) {
  const {
    medicines,
    catalogRemedies,
    suppliers,
    stockOrders,
    authRole,
    lang,
    t
  } = useClinic();
  const isReceptionist = authRole === 'receptionist';

  const isRestrictedTab =
    isReceptionist && (initialTab === 'suppliers' || initialTab === 'orders');
  const safeTab = isRestrictedTab ? 'remedies' : initialTab;
  const [tab, setTab] = useState(safeTab);
  const [query, setQuery] = useState('');
  const [stockFilter, setStockFilter] = useState('all');
  const [sortBy, setSortBy] = useState('name');
  const [catQuery, setCatQuery] = useState('');
  const [remediesPageSize, setRemediesPageSize] = useState(25);
  const [catalogPageSize, setCatalogPageSize] = useState(25);

  useEffect(() => {
    setRemediesPageSize(25);
  }, [query, stockFilter, sortBy]);

  useEffect(() => {
    setCatalogPageSize(25);
  }, [catQuery]);

  const createBlankMedForm = useCallback(
    (name = '') => ({
      name,
      potency: '30C',
      form: FORM_PACK_OPTIONS[0] || '30ml Dilution',
      qty: 10,
      reorderLevel: 5,
      unitPrice: 0,
      shelf: '',
      expiryDate: '',
      batchNo: ''
    }),
    []
  );

  // Add Remedy Modal state (shared by RemediesTab header action & CatalogTab quick-add)
  const [medOpen, setMedOpen] = useState(false);
  const [medForm, setMedForm] = useState(() => createBlankMedForm());

  // Trigger for SuppliersTab Add Supplier modal
  const [triggerAddSupplier, setTriggerAddSupplier] = useState(false);
  const clearTriggerAddSupplier = useCallback(() => setTriggerAddSupplier(false), []);

  // Stock Order Modal state (accessible from header on orders/catalog tab and EmptyState)
  const [ordOpen, setOrdOpen] = useState(false);

  useEffect(() => {
    if (isRestrictedTab) {
      setTab('remedies');
      if (typeof window !== 'undefined' && window.history?.replaceState) {
        window.history.replaceState(null, '', '#/pharmacy');
      } else {
        navigateTo('/pharmacy');
      }
      return;
    }
    setTab(initialTab);
  }, [initialTab, isRestrictedTab]);

  const lowStockMeds = useMemo(
    () =>
      medicines.filter(
        m => parseNonNegativeNumber(m.qty, 0) <= parseNonNegativeNumber(m.reorderLevel, 5)
      ),
    [medicines]
  );

  // 1:N Entity Grouping
  const groupedRemedies = useMemo(() => {
    const map = new Map();
    medicines.forEach(m => {
      const cleanName = String(m?.name || '').trim();
      if (!cleanName) return;
      const key = remedySlug(cleanName);
      if (!map.has(key)) {
        map.set(key, {
          slug: key,
          name: cleanName,
          variants: []
        });
      }
      map.get(key).variants.push(m);
    });

    const list = Array.from(map.values()).map(g => {
      const sortedVariants = g.variants
        .slice()
        .sort((a, b) => comparePotencies(a.potency, b.potency));
      const stockInfo = computeRemedyStockStatus(sortedVariants);
      return {
        ...g,
        variants: sortedVariants,
        totalQty: stockInfo.totalQty,
        stockStatus: stockInfo.status,
        hasLowStock: stockInfo.isLowStock,
        isOutOfStock: stockInfo.isOutOfStock
      };
    });

    const q = query.trim().toLowerCase();
    return list
      .filter(g => {
        if (stockFilter === 'in_stock' && g.stockStatus !== 'in_stock') return false;
        if (stockFilter === 'low_stock' && g.stockStatus !== 'low_stock') return false;
        if (stockFilter === 'out_of_stock' && g.stockStatus !== 'out_of_stock') return false;
        if (!q) return true;
        return (
          g.name.toLowerCase().includes(q) ||
          g.variants.some(
            v =>
              String(v.potency || '').toLowerCase().includes(q) ||
              String(v.shelf || '').toLowerCase().includes(q)
          )
        );
      })
      .sort((a, b) =>
        sortBy === 'low_stock'
          ? a.totalQty - b.totalQty || a.name.localeCompare(b.name)
          : a.name.localeCompare(b.name)
      );
  }, [medicines, query, stockFilter, sortBy]);

  const totalValuation = useMemo(
    () =>
      medicines.reduce(
        (sum, m) =>
          sum + parseNonNegativeNumber(m.qty, 0) * parseNonNegativeNumber(m.unitPrice, 0),
        0
      ),
    [medicines]
  );

  const activeOrdersCount = useMemo(
    () => (stockOrders || []).filter(o => o && !o._deleted).length,
    [stockOrders]
  );

  const stockedNamesSet = useMemo(() => {
    const set = new Set();
    medicines.forEach(m => {
      const clean = String(m?.name || '').trim().toLowerCase();
      if (clean) set.add(clean);
    });
    return set;
  }, [medicines]);

  const catalogNamesList = useMemo(() => {
    const set = new Set();
    (catalogRemedies || []).forEach(r => {
      const n = typeof r === 'string' ? r : r?.name;
      if (n && n.trim()) set.add(n.trim());
    });
    medicines.forEach(m => m?.name && set.add(m.name.trim()));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [catalogRemedies, medicines]);

  const handleAddFromCatalog = name => {
    setMedForm(createBlankMedForm(name));
    setMedOpen(true);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('pharmacyTitle')}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 whitespace-normal">
            <span>{`${groupedRemedies.length} ${t('uniqueRemediesLabel')} · ${medicines.length} ${t('totalPotenciesLabel')}`}</span>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 tabular-nums">
              {t('stockValuation')}: {formatPKR(totalValuation)}
            </span>
          </span>
        }
        dir={lang === 'ur' ? 'rtl' : 'ltr'}
        onBack={() => navigateTo('/dashboard')}
        actions={
          isReceptionist ? null : tab === 'remedies' || tab === 'catalog' ? (
            <Button
              title={t('addRemedy')}
              aria-label={t('addRemedy')}
              className="min-w-[44px] min-h-[44px] !px-0 sm:!px-4"
              onClick={() => {
                setMedForm(createBlankMedForm());
                setMedOpen(true);
              }}
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">{t('addRemedy')}</span>
            </Button>
          ) : tab === 'suppliers' ? (
            <Button
              title={t('addSupplier')}
              aria-label={t('addSupplier')}
              className="min-w-[44px] min-h-[44px] !px-0 sm:!px-4"
              onClick={() => setTriggerAddSupplier(true)}
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">{t('addSupplier')}</span>
            </Button>
          ) : tab === 'orders' ? (
            <Button
              title={t('createOrder')}
              aria-label={t('createOrder')}
              className="min-w-[44px] min-h-[44px] !px-0 sm:!px-4"
              onClick={() => setOrdOpen(true)}
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">{t('createOrder')}</span>
            </Button>
          ) : null
        }
      />

      <SingleSurface>
        <TabBar
          activeTab={tab}
          onChange={next => {
            setTab(next);
            navigateTo(next === 'remedies' ? '/pharmacy' : `/pharmacy/${next}`);
          }}
          tabs={[
            {
              id: 'remedies',
              label: t('tabRemedies'),
              icon: Pill,
              count: groupedRemedies.length
            },
            ...(!isReceptionist
              ? [
                  { id: 'suppliers', label: t('tabSuppliers'), icon: Truck, count: suppliers.length },
                  { id: 'orders', label: t('tabOrders'), icon: PackageCheck, count: activeOrdersCount }
                ]
              : []),
            { id: 'catalog', label: t('tabCatalog'), icon: BookOpen, count: catalogNamesList.length }
          ]}
        />

        {tab === 'remedies' && (
          <RemediesTab
            groupedRemedies={groupedRemedies}
            query={query}
            setQuery={setQuery}
            stockFilter={stockFilter}
            setStockFilter={setStockFilter}
            sortBy={sortBy}
            setSortBy={setSortBy}
            pageSize={remediesPageSize}
            setPageSize={setRemediesPageSize}
          />
        )}

        {tab === 'suppliers' && !isReceptionist && (
          <SuppliersTab
            isReceptionist={isReceptionist}
            triggerAdd={triggerAddSupplier}
            onClearTriggerAdd={clearTriggerAddSupplier}
          />
        )}

        {tab === 'orders' && !isReceptionist && (
          <StockOrdersTab
            isReceptionist={isReceptionist}
            onOpenNewOrder={() => setOrdOpen(true)}
          />
        )}

        {tab === 'catalog' && (
          <CatalogTab
            catalogNamesList={catalogNamesList}
            stockedNamesSet={stockedNamesSet}
            catQuery={catQuery}
            setCatQuery={setCatQuery}
            pageSize={catalogPageSize}
            setPageSize={setCatalogPageSize}
            isReceptionist={isReceptionist}
            onAddToInventory={handleAddFromCatalog}
          />
        )}
      </SingleSurface>

      <AddRemedyModal
        open={medOpen}
        onClose={() => setMedOpen(false)}
        medForm={medForm}
        setMedForm={setMedForm}
        catalogNamesList={catalogNamesList}
      />

      <StockOrderModal
        open={ordOpen}
        onClose={() => setOrdOpen(false)}
        lowStockMeds={lowStockMeds}
        groupedRemedies={groupedRemedies}
      />
    </div>
  );
}
