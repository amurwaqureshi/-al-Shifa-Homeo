import React, { useState, useEffect, useRef } from 'react';
import { ShieldCheck, Eye, FileText, Activity, Receipt, ArrowLeft, WifiOff, RefreshCw, AlertTriangle } from 'lucide-react';
import { useClinic } from '../../context/ClinicContext.jsx';
import {
  fetchPublicPatientPortal,
  hashPatientPhone
} from '../../services/firebase.js';
import { formatPKR } from '../../services/seed.js';
import { navigateTo } from '../../services/router.js';
import {
  SingleSurface,
  TabBar,
  Button,
  Badge,
  Modal,
  inputClass,
  LanguageToggleButton
} from '../../design-system/primitives.jsx';
import ExportShareBar from '../../design-system/ExportShareBar.jsx';
import PrescriptionPad, { ScaledPadPreview } from '../clinical/PrescriptionPad.jsx';
import { formatRxLine } from '../../domain/index.js';

export default function PatientPortalPage({ token }) {
  const { lang, setLanguage, t } = useClinic();
  const padRef = useRef(null);
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [retryTick, setRetryTick] = useState(0);
  const [phoneInput, setPhoneInput] = useState('');
  const [verified, setVerified] = useState(false);
  const patientObj = record?.patient || record?.patientSummary || (record?.type === 'legacy_pad' ? {
    id: record.patientId || record.visitId || token,
    name: record.patientName || 'Patient',
    age: record.patientAge || '',
    gender: record.patientGender || '',
    allergies: record.allergies || ''
  } : {});
  const labsList = (patientObj?.labs?.length ? patientObj.labs : record?.labRecords) || [];
  const portalVisits = Array.isArray(record?.visits)
    ? record.visits
    : record?.type === 'legacy_pad'
    ? [
        {
          id: record.visitId || token,
          date: record.date || '',
          time: record.time || '',
          symptoms: record.symptoms || '',
          diagnosis: record.diagnosis || record.findings || '',
          vitals: record.vitals || null,
          rx: Array.isArray(record.rx) ? record.rx : [],
          prescription: record.prescription || '',
          notes: record.notes || '',
          followUpDate: record.followUpDate || ''
        }
      ]
    : [];
  const [error, setError] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [activeTab, setActiveTab] = useState('visits');
  const [exportVisit, setExportVisit] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setRecord(null);
    setVerified(false);
    setPhoneInput('');
    setError('');
    setExportVisit(null);
    setActiveTab('visits');
    fetchPublicPatientPortal(token)
      .then(data => {
        if (!active) return;
        setRecord(data);
        if (data && !data._networkError && (data.type === 'legacy_pad' || data.requiresPhone === false)) {
          setVerified(true);
        }
        setLoading(false);
      })
      .catch(() => {
        if (active) {
          setRecord({ _networkError: true });
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [token, retryTick]);

  const localizeGender = g => {
    const clean = String(g || '').trim().toLowerCase();
    if (clean === 'male') return t('male');
    if (clean === 'female') return t('female');
    if (clean === 'other') return t('other');
    return g || '';
  };

  const phoneDisplay = patientObj?.phone || patientObj?.phoneHint || record?.phoneHint || '';

  const handleVerify = async e => {
    e.preventDefault();
    if (!record || verifying) return;
    setError('');
    setVerifying(true);
    try {
      const candidateHash = await hashPatientPhone(phoneInput, token);
      if (record.phoneHash && candidateHash === record.phoneHash) {
        setVerified(true);
      } else {
        setError(t('wrongPhone'));
      }
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)]">
      <header className="sticky top-0 z-30 safe-area-top safe-area-x h-16 bg-[var(--surface-card)] border-b border-[var(--border-hairline)] px-4 flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigateTo('/')}
          title={t('backToWebsite')}
          aria-label={t('backToWebsite')}
          className="min-h-[44px] px-2 -ms-2 rounded-xl flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
          <span>{t('clinicName')}</span>
        </button>
        <LanguageToggleButton lang={lang} onToggle={setLanguage} />
      </header>

      <main className="max-w-3xl mx-auto px-4 py-6 sm:py-10">
        {loading ? (
          <SingleSurface className="p-10 text-center text-sm text-slate-500">
            {t('loading')}
          </SingleSurface>
        ) : record?._networkError ? (
          <SingleSurface className="p-8 text-center space-y-4 max-w-md mx-auto">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 mx-auto flex items-center justify-center">
              <WifiOff className="w-6 h-6" />
            </div>
            <p className="text-base font-semibold text-slate-900 dark:text-white">
              {lang === 'ur'
                ? 'انٹرنیٹ کنکشن دستیاب نہیں یا رابطہ منقطع ہو گیا۔ براہِ کرم دوبارہ کوشش کریں۔'
                : 'Unable to load portal record. Please check your internet connection and try again.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button onClick={() => setRetryTick(n => n + 1)}>
                <RefreshCw className="w-4 h-4" />
                <span>{lang === 'ur' ? 'دوبارہ کوشش کریں' : 'Retry'}</span>
              </Button>
              <Button variant="secondary" onClick={() => navigateTo('/')}>
                {t('backToWebsite')}
              </Button>
            </div>
          </SingleSurface>
        ) : !record || record.revoked ? (
          <SingleSurface className="p-8 text-center space-y-4">
            <p className="text-base font-semibold text-slate-900 dark:text-white">
              {t('portalNotFound')}
            </p>
            <Button variant="secondary" onClick={() => navigateTo('/')}>
              {t('backToWebsite')}
            </Button>
          </SingleSurface>
        ) : !verified ? (
          <SingleSurface className="p-6 sm:p-8 max-w-md mx-auto">
            <div className="w-12 h-12 rounded-2xl brand-soft-bg flex items-center justify-center mb-4">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              {t('verifyIdentity')}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5">
              {t('verifyDesc')}
            </p>
            {record.phoneHint && (
              <div className="mt-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs tabular-nums font-semibold text-slate-700 dark:text-slate-300" dir="ltr">
                {record.phoneHint}
              </div>
            )}
            <form onSubmit={handleVerify} className="mt-5 space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="portal-phone-verify"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  {t('phone')}
                </label>
                <input
                  id="portal-phone-verify"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  enterKeyHint="done"
                  required
                  dir="ltr"
                  value={phoneInput}
                  onChange={e => setPhoneInput(e.target.value)}
                  placeholder="03XX-XXXXXXX"
                  className={inputClass}
                />
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'ur'
                    ? 'کلینک میں رجسٹرڈ مکمل موبائل نمبر درج کریں (مثال: 03001234567)'
                    : 'Enter your full registered mobile number (e.g. 0300-1234567)'}
                </p>
              </div>
              {error && <p className="text-sm font-medium text-red-600 dark:text-red-400" role="alert">{error}</p>}
              <Button type="submit" loading={verifying} className="w-full">
                {t('verifyButton')}
              </Button>
            </form>
          </SingleSurface>
        ) : (
          <SingleSurface>
            <div className="p-5 sm:p-6">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="brand">{patientObj?.id}</Badge>
                <Badge tone="neutral">{t('portalTitle')}</Badge>
              </div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white mt-2">
                {patientObj?.name}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                {[
                  patientObj?.guardian ? `${t('guardianName')}: ${patientObj.guardian}` : '',
                  patientObj?.age ? `${patientObj.age}` : '',
                  localizeGender(patientObj?.gender)
                ]
                  .filter(Boolean)
                  .map((part, idx) => (
                    <React.Fragment key={idx}>
                      {idx > 0 && <span>·</span>}
                      <span>{part}</span>
                    </React.Fragment>
                  ))}
                {phoneDisplay && (
                  <>
                    {(patientObj?.guardian || patientObj?.age || patientObj?.gender) && <span>·</span>}
                    <span dir="ltr" className="tabular-nums">{phoneDisplay}</span>
                  </>
                )}
              </p>
              {patientObj?.allergies && (
                <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs font-semibold text-amber-800 dark:text-amber-200">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('allergies')}: {patientObj.allergies}</span>
                </div>
              )}
            </div>

            <TabBar
              activeTab={activeTab}
              onChange={setActiveTab}
              tabs={[
                {
                  id: 'visits',
                  label: t('portalPrescriptions'),
                  icon: FileText,
                  count: portalVisits.length
                },
                {
                  id: 'labs',
                  label: t('portalLabs'),
                  icon: Activity,
                  count: labsList.length
                },
                {
                  id: 'bills',
                  label: t('portalBills'),
                  icon: Receipt,
                  count: (record.bills || []).length
                }
              ]}
            />

            <div className="p-5 sm:p-6">
              {activeTab === 'visits' && (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {portalVisits.length === 0 ? (
                    <p className="py-6 text-sm text-slate-500 text-center">{t('noVisitsYet')}</p>
                  ) : (
                    portalVisits.map(v => {
                      const vit = v.vitals && typeof v.vitals === 'object' ? v.vitals : null;
                      const hasVitals = Boolean(vit && (vit.bp || vit.bsr || vit.weight || vit.temp || vit.pulse));
                      return (
                      <div key={v.id} className="py-4 first:pt-0 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            <span className="tabular-nums text-sm font-semibold brand-text">
                              {v.date}
                            </span>
                            {v.followUpDate && (
                              <Badge tone="info">
                                {t('followUpDate')}: {v.followUpDate}
                              </Badge>
                            )}
                          </div>
                          <Button
                            size="sm"
                            variant="secondary"
                            title={t('viewVisit')}
                            aria-label={t('viewVisit')}
                            className="min-w-[44px] min-h-[44px] !px-0 sm:!px-3.5 shrink-0"
                            onClick={() => setExportVisit(v)}
                          >
                            <Eye className="w-4 h-4" />
                            <span className="hidden sm:inline">{t('viewVisit')}</span>
                          </Button>
                        </div>
                        {hasVitals && (
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums">
                            {vit.bp && <Badge tone="info">{t('bp')}: {vit.bp}</Badge>}
                            {vit.bsr && <Badge tone="info">{t('bsr')}: {vit.bsr}</Badge>}
                            {vit.weight && <Badge tone="neutral">{t('weight')}: {vit.weight}</Badge>}
                            {vit.temp && <Badge tone="neutral">{t('temp')}: {vit.temp}</Badge>}
                            {vit.pulse && <Badge tone="neutral">{t('pulse')}: {vit.pulse}</Badge>}
                          </div>
                        )}
                        {(v.diagnosis || v.findings) && (
                          <div className="text-sm font-semibold text-slate-900 dark:text-white">
                            {t('diagnosis')}: {v.diagnosis || v.findings}
                          </div>
                        )}
                        {v.symptoms && (
                          <p className="text-sm text-slate-700 dark:text-slate-300">{v.symptoms}</p>
                        )}
                        {Array.isArray(v.rx) && v.rx.length > 0 ? (
                          <ul dir="ltr" className="space-y-1.5 text-sm text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-900/50 rounded-xl p-3 text-left">
                            {v.rx.map((m, i) => (
                              <li key={i} className="font-medium">
                                <div>
                                  {i + 1}. {formatRxLine({ ...m, remedy: m.remedy || m.name })}
                                </div>
                                {m.note && (
                                  <div className="text-xs font-normal text-slate-500 dark:text-slate-400 ps-4 mt-0.5">
                                    {m.note}
                                  </div>
                                )}
                              </li>
                            ))}
                          </ul>
                        ) : v.prescription ? (
                          <div className="text-sm text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-900/50 rounded-xl p-3 whitespace-pre-wrap">
                            {v.prescription}
                          </div>
                        ) : null}
                        {v.notes && <p className="text-xs text-slate-500">{v.notes}</p>}
                      </div>
                      );
                    })
                  )}
                </div>
              )}

              {activeTab === 'labs' && (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {labsList.length === 0 ? (
                    <p className="py-6 text-sm text-slate-500 text-center">{t('noLabsYet')}</p>
                  ) : (
                    labsList.map((l, idx) => (
                      <div key={l.id || idx} className="py-3 flex flex-wrap items-center justify-between gap-2 sm:gap-4">
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-slate-900 dark:text-white break-words">
                            {l.name || l.type || l.label || (lang === 'ur' ? 'ریڈنگ' : 'Reading')}
                          </div>
                          <div className="text-xs text-slate-500 tabular-nums">{l.date}</div>
                        </div>
                        <div className="text-end shrink-0">
                          <div className="text-sm font-bold brand-text">
                            {l.value}{l.unit ? ` ${l.unit}` : ''}
                          </div>
                          {l.range && <div className="text-xs text-slate-500">{l.range}</div>}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeTab === 'bills' && (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(record.bills || []).length === 0 ? (
                    <p className="py-6 text-sm text-slate-500 text-center">{t('noResults')}</p>
                  ) : (
                    (record.bills || []).map(b => {
                      const totalAmt = Number(b.amount ?? b.total ?? 0);
                      const paidAmt = b.paidAmount !== undefined ? Number(b.paidAmount || 0) : (b.status === 'paid' ? totalAmt : 0);
                      const dueAmt = Math.max(0, totalAmt - paidAmt);
                      const discAmt = Number(b.discountAmount || 0);
                      const discPct = Number(b.discountPercent || 0);
                      const grossAmt = b.grossAmount !== undefined ? Number(b.grossAmount) : totalAmt + discAmt;
                      const hasDiscount = discAmt > 0 || discPct > 0;
                      return (
                      <div key={b.id} className="py-3 flex flex-wrap items-center justify-between gap-2 sm:gap-4">
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold font-mono text-slate-900 dark:text-white truncate">
                            {b.id}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">{b.date}</div>
                          {hasDiscount && (
                            <div className="text-xs tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
                              <span className="line-through text-slate-400 me-1.5">{formatPKR(grossAmt)}</span>
                              <span>
                                {t('discount') || (lang === 'ur' ? 'رعایت' : 'Discount')}
                                {discPct > 0 ? ` ${discPct}%` : ''}
                                {discAmt > 0 ? ` (-${formatPKR(discAmt)})` : ''}
                              </span>
                            </div>
                          )}
                        </div>
                        <div className="text-end space-y-0.5 shrink-0">
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            <span className="text-sm font-bold tabular-nums">{formatPKR(totalAmt)}</span>
                            <Badge tone={b.status === 'paid' ? 'success' : b.status === 'partial' ? 'warning' : 'danger'}>
                              {t(b.status || 'paid')}
                            </Badge>
                          </div>
                          {dueAmt > 0 && (
                            <div className="text-xs tabular-nums text-slate-600 dark:text-slate-400">
                              {t('paid')}: {formatPKR(paidAmt)} ·{' '}
                              <span className="text-red-600 dark:text-red-400 font-semibold">
                                {t('balanceDue')}: {formatPKR(dueAmt)}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </SingleSurface>
        )}
      </main>

      {/* Save as JPG / PDF Prescription Modal (Zero window.print) */}
      <Modal
        open={Boolean(exportVisit)}
        onClose={() => setExportVisit(null)}
        title={t('livePadPreview')}
        maxWidth="max-w-4xl"
        footer={
          exportVisit && (
            <ExportShareBar
              targetRef={padRef}
              filename={`prescription-${patientObj?.id || token}${exportVisit.date ? `-${exportVisit.date}` : ''}`}
              pdfFormat="a5"
              showWhatsApp={false}
            />
          )
        }
      >
        {exportVisit && record && (
          <div className="overflow-x-auto bg-white rounded-xl border border-slate-200 p-2">
            <ScaledPadPreview>
              <PrescriptionPad
                innerRef={padRef}
                visit={exportVisit}
                patient={patientObj}
                settings={record.clinic || record}
              />
            </ScaledPadPreview>
          </div>
        )}
      </Modal>
    </div>
  );
}
