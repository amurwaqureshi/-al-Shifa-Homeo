import React, { useState, useMemo, useEffect } from 'react';
import { ListOrdered, Plus, CheckCircle2, RotateCcw, QrCode, Search } from 'lucide-react';
import { useClinic } from '../../context/ClinicContext.jsx';
import { navigateTo, canRoleAccessRoute } from '../../services/router.js';
import { todayStr, nowTimeStr, getBillDueAmount } from '../../services/seed.js';
import { normalizePhoneDigits } from '../../domain/index.js';
import { playNewTokenSound, playAlertSound } from '../../services/sound.js';
import {
  SingleSurface,
  PageHeader,
  Button,
  ActionMenu,
  ConfirmDialog,
  EmptyState,
  FilterChip,
  inputClass
} from '../../design-system/primitives.jsx';
import { PatientFormModal } from '../patients/PatientsListPage.jsx';
import TokenCard from './TokenCard.jsx';
import {
  IssueTokenModal,
  EditVitalsModal,
  TokenSlipModal,
  ReceiveOfflineQrModal
} from './TokenModals.jsx';

function getStoredMaxTokenNo(dateStr) {
  try {
    return Number(localStorage.getItem(`alshifa_token_seq_${dateStr}`) || 0);
  } catch {
    return 0;
  }
}

function setStoredMaxTokenNo(dateStr, no) {
  try {
    localStorage.setItem(`alshifa_token_seq_${dateStr}`, String(no));
  } catch {}
}

function getStoredPackedMap(dateStr) {
  try {
    const raw = localStorage.getItem(`alshifa_packed_${dateStr}`);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function setStoredPackedMap(dateStr, map) {
  try {
    localStorage.setItem(`alshifa_packed_${dateStr}`, JSON.stringify(map || {}));
  } catch {}
}

export default function TokenQueuePage() {
  const {
    patients,
    patientsById,
    visits,
    medicinesByKey,
    bills,
    tokenQueue,
    saveTokenQueue,
    saveBill,
    importOfflineHandoff,
    settings,
    authRole,
    lang,
    showToast,
    t
  } = useClinic();

  const [modalOpen, setModalOpen] = useState(false);
  const [receiveQrOpen, setReceiveQrOpen] = useState(false);
  const [quickPatientOpen, setQuickPatientOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [confirmStatus, setConfirmStatus] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [slipToken, setSlipToken] = useState(null);
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [assignedDoctor, setAssignedDoctor] = useState(settings?.doc1Name || 'Dr. A. Khan');
  const [reason, setReason] = useState('');
  const [isPriority, setIsPriority] = useState(false);
  const [intakeVitals, setIntakeVitals] = useState({ bp: '', weight: '', temp: '', bsr: '' });
  const [vitalsTarget, setVitalsTarget] = useState(null);
  const [vitalsDraft, setVitalsDraft] = useState({ bp: '', weight: '', temp: '', bsr: '' });
  const today = todayStr();
  const [statusFilter, setStatusFilter] = useState('all');
  const [doctorFilter, setDoctorFilter] = useState('all');
  const [queueSearch, setQueueSearch] = useState('');
  const [packedMap, setPackedMap] = useState(() => getStoredPackedMap(today));
  const [isSaving, setIsSaving] = useState(false);
  const [collectingBillId, setCollectingBillId] = useState(null);

  // Sync default assignedDoctor whenever clinic settings hydrate
  useEffect(() => {
    if (settings?.doc1Name && !modalOpen) {
      setAssignedDoctor(prev =>
        prev === 'Dr. A. Khan' || !prev ? settings.doc1Name : prev
      );
    }
  }, [settings?.doc1Name, modalOpen]);

  const statusSortRank = item => {
    if (item.status === 'in_consultation') return 0;
    if (item.status === 'waiting') return item.priority ? 1 : 2;
    if (item.status === 'dispensing') return 3;
    if (item.status === 'skipped') return 4;
    if (item.status === 'completed') return 5;
    return 6;
  };

  const todayTokens = useMemo(
    () =>
      tokenQueue
        .filter(q => q.date === today)
        .sort((a, b) => {
          const rankDiff = statusSortRank(a) - statusSortRank(b);
          if (rankDiff !== 0) return rankDiff;
          return Number(a.tokenNo || 0) - Number(b.tokenNo || 0);
        }),
    [tokenQueue, today]
  );

  // O(N) pre-indexed status counts & today's visit/bill lookups (eliminates O(T*(V+B)) render loop)
  const statusCounts = useMemo(() => {
    const counts = { all: todayTokens.length, in_consultation: 0, waiting: 0, dispensing: 0, skipped: 0, completed: 0 };
    for (const q of todayTokens) {
      if (q.status === 'in_consultation') counts.in_consultation += 1;
      else if (q.status === 'waiting') counts.waiting += 1;
      else if (q.status === 'dispensing') counts.dispensing += 1;
      else if (q.status === 'skipped') counts.skipped += 1;
      else if (q.status === 'completed' || q.status === 'cancelled') counts.completed += 1;
    }
    return counts;
  }, [todayTokens]);

  const todayVisitByPatient = useMemo(() => {
    const map = new Map();
    for (const v of visits) {
      if (v.date !== today) continue;
      const existing = map.get(v.patientId);
      const vTs = Number(v.updatedAt || v.createdAt || 0);
      const eTs = existing ? Number(existing.updatedAt || existing.createdAt || 0) : -1;
      if (!existing || vTs >= eTs) map.set(v.patientId, v);
    }
    return map;
  }, [visits, today]);

  const { todayBillByVisit, todayBillByPatient } = useMemo(() => {
    const byVisit = new Map();
    const byPatient = new Map();
    for (const b of bills) {
      if (b.visitId) byVisit.set(b.visitId, b);
      if (b.date !== today) continue;
      const existing = byPatient.get(b.patientId);
      const bTs = Number(b.updatedAt || b.createdAt || 0);
      const eTs = existing ? Number(existing.updatedAt || existing.createdAt || 0) : -1;
      if (!existing || bTs >= eTs) byPatient.set(b.patientId, b);
    }
    return { todayBillByVisit: byVisit, todayBillByPatient: byPatient };
  }, [bills, today]);

  const doctorOptions = useMemo(() => {
    const names = new Set();
    if (settings?.doc1Name) names.add(settings.doc1Name);
    if (settings?.doc2Name) names.add(settings.doc2Name);
    todayTokens.forEach(q => {
      if (q.doctorName) names.add(q.doctorName);
    });
    return Array.from(names);
  }, [settings?.doc1Name, settings?.doc2Name, todayTokens]);

  const filteredTokens = useMemo(() => {
    const q = queueSearch.trim().toLowerCase();
    const qDigits = normalizePhoneDigits(queueSearch);
    return todayTokens.filter(item => {
      if (doctorFilter !== 'all' && item.doctorName !== doctorFilter) return false;
      if (statusFilter === 'waiting' && item.status !== 'waiting') return false;
      if (statusFilter === 'in_consultation' && item.status !== 'in_consultation') return false;
      if (statusFilter === 'completed' && item.status !== 'completed' && item.status !== 'cancelled') return false;
      if (
        statusFilter !== 'all' &&
        statusFilter !== 'waiting' &&
        statusFilter !== 'in_consultation' &&
        statusFilter !== 'completed' &&
        item.status !== statusFilter
      ) {
        return false;
      }
      if (!q) return true;
      const p = patientsById.get(item.patientId);
      const phone = item.patientPhone || p?.phone || '';
      if (
        String(item.tokenNo || '').includes(q.replace(/^#/, '')) ||
        String(item.patientName || '').toLowerCase().includes(q) ||
        String(item.patientId || '').toLowerCase().includes(q) ||
        String(phone).includes(q)
      ) {
        return true;
      }
      if (qDigits.length >= 3) {
        return normalizePhoneDigits(phone).includes(qDigits);
      }
      return false;
    });
  }, [todayTokens, statusFilter, doctorFilter, queueSearch, patientsById]);

  const existingActiveForSelected = useMemo(() => {
    if (!selectedPatientId) return null;
    return (
      todayTokens.find(
        q =>
          q.patientId === selectedPatientId &&
          (q.status === 'waiting' ||
            q.status === 'in_consultation' ||
            q.status === 'dispensing' ||
            q.status === 'skipped')
      ) || null
    );
  }, [todayTokens, selectedPatientId]);

  const completedCount = statusCounts.completed;

  const patientOptions = useMemo(
    () =>
      patients.map(p => ({
        value: p.id,
        label: p.name,
        sublabel: `${p.id}${p.phone ? ` · ${p.phone}` : ''}`
      })),
    [patients]
  );

  const handleIssueToken = async e => {
    e.preventDefault();
    if (!selectedPatientId || isSaving) return;
    setIsSaving(true);
    try {
      const patient = patientsById.get(selectedPatientId);
      const queueMax = todayTokens.reduce((max, item) => Math.max(max, Number(item.tokenNo || 0)), 0);
      const nextNo = Math.max(queueMax, getStoredMaxTokenNo(today)) + 1;
      const hasVitals = Boolean(
        intakeVitals.bp.trim() || intakeVitals.weight.trim() || intakeVitals.temp.trim() || intakeVitals.bsr.trim()
      );
      const newEntry = {
        id: `tok_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        date: today,
        time: nowTimeStr(),
        tokenNo: nextNo,
        patientId: selectedPatientId,
        patientName: patient?.name || selectedPatientId,
        patientPhone: patient?.phone || '',
        doctorName: assignedDoctor,
        reason: reason.trim(),
        vitals: hasVitals
          ? {
              bp: intakeVitals.bp.trim(),
              weight: intakeVitals.weight.trim(),
              temp: intakeVitals.temp.trim(),
              bsr: intakeVitals.bsr.trim()
            }
          : null,
        priority: Boolean(isPriority),
        status: 'waiting',
        updatedAt: Date.now()
      };
      await saveTokenQueue([...tokenQueue, newEntry]);
      setStoredMaxTokenNo(today, nextNo);
      playNewTokenSound();
      setModalOpen(false);
      setSelectedPatientId('');
      setReason('');
      setIsPriority(false);
      setIntakeVitals({ bp: '', weight: '', temp: '', bsr: '' });
      showToast(`${t('tokenNumber')} #${nextNo}`);
    } catch {
      showToast(t('actionFailed'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveVitalsEdit = async e => {
    e.preventDefault();
    if (!vitalsTarget || isSaving) return;
    setIsSaving(true);
    try {
      const hasV = Boolean(
        vitalsDraft.bp.trim() || vitalsDraft.weight.trim() || vitalsDraft.temp.trim() || vitalsDraft.bsr.trim()
      );
      const updated = tokenQueue.map(item =>
        item.id === vitalsTarget.id
          ? {
              ...item,
              vitals: hasV
                ? {
                    bp: vitalsDraft.bp.trim(),
                    weight: vitalsDraft.weight.trim(),
                    temp: vitalsDraft.temp.trim(),
                    bsr: vitalsDraft.bsr.trim()
                  }
                : null,
              updatedAt: Date.now()
            }
          : item
      );
      await saveTokenQueue(updated);
      setVitalsTarget(null);
      showToast(t('save'));
    } catch {
      showToast(t('actionFailed'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleTogglePriority = async item => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const updated = tokenQueue.map(q =>
        q.id === item.id ? { ...q, priority: !q.priority, updatedAt: Date.now() } : q
      );
      await saveTokenQueue(updated);
    } catch {
      showToast(t('actionFailed'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const applyStatusUpdate = async (tokenId, nextStatus) => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const updated = tokenQueue.map(item =>
        item.id === tokenId ? { ...item, status: nextStatus, updatedAt: Date.now() } : item
      );
      await saveTokenQueue(updated);
      showToast(t(`status_${nextStatus}`));
    } catch {
      showToast(t('actionFailed'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteToken = async () => {
    if (!deleteTarget || isSaving) return;
    setIsSaving(true);
    try {
      const next = tokenQueue.filter(item => item.id !== deleteTarget.id);
      await saveTokenQueue(next);
      setDeleteTarget(null);
      showToast(t('deleteSuccess'));
    } catch {
      showToast(t('actionFailed'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleClearCompleted = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      // Preserve today's highest token number before clearing completed tokens
      const queueMax = todayTokens.reduce((max, item) => Math.max(max, Number(item.tokenNo || 0)), 0);
      if (queueMax > getStoredMaxTokenNo(today)) setStoredMaxTokenNo(today, queueMax);
      const next = tokenQueue.filter(
        item => !(item.date === today && (item.status === 'completed' || item.status === 'cancelled'))
      );
      await saveTokenQueue(next);
      setClearOpen(false);
      showToast(t('clearCompleted'));
    } catch {
      showToast(t('actionFailed'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetToday = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const next = tokenQueue.filter(item => item.date !== today);
      await saveTokenQueue(next);
      setStoredMaxTokenNo(today, 0);
      setResetOpen(false);
      showToast(t('resetTodayQueue'), 'warning');
    } catch {
      showToast(t('actionFailed'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCollectFee = async (todayBill, paymentMethod = 'Cash') => {
    if (!todayBill || isSaving || collectingBillId) return;
    setIsSaving(true);
    setCollectingBillId(todayBill.id);
    try {
      await saveBill({
        ...todayBill,
        paidAmount: Number(todayBill.amount || 0),
        status: 'paid',
        paymentMethod: paymentMethod || todayBill.paymentMethod || 'Cash'
      });
      playAlertSound();
      showToast(t('paid'));
    } catch {
      showToast(t('actionFailed'), 'error');
    } finally {
      setCollectingBillId(null);
      setIsSaving(false);
    }
  };

  const handleTogglePacked = packKey => {
    setPackedMap(prev => {
      const next = { ...prev, [packKey]: !prev[packKey] };
      setStoredPackedMap(today, next);
      return next;
    });
  };

  const closeIssueTokenModal = () => {
    setModalOpen(false);
    setSelectedPatientId('');
    setReason('');
    setIsPriority(false);
    setIntakeVitals({ bp: '', weight: '', temp: '', bsr: '' });
  };

  const handleOpenEditVitals = item => {
    setVitalsTarget(item);
    setVitalsDraft({
      bp: item.vitals?.bp || '',
      weight: item.vitals?.weight || '',
      temp: item.vitals?.temp || '',
      bsr: item.vitals?.bsr || ''
    });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('queueTitle')}
        subtitle={today}
        dir={lang === 'ur' ? 'rtl' : 'ltr'}
        onBack={() => navigateTo('/dashboard')}
        actions={
          <div className="flex flex-nowrap items-center gap-1.5">
            <Button
              size="sm"
              onClick={() => setModalOpen(true)}
              title={t('issueNewToken')}
              aria-label={t('issueNewToken')}
              className="min-w-[44px] min-h-[44px] !px-0 sm:!px-3.5"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">{t('issueNewToken')}</span>
            </Button>
            <ActionMenu
              items={[
                canRoleAccessRoute(authRole, 'consultation') && {
                  key: 'offline-qr',
                  label: t('offlineQrHandoff'),
                  icon: QrCode,
                  tone: 'brand',
                  onClick: () => setReceiveQrOpen(true)
                },
                completedCount > 0 && {
                  key: 'clear-completed',
                  label: t('clearCompleted'),
                  icon: CheckCircle2,
                  onClick: () => setClearOpen(true)
                }
              ]}
            />
          </div>
        }
      />

      <SingleSurface>
        {todayTokens.length > 0 && (
          <div className="p-3 sm:px-6 space-y-2.5 border-b border-[var(--border-hairline)]">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5" />
                <input
                  type="search"
                  value={queueSearch}
                  onChange={e => setQueueSearch(e.target.value)}
                  placeholder={t('searchQueuePlaceholder')}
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
                { id: 'all', label: t('all'), count: statusCounts.all },
                { id: 'in_consultation', label: t('inRoomFilter'), count: statusCounts.in_consultation },
                { id: 'waiting', label: t('status_waiting'), count: statusCounts.waiting },
                { id: 'dispensing', label: t('status_dispensing'), count: statusCounts.dispensing },
                { id: 'skipped', label: t('status_skipped'), count: statusCounts.skipped },
                { id: 'completed', label: t('status_completed'), count: statusCounts.completed }
              ].map(f => (
                <FilterChip
                  key={f.id}
                  active={statusFilter === f.id}
                  label={f.label}
                  count={f.count}
                  onClick={() => setStatusFilter(f.id)}
                />
              ))}
            </div>
          </div>
        )}
        {filteredTokens.length === 0 ? (
          <EmptyState
            icon={ListOrdered}
            title={t('queueEmpty')}
            action={
              statusFilter === 'all' ? (
                <Button onClick={() => setModalOpen(true)}>
                  <Plus className="w-4 h-4" />
                  <span>{t('issueNewToken')}</span>
                </Button>
              ) : null
            }
          />
        ) : (
          <div className="divide-y divide-[var(--border-hairline)]">
            {filteredTokens.map(item => {
              const showVisit =
                item.status === 'dispensing' ||
                item.status === 'completed' ||
                item.status === 'in_consultation';
              const todayVisit = showVisit ? todayVisitByPatient.get(item.patientId) || null : null;
              const todayBill =
                item.status === 'dispensing' || item.status === 'completed'
                  ? (todayVisit && todayBillByVisit.get(todayVisit.id)) ||
                    todayBillByPatient.get(item.patientId) ||
                    null
                  : null;
              return (
                <TokenCard
                  key={item.id}
                  item={item}
                  patient={patientsById.get(item.patientId)}
                  todayVisit={todayVisit}
                  todayBill={todayBill}
                  medicinesByKey={medicinesByKey}
                  packedMap={packedMap}
                  onTogglePacked={handleTogglePacked}
                  clinicName={settings?.clinicName}
                  authRole={authRole}
                  lang={lang}
                  t={t}
                  onApplyStatus={applyStatusUpdate}
                  onRequestConfirmStatus={setConfirmStatus}
                  onEditVitals={handleOpenEditVitals}
                  onTogglePriority={handleTogglePriority}
                  onOpenSlip={setSlipToken}
                  onDelete={setDeleteTarget}
                  onCollectFee={handleCollectFee}
                  collectingBillId={collectingBillId}
                />
              );
            })}
          </div>
        )}
        {todayTokens.length > 0 && authRole !== 'receptionist' && (
          <div className="px-4 sm:px-6 py-3 border-t border-[var(--border-hairline)] bg-slate-50/50 dark:bg-slate-900/30 flex justify-end">
            <Button
              variant="dangerOutline"
              size="sm"
              onClick={() => setResetOpen(true)}
              title={t('resetTodayQueue')}
            >
              <RotateCcw className="w-4 h-4" />
              <span>{t('resetTodayQueue')}</span>
            </Button>
          </div>
        )}
      </SingleSurface>

      {/* Issue New Token Full-Screen Form */}
      <IssueTokenModal
        open={modalOpen}
        onClose={closeIssueTokenModal}
        onSubmit={handleIssueToken}
        patientsById={patientsById}
        patientOptions={patientOptions}
        selectedPatientId={selectedPatientId}
        onSelectPatient={setSelectedPatientId}
        onOpenQuickPatient={() => setQuickPatientOpen(true)}
        assignedDoctor={assignedDoctor}
        onChangeDoctor={setAssignedDoctor}
        settings={settings}
        reason={reason}
        onChangeReason={setReason}
        intakeVitals={intakeVitals}
        onChangeIntakeVitals={setIntakeVitals}
        existingActiveForSelected={existingActiveForSelected}
        isPriority={isPriority}
        onChangePriority={setIsPriority}
        isSaving={isSaving}
        t={t}
      />

      {/* Edit Intake Vitals Full-Screen Form */}
      <EditVitalsModal
        vitalsTarget={vitalsTarget}
        onClose={() => setVitalsTarget(null)}
        onSubmit={handleSaveVitalsEdit}
        vitalsDraft={vitalsDraft}
        onChangeVitalsDraft={setVitalsDraft}
        isSaving={isSaving}
        t={t}
      />

      {/* Token Slip Export Modal (JPG / PDF / WhatsApp — ZERO window.print) */}
      <TokenSlipModal
        slipToken={slipToken}
        onClose={() => setSlipToken(null)}
        patientsById={patientsById}
        settings={settings}
        showToast={showToast}
        t={t}
      />

      {/* Receive Offline Patient QR / Code Full-Screen Form (Doctor side — Zero Internet Required) */}
      <ReceiveOfflineQrModal
        open={receiveQrOpen}
        onClose={() => setReceiveQrOpen(false)}
        importOfflineHandoff={importOfflineHandoff}
        showToast={showToast}
        t={t}
      />

      {/* Confirm Status Update */}
      <ConfirmDialog
        open={Boolean(confirmStatus)}
        onClose={() => setConfirmStatus(null)}
        onConfirm={async () => {
          await applyStatusUpdate(confirmStatus.item.id, confirmStatus.nextStatus);
          setConfirmStatus(null);
        }}
        loading={isSaving}
        title={
          confirmStatus?.nextStatus === 'cancelled'
            ? t('confirmCancelToken')
            : t(`status_${confirmStatus?.nextStatus || 'completed'}`)
        }
        description={(() => {
          if (!confirmStatus) return '';
          const base = `#${confirmStatus.item.tokenNo} — ${confirmStatus.item.patientName}`;
          if (
            confirmStatus.nextStatus === 'completed' &&
            confirmStatus.item.status === 'dispensing'
          ) {
            const visit = todayVisitByPatient.get(confirmStatus.item.patientId) || null;
            const rxList = Array.isArray(visit?.rx) ? visit.rx.filter(m => m && m.name) : [];
            const hasUnpacked = rxList.some(
              (_, idx) => !packedMap[`${confirmStatus.item.id}:${idx}`]
            );
            const bill =
              (visit && todayBillByVisit.get(visit.id)) ||
              todayBillByPatient.get(confirmStatus.item.patientId) ||
              null;
            const hasDues = getBillDueAmount(bill) > 0;
            if (hasUnpacked || hasDues) {
              return `${base}\n${t('unpackedWarning')}`;
            }
          }
          return base;
        })()}
        confirmLabel={t('save')}
        cancelLabel={t('cancel')}
        tone={confirmStatus?.nextStatus === 'cancelled' ? 'danger' : 'warning'}
      />

      {/* Delete Individual Token Confirm */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteToken}
        loading={isSaving}
        title={t('deleteToken')}
        description={deleteTarget ? `#${deleteTarget.tokenNo} — ${deleteTarget.patientName}` : ''}
        confirmLabel={t('delete')}
        cancelLabel={t('cancel')}
      />

      {/* Clear Completed Confirm */}
      <ConfirmDialog
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        onConfirm={handleClearCompleted}
        loading={isSaving}
        title={t('confirmClearCompleted')}
        description={t('confirmClearCompletedDesc')}
        confirmLabel={t('clearCompleted')}
        cancelLabel={t('cancel')}
        tone="warning"
      />

      <PatientFormModal
        open={quickPatientOpen}
        onClose={() => setQuickPatientOpen(false)}
        zIndexClass="z-[70]"
        onSaved={p => {
          if (p?.id) setSelectedPatientId(p.id);
        }}
      />

      {/* Reset Today's Queue Confirm */}
      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={handleResetToday}
        loading={isSaving}
        title={t('resetTodayQueue')}
        description={t('resetQueueDesc')}
        confirmLabel={t('resetTodayQueue')}
        cancelLabel={t('cancel')}
      />
    </div>
  );
}
