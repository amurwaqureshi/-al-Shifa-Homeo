import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  PackageCheck,
  Plus,
  Trash2,
  CheckCircle2,
  MessageCircle,
  AlertTriangle
} from 'lucide-react';
import { useClinic } from '../../context/ClinicContext.jsx';
import {
  POTENCY_OPTIONS,
  formatPKR,
  DEFAULT_WHATSAPP_TEMPLATES,
  renderWhatsAppTemplate
} from '../../services/seed.js';
import {
  localDateStr,
  normalizePkWhatsAppPhone,
  parseNonNegativeNumber
} from '../../domain/index.js';
import {
  Button,
  Badge,
  ActionMenu,
  FullScreenForm,
  ConfirmDialog,
  Field,
  EmptyState,
  SearchSelect,
  FilterChip,
  inputClass
} from '../../design-system/primitives.jsx';

export function StockOrderModal({ open, onClose, lowStockMeds, groupedRemedies }) {
  const { suppliers, stockOrders, settings, updateSettings, showToast, t } = useClinic();
  const [ordSupplier, setOrdSupplier] = useState('');
  const [ordDate, setOrdDate] = useState(localDateStr());
  const [ordItems, setOrdItems] = useState([{ name: '', potency: '30C', qty: 5, unitPrice: 0 }]);
  const [isSaving, setIsSaving] = useState(false);

  const wasOpenRef = useRef(false);
  const initialSnapshotRef = useRef('');

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const nextSup = suppliers[0]?.name || '';
      const nextDate = localDateStr();
      const nextItems = [{ name: '', potency: '30C', qty: 5, unitPrice: 0 }];
      setOrdSupplier(nextSup);
      setOrdDate(nextDate);
      setOrdItems(nextItems);
      initialSnapshotRef.current = JSON.stringify({
        ordSupplier: nextSup,
        ordDate: nextDate,
        ordItems: nextItems
      });
    }
    wasOpenRef.current = open;
  }, [open, suppliers]);

  const isDirty =
    open &&
    JSON.stringify({ ordSupplier, ordDate, ordItems }) !== initialSnapshotRef.current;

  const fillLowStockIntoOrder = () => {
    if (lowStockMeds.length === 0) return;
    const mapped = lowStockMeds.map(m => ({
      name: m.name,
      potency: m.potency || '30C',
      qty: Math.max(
        5,
        parseNonNegativeNumber(m.reorderLevel, 5) * 2 - parseNonNegativeNumber(m.qty, 0)
      ),
      unitPrice: parseNonNegativeNumber(m.unitPrice, 0)
    }));
    setOrdItems(mapped);
  };

  const remedyOptions = useMemo(
    () => (groupedRemedies || []).map(g => g.name).filter(Boolean),
    [groupedRemedies]
  );

  const computedOrderTotal = useMemo(
    () =>
      ordItems.reduce(
        (sum, it) =>
          sum +
          parseNonNegativeNumber(it.qty, 0) * parseNonNegativeNumber(it.unitPrice, 0),
        0
      ),
    [ordItems]
  );

  const handleSaveOrder = async e => {
    e.preventDefault();
    if (isSaving) return;
    const validItems = ordItems
      .filter(it => it.name && it.name.trim())
      .map(it => ({
        name: it.name.trim(),
        potency: String(it.potency || '30C').trim(),
        qty: Math.max(1, parseNonNegativeNumber(it.qty, 1)),
        unitPrice: parseNonNegativeNumber(it.unitPrice, 0)
      }));
    if (!ordSupplier.trim() || validItems.length === 0) {
      showToast(t('actionFailed'), 'error');
      return;
    }

    setIsSaving(true);
    try {
      const itemsText = validItems
        .map(it => `${it.name} ${it.potency} x ${it.qty}`)
        .join(', ');
      const total = validItems.reduce((sum, it) => sum + it.qty * it.unitPrice, 0);
      const rawOrders = Array.isArray(settings?.stockOrders) ? settings.stockOrders : stockOrders;
      const now = Date.now();
      const next = [
        {
          id: `ord_${now}`,
          supplierName: ordSupplier.trim(),
          date: ordDate || localDateStr(),
          items: validItems,
          itemsText,
          total,
          status: 'pending',
          updatedAt: now
        },
        ...rawOrders
      ];
      await updateSettings({ stockOrders: next });
      onClose();
      showToast(t('save'));
    } catch {
      showToast(t('actionFailed'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <FullScreenForm
      open={open}
      onClose={onClose}
      title={t('createOrder')}
      maxWidth="max-w-2xl"
      isDirty={isDirty}
      footer={({ requestClose }) => (
        <div className="w-full flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm font-bold">
            {t('orderTotal')}:{' '}
            <span className="tabular-nums brand-text">{formatPKR(computedOrderTotal)}</span>
          </span>
          <div className="flex items-center gap-2 ms-auto">
            <Button variant="secondary" onClick={requestClose} disabled={isSaving}>
              {t('cancel')}
            </Button>
            <Button type="submit" form="stock-order-form" loading={isSaving}>
              {isSaving ? t('saving') : t('save')}
            </Button>
          </div>
        </div>
      )}
    >
      <form id="stock-order-form" onSubmit={handleSaveOrder} className="space-y-4">
        <div className="grid sm:grid-cols-2 gap-3 items-end">
          <Field label={t('supplierName')}>
            <select
              required
              value={ordSupplier}
              onChange={e => setOrdSupplier(e.target.value)}
              className={inputClass}
            >
              <option value="">—</option>
              {suppliers.map(s => (
                <option key={s.id} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('date')}>
            <input
              type="date"
              value={ordDate}
              onChange={e => setOrdDate(e.target.value)}
              className={inputClass}
            />
          </Field>
        </div>

        {lowStockMeds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                {t('lowStockItems')}: {lowStockMeds.length}
              </span>
            </div>
            <Button size="sm" variant="secondary" onClick={fillLowStockIntoOrder}>
              {t('addLowStockItems')}
            </Button>
          </div>
        )}

        <div className="space-y-2.5">
          {ordItems.map((it, idx) => (
            <div
              key={idx}
              className="p-3 rounded-xl border border-[var(--border-hairline)] bg-slate-50/50 dark:bg-slate-900/40 grid grid-cols-2 sm:grid-cols-12 gap-2.5 items-end"
            >
              <div className="col-span-2 sm:col-span-5">
                <Field label={t('remedyName')}>
                  <SearchSelect
                    value={it.name}
                    onChange={val =>
                      setOrdItems(prev =>
                        prev.map((row, i) => (i === idx ? { ...row, name: val } : row))
                      )
                    }
                    options={remedyOptions}
                    placeholder={t('remedyName')}
                    allowCustom={true}
                    compact={true}
                  />
                </Field>
              </div>
              <div className="col-span-1 sm:col-span-2">
                <Field label={t('potency')}>
                  <SearchSelect
                    value={it.potency}
                    onChange={val =>
                      setOrdItems(prev =>
                        prev.map((row, i) => (i === idx ? { ...row, potency: val } : row))
                      )
                    }
                    options={POTENCY_OPTIONS}
                    placeholder={t('potency')}
                    allowCustom={true}
                    compact={true}
                  />
                </Field>
              </div>
              <div className="col-span-1 sm:col-span-2">
                <Field label={t('qtyLabel')}>
                  <input
                    type="number"
                    inputMode="numeric"
                    enterKeyHint="next"
                    min="1"
                    value={it.qty}
                    placeholder={t('qtyLabel')}
                    onFocus={e => e.target.select()}
                    onChange={e =>
                      setOrdItems(prev =>
                        prev.map((row, i) => (i === idx ? { ...row, qty: e.target.value } : row))
                      )
                    }
                    className={inputClass}
                  />
                </Field>
              </div>
              <div className={ordItems.length > 1 ? 'col-span-1 sm:col-span-2' : 'col-span-2 sm:col-span-3'}>
                <Field label={t('priceLabel')}>
                  <input
                    type="number"
                    inputMode="decimal"
                    enterKeyHint="done"
                    min="0"
                    step="any"
                    value={it.unitPrice}
                    placeholder={t('priceLabel')}
                    onFocus={e => e.target.select()}
                    onChange={e =>
                      setOrdItems(prev =>
                        prev.map((row, i) => (i === idx ? { ...row, unitPrice: e.target.value } : row))
                      )
                    }
                    className={inputClass}
                  />
                </Field>
              </div>
              {ordItems.length > 1 && (
                <div className="col-span-1 sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setOrdItems(prev => prev.filter((_, i) => i !== idx))}
                    title={t('delete')}
                    aria-label={t('delete')}
                    className="touch-target min-w-[44px] min-h-[44px] shrink-0 inline-flex items-center justify-center rounded-xl text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          ))}
          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              setOrdItems(prev => [...prev, { name: '', potency: '30C', qty: 5, unitPrice: 0 }])
            }
          >
            <Plus className="w-4 h-4" />
            <span>{t('add')}</span>
          </Button>
        </div>
      </form>
    </FullScreenForm>
  );
}

export default function StockOrdersTab({ isReceptionist, onOpenNewOrder }) {
  const {
    medicines,
    receiveStockOrderAtomic,
    suppliers,
    stockOrders,
    settings,
    updateSettings,
    showToast,
    t
  } = useClinic();
  const [receiveTarget, setReceiveTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [isSaving, setIsSaving] = useState(false);

  const visibleOrders = useMemo(
    () => (stockOrders || []).filter(o => o && !o._deleted),
    [stockOrders]
  );

  const filteredOrders = useMemo(() => {
    if (statusFilter === 'all') return visibleOrders;
    return visibleOrders.filter(o => (o.status || 'pending') === statusFilter);
  }, [visibleOrders, statusFilter]);

  const suppliersByName = useMemo(() => {
    const map = new Map();
    (suppliers || []).forEach(s => {
      const k = String(s?.name || '').trim().toLowerCase();
      if (k) map.set(k, s);
    });
    return map;
  }, [suppliers]);

  const confirmReceiveOrder = async () => {
    if (!receiveTarget || isSaving) return;
    setIsSaving(true);
    try {
      const medMap = new Map();
      medicines.forEach(m => {
        const key = `${String(m?.name || '').trim().toLowerCase()}||${String(m?.potency || '').trim().toLowerCase()}`;
        medMap.set(key, { ...m });
      });

      const changedKeys = new Set();
      if (Array.isArray(receiveTarget.items)) {
        const now = Date.now();
        for (const it of receiveTarget.items) {
          const cleanName = String(it?.name || '').trim();
          if (!cleanName) continue;
          const cleanPotency = String(it?.potency || '30C').trim();
          const addQty = parseNonNegativeNumber(it?.qty, 0);
          const key = `${cleanName.toLowerCase()}||${cleanPotency.toLowerCase()}`;
          const existing = medMap.get(key);
          if (existing) {
            const incomingPrice = parseNonNegativeNumber(it?.unitPrice, 0);
            medMap.set(key, {
              ...existing,
              qty: parseNonNegativeNumber(existing.qty, 0) + addQty,
              ...(incomingPrice > 0 ? { unitPrice: incomingPrice } : {})
            });
            changedKeys.add(key);
          } else {
            const newMed = {
              id: `med_${now}_${Math.random().toString(36).slice(2, 6)}`,
              name: cleanName,
              potency: cleanPotency,
              form: '30ml Dilution',
              qty: addQty,
              reorderLevel: 5,
              unitPrice: parseNonNegativeNumber(it?.unitPrice, 0),
              supplier: receiveTarget.supplierName || ''
            };
            medMap.set(key, newMed);
            changedKeys.add(key);
          }
        }
      }

      const medicineRecords = Array.from(changedKeys).map(k => medMap.get(k));
      const rawOrders = Array.isArray(settings?.stockOrders) ? settings.stockOrders : stockOrders;
      const now = Date.now();
      const nextOrders = rawOrders.map(o =>
        o && o.id === receiveTarget.id ? { ...o, status: 'received', updatedAt: now } : o
      );

      await receiveStockOrderAtomic(medicineRecords, nextOrders);
      setReceiveTarget(null);
      showToast(t('orderReceived'));
    } catch {
      showToast(t('actionFailed'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const deleteOrder = async orderId => {
    const now = Date.now();
    const rawOrders = Array.isArray(settings?.stockOrders) ? settings.stockOrders : stockOrders;
    const nextOrders = rawOrders.map(o =>
      o && o.id === orderId ? { ...o, _deleted: true, deletedAt: now, updatedAt: now } : o
    );
    await updateSettings({ stockOrders: nextOrders });
  };

  return (
    <div>
      {visibleOrders.length > 0 && (
        <div className="p-4 sm:px-6 border-b border-[var(--border-hairline)] flex flex-nowrap overflow-x-auto no-scrollbar items-center gap-1.5">
          {[
            { id: 'all', label: t('all') },
            { id: 'pending', label: t('orderPending') },
            { id: 'received', label: t('orderReceived') }
          ].map(f => (
            <FilterChip
              key={f.id}
              active={statusFilter === f.id}
              label={f.label}
              onClick={() => setStatusFilter(f.id)}
            />
          ))}
        </div>
      )}
      {filteredOrders.length === 0 ? (
        <EmptyState
          icon={PackageCheck}
          title={t('noResults')}
          action={
            !isReceptionist && visibleOrders.length === 0 ? (
              <Button onClick={onOpenNewOrder}>
                <Plus className="w-4 h-4" />
                <span>{t('createOrder')}</span>
              </Button>
            ) : null
          }
        />
      ) : (
        <div className="divide-y divide-[var(--border-hairline)]">
          {filteredOrders.map(o => {
            const supObj = suppliersByName.get(String(o.supplierName || '').trim().toLowerCase());
            const waPhone = normalizePkWhatsAppPhone(supObj?.phone);
            const formattedItems = Array.isArray(o.items)
              ? o.items.map((it, idx) => `${idx + 1}. ${it.name} ${it.potency} x ${it.qty}`).join('\n')
              : o.itemsText || '';
            const waMsg = renderWhatsAppTemplate(
              settings?.whatsappTemplates?.whatsappOrderTemplate ||
                DEFAULT_WHATSAPP_TEMPLATES.whatsappOrderTemplate,
              {
                supplier: o.supplierName,
                clinic: settings?.clinicName || 'Al - Shifa Homoeo Care',
                items: formattedItems
              }
            );

            return (
              <div
                key={o.id}
                className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      {o.supplierName}
                    </span>
                    <Badge tone={o.status === 'received' ? 'success' : 'warning'}>
                      {o.status === 'received' ? t('orderReceived') : t('orderPending')}
                    </Badge>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {o.date} · {o.itemsText}
                  </div>
                </div>
                <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 w-full sm:w-auto">
                  <span className="text-sm font-bold tabular-nums">{formatPKR(o.total)}</span>
                  <div className="flex items-center gap-1.5 flex-nowrap shrink-0">
                    {o.status !== 'received' && !isReceptionist ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        title={t('markReceived')}
                        aria-label={t('markReceived')}
                        className="min-w-[44px] min-h-[44px] !px-0 sm:!px-3.5"
                        onClick={() => setReceiveTarget(o)}
                      >
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        <span className="hidden sm:inline">{t('markReceived')}</span>
                      </Button>
                    ) : (
                      waPhone && (
                        <a
                          href={`https://wa.me/${waPhone}?text=${encodeURIComponent(waMsg)}`}
                          target="_blank"
                          rel="noreferrer"
                          title={t('sendOrderWhatsApp')}
                          aria-label={t('sendOrderWhatsApp')}
                          className="touch-target min-w-[44px] min-h-[44px] px-0 sm:px-3 rounded-xl border border-emerald-200 dark:border-emerald-900/60 text-emerald-600 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                        >
                          <MessageCircle className="w-4 h-4" />
                          <span className="hidden sm:inline">{t('whatsapp')}</span>
                        </a>
                      )
                    )}
                    <ActionMenu
                      items={[
                        o.status !== 'received' &&
                          !isReceptionist &&
                          waPhone && {
                            key: 'whatsapp',
                            label: t('sendOrderWhatsApp'),
                            icon: MessageCircle,
                            href: `https://wa.me/${waPhone}?text=${encodeURIComponent(waMsg)}`,
                            external: true,
                            tone: 'brand'
                          },
                        !isReceptionist && {
                          key: 'delete',
                          label: t('delete'),
                          icon: Trash2,
                          tone: 'danger',
                          onClick: () => setDeleteTarget(o)
                        }
                      ]}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Confirm Mark Order Received */}
      <ConfirmDialog
        open={Boolean(receiveTarget)}
        onClose={() => setReceiveTarget(null)}
        onConfirm={confirmReceiveOrder}
        title={t('confirmMarkReceived')}
        description={
          receiveTarget
            ? `${t('confirmMarkReceivedDesc')} (${receiveTarget.supplierName})`
            : ''
        }
        confirmLabel={t('markReceived')}
        cancelLabel={t('cancel')}
        tone="warning"
        loading={isSaving}
      />

      {/* Confirm Delete Order */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget || isSaving) return;
          setIsSaving(true);
          try {
            await deleteOrder(deleteTarget.id);
            setDeleteTarget(null);
            showToast(t('deleteSuccess'));
          } catch {
            showToast(t('actionFailed'), 'error');
          } finally {
            setIsSaving(false);
          }
        }}
        title={t('confirmDelete')}
        description={deleteTarget?.supplierName || ''}
        confirmLabel={t('delete')}
        cancelLabel={t('cancel')}
        loading={isSaving}
      />
    </div>
  );
}
