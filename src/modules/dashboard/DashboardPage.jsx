import React, { useState, useMemo } from 'react';
import {
  Stethoscope,
  ListOrdered,
  UserPlus,
  Users,
  Wallet,
  AlertTriangle,
  CalendarClock,
  ChevronRight,
  ChevronLeft,
  Pill
} from 'lucide-react';
import { useClinic } from '../../context/ClinicContext.jsx';
import { navigateTo, canRoleAccessRoute } from '../../services/router.js';
import { todayStr, formatPKR } from '../../services/seed.js';
import { sortVisitsDesc } from '../../domain/index.js';
import {
  SingleSurface,
  SurfaceSection,
  PageHeader,
  Button,
  Badge,
  CollapsibleSection
} from '../../design-system/primitives.jsx';

export default function DashboardPage() {
  const { patients, patientsById, visits, activeFollowUps, medicines, bills, tokenQueue, authRole, lang, t } = useClinic();
  const [followUpLimit, setFollowUpLimit] = useState(5);
  const [lowStockLimit, setLowStockLimit] = useState(5);

  const today = todayStr();
  const ArrowIcon = lang === 'ur' ? ChevronLeft : ChevronRight;

  const isOwner = authRole === 'owner_doctor';
  const isReceptionist = authRole === 'receptionist';

  const stats = useMemo(() => {
    const todayVisits = visits.filter(v => v.date === today).length;
    const waitingTokens = tokenQueue.filter(
      q => q.date === today && (q.status === 'waiting' || q.status === 'in_consultation')
    ).length;
    const dispensingTokens = tokenQueue.filter(
      q => q.date === today && q.status === 'dispensing'
    ).length;
    const todayCollection = bills
      .filter(b => b.date === today)
      .reduce((sum, b) => sum + Number(b.paidAmount || 0), 0);
    return {
      todayVisits,
      waitingTokens,
      dispensingTokens,
      totalPatients: patients.length,
      todayCollection
    };
  }, [visits, tokenQueue, bills, patients.length, today]);

  // Single Source of Truth from ClinicContext (matches FollowUpsPage 100%)
  const dueFollowUps = activeFollowUps || [];

  const lowStock = useMemo(() => {
    return medicines
      .filter(m => Number(m.qty || 0) <= Number(m.reorderLevel || 5))
      .sort((a, b) => Number(a.qty || 0) - Number(b.qty || 0));
  }, [medicines]);

  const activeQueueList = useMemo(
    () =>
      tokenQueue
        .filter(q => q.date === today && (q.status === 'waiting' || q.status === 'in_consultation' || q.status === 'dispensing'))
        .sort((a, b) => Number(a.tokenNo || 0) - Number(b.tokenNo || 0)),
    [tokenQueue, today]
  );

  const todayVisitsList = useMemo(
    () => sortVisitsDesc(visits.filter(v => v.date === today)),
    [visits, today]
  );

  const kpis = isReceptionist
    ? [
        {
          label: t('waitingTokens'),
          value: stats.waitingTokens,
          icon: ListOrdered,
          onClick: () => navigateTo('/queue')
        },
        {
          label: t('status_dispensing'),
          value: stats.dispensingTokens,
          icon: Pill,
          onClick: () => navigateTo('/queue')
        },
        {
          label: t('totalPatients'),
          value: stats.totalPatients,
          icon: Users,
          onClick: () => navigateTo('/patients')
        },
        {
          label: t('dueFollowUps'),
          value: dueFollowUps.length,
          icon: CalendarClock,
          onClick: () => navigateTo('/followups')
        }
      ]
    : isOwner
    ? [
        {
          label: t('todayVisits'),
          value: stats.todayVisits,
          icon: Stethoscope,
          onClick: () => navigateTo('/register')
        },
        {
          label: t('waitingTokens'),
          value: stats.waitingTokens,
          icon: ListOrdered,
          onClick: () => navigateTo('/queue')
        },
        {
          label: t('totalPatients'),
          value: stats.totalPatients,
          icon: Users,
          onClick: () => navigateTo('/patients')
        },
        {
          label: t('todayCollection'),
          value: formatPKR(stats.todayCollection),
          icon: Wallet,
          onClick: () => navigateTo('/finance')
        }
      ]
    : [
        {
          label: t('waitingTokens'),
          value: stats.waitingTokens,
          icon: ListOrdered,
          onClick: () => navigateTo('/queue')
        },
        {
          label: t('todayVisits'),
          value: stats.todayVisits,
          icon: Stethoscope,
          onClick: () => navigateTo('/register')
        },
        {
          label: t('dueFollowUps'),
          value: dueFollowUps.length,
          icon: CalendarClock,
          onClick: () => navigateTo('/followups')
        },
        {
          label: t('lowStockItems'),
          value: lowStock.length,
          icon: AlertTriangle,
          onClick: () => navigateTo('/pharmacy')
        }
      ];

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('dashboardTitle')}
        subtitle={t(`role_${authRole}`)}
        actions={
          <div className="flex flex-nowrap items-center gap-1.5">
            <Button
              variant={isReceptionist ? 'primary' : 'secondary'}
              onClick={() => navigateTo('/queue')}
              title={t('issueToken')}
              aria-label={t('issueToken')}
              className="min-w-[44px] min-h-[44px] !px-0 sm:!px-4"
            >
              <ListOrdered className="w-4 h-4" />
              <span className="hidden sm:inline">{t('issueToken')}</span>
            </Button>
            {canRoleAccessRoute(authRole, 'consultation') && (
              <Button
                onClick={() => navigateTo('/consultation/new')}
                title={t('newConsultation')}
                aria-label={t('newConsultation')}
                className="min-w-[44px] min-h-[44px] !px-0 sm:!px-4"
              >
                <Stethoscope className="w-4 h-4" />
                <span className="hidden sm:inline">{t('newConsultation')}</span>
              </Button>
            )}
          </div>
        }
      />

      <SingleSurface>
        {/* Unified KPI Grid inside Single Surface */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 rtl:divide-x-reverse divide-[var(--border-hairline)]">
          {kpis.map(k => {
            const Icon = k.icon;
            return (
              <button
                key={k.label}
                type="button"
                onClick={k.onClick}
                className="p-4 sm:p-5 text-start hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition flex flex-col justify-between gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-400">
                    {k.label}
                  </span>
                  <Icon className="w-4 h-4 brand-text shrink-0" />
                </div>
                <div className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white font-heading">
                  {k.value}
                </div>
              </button>
            );
          })}
        </div>

        {/* Quick Actions Strip */}
        <SurfaceSection className="bg-slate-50/50 dark:bg-slate-900/30">
          <div className="flex flex-nowrap items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            <Button size="sm" variant="secondary" className="shrink-0 whitespace-nowrap" onClick={() => navigateTo('/patients')}>
              <UserPlus className="w-4 h-4" />
              <span>{t('registerPatient')}</span>
            </Button>
            <Button size="sm" variant="secondary" className="shrink-0 whitespace-nowrap" onClick={() => navigateTo('/queue')}>
              <ListOrdered className="w-4 h-4" />
              <span>{t('viewQueue')}</span>
            </Button>
            <Button size="sm" variant="secondary" className="shrink-0 whitespace-nowrap" onClick={() => navigateTo('/followups')}>
              <CalendarClock className="w-4 h-4" />
              <span>{t('navFollowUps')}</span>
            </Button>
            <Button size="sm" variant="secondary" className="shrink-0 whitespace-nowrap" onClick={() => navigateTo('/pharmacy')}>
              <Pill className="w-4 h-4" />
              <span>{t('navPharmacy')}</span>
            </Button>
            {canRoleAccessRoute(authRole, 'finance') && (
              <Button size="sm" variant="secondary" className="shrink-0 whitespace-nowrap" onClick={() => navigateTo('/finance')}>
                <Wallet className="w-4 h-4" />
                <span>{t('navFinance')}</span>
              </Button>
            )}
          </div>
        </SurfaceSection>

        {/* Role-Specific Section 1: Receptionist sees Live OPD Queue Desk; Doctors see Today's Consultations */}
        {isReceptionist ? (
          <CollapsibleSection
            title={t('queueTitle')}
            count={activeQueueList.length}
            badgeTone={activeQueueList.length > 0 ? 'brand' : 'neutral'}
            defaultOpen={true}
            rightAction={
              <button
                type="button"
                onClick={() => navigateTo('/queue')}
                className="min-h-[44px] px-3 inline-flex items-center rounded-xl text-sm font-semibold brand-text hover:underline"
              >
                {t('viewAll')}
              </button>
            }
          >
            {activeQueueList.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-2">{t('queueEmpty')}</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden">
                {activeQueueList.slice(0, 8).map(q => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => navigateTo('/queue')}
                    className="w-full min-h-[48px] px-4 py-2.5 flex items-center justify-between gap-3 text-start hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <div className="min-w-0 flex items-center gap-2.5">
                      <span className="font-mono text-xs font-bold px-2 py-1 rounded-lg brand-soft-bg">
                        #{q.tokenNo}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {q.patientName}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {[q.doctorName, q.time].filter(Boolean).join(' · ')}
                        </div>
                      </div>
                    </div>
                    <Badge tone={q.status === 'dispensing' ? 'info' : q.status === 'in_consultation' ? 'brand' : 'warning'}>
                      {t(`status_${q.status}`)}
                    </Badge>
                  </button>
                ))}
              </div>
            )}
          </CollapsibleSection>
        ) : (
          <CollapsibleSection
            title={t('todayConsults')}
            count={stats.todayVisits}
            badgeTone={stats.todayVisits > 0 ? 'brand' : 'neutral'}
            defaultOpen={false}
            rightAction={
              <button
                type="button"
                onClick={() => navigateTo('/register')}
                className="min-h-[44px] px-3 inline-flex items-center rounded-xl text-sm font-semibold brand-text hover:underline"
              >
                {t('viewAll')}
              </button>
            }
          >
            {stats.todayVisits === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-2">{t('noVisitsYet')}</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden">
                {todayVisitsList
                  .slice(0, 8)
                  .map(v => {
                    const pt = patientsById.get(v.patientId);
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => navigateTo(`/visits/${encodeURIComponent(v.id)}`)}
                        className="w-full min-h-[48px] px-4 py-2.5 flex items-center justify-between gap-3 text-start hover:bg-slate-50 dark:hover:bg-slate-800/50"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {pt?.name || v.patientName || v.patientId}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {(v.rx || []).map(m => `${m.name} ${m.potency || ''}`).join(' · ') || v.symptoms || '—'}
                          </div>
                        </div>
                        <ArrowIcon className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    );
                  })}
              </div>
            )}
          </CollapsibleSection>
        )}

        {/* Collapsible & Paginated Scheduled Follow-Ups */}
        <CollapsibleSection
          title={t('dueFollowUps')}
          count={dueFollowUps.length}
          badgeTone={dueFollowUps.length > 0 ? 'brand' : 'neutral'}
          defaultOpen={false}
          rightAction={
            <button
              type="button"
              onClick={() => navigateTo('/followups')}
              className="min-h-[44px] px-3 inline-flex items-center rounded-xl text-sm font-semibold brand-text hover:underline"
            >
              {t('viewAll')}
            </button>
          }
        >
          {dueFollowUps.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-2">{t('noFollowUpsDue')}</p>
          ) : (
            <div className="space-y-2">
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden">
                {dueFollowUps.slice(0, followUpLimit).map(v => {
                  const patient = patientsById.get(v.patientId);
                  const isOverdue = v.followUpDate < today;
                  const isToday = v.followUpDate === today;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => navigateTo(`/patients/${encodeURIComponent(v.patientId)}`)}
                      className="w-full min-h-[52px] px-4 py-2.5 flex items-center justify-between gap-3 text-start hover:bg-slate-50 dark:hover:bg-slate-800/50 transition"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {patient?.name || v.patientName || v.patientId}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">{v.followUpDate}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge tone={isOverdue ? 'danger' : isToday ? 'warning' : 'info'}>
                          {isOverdue ? t('overdue') : isToday ? t('today') : t('upcoming')}
                        </Badge>
                        <ArrowIcon className="w-4 h-4 text-slate-400" />
                      </div>
                    </button>
                  );
                })}
              </div>
              {dueFollowUps.length > 5 && (
                <button
                  type="button"
                  onClick={() => setFollowUpLimit(l => (l === 5 ? dueFollowUps.length : 5))}
                  className="min-h-[44px] px-3 inline-flex items-center rounded-xl text-sm font-semibold brand-text hover:underline"
                >
                  {followUpLimit === 5
                    ? `${t('showMore')} (${dueFollowUps.length - 5})`
                    : t('showLess')}
                </button>
              )}
            </div>
          )}
        </CollapsibleSection>

        {/* Collapsible & Paginated Low-Stock Alerts */}
        <CollapsibleSection
          title={t('lowStockPotencies')}
          count={lowStock.length}
          badgeTone={lowStock.length > 0 ? 'danger' : 'success'}
          defaultOpen={false}
          rightAction={
            <button
              type="button"
              onClick={() => navigateTo('/pharmacy')}
              className="min-h-[44px] px-3 inline-flex items-center rounded-xl text-sm font-semibold brand-text hover:underline"
            >
              {t('viewAll')}
            </button>
          }
        >
          {lowStock.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-2">{t('allStockHealthy')}</p>
          ) : (
            <div className="space-y-2">
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden">
                {lowStock.slice(0, lowStockLimit).map(m => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => navigateTo('/pharmacy')}
                    className="w-full min-h-[48px] px-4 py-2.5 flex items-center justify-between gap-3 text-start hover:bg-slate-50 dark:hover:bg-slate-800/50 transition"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {m.name} {m.potency || ''}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">{m.form || ''}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge tone="danger">
                        {t('stockQty')}: {m.qty}
                      </Badge>
                      <ArrowIcon className="w-4 h-4 text-slate-400" />
                    </div>
                  </button>
                ))}
              </div>
              {lowStock.length > 5 && (
                <button
                  type="button"
                  onClick={() => setLowStockLimit(l => (l === 5 ? lowStock.length : 5))}
                  className="min-h-[44px] px-3 inline-flex items-center rounded-xl text-sm font-semibold brand-text hover:underline"
                >
                  {lowStockLimit === 5
                    ? `${t('showMore')} (${lowStock.length - 5})`
                    : t('showLess')}
                </button>
              )}
            </div>
          )}
        </CollapsibleSection>
      </SingleSurface>
    </div>
  );
}
