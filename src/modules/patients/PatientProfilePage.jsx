import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Stethoscope,
  QrCode,
  Pencil,
  Trash2,
  User,
  Activity,
  Users,
  Columns,
  Plus,
  Copy,
  RefreshCw,
  ExternalLink,
  Eye,
  Receipt
} from 'lucide-react';
import { useClinic } from '../../context/ClinicContext.jsx';
import { navigateTo, canRoleAccessRoute } from '../../services/router.js';
import { generateQrDataUrl } from '../../services/qrcode.js';
import { formatPKR, DEFAULT_WHATSAPP_TEMPLATES, renderWhatsAppTemplate } from '../../services/seed.js';
import {
  localDateStr,
  sortVisitsDesc,
  formatRxLine,
  computeLatestBmi,
  DEFAULT_CLINIC_NAME
} from '../../domain/index.js';
import ExportShareBar from '../../design-system/ExportShareBar.jsx';
import {
  SingleSurface,
  PageHeader,
  Button,
  ActionMenu,
  Badge,
  TabBar,
  Modal,
  FullScreenForm,
  ConfirmDialog,
  Field,
  SearchSelect,
  inputClass
} from '../../design-system/primitives.jsx';
import { PatientFormModal } from './PatientsListPage.jsx';
import VisitComparePage from './VisitComparePage.jsx';
import ReceiptModal from '../finance/ReceiptModal.jsx';

const createEmptyLabForm = () => ({ name: '', value: '', unit: '', range: '', date: localDateStr() });

export default function PatientProfilePage({ patientId }) {
  const {
    patients,
    patientsById,
    visits,
    bills,
    settings,
    savePatient,
    deletePatient,
    deleteVisit,
    generateOrSyncPortal,
    revokePortal,
    authRole,
    lang,
    showToast,
    t
  } = useClinic();

  const isReceptionist = authRole === 'receptionist';
  const [activeTab, setActiveTab] = useState('overview');
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [revokeOpen, setRevokeOpen] = useState(false);
  const [regenerateQrOpen, setRegenerateQrOpen] = useState(false);
  const [unlinkTarget, setUnlinkTarget] = useState(null);
  const [deleteLabTarget, setDeleteLabTarget] = useState(null);
  const [editingLabId, setEditingLabId] = useState(null);
  const [editingLabIndex, setEditingLabIndex] = useState(null);
  const [deleteVisitTarget, setDeleteVisitTarget] = useState(null);
  const [receiptBill, setReceiptBill] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [qrBusy, setQrBusy] = useState(false);
  const [livePortalToken, setLivePortalToken] = useState('');
  const [portalError, setPortalError] = useState('');
  const qrCardRef = useRef(null);

  // Add/Edit Lab state
  const [labOpen, setLabOpen] = useState(false);
  const [labForm, setLabForm] = useState(createEmptyLabForm);
  const [initialLabForm, setInitialLabForm] = useState(createEmptyLabForm);

  // Link Family state
  const [familyOpen, setFamilyOpen] = useState(false);
  const [familyTargetId, setFamilyTargetId] = useState('');
  const [familyRelation, setFamilyRelation] = useState('');

  // Reset patient-scoped ephemeral state whenever patientId changes (prevents cross-patient portal token leak)
  useEffect(() => {
    const empty = createEmptyLabForm();
    setLivePortalToken('');
    setActiveTab('overview');
    setPortalError('');
    setLabForm(empty);
    setInitialLabForm(empty);
    setEditingLabId(null);
    setEditingLabIndex(null);
    setLabOpen(false);
    setFamilyOpen(false);
    setFamilyTargetId('');
    setFamilyRelation('');
    setQrOpen(false);
    setRegenerateQrOpen(false);
    setReceiptBill(null);
  }, [patientId]);

  const patient = useMemo(() => patientsById.get(patientId) || null, [patientsById, patientId]);
  const patientVisits = useMemo(
    () => sortVisitsDesc(visits.filter(v => v.patientId === patientId)),
    [visits, patientId]
  );
  const patientBills = useMemo(
    () =>
      bills
        .filter(b => b.patientId === patientId)
        .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0)),
    [bills, patientId]
  );
  const pendingDues = useMemo(
    () =>
      patientBills.reduce(
        (sum, b) => sum + Math.max(0, Number(b.amount || 0) - Number(b.paidAmount || 0)),
        0
      ),
    [patientBills]
  );

  const activePortalToken = livePortalToken || patient?.portalToken || '';
  const portalUrl = activePortalToken
    ? `${window.location.origin}/#/p/${activePortalToken}`
    : '';
  const qrDataUrl = useMemo(
    () => (qrOpen && portalUrl ? generateQrDataUrl(portalUrl, 200) : ''),
    [qrOpen, portalUrl]
  );

  const otherPatients = useMemo(
    () =>
      patients
        .filter(p => p.id !== patientId)
        .map(p => ({ value: p.id, label: p.name, sublabel: `${p.id} · ${p.phone || ''}` })),
    [patients, patientId]
  );

  const latestBmi = useMemo(() => computeLatestBmi(patientVisits), [patientVisits]);

  const sortedLabs = useMemo(() => {
    const raw = Array.isArray(patient?.labs) ? patient.labs : [];
    return raw
      .map((lab, origIdx) => ({ lab, origIdx }))
      .sort((a, b) => String(b.lab?.date || '').localeCompare(String(a.lab?.date || '')));
  }, [patient?.labs]);

  const isLabDirty = useMemo(
    () =>
      labForm.name !== initialLabForm.name ||
      labForm.value !== initialLabForm.value ||
      labForm.unit !== initialLabForm.unit ||
      labForm.range !== initialLabForm.range ||
      labForm.date !== initialLabForm.date,
    [labForm, initialLabForm]
  );

  const isFamilyDirty = Boolean(familyTargetId || familyRelation.trim());

  if (!patient) {
    return (
      <SingleSurface className="p-8 text-center space-y-4">
        <p className="text-base font-semibold">{t('noResults')}</p>
        <Button variant="secondary" onClick={() => navigateTo('/patients')}>
          {t('back')}
        </Button>
      </SingleSurface>
    );
  }

  const openAddLabForm = () => {
    const empty = createEmptyLabForm();
    setEditingLabId(null);
    setEditingLabIndex(null);
    setLabForm(empty);
    setInitialLabForm(empty);
    setLabOpen(true);
  };

  const openEditLabForm = (l, idx) => {
    const populated = {
      name: l.name || l.type || l.label || '',
      value: l.value || '',
      unit: l.unit || '',
      range: l.range || '',
      date: l.date || localDateStr()
    };
    setEditingLabId(l.id || null);
    setEditingLabIndex(idx);
    setLabForm(populated);
    setInitialLabForm(populated);
    setLabOpen(true);
  };

  const closeLabForm = () => {
    const empty = createEmptyLabForm();
    setLabOpen(false);
    setEditingLabId(null);
    setEditingLabIndex(null);
    setLabForm(empty);
    setInitialLabForm(empty);
  };

  const closeFamilyForm = () => {
    setFamilyOpen(false);
    setFamilyTargetId('');
    setFamilyRelation('');
  };

  const handleSyncPortal = async (forceNew = false) => {
    setQrBusy(true);
    setPortalError('');
    try {
      const res = await generateOrSyncPortal(patient, forceNew);
      if (res?.token) {
        setLivePortalToken(res.token);
        showToast(t('syncedStatus'));
      } else {
        setPortalError(res?.error || t('actionFailed'));
      }
    } catch {
      setPortalError(t('actionFailed'));
    } finally {
      setQrBusy(false);
    }
  };

  const handleAddLab = async e => {
    e.preventDefault();
    if (!labForm.name.trim() || !labForm.value.trim() || isSaving) return;
    setIsSaving(true);
    try {
      const existing = patient.labs || [];
      const isEditing = editingLabId !== null || editingLabIndex !== null;
      const nextLabs = isEditing
        ? existing.map((x, idx) => {
            const match = editingLabId ? x.id === editingLabId : idx === editingLabIndex;
            return match ? { ...x, ...labForm, id: x.id || `lab_${Date.now()}` } : x;
          })
        : [{ id: `lab_${Date.now()}`, ...labForm, addedByRole: authRole }, ...existing];
      await savePatient({ ...patient, labs: nextLabs });
      closeLabForm();
      showToast(isEditing ? t('labRecordUpdated') : t('save'));
    } catch {
      showToast(t('actionFailed'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleLinkFamily = async e => {
    e.preventDefault();
    if (!familyTargetId || isSaving) return;
    setIsSaving(true);
    try {
      const target = patientsById.get(familyTargetId);
      const rel = familyRelation.trim();
      const nextLinks = [
        ...(patient.familyLinks || []).filter(f => f.patientId !== familyTargetId),
        {
          patientId: familyTargetId,
          name: target?.name || familyTargetId,
          relationship: rel
        }
      ];
      await savePatient({ ...patient, familyLinks: nextLinks });
      if (target) {
        const reciprocalLinks = [
          ...(target.familyLinks || []).filter(f => f.patientId !== patient.id),
          {
            patientId: patient.id,
            name: patient.name || patient.id,
            relationship: rel || 'Family'
          }
        ];
        await savePatient({ ...target, familyLinks: reciprocalLinks });
      }
      closeFamilyForm();
      showToast(t('save'));
    } catch {
      showToast(t('actionFailed'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (isDeleting) return;
    setIsDeleting(true);
    try {
      await deletePatient(patient.id);
      setDeleteOpen(false);
      showToast(t('deleteSuccess'));
      navigateTo('/patients');
    } catch {
      showToast(t('actionFailed'), 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCopyPortalLink = async () => {
    try {
      if (!navigator.clipboard?.writeText) {
        showToast(t('actionFailed'), 'error');
        return;
      }
      await navigator.clipboard.writeText(portalUrl);
      showToast(t('copied'));
    } catch {
      showToast(t('actionFailed'), 'error');
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={patient.name}
        subtitle={`${patient.id}${patient.guardian ? ` · ${patient.guardian}` : ''}${
          patient.age ? ` · ${patient.age}` : ''
        }${patient.phone ? ` · ${patient.phone}` : ''}`}
        dir={lang === 'ur' ? 'rtl' : 'ltr'}
        onBack={() => navigateTo('/patients')}
        actions={
          <div className="flex flex-nowrap items-center gap-1.5">
            {canRoleAccessRoute(authRole, 'consultation') ? (
              <Button
                onClick={() => navigateTo(`/consultation/new/${encodeURIComponent(patient.id)}`)}
                aria-label={t('newConsultation')}
                title={t('newConsultation')}
                className="min-w-[44px] min-h-[44px] !px-0 sm:!px-3.5"
              >
                <Stethoscope className="w-4 h-4" />
                <span className="hidden sm:inline">{t('newConsultation')}</span>
              </Button>
            ) : (
              <Button
                onClick={() => setEditOpen(true)}
                aria-label={t('edit')}
                title={t('edit')}
                className="min-w-[44px] min-h-[44px] !px-0 sm:!px-3.5"
              >
                <Pencil className="w-4 h-4" />
                <span className="hidden sm:inline">{t('edit')}</span>
              </Button>
            )}
            <ActionMenu
              items={[
                {
                  key: 'portal-qr',
                  label: t('portalQr'),
                  icon: QrCode,
                  tone: 'brand',
                  onClick: () => setQrOpen(true)
                },
                canRoleAccessRoute(authRole, 'consultation') && {
                  key: 'edit',
                  label: t('edit'),
                  icon: Pencil,
                  onClick: () => setEditOpen(true)
                },
                !isReceptionist && {
                  key: 'delete',
                  label: t('delete'),
                  icon: Trash2,
                  tone: 'danger',
                  onClick: () => setDeleteOpen(true)
                }
              ]}
            />
          </div>
        }
      />

      {/* Single-Surface Profile Container — Zero Fragmented Floating Boxes */}
      <SingleSurface>
        <TabBar
          activeTab={activeTab}
          onChange={setActiveTab}
          tabs={[
            { id: 'overview', label: t('tabOverview'), icon: User, count: patientVisits.length },
            { id: 'labs', label: t('tabLabs'), icon: Activity, count: (patient.labs || []).length },
            { id: 'bills', label: t('portalBills'), icon: Receipt, count: patientBills.length },
            {
              id: 'family',
              label: t('tabFamily'),
              icon: Users,
              count: (patient.familyLinks || []).length
            },
            ...(authRole !== 'receptionist' ? [{ id: 'compare', label: t('tabCompare'), icon: Columns }] : [])
          ]}
        />

        <div className="p-4 sm:p-6">
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Patient Summary Metadata Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 pb-5 border-b border-[var(--border-hairline)]">
                <div>
                  <div className="text-xs font-semibold text-slate-500">{t('patientType')}</div>
                  <div className="mt-1">
                    <Badge tone={patient.careType === 'chronic' ? 'warning' : 'brand'}>
                      {patient.careType === 'chronic' ? t('chronicType') : t('opdType')}
                    </Badge>
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-500">{t('pendingDues')}</div>
                  <div className="mt-1">
                    <Badge tone={pendingDues > 0 ? 'danger' : 'success'}>
                      {formatPKR(pendingDues)}
                    </Badge>
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-500">{t('allergies')}</div>
                  <div className="text-sm font-medium text-slate-900 dark:text-white mt-1">
                    {patient.allergies || '—'}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-500">{t('address')}</div>
                  <div className="text-sm font-medium text-slate-900 dark:text-white mt-1">
                    {patient.address || '—'}
                  </div>
                </div>
              </div>

              {patient.medicalHistory && (
                <div className="pb-5 border-b border-[var(--border-hairline)]">
                  <div className="text-xs font-semibold text-slate-500 mb-1">
                    {t('medicalHistory')}
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                    {patient.medicalHistory}
                  </p>
                </div>
              )}

              {/* Quick Medical Summary & Latest Vitals / BMI Strip */}
              {(() => {
                const latestV = patientVisits[0]?.vitals || {};
                if (!latestV.bp && !latestV.bsr && !latestV.weight && !latestBmi) return null;
                return (
                  <div className="flex flex-wrap items-center gap-2 pb-4 border-b border-[var(--border-hairline)]">
                    <span className="text-xs font-bold uppercase tracking-wide text-slate-500 me-1">
                      {t('latestVitals')}:
                    </span>
                    {latestV.bp && <Badge tone="info">{t('bp')}: {latestV.bp}</Badge>}
                    {latestV.bsr && <Badge tone="info">{t('bsr')}: {latestV.bsr}</Badge>}
                    {latestV.weight && <Badge tone="neutral">{t('weight')}: {latestV.weight}</Badge>}
                    {latestBmi !== null && <Badge tone="brand">{t('bmiLabel')}: {latestBmi}</Badge>}
                  </div>
                );
              })()}

              {/* Consultation History */}
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white mb-3">
                  {t('visitHistory')}
                </h2>
                {patientVisits.length === 0 ? (
                  <p className="text-sm text-slate-500 py-4">{t('noVisitsYet')}</p>
                ) : (
                  <div className="divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)] rounded-xl overflow-hidden">
                    {patientVisits.map(v => (
                      <div key={v.id} className="p-4 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="tabular-nums text-sm font-bold brand-text">{v.date}</span>
                            <Badge tone="neutral">{v.caseMode || 'opd'}</Badge>
                          </div>
                          <div className="flex flex-nowrap items-center gap-1.5 shrink-0">
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => navigateTo(`/visits/${encodeURIComponent(v.id)}`)}
                              title={t('viewVisit')}
                              aria-label={t('viewVisit')}
                              className="min-w-[44px] min-h-[44px] !px-0 sm:!px-3"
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
                                    onClick: () => setDeleteVisitTarget(v)
                                  }
                                ]}
                              />
                            )}
                          </div>
                        </div>
                        {authRole === 'receptionist' ? (
                          <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                            {v.doctorName && <span>{v.doctorName}</span>}
                            {v.followUpDate && <span>· {t('followUpDate')}: {v.followUpDate}</span>}
                            {v.fee !== undefined && <span>· {formatPKR(v.fee)}</span>}
                          </div>
                        ) : (
                          v.symptoms && (
                            <p className="text-sm text-slate-700 dark:text-slate-300">{v.symptoms}</p>
                          )
                        )}
                        {Array.isArray(v.rx) && v.rx.length > 0 && (
                          <ul className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 space-y-1 bg-slate-50 dark:bg-slate-900/50 p-3 rounded-xl">
                            {v.rx.map((m, idx) => (
                              <li key={m._uid || idx}>
                                {idx + 1}. {formatRxLine({ ...m, remedy: m.remedy || m.name })}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'labs' && (
            <div className="space-y-4">
              <div className="flex justify-end">
                <Button size="sm" onClick={openAddLabForm}>
                  <Plus className="w-4 h-4" />
                  <span>{t('addLabRecord')}</span>
                </Button>
              </div>
              {sortedLabs.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">{t('noLabsYet')}</p>
              ) : (
                <div className="divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)] rounded-xl">
                  {sortedLabs.map(({ lab: l, origIdx }) => {
                    const canEditLab = authRole !== 'receptionist' || l.addedByRole === 'receptionist';
                    const canDeleteLab = authRole !== 'receptionist';
                    return (
                    <div key={l.id || origIdx} className="p-4 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 dark:text-white">
                          {l.name || l.type || l.label || 'Reading'}
                        </div>
                        <div className="text-xs text-slate-500 tabular-nums">{l.date}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-end">
                          <div className="text-sm font-bold brand-text">
                            {l.value}{l.unit ? ` ${l.unit}` : ''}
                          </div>
                          {l.range && <div className="text-xs text-slate-500">{l.range}</div>}
                        </div>
                        {(canEditLab || canDeleteLab) && (
                          <div className="flex flex-nowrap items-center gap-1 shrink-0">
                            {canEditLab && (
                              <button
                                type="button"
                                onClick={() => openEditLabForm(l, origIdx)}
                                title={t('edit')}
                                aria-label={t('edit')}
                                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                            )}
                            {canDeleteLab && (
                              <button
                                type="button"
                                onClick={() => setDeleteLabTarget({ lab: l, index: origIdx })}
                                title={t('delete')}
                                aria-label={t('delete')}
                                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'bills' && (
            <div className="space-y-4">
              {canRoleAccessRoute(authRole, 'finance') && (
                <div className="flex justify-end">
                  <Button size="sm" variant="secondary" onClick={() => navigateTo('/finance')}>
                    <Receipt className="w-4 h-4 brand-text" />
                    <span>{t('navFinance')}</span>
                  </Button>
                </div>
              )}
              {patientBills.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">{t('noResults')}</p>
              ) : (
                <div className="divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)] rounded-xl">
                  {patientBills.map(b => {
                    const due = Math.max(0, Number(b.amount || 0) - Number(b.paidAmount || 0));
                    return (
                      <div key={b.id} className="p-4 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-bold brand-text">{b.id}</span>
                            <Badge
                              tone={
                                b.status === 'paid'
                                  ? 'success'
                                  : b.status === 'partial'
                                  ? 'warning'
                                  : 'danger'
                              }
                            >
                              {t(b.status || 'paid')}
                            </Badge>
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {b.date}{b.notes ? ` · ${b.notes}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <div className="text-end">
                            <div className="tabular-nums text-sm font-bold text-slate-900 dark:text-white">
                              {formatPKR(b.amount)}
                            </div>
                            {due > 0 && (
                              <div className="text-xs tabular-nums text-red-600 dark:text-red-400">
                                {t('pendingDues')}: {formatPKR(due)}
                              </div>
                            )}
                          </div>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setReceiptBill(b)}
                            title={t('printReceipt')}
                            aria-label={t('printReceipt')}
                            className="min-w-[44px] min-h-[44px] !px-0 sm:!px-3"
                          >
                            <Receipt className="w-4 h-4 brand-text" />
                            <span className="hidden sm:inline">{t('printReceipt')}</span>
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'family' && (
            <div className="space-y-4">
              <div className="flex justify-end">
                <Button size="sm" onClick={() => setFamilyOpen(true)}>
                  <Plus className="w-4 h-4" />
                  <span>{t('linkFamilyMember')}</span>
                </Button>
              </div>
              {(patient.familyLinks || []).length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">{t('noFamilyLinked')}</p>
              ) : (
                <div className="divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)] rounded-xl">
                  {(patient.familyLinks || []).map(f => {
                    const linked = patientsById.get(f.patientId);
                    const displayName = linked?.name || f.name || f.patientId;
                    const displayRel = f.relationship || f.relation || '';
                    return (
                      <div
                        key={f.patientId}
                        className="p-4 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      >
                        <button
                          type="button"
                          onClick={() => navigateTo(`/patients/${encodeURIComponent(f.patientId)}`)}
                          className="flex-1 text-start min-w-0"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {displayName}
                            </span>
                            <span className="font-mono text-xs px-2 py-0.5 rounded-md brand-soft-bg">
                              {f.patientId}
                            </span>
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {[displayRel, linked?.phone].filter(Boolean).join(' · ') || '—'}
                          </div>
                        </button>
                        {!isReceptionist && (
                          <button
                            type="button"
                            onClick={() => setUnlinkTarget({ ...f, displayName })}
                            title={t('unlinkFamily')}
                            aria-label={t('unlinkFamily')}
                            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'compare' && (
            <VisitComparePage patientId={patient.id} embedded={true} />
          )}
        </div>
      </SingleSurface>

      {/* Portal QR Modal */}
      <Modal open={qrOpen} onClose={() => { setQrOpen(false); setPortalError(''); }} title={t('portalAccessTitle')}>
        {!patient.phone && (
          <div className="mb-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 font-medium">
            {t('noPhoneWarning')}
          </div>
        )}
        {portalError && (
          <div className="mb-3 p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 font-medium">
            {portalError}
          </div>
        )}
        {!activePortalToken ? (
          <div className="space-y-4 text-center py-4">
            <p className="text-sm text-slate-600 dark:text-slate-400">{t('portalNotGenerated')}</p>
            <Button onClick={() => handleSyncPortal(false)} disabled={qrBusy}>
              <QrCode className="w-4 h-4" />
              <span>{t('generatePortalQr')}</span>
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Printable Pocket Clinic QR Card */}
            <div className="flex justify-center max-w-full overflow-hidden">
              <div
                ref={qrCardRef}
                dir="ltr"
                className="w-full max-w-[330px] p-3.5 sm:p-4 rounded-2xl border-2 border-[#1b1f5c] bg-white text-slate-900 shadow-sm space-y-3"
              >
                <div className="border-b-2 border-[#1b1f5c] pb-2 flex items-center justify-between gap-2 min-w-0">
                  <div className="min-w-0">
                    <div className="text-xs font-black tracking-wide text-[#1b1f5c] uppercase truncate">
                      {settings?.clinicName || DEFAULT_CLINIC_NAME}
                    </div>
                    <div className="text-[10px] font-bold text-teal-700 truncate">
                      {settings?.nch || 'NCH# 000000'} · {settings?.phone || '0300-0000000'}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-[#1b1f5c] text-white font-mono text-[10px] font-bold shrink-0">
                    {patient.id}
                  </span>
                </div>
                <div className="flex items-center gap-3 min-w-0">
                  {qrDataUrl && (
                    <img
                      src={qrDataUrl}
                      alt={t('portalQr')}
                      className="w-20 h-20 sm:w-24 sm:h-24 rounded-lg border border-slate-200 p-1 bg-white shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1 space-y-1 text-left">
                    <div className="text-sm font-extrabold text-slate-900 truncate">
                      {patient.name}
                    </div>
                    {patient.guardian && (
                      <div className="text-[11px] text-slate-600 truncate">
                        S/D/W: {patient.guardian}
                      </div>
                    )}
                    <div className="text-[10px] text-slate-500 leading-snug pt-1">
                      Scan QR code &amp; verify your registered phone number to view prescriptions, lab reports &amp; bills.
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-center">
              <ExportShareBar
                targetRef={qrCardRef}
                filename={`clinic-qr-card-${patient.id}`}
                pdfFormat="thermal"
                phone={patient.phone || ''}
                whatsappText={renderWhatsAppTemplate(
                  settings?.whatsappTemplates?.whatsappPortalTemplate || DEFAULT_WHATSAPP_TEMPLATES.whatsappPortalTemplate,
                  { patient: patient.name, clinic: settings?.clinicName || DEFAULT_CLINIC_NAME, link: portalUrl }
                )}
              />
            </div>

            <input
              type="text"
              readOnly
              dir="ltr"
              value={portalUrl}
              className={`${inputClass} font-mono text-base sm:text-sm`}
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={handleCopyPortalLink}
              >
                <Copy className="w-4 h-4" />
                <span>{t('copyLink')}</span>
              </Button>
              <Button variant="secondary" size="sm" onClick={() => handleSyncPortal(false)} disabled={qrBusy}>
                <RefreshCw className={`w-4 h-4 ${qrBusy ? 'animate-spin' : ''}`} />
                <span>{t('syncPortal')}</span>
              </Button>
              <a
                href={portalUrl}
                target="_blank"
                rel="noreferrer"
                className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-600 font-semibold text-sm inline-flex items-center justify-center gap-1.5 text-slate-800 dark:text-slate-100"
              >
                <ExternalLink className="w-4 h-4" />
                <span className="truncate">{t('previewPortal')}</span>
              </a>
            </div>

            {authRole !== 'receptionist' && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <Button size="sm" variant="ghost" onClick={() => setRegenerateQrOpen(true)} disabled={qrBusy}>
                  {t('regenerateQr')}
                </Button>
                <Button
                  size="sm"
                  variant="dangerOutline"
                  onClick={() => setRevokeOpen(true)}
                  disabled={isSaving}
                >
                  {t('revokePortal')}
                </Button>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Add / Edit Lab Full-Screen Form */}
      <FullScreenForm
        open={labOpen}
        onClose={closeLabForm}
        title={editingLabId !== null || editingLabIndex !== null ? t('editLabRecord') : t('addLabRecord')}
        subtitle={`${patient.name} · ${patient.id}`}
        isDirty={isLabDirty}
        maxWidth="max-w-xl"
        footer={({ requestClose }) => (
          <>
            <Button variant="secondary" onClick={requestClose} disabled={isSaving}>
              {t('cancel')}
            </Button>
            <Button type="submit" form="patient-lab-form" loading={isSaving}>
              {isSaving ? t('saving') : t('save')}
            </Button>
          </>
        )}
      >
        <form id="patient-lab-form" onSubmit={handleAddLab} className="space-y-4">
          <Field label={t('testName')}>
            <input
              type="text"
              required
              value={labForm.name}
              onChange={e => setLabForm(f => ({ ...f, name: e.target.value }))}
              className={inputClass}
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-3 items-end gap-3">
            <Field label={t('testValue')}>
              <input
                type="text"
                required
                inputMode="decimal"
                value={labForm.value}
                onChange={e => setLabForm(f => ({ ...f, value: e.target.value }))}
                className={inputClass}
              />
            </Field>
            <Field label={t('labUnit')}>
              <input
                type="text"
                value={labForm.unit}
                onChange={e => setLabForm(f => ({ ...f, unit: e.target.value }))}
                placeholder="g/dL, mmHg"
                className={inputClass}
              />
            </Field>
            <Field label={t('normalRange')}>
              <input
                type="text"
                value={labForm.range}
                onChange={e => setLabForm(f => ({ ...f, range: e.target.value }))}
                className={inputClass}
              />
            </Field>
          </div>
          <Field label={t('date')}>
            <input
              type="date"
              value={labForm.date}
              onChange={e => setLabForm(f => ({ ...f, date: e.target.value }))}
              className={inputClass}
            />
          </Field>
        </form>
      </FullScreenForm>

      {/* Link Family Full-Screen Form */}
      <FullScreenForm
        open={familyOpen}
        onClose={closeFamilyForm}
        title={t('linkFamilyMember')}
        subtitle={`${patient.name} · ${patient.id}`}
        isDirty={isFamilyDirty}
        maxWidth="max-w-xl"
        footer={({ requestClose }) => (
          <>
            <Button variant="secondary" onClick={requestClose} disabled={isSaving}>
              {t('cancel')}
            </Button>
            <Button type="submit" form="link-family-form" disabled={!familyTargetId} loading={isSaving}>
              {isSaving ? t('saving') : t('save')}
            </Button>
          </>
        )}
      >
        <form id="link-family-form" onSubmit={handleLinkFamily} className="space-y-4">
          <Field label={t('selectPatient')}>
            <SearchSelect
              value={patientsById.get(familyTargetId)?.name || ''}
              onChange={(val, opt) => {
                if (opt?.value) setFamilyTargetId(opt.value);
                else if (!val) setFamilyTargetId('');
              }}
              options={otherPatients}
              allowCustom={false}
            />
          </Field>
          <Field label={t('relationship')}>
            <input
              type="text"
              value={familyRelation}
              onChange={e => setFamilyRelation(e.target.value)}
              className={inputClass}
            />
          </Field>
        </form>
      </FullScreenForm>

      {/* Edit Patient Modal */}
      <PatientFormModal open={editOpen} onClose={() => setEditOpen(false)} initial={patient} />

      {/* 2-Step Double Confirmation for Sensitive Patient Delete */}
      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
        title={t('confirmDelete')}
        description={patientVisits.length > 0 || patientBills.length > 0 ? `${t('confirmDeletePatientDesc')} ${t('patientHasLinkedRecordsWarn')}` : t('confirmDeletePatientDesc')}
        requireTypedText={patient.name}
        typePromptLabel={t('typeToConfirm')}
        confirmLabel={t('delete')}
        cancelLabel={t('cancel')}
        loading={isDeleting}
      />

      <ConfirmDialog
        open={Boolean(unlinkTarget)}
        onClose={() => setUnlinkTarget(null)}
        onConfirm={async () => {
          if (!unlinkTarget || isSaving) return;
          setIsSaving(true);
          try {
            const next = (patient.familyLinks || []).filter(x => x.patientId !== unlinkTarget.patientId);
            await savePatient({ ...patient, familyLinks: next });
            const linkedTarget = patientsById.get(unlinkTarget.patientId);
            if (linkedTarget) {
              const targetNext = (linkedTarget.familyLinks || []).filter(x => x.patientId !== patient.id);
              await savePatient({ ...linkedTarget, familyLinks: targetNext });
            }
            setUnlinkTarget(null);
            showToast(t('deleteSuccess'));
          } catch {
            showToast(t('actionFailed'), 'error');
          } finally {
            setIsSaving(false);
          }
        }}
        title={t('unlinkFamily')}
        description={unlinkTarget ? `${unlinkTarget.displayName} (${unlinkTarget.patientId})` : ''}
        confirmLabel={t('delete')}
        cancelLabel={t('cancel')}
        loading={isSaving}
      />

      <ConfirmDialog
        open={Boolean(deleteLabTarget)}
        onClose={() => setDeleteLabTarget(null)}
        onConfirm={async () => {
          if (!deleteLabTarget || isSaving) return;
          setIsSaving(true);
          try {
            const targetId = deleteLabTarget.lab?.id;
            const targetIdx = deleteLabTarget.index;
            const next = (patient.labs || []).filter((x, i) =>
              targetId ? x.id !== targetId : i !== targetIdx
            );
            await savePatient({ ...patient, labs: next });
            setDeleteLabTarget(null);
            showToast(t('deleteSuccess'));
          } catch {
            showToast(t('actionFailed'), 'error');
          } finally {
            setIsSaving(false);
          }
        }}
        title={t('confirmDelete')}
        description={
          deleteLabTarget?.lab
            ? `${deleteLabTarget.lab.name || deleteLabTarget.lab.type || deleteLabTarget.lab.label || 'Reading'}: ${deleteLabTarget.lab.value}`
            : ''
        }
        confirmLabel={t('delete')}
        cancelLabel={t('cancel')}
        loading={isSaving}
      />

      <ConfirmDialog
        open={Boolean(deleteVisitTarget)}
        onClose={() => setDeleteVisitTarget(null)}
        onConfirm={async () => {
          if (!deleteVisitTarget || isSaving) return;
          setIsSaving(true);
          try {
            await deleteVisit(deleteVisitTarget.id);
            setDeleteVisitTarget(null);
            showToast(t('deleteSuccess'));
          } catch {
            showToast(t('actionFailed'), 'error');
          } finally {
            setIsSaving(false);
          }
        }}
        title={t('confirmDelete')}
        description={deleteVisitTarget ? `${deleteVisitTarget.date} · ${patient.name}` : ''}
        confirmLabel={t('delete')}
        cancelLabel={t('cancel')}
        loading={isSaving}
      />

      {/* Confirmation for Regenerating Portal QR */}
      <ConfirmDialog
        open={regenerateQrOpen}
        onClose={() => setRegenerateQrOpen(false)}
        onConfirm={async () => {
          setRegenerateQrOpen(false);
          await handleSyncPortal(true);
        }}
        title={t('confirmRegenerateQr')}
        description={t('confirmRegenerateQrDesc')}
        confirmLabel={t('regenerateQr')}
        cancelLabel={t('cancel')}
        tone="warning"
        loading={qrBusy}
      />

      {/* Confirmation for Revoking Portal Access */}
      <ConfirmDialog
        open={revokeOpen}
        onClose={() => setRevokeOpen(false)}
        onConfirm={async () => {
          if (isSaving) return;
          setIsSaving(true);
          try {
            await revokePortal(patient);
            setLivePortalToken('');
            setRevokeOpen(false);
            showToast(t('revokePortal'), 'warning');
          } catch {
            showToast(t('actionFailed'), 'error');
          } finally {
            setIsSaving(false);
          }
        }}
        title={t('confirmRevokePortal')}
        description={t('confirmRevokePortalDesc')}
        confirmLabel={t('revokePortal')}
        cancelLabel={t('cancel')}
        loading={isSaving}
      />
      {/* Receipt Preview & Share Modal */}
      <ReceiptModal receiptBill={receiptBill} onClose={() => setReceiptBill(null)} />
    </div>
  );
}
