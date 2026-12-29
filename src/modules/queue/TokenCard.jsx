import React from 'react';
import {
  Stethoscope,
  CheckCircle2,
  XCircle,
  Pill,
  Trash2,
  RotateCcw,
  Printer,
  MessageCircle,
  PauseCircle,
  Activity,
  AlertTriangle,
  Eye
} from 'lucide-react';
import { navigateTo, canRoleAccessRoute } from '../../services/router.js';
import { normalizeWhatsAppPhone } from '../../services/exportShare.js';
import { Button, Badge, ActionMenu } from '../../design-system/primitives.jsx';
import DispensingChecklist from './DispensingChecklist.jsx';

function statusTone(s) {
  if (s === 'waiting') return 'warning';
  if (s === 'in_consultation') return 'brand';
  if (s === 'dispensing') return 'info';
  if (s === 'skipped') return 'danger';
  if (s === 'completed') return 'success';
  return 'neutral';
}

export default function TokenCard({
  item,
  patient,
  todayVisit,
  todayBill,
  medicinesByKey,
  packedMap,
  onTogglePacked,
  clinicName,
  authRole,
  lang,
  t,
  onApplyStatus,
  onRequestConfirmStatus,
  onEditVitals,
  onTogglePriority,
  onOpenSlip,
  onDelete,
  onCollectFee,
  collectingBillId = null
}) {
  const isReceptionist = authRole === 'receptionist';
  const waPhone = normalizeWhatsAppPhone(item.patientPhone || patient?.phone);
  const resolvedClinicName = clinicName || 'Al - Shifa Homoeo Care';
  const waMsg =
    lang === 'ur'
      ? `السلام علیکم ${item.patientName}، ${clinicName || 'الشفاء ہومیو کیئر'} میں آپ کا او پی ڈی ٹوکن نمبر #${item.tokenNo} ہے (${item.doctorName})۔`
      : `Assalam-o-Alaikum ${item.patientName}, your OPD Token at ${resolvedClinicName} is #${item.tokenNo} (${item.doctorName}).`;

  const isClosed = item.status === 'completed' || item.status === 'cancelled';

  const accentClass =
    item.status === 'in_consultation'
      ? 'border-s-4 brand-border bg-teal-50/35 dark:bg-teal-950/15'
      : item.status === 'dispensing'
      ? 'border-s-4 border-s-sky-600 bg-sky-50/25 dark:bg-sky-950/10'
      : item.status === 'waiting' && item.priority
      ? 'border-s-4 border-s-red-500 bg-red-50/20 dark:bg-red-950/10'
      : item.status === 'skipped'
      ? 'border-s-4 border-s-amber-500 bg-amber-50/20 dark:bg-amber-950/10'
      : isClosed
      ? 'opacity-75'
      : '';

  const rxList = Array.isArray(todayVisit?.rx) ? todayVisit.rx.filter(m => m && m.name) : [];

  const canHold =
    item.status === 'waiting' || (item.status === 'in_consultation' && !isReceptionist);
  const canDelete =
    !isReceptionist || (item.status !== 'in_consultation' && item.status !== 'completed');

  const overflowItems = [
    (item.status === 'waiting' || item.status === 'skipped') && {
      key: 'edit-vitals',
      label: t('editVitals'),
      icon: Activity,
      tone: 'brand',
      onClick: () => onEditVitals(item)
    },
    item.status === 'waiting' && {
      key: 'priority',
      label: item.priority ? `${t('priorityUrgent')} ✓` : t('priorityUrgent'),
      icon: AlertTriangle,
      tone: item.priority ? 'danger' : 'default',
      onClick: () => onTogglePriority(item)
    },
    canHold && {
      key: 'hold',
      label: t('holdToken'),
      icon: PauseCircle,
      onClick: () => onApplyStatus(item.id, 'skipped')
    },
    {
      key: 'slip',
      label: t('thermalSlip'),
      icon: Printer,
      onClick: () => onOpenSlip({ ...item, waPhone, waMsg })
    },
    waPhone && {
      key: 'whatsapp',
      label: t('whatsapp'),
      icon: MessageCircle,
      href: `https://wa.me/${waPhone}?text=${encodeURIComponent(waMsg)}`,
      external: true
    },
    item.status === 'waiting' && {
      key: 'cancel',
      label: t('cancelToken'),
      icon: XCircle,
      onClick: () => onRequestConfirmStatus({ item, nextStatus: 'cancelled' })
    },
    canDelete && {
      key: 'delete',
      label: t('deleteToken'),
      icon: Trash2,
      tone: 'danger',
      onClick: () => onDelete(item)
    }
  ].filter(Boolean);

  return (
    <div className={`p-4 sm:px-6 space-y-3 transition ${accentClass}`}>
      {/* Top Row: Token + Patient Identity + Primary Action & Overflow Menu */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`w-12 h-12 rounded-xl flex flex-col items-center justify-center shrink-0 font-mono font-extrabold text-base ${
              item.status === 'in_consultation'
                ? 'brand-bg text-white shadow-sm'
                : item.priority && item.status === 'waiting'
                ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                : 'brand-soft-bg'
            }`}
          >
            #{item.tokenNo}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => navigateTo(`/patients/${encodeURIComponent(item.patientId)}`)}
                className="min-h-[44px] flex items-center text-start text-base font-bold text-slate-900 dark:text-white hover:underline truncate"
              >
                {item.patientName}
              </button>
              <Badge tone={statusTone(item.status)}>{t(`status_${item.status}`)}</Badge>
              {item.priority && (item.status === 'waiting' || item.status === 'in_consultation') && (
                <Badge tone="danger">{t('priorityUrgent')}</Badge>
              )}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {[item.doctorName, item.time, item.reason].filter(Boolean).join(' · ')}
            </div>
            {!isClosed && item.vitals && (item.vitals.bp || item.vitals.weight || item.vitals.temp || item.vitals.bsr) && (
              <div className="flex flex-wrap gap-1.5 mt-1.5 text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
                {item.vitals.bp && <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800">BP {item.vitals.bp}</span>}
                {item.vitals.weight && <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800">Wt {item.vitals.weight}</span>}
                {item.vitals.temp && <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800">Temp {item.vitals.temp}</span>}
                {item.vitals.bsr && <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800">BSR {item.vitals.bsr}</span>}
              </div>
            )}
          </div>
        </div>

        {/* Primary CTA Cluster + Clean Three-Dots ActionMenu */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {item.status === 'waiting' && canRoleAccessRoute(authRole, 'consultation') && (
            <Button
              size="sm"
              onClick={async () => {
                await onApplyStatus(item.id, 'in_consultation');
                navigateTo(`/consultation/new/${encodeURIComponent(item.patientId)}`);
              }}
            >
              <Stethoscope className="w-4 h-4" />
              <span>{t('callNext')}</span>
            </Button>
          )}
          {item.status === 'in_consultation' && !isReceptionist && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => onRequestConfirmStatus({ item, nextStatus: 'dispensing' })}
            >
              <Pill className="w-4 h-4" />
              <span>{t('markDispensing')}</span>
            </Button>
          )}
          {todayVisit && (item.status === 'dispensing' || item.status === 'completed') && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => navigateTo(`/visits/${encodeURIComponent(todayVisit.id)}`)}
            >
              <Eye className="w-4 h-4 brand-text" />
              <span>{t('viewPad')}</span>
            </Button>
          )}
          {(item.status === 'dispensing' || (item.status === 'in_consultation' && !isReceptionist)) && (
            <Button
              size="sm"
              variant={item.status === 'dispensing' ? 'primary' : 'secondary'}
              onClick={() => onRequestConfirmStatus({ item, nextStatus: 'completed' })}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{t('markCompleted')}</span>
            </Button>
          )}
          {(item.status === 'skipped' || item.status === 'cancelled') && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => onApplyStatus(item.id, 'waiting')}
            >
              <RotateCcw className="w-4 h-4 brand-text" />
              <span>{t('requeueToken')}</span>
            </Button>
          )}
          <ActionMenu items={overflowItems} />
        </div>
      </div>

      {/* Structured Dispensing Medicine Checklist Panel (when Ready for Medicine) */}
      {item.status === 'dispensing' && (
        <DispensingChecklist
          tokenId={item.id}
          rxList={rxList}
          packedMap={packedMap}
          onTogglePacked={onTogglePacked}
          medicinesByKey={medicinesByKey}
          todayBill={todayBill}
          onCollectFee={onCollectFee}
          isCollecting={Boolean(todayBill && collectingBillId === todayBill.id)}
          t={t}
        />
      )}
    </div>
  );
}
