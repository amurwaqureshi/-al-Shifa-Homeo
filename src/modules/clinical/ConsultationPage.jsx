import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Plus,
  Printer,
  Save,
  Eye,
  Copy,
  SkipForward,
  History
} from 'lucide-react';
import { useClinic } from '../../context/ClinicContext.jsx';
import { navigateTo, getBackRoute, parseRoute } from '../../services/router.js';
import {
  createBlankRxRow,
  makeMedicineKey,
  renderWhatsAppTemplate,
  DEFAULT_WHATSAPP_TEMPLATES
} from '../../services/seed.js';
import {
  localDateStr,
  sortVisitsDesc,
  buildExportFilename,
  computeDiscountedFee,
  reconcileBillAmounts,
  DEFAULT_CLINIC_NAME,
  DEFAULT_DOCTOR_NAME
} from '../../domain/index.js';
import {
  SingleSurface,
  SurfaceSection,
  PageHeader,
  Button,
  Field,
  SearchSelect,
  FullScreenForm,
  inputClass
} from '../../design-system/primitives.jsx';
import PrescriptionPadViewer from './PrescriptionPadViewer.jsx';
import VitalsSection from './VitalsSection.jsx';
import CaseTakingSection, { CaseModeBar, ClinicalFindingsFields } from './CaseTakingSection.jsx';
import RxBuilderSection from './RxBuilderSection.jsx';
import { PatientFormModal } from '../patients/PatientsListPage.jsx';
import { useVirtualKeyboard, isCoarsePointerDevice } from '../../hooks/useVirtualKeyboard.js';

const makeRxRowWithId = (potency = '30C') => ({
  ...createBlankRxRow(potency),
  _uid: `rx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
});

const EMPTY_VITALS = { bp: '', pulse: '', temp: '', weight: '', bsr: '', heightCm: '' };
const EMPTY_CASE_DATA = {
  thermal: '',
  miasm: '',
  kingdom: '',
  location: '',
  sensation: '',
  concomitant: '',
  appetite: '',
  thirst: '',
  sleep: '',
  perspiration: '',
  cravingsAversions: '',
  mentalGenerals: '',
  physicalGenerals: '',
  modalities: '',
  pastFamilyHistory: ''
};

export default function ConsultationPage({ patientId = '', visitId = '' }) {
  const {
    user,
    patients,
    patientsById,
    visits,
    medicines,
    medicinesByKey,
    catalogRemedies,
    rxTemplates,
    saveRxTemplatesList,
    tokenQueue,
    settings,
    saveVisit,
    saveMedicine,
    generateOrSyncPortal,
    setIsDirty,
    requestNavigation,
    lang,
    showToast,
    t
  } = useClinic();

  const { isKeyboardOpen } = useVirtualKeyboard();
  const [isSaving, setIsSaving] = useState(false);
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);
  const [recoveredDraft, setRecoveredDraft] = useState(null);
  const [savedVisitId, setSavedVisitId] = useState('');
  const hydratedVisitIdRef = useRef('');
  const prevPatientIdRef = useRef(patientId || '');

  const effectiveVisitId = visitId || savedVisitId;
  const existingVisit = useMemo(
    () => (effectiveVisitId ? visits.find(v => v.id === effectiveVisitId) : null),
    [visits, effectiveVisitId]
  );

  const [selectedPatientId, setSelectedPatientId] = useState(
    existingVisit?.patientId || patientId || ''
  );
  const [caseMode, setCaseMode] = useState(existingVisit?.caseMode || 'opd');
  const skipNextVitalsResetRef = useRef(false);
  const [date, setDate] = useState(existingVisit?.date || localDateStr());
  const [symptoms, setSymptoms] = useState(existingVisit?.symptoms || '');
  const [diagnosis, setDiagnosis] = useState(existingVisit?.diagnosis || '');
  const [clinicalNotes, setClinicalNotes] = useState(existingVisit?.privateNotes || '');
  const [impression, setImpression] = useState(existingVisit?.impression || '');

  // Full LSMC & Classical Homeopathic Case-Taking fields
  const [caseData, setCaseData] = useState({
    thermal: existingVisit?.caseData?.thermal || existingVisit?.physicalGenerals?.thermal || '',
    miasm: existingVisit?.caseData?.miasm || existingVisit?.classical?.miasm || '',
    kingdom: existingVisit?.caseData?.kingdom || existingVisit?.classical?.kingdom || '',
    location: existingVisit?.caseData?.location || existingVisit?.lsmc?.location || '',
    sensation: existingVisit?.caseData?.sensation || existingVisit?.lsmc?.sensation || '',
    concomitant: existingVisit?.caseData?.concomitant || existingVisit?.lsmc?.concomitant || '',
    appetite: existingVisit?.caseData?.appetite || existingVisit?.physicalGenerals?.appetite || '',
    thirst: existingVisit?.caseData?.thirst || existingVisit?.physicalGenerals?.thirst || '',
    sleep: existingVisit?.caseData?.sleep || existingVisit?.physicalGenerals?.sleep || '',
    perspiration: existingVisit?.caseData?.perspiration || existingVisit?.physicalGenerals?.perspiration || '',
    cravingsAversions: existingVisit?.caseData?.cravingsAversions || existingVisit?.physicalGenerals?.cravingsAversions || '',
    mentalGenerals: existingVisit?.caseData?.mentalGenerals || existingVisit?.classical?.mind || '',
    physicalGenerals: existingVisit?.caseData?.physicalGenerals || '',
    modalities: existingVisit?.caseData?.modalities || existingVisit?.lsmc?.modality || '',
    pastFamilyHistory: existingVisit?.caseData?.pastFamilyHistory || existingVisit?.classical?.pastHistory || ''
  });

  const [vitals, setVitals] = useState({
    bp: existingVisit?.vitals?.bp || '',
    pulse: existingVisit?.vitals?.pulse || '',
    temp: existingVisit?.vitals?.temp || '',
    weight: existingVisit?.vitals?.weight || '',
    bsr: existingVisit?.vitals?.bsr || '',
    heightCm: existingVisit?.vitals?.heightCm || ''
  });

  const [rx, setRx] = useState(
    Array.isArray(existingVisit?.rx) && existingVisit.rx.length > 0
      ? existingVisit.rx.map((m, i) => ({ ...m, _uid: m._uid || `rx_init_${i}` }))
      : [makeRxRowWithId(settings?.defaultPotency || '30C')]
  );
  const [notes, setNotes] = useState(existingVisit?.notes || '');
  const [followUpDate, setFollowUpDate] = useState(existingVisit?.followUpDate || '');
  const [fee, setFee] = useState(
    existingVisit?.grossFee !== undefined
      ? existingVisit.grossFee
      : existingVisit?.fee !== undefined
      ? existingVisit.fee
      : settings?.defaultFee || 500
  );
  const [discountPercent, setDiscountPercent] = useState(
    existingVisit?.discountPercent !== undefined ? existingVisit.discountPercent : 0
  );
  const [paidAmount, setPaidAmount] = useState(
    existingVisit?.paidAmount !== undefined
      ? existingVisit.paidAmount
      : existingVisit?.fee !== undefined
      ? existingVisit.fee
      : settings?.defaultFee || 500
  );
  const deductedStockKeysRef = useRef(new Set());
  const [preprinted, setPreprinted] = useState(Boolean(settings?.defaultPreprinted));
  const [deductStock, setDeductStock] = useState(false);
  const [quickPatientOpen, setQuickPatientOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [saveTplOpen, setSaveTplOpen] = useState(false);
  const [newTplName, setNewTplName] = useState('');
  const draftKey = `alshifa_consult_draft_${visitId || patientId || 'new'}`;

  // Check for recovered crash draft on mount (new consultations only)
  useEffect(() => {
    if (visitId) return;
    try {
      const raw = sessionStorage.getItem(draftKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        const hasDraftContent = Boolean(
          parsed &&
            (parsed.symptoms ||
              parsed.diagnosis ||
              parsed.impression ||
              parsed.clinicalNotes ||
              parsed.notes ||
              (parsed.rx && parsed.rx.some(r => r?.name)) ||
              Object.values(parsed.vitals || {}).some(v => String(v || '').trim()) ||
              Object.values(parsed.caseData || {}).some(v => String(v || '').trim()))
        );
        if (hasDraftContent) {
          setRecoveredDraft(parsed);
        }
      }
    } catch {}
    return () => setIsDirty(false);
  }, [draftKey, visitId, setIsDirty]);

  // Mark page dirty & auto-save local crash draft when doctor types
  useEffect(() => {
    const hasVitals = Object.values(vitals || {}).some(v => String(v || '').trim());
    const hasCaseData = Object.values(caseData || {}).some(v => String(v || '').trim());
    const hasContent = Boolean(
      symptoms.trim() ||
      diagnosis.trim() ||
      clinicalNotes.trim() ||
      notes.trim() ||
      impression.trim() ||
      hasVitals ||
      hasCaseData ||
      rx.some(m => m?.name && m.name.trim())
    );
    setIsDirty(hasContent);
    if (!effectiveVisitId && hasContent) {
      try {
        sessionStorage.setItem(
          draftKey,
          JSON.stringify({
            selectedPatientId,
            date,
            symptoms,
            diagnosis,
            clinicalNotes,
            impression,
            caseData,
            notes,
            rx,
            vitals,
            fee,
            paidAmount,
            followUpDate,
            caseMode
          })
        );
      } catch {}
    }
  }, [
    selectedPatientId,
    date,
    symptoms,
    diagnosis,
    clinicalNotes,
    impression,
    caseData,
    notes,
    rx,
    vitals,
    fee,
    paidAmount,
    followUpDate,
    caseMode,
    effectiveVisitId,
    draftKey,
    setIsDirty
  ]);

  // Hydrate existing visit (including late/cold-loaded visits) or reset form on new consultation route
  // IMPORTANT: branch on `effectiveVisitId` so "Save & Print" on a new consultation NEVER wipes the open form/preview!
  useEffect(() => {
    if (effectiveVisitId) {
      if (!existingVisit) return;
      if (hydratedVisitIdRef.current === existingVisit.id) return;
      hydratedVisitIdRef.current = existingVisit.id;
      if (visitId) setSavedVisitId('');
      setSelectedPatientId(existingVisit.patientId || '');
      prevPatientIdRef.current = existingVisit.patientId || '';
      setCaseMode(existingVisit.caseMode || 'opd');
      setDate(existingVisit.date || localDateStr());
      setSymptoms(existingVisit.symptoms || '');
      setDiagnosis(existingVisit.diagnosis || '');
      setClinicalNotes(existingVisit.privateNotes || '');
      setImpression(existingVisit.impression || '');
      setVitals({
        bp: existingVisit.vitals?.bp || '',
        pulse: existingVisit.vitals?.pulse || '',
        temp: existingVisit.vitals?.temp || '',
        weight: existingVisit.vitals?.weight || '',
        bsr: existingVisit.vitals?.bsr || '',
        heightCm: existingVisit.vitals?.heightCm || ''
      });
      setCaseData({
        thermal: existingVisit.caseData?.thermal || existingVisit.physicalGenerals?.thermal || '',
        miasm: existingVisit.caseData?.miasm || existingVisit.classical?.miasm || '',
        kingdom: existingVisit.caseData?.kingdom || existingVisit.classical?.kingdom || '',
        location: existingVisit.caseData?.location || existingVisit.lsmc?.location || '',
        sensation: existingVisit.caseData?.sensation || existingVisit.lsmc?.sensation || '',
        concomitant: existingVisit.caseData?.concomitant || existingVisit.lsmc?.concomitant || '',
        appetite: existingVisit.caseData?.appetite || existingVisit.physicalGenerals?.appetite || '',
        thirst: existingVisit.caseData?.thirst || existingVisit.physicalGenerals?.thirst || '',
        sleep: existingVisit.caseData?.sleep || existingVisit.physicalGenerals?.sleep || '',
        perspiration: existingVisit.caseData?.perspiration || existingVisit.physicalGenerals?.perspiration || '',
        cravingsAversions: existingVisit.caseData?.cravingsAversions || existingVisit.physicalGenerals?.cravingsAversions || '',
        mentalGenerals: existingVisit.caseData?.mentalGenerals || existingVisit.classical?.mind || '',
        physicalGenerals: existingVisit.caseData?.physicalGenerals || '',
        modalities: existingVisit.caseData?.modalities || existingVisit.lsmc?.modality || '',
        pastFamilyHistory: existingVisit.caseData?.pastFamilyHistory || existingVisit.classical?.pastHistory || ''
      });
      setRx(
        Array.isArray(existingVisit.rx) && existingVisit.rx.length > 0
          ? existingVisit.rx.map((m, i) => ({ ...m, _uid: m._uid || `rx_edit_${i}` }))
          : [makeRxRowWithId(settings?.defaultPotency || '30C')]
      );
      setNotes(existingVisit.notes || '');
      setFollowUpDate(existingVisit.followUpDate || '');
      const f =
        existingVisit.grossFee !== undefined
          ? existingVisit.grossFee
          : existingVisit.fee !== undefined
          ? existingVisit.fee
          : settings?.defaultFee || 500;
      const dp = existingVisit.discountPercent !== undefined ? existingVisit.discountPercent : 0;
      const net = computeDiscountedFee(f, dp).netFee;
      setFee(f);
      setDiscountPercent(dp);
      setPaidAmount(existingVisit.paidAmount !== undefined ? existingVisit.paidAmount : net);
    } else {
      hydratedVisitIdRef.current = '';
      deductedStockKeysRef.current = new Set();
      setSavedVisitId('');
      setSelectedPatientId(patientId || '');
      prevPatientIdRef.current = patientId || '';
      setCaseMode('opd');
      setDate(localDateStr());
      setSymptoms('');
      setDiagnosis('');
      setClinicalNotes('');
      setImpression('');
      const today = localDateStr();
      const activeTok = (tokenQueue || []).find(
        q => q && q.date === today && q.patientId === (patientId || '') && (q.status === 'waiting' || q.status === 'in_consultation')
      );
      setVitals({
        bp: activeTok?.vitals?.bp || '',
        pulse: activeTok?.vitals?.pulse || '',
        temp: activeTok?.vitals?.temp || '',
        weight: activeTok?.vitals?.weight || '',
        bsr: activeTok?.vitals?.bsr || '',
        heightCm: ''
      });
      setCaseData({ ...EMPTY_CASE_DATA });
      setRx([makeRxRowWithId(settings?.defaultPotency || '30C')]);
      setNotes('');
      setFollowUpDate('');
      const f = settings?.defaultFee || 500;
      setFee(f);
      setDiscountPercent(0);
      setPaidAmount(f);
    }
  }, [visitId, patientId, existingVisit]);

  // Reset ALL clinical fields cleanly when switching patients on a new consultation (prevents cross-patient data leak!),
  // then apply ONLY active waiting/in_consultation token vitals + carry over patient's last recorded heightCm.
  useEffect(() => {
    if (effectiveVisitId) return;
    const today = localDateStr();
    const activeTok = selectedPatientId
      ? (tokenQueue || []).find(
          q =>
            q &&
            q.date === today &&
            q.patientId === selectedPatientId &&
            (q.status === 'waiting' || q.status === 'in_consultation') &&
            q.vitals
        )
      : null;

    const patientChanged = prevPatientIdRef.current !== selectedPatientId;
    prevPatientIdRef.current = selectedPatientId;

    if (patientChanged) {
      if (skipNextVitalsResetRef.current) {
        skipNextVitalsResetRef.current = false;
      } else {
        const lastHeight = selectedPatientId
          ? sortVisitsDesc(visits.filter(v => v.patientId === selectedPatientId))
              .find(v => v?.vitals?.heightCm)?.vitals?.heightCm || ''
          : '';
        setCaseMode('opd');
        setSymptoms('');
        setDiagnosis('');
        setClinicalNotes('');
        setImpression('');
        setCaseData({ ...EMPTY_CASE_DATA });
        setRx([makeRxRowWithId(settings?.defaultPotency || '30C')]);
        setNotes('');
        setFollowUpDate('');
        const defaultF = settings?.defaultFee || 500;
        setFee(defaultF);
        setDiscountPercent(0);
        setPaidAmount(defaultF);
        setVitals({
          bp: activeTok?.vitals?.bp || '',
          pulse: activeTok?.vitals?.pulse || '',
          temp: activeTok?.vitals?.temp || '',
          weight: activeTok?.vitals?.weight || '',
          bsr: activeTok?.vitals?.bsr || '',
          heightCm: lastHeight
        });
      }
    } else if (activeTok?.vitals) {
      setVitals(prev => ({
        bp: prev.bp || activeTok.vitals.bp || '',
        pulse: prev.pulse || activeTok.vitals.pulse || '',
        temp: prev.temp || activeTok.vitals.temp || '',
        weight: prev.weight || activeTok.vitals.weight || '',
        bsr: prev.bsr || activeTok.vitals.bsr || '',
        heightCm: prev.heightCm || ''
      }));
    }
  }, [selectedPatientId, effectiveVisitId, tokenQueue, visits, settings?.defaultFee, settings?.defaultPotency]);

  const patient = useMemo(
    () => patientsById.get(selectedPatientId) || null,
    [patientsById, selectedPatientId]
  );

  const previousPatientVisits = useMemo(
    () =>
      selectedPatientId
        ? sortVisitsDesc(
            visits.filter(v => v.patientId === selectedPatientId && v.id !== effectiveVisitId)
          )
        : [],
    [visits, selectedPatientId, effectiveVisitId]
  );

  const handleRepeatLastRx = () => {
    const last = previousPatientVisits.find(v => Array.isArray(v.rx) && v.rx.length > 0);
    if (!last) return;
    setRx(last.rx.map((m, i) => ({ ...m, _uid: `rx_rep_${Date.now()}_${i}` })));
    if (last.notes && !notes) setNotes(last.notes);
    showToast(t('lastRxCopied'));
  };

  const handleSaveCurrentAsTemplate = async e => {
    e.preventDefault();
    const cleanMeds = rx.filter(m => m && m.name && m.name.trim());
    if (!newTplName.trim() || cleanMeds.length === 0 || isSavingTemplate) return;
    setIsSavingTemplate(true);
    try {
      const entry = {
        id: `tpl_${Date.now()}`,
        name: newTplName.trim(),
        symptoms: symptoms.trim(),
        notes: notes.trim(),
        meds: cleanMeds.map(({ _uid, ...rest }) => rest),
        updatedAt: Date.now()
      };
      await saveRxTemplatesList([...(rxTemplates || []), entry]);
      setSaveTplOpen(false);
      setNewTplName('');
      showToast(t('save'));
    } catch {
      showToast(t('actionFailed'), 'error');
    } finally {
      setIsSavingTemplate(false);
    }
  };

  const patientOptions = useMemo(
    () =>
      patients.map(p => ({
        value: p.id,
        label: p.name,
        sublabel: `${p.id}${p.phone ? ` · ${p.phone}` : ''}`
      })),
    [patients]
  );

  const remedyOptions = useMemo(() => {
    const names = new Set();
    medicines.forEach(m => m?.name && names.add(m.name));
    catalogRemedies.forEach(r => {
      if (typeof r === 'string') names.add(r);
      else if (r?.name) names.add(r.name);
    });
    return Array.from(names).sort();
  }, [medicines, catalogRemedies]);

  const updateRxRow = (idx, field, val) => {
    setRx(prev => prev.map((row, i) => (i === idx ? { ...row, [field]: val } : row)));
  };

  const addRxRow = () => {
    setRx(prev => [...prev, makeRxRowWithId(settings?.defaultPotency || '30C')]);
  };

  const removeRxRow = idx => {
    setRx(prev => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  };

  const moveRxRow = (idx, dir) => {
    setRx(prev => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const applyTemplate = tplId => {
    const tpl = rxTemplates.find(x => x.id === tplId);
    if (!tpl) return;
    if (tpl.symptoms && !symptoms) setSymptoms(tpl.symptoms);
    if (tpl.notes && !notes) setNotes(tpl.notes);
    if (Array.isArray(tpl.meds) && tpl.meds.length > 0) {
      setRx(tpl.meds.map((m, i) => ({ ...m, _uid: `rx_tpl_${Date.now()}_${i}` })));
    }
  };

  const lastVisit = previousPatientVisits[0] || null;
  const nextWaitingToken = useMemo(() => {
    const today = localDateStr();
    return (tokenQueue || [])
      .filter(q => q && q.date === today && q.status === 'waiting' && q.patientId !== selectedPatientId)
      .sort((a, b) => Number(a.tokenNo || 0) - Number(b.tokenNo || 0))[0] || null;
  }, [tokenQueue, selectedPatientId]);

  const activeTokenForPatient = useMemo(() => {
    const today = localDateStr();
    return (tokenQueue || []).find(
      q => q && q.date === today && q.patientId === selectedPatientId && (q.status === 'waiting' || q.status === 'in_consultation')
    ) || null;
  }, [tokenQueue, selectedPatientId]);

  const discountedPricing = computeDiscountedFee(fee, discountPercent);
  const reconciledBill = reconcileBillAmounts(discountedPricing.netFee, paidAmount);

  const draftVisit = {
    ...(existingVisit || {}),
    ...(effectiveVisitId ? { id: effectiveVisitId } : {}),
    patientId: selectedPatientId,
    patientName: patient?.name || existingVisit?.patientName || existingVisit?.patient || '',
    patient: patient?.name || existingVisit?.patientName || existingVisit?.patient || '',
    doctorName:
      activeTokenForPatient?.doctorName ||
      existingVisit?.doctorName ||
      user?.displayName ||
      settings?.doc1Name ||
      DEFAULT_DOCTOR_NAME,
    date,
    caseMode,
    symptoms: symptoms.trim(),
    diagnosis: diagnosis.trim(),
    findings: diagnosis.trim(),
    privateNotes: clinicalNotes.trim(),
    impression,
    caseData,
    vitals,
    rx: rx.filter(m => m && m.name && m.name.trim()).map(({ _uid, ...rest }) => rest),
    notes: notes.trim(),
    followUpDate,
    grossFee: discountedPricing.grossFee,
    discountPercent: discountedPricing.discountPercent,
    discountAmount: discountedPricing.discountAmount,
    fee: reconciledBill.amount,
    paidAmount: reconciledBill.paidAmount
  };

  const handleSave = async (andPrint = false, callNextToken = null) => {
    if (isSaving) return;
    if (!selectedPatientId) {
      showToast(t('selectPatient'), 'error');
      return;
    }
    if (Number(fee) < 0 || (paidAmount !== '' && Number(paidAmount) < 0)) {
      showToast(t('invalidNumber'), 'error');
      return;
    }
    if (followUpDate && date && followUpDate < date) {
      showToast(t('invalidFollowUpDate'), 'error');
      return;
    }
    if (draftVisit.rx.length === 0 && !draftVisit.symptoms && !draftVisit.diagnosis) {
      showToast(t('noMedicinesAdded'), 'error');
      return;
    }
    setIsSaving(true);
    const isNewVisit = !effectiveVisitId;
    try {
      const savedRecord = await saveVisit(draftVisit, {
        autoInvoice: isNewVisit && Boolean(settings?.autoCreateInvoice),
        callNextTokenId: callNextToken?.id || null
      });
      if (isNewVisit && savedRecord?.id) {
        setSavedVisitId(savedRecord.id);
      }
      // Deduct stock for newly added sealed-pack remedies (works both on initial Save and if edited right after Save & Print)
      if ((isNewVisit || savedVisitId) && draftVisit.rx.length > 0) {
        const deductionsByKey = new Map();
        for (const item of draftVisit.rx) {
          if (!item.sealedPack && !deductStock) continue;
          const key = makeMedicineKey(item.name, item.potency);
          if (!key || deductedStockKeysRef.current.has(key)) continue;
          deductionsByKey.set(key, (deductionsByKey.get(key) || 0) + 1);
        }
        for (const [key, count] of deductionsByKey.entries()) {
          const match = medicinesByKey.get(key);
          if (match && Number(match.qty || 0) > 0) {
            await saveMedicine({ ...match, qty: Math.max(0, Number(match.qty || 0) - count) });
            deductedStockKeysRef.current.add(key);
          }
        }
      }
      setIsDirty(false);
      try { sessionStorage.removeItem(draftKey); } catch {}
      if (patient?.portalToken && typeof navigator !== 'undefined' && navigator.onLine) {
        generateOrSyncPortal(patient, false).catch(() => {});
      }
      showToast(t('save'));
      if (callNextToken && callNextToken.patientId) {
        navigateTo(`/consultation/new/${encodeURIComponent(callNextToken.patientId)}`);
      } else if (andPrint) {
        setPreviewOpen(true);
      } else {
        navigateTo(`/patients/${encodeURIComponent(selectedPatientId)}`);
      }
    } catch {
      showToast(t('actionFailed'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const exportFileName = buildExportFilename('prescription', patient?.name || patient?.id || 'patient', date);
  const waGreeting = renderWhatsAppTemplate(
    settings?.whatsappTemplates?.whatsappPadGreeting || DEFAULT_WHATSAPP_TEMPLATES.whatsappPadGreeting,
    {
      patient: patient?.name || '',
      clinic: settings?.clinicName || DEFAULT_CLINIC_NAME,
      date,
      followUpDate: followUpDate || ''
    }
  );

  const backPath = existingVisit
    ? `/patients/${encodeURIComponent(existingVisit.patientId)}`
    : getBackRoute(parseRoute(patientId ? `/consultation/new/${patientId}` : '/consultation/new'));

  return (
    <div className="space-y-4">
      <div className="no-print space-y-4">
        <PageHeader
          title={existingVisit ? t('editVisitTitle') : t('consultationTitle')}
          subtitle={patient ? `${patient.name} · ${patient.id}` : ''}
          dir={lang === 'ur' ? 'rtl' : 'ltr'}
          onBack={() => requestNavigation(backPath)}
          actions={
            <div className="hidden lg:flex flex-nowrap items-center justify-end gap-1.5">
              <Button
                size="sm"
                variant="secondary"
                disabled={!selectedPatientId}
                onClick={() => setPreviewOpen(true)}
              >
                <Eye className="w-4 h-4" />
                <span>{t('livePadPreview')}</span>
              </Button>
              <Button
                size="sm"
                variant="secondary"
                loading={isSaving}
                disabled={isSaving || !selectedPatientId}
                onClick={() => handleSave(true, null)}
              >
                <Printer className="w-4 h-4" />
                <span>{t('saveAndPrint')}</span>
              </Button>
              {!effectiveVisitId && nextWaitingToken && (
                <Button
                  size="sm"
                  variant="secondary"
                  loading={isSaving}
                  disabled={isSaving || !selectedPatientId}
                  onClick={() => handleSave(false, nextWaitingToken)}
                >
                  <SkipForward className="w-4 h-4 brand-text" />
                  <span>{t('saveAndNext')} (#{nextWaitingToken.tokenNo})</span>
                </Button>
              )}
              <Button
                size="sm"
                loading={isSaving}
                disabled={isSaving || !selectedPatientId}
                onClick={() => handleSave(false, null)}
              >
                <Save className="w-4 h-4" />
                <span>{t('saveConsultation')}</span>
              </Button>
            </div>
          }
        />

        {recoveredDraft && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-950/40 dark:border-amber-900 p-3.5 flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium text-amber-900 dark:text-amber-200">{t('draftFound')}</span>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="secondary" onClick={() => {
                if (!patientId && recoveredDraft.selectedPatientId) {
                  skipNextVitalsResetRef.current = true;
                  setSelectedPatientId(recoveredDraft.selectedPatientId);
                }
                if (recoveredDraft.date) setDate(recoveredDraft.date);
                if (recoveredDraft.caseMode) setCaseMode(recoveredDraft.caseMode);
                setSymptoms(recoveredDraft.symptoms || '');
                setDiagnosis(recoveredDraft.diagnosis || '');
                setClinicalNotes(recoveredDraft.clinicalNotes || '');
                setImpression(recoveredDraft.impression || '');
                setNotes(recoveredDraft.notes || '');
                if (recoveredDraft.caseData) setCaseData({ ...EMPTY_CASE_DATA, ...recoveredDraft.caseData });
                if (Array.isArray(recoveredDraft.rx) && recoveredDraft.rx.length) {
                  setRx(recoveredDraft.rx.map((m, i) => ({ ...m, _uid: m._uid || `rx_draft_${i}` })));
                }
                if (recoveredDraft.vitals) setVitals({ ...EMPTY_VITALS, ...recoveredDraft.vitals });
                if (recoveredDraft.fee !== undefined) setFee(recoveredDraft.fee);
                if (recoveredDraft.paidAmount !== undefined) setPaidAmount(recoveredDraft.paidAmount);
                if (recoveredDraft.followUpDate !== undefined) setFollowUpDate(recoveredDraft.followUpDate);
                setRecoveredDraft(null);
              }}>{t('restoreDraft')}</Button>
              <Button size="sm" variant="ghost" onClick={() => {
                try { sessionStorage.removeItem(draftKey); } catch {}
                setRecoveredDraft(null);
              }}>{t('discardDraft')}</Button>
            </div>
          </div>
        )}

        <SingleSurface>
          {/* Patient, Case Mode & Date */}
          <SurfaceSection noTopBorder className="space-y-4">
            <div className="grid sm:grid-cols-3 items-end gap-4">
              <div className="sm:col-span-2 flex items-end gap-2">
                {effectiveVisitId ? (
                  <Field
                    label={t('selectPatient')}
                    hint={t('patientLockedOnEdit')}
                    className="flex-1"
                  >
                    <div className="min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-sm font-semibold text-slate-800 dark:text-slate-100 flex items-center justify-between gap-2">
                      <span className="truncate">{patient?.name || existingVisit?.patientName || selectedPatientId}</span>
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400 shrink-0">{selectedPatientId}</span>
                    </div>
                  </Field>
                ) : (
                  <>
                    <Field label={t('selectPatient')} className="flex-1">
                      <SearchSelect
                        value={patient?.name || ''}
                        onChange={(val, opt) => {
                          if (opt?.value) setSelectedPatientId(opt.value);
                          else if (!val) setSelectedPatientId('');
                        }}
                        options={patientOptions}
                        placeholder={t('selectPatient')}
                        allowCustom={false}
                      />
                    </Field>
                    <Button
                      variant="secondary"
                      size="sm"
                      title={t('addPatient')}
                      aria-label={t('addPatient')}
                      onClick={() => setQuickPatientOpen(true)}
                      className="min-w-[44px] min-h-[44px] !px-0 sm:!px-3.5 shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                      <span className="hidden sm:inline">{t('addPatient')}</span>
                    </Button>
                  </>
                )}
              </div>
              <Field label={t('date')}>
                <input
                  type="date"
                  value={date}
                  onChange={e => setDate(e.target.value)}
                  className={inputClass}
                />
              </Field>
            </div>

            {patient && (patient.allergies || patient.medicalHistory) && (
              <div className="p-3.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs sm:text-sm space-y-1">
                {patient.allergies && (
                  <div>
                    <strong className="text-amber-900 dark:text-amber-200">{t('allergies')}:</strong>{' '}
                    <span className="text-amber-800 dark:text-amber-300">{patient.allergies}</span>
                  </div>
                )}
                {patient.medicalHistory && (
                  <div>
                    <strong className="text-amber-900 dark:text-amber-200">{t('medicalHistory')}:</strong>{' '}
                    <span className="text-amber-800 dark:text-amber-300">{patient.medicalHistory}</span>
                  </div>
                )}
              </div>
            )}

            {lastVisit && (
              <div className="p-3.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200/80 dark:border-teal-900 text-xs sm:text-sm space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 font-bold brand-text">
                    <History className="w-4 h-4" />
                    <span>{t('lastVisitSummary')} ({lastVisit.date})</span>
                  </div>
                  {Array.isArray(lastVisit.rx) && lastVisit.rx.length > 0 && (
                    <button
                      type="button"
                      onClick={handleRepeatLastRx}
                      className="min-h-[44px] px-3 rounded-xl text-xs font-bold brand-text hover:underline hover:bg-teal-100/60 dark:hover:bg-teal-900/40 inline-flex items-center gap-1.5"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{t('repeatLastRx')}</span>
                    </button>
                  )}
                </div>
                {(lastVisit.symptoms || lastVisit.diagnosis) && (
                  <div className="text-slate-700 dark:text-slate-300">
                    {lastVisit.diagnosis ? <strong>{lastVisit.diagnosis}: </strong> : null}
                    {lastVisit.symptoms}
                  </div>
                )}
                {Array.isArray(lastVisit.rx) && lastVisit.rx.length > 0 && (
                  <div className="font-mono text-xs text-slate-800 dark:text-slate-200">
                    <strong>Rx:</strong>{' '}
                    {lastVisit.rx.map(m => `${m.name} ${m.potency || ''}`).join(' · ')}
                  </div>
                )}
              </div>
            )}

            <CaseModeBar
              caseMode={caseMode}
              setCaseMode={setCaseMode}
              rxTemplates={rxTemplates}
              applyTemplate={applyTemplate}
              t={t}
            />
          </SurfaceSection>

          {/* Vitals & Chief Complaints */}
          <SurfaceSection className="space-y-4">
            <VitalsSection vitals={vitals} setVitals={setVitals} t={t} />
            <ClinicalFindingsFields
              symptoms={symptoms}
              setSymptoms={setSymptoms}
              diagnosis={diagnosis}
              setDiagnosis={setDiagnosis}
              impression={impression}
              setImpression={setImpression}
              clinicalNotes={clinicalNotes}
              setClinicalNotes={setClinicalNotes}
              t={t}
            />
          </SurfaceSection>

          {/* Full LSMC / Classical Case-Taking Collapsible Section */}
          <CaseTakingSection
            caseMode={caseMode}
            caseData={caseData}
            setCaseData={setCaseData}
            t={t}
          />

          {/* Prescription Section — "+ Add Medicine" placed naturally BELOW Medicine rows */}
          <RxBuilderSection
            rx={rx}
            updateRxRow={updateRxRow}
            addRxRow={addRxRow}
            removeRxRow={removeRxRow}
            onMoveRxRow={moveRxRow}
            remedyOptions={remedyOptions}
            medicines={medicines}
            medicinesByKey={medicinesByKey}
            previousPatientVisits={previousPatientVisits}
            handleRepeatLastRx={handleRepeatLastRx}
            onOpenSaveTemplate={() => setSaveTplOpen(true)}
            existingVisit={existingVisit}
            notes={notes}
            setNotes={setNotes}
            followUpDate={followUpDate}
            setFollowUpDate={setFollowUpDate}
            fee={fee}
            setFee={setFee}
            discountPercent={discountPercent}
            setDiscountPercent={setDiscountPercent}
            paidAmount={paidAmount}
            setPaidAmount={setPaidAmount}
            preprinted={preprinted}
            setPreprinted={setPreprinted}
            deductStock={deductStock}
            setDeductStock={setDeductStock}
            lang={lang}
            t={t}
          />
        </SingleSurface>

        {/* Mobile Sticky Save & Preview Bar */}
        <div
          className={`no-print lg:hidden ${
            isKeyboardOpen ? 'static' : 'sticky bottom-[68px]'
          } z-20 mt-4 p-2.5 rounded-2xl bg-[var(--surface-card)] border border-[var(--border-hairline)] shadow-lg flex items-center gap-1.5`}
        >
          <Button
            variant="secondary"
            onClick={() => setPreviewOpen(true)}
            disabled={!selectedPatientId}
            aria-label={t('viewVisit')}
            title={t('viewVisit')}
            className="min-w-[44px] min-h-[44px] !px-0 sm:!px-3.5 shrink-0"
          >
            <Eye className="w-4 h-4" />
            <span className="hidden sm:inline">{t('viewVisit')}</span>
          </Button>
          <Button
            variant="secondary"
            loading={isSaving}
            onClick={() => handleSave(true, null)}
            disabled={isSaving || !selectedPatientId}
            aria-label={t('saveAndPrint')}
            title={t('saveAndPrint')}
            className="min-w-[44px] min-h-[44px] !px-0 shrink-0"
          >
            <Printer className="w-4 h-4" />
          </Button>
          {!effectiveVisitId && nextWaitingToken && (
            <Button
              variant="secondary"
              loading={isSaving}
              onClick={() => handleSave(false, nextWaitingToken)}
              disabled={isSaving || !selectedPatientId}
              aria-label={`${t('saveAndNext')} (#${nextWaitingToken.tokenNo})`}
              title={`${t('saveAndNext')} (#${nextWaitingToken.tokenNo})`}
            >
              <SkipForward className="w-4 h-4 brand-text" />
              <span className="font-mono text-xs">#{nextWaitingToken.tokenNo}</span>
            </Button>
          )}
          <Button
            className="flex-1"
            loading={isSaving}
            onClick={() => handleSave(false, null)}
            disabled={isSaving || !selectedPatientId}
          >
            <Save className="w-4 h-4" />
            <span className="truncate">{isSaving ? t('saving') : t('save')}</span>
          </Button>
        </div>
      </div>

      <FullScreenForm
        open={saveTplOpen}
        onClose={() => {
          setSaveTplOpen(false);
          setNewTplName('');
        }}
        title={t('saveAsTemplate')}
        isDirty={Boolean(newTplName.trim())}
        maxWidth="max-w-lg"
        footer={({ requestClose }) => (
          <>
            <Button variant="secondary" onClick={requestClose} disabled={isSavingTemplate}>
              {t('cancel')}
            </Button>
            <Button type="submit" form="save-rx-template-form" loading={isSavingTemplate}>
              {isSavingTemplate ? t('saving') : t('save')}
            </Button>
          </>
        )}
      >
        <form id="save-rx-template-form" onSubmit={handleSaveCurrentAsTemplate} className="space-y-4">
          <Field label={t('templateName')}>
            <input
              type="text"
              required
              autoFocus={!isCoarsePointerDevice()}
              enterKeyHint="done"
              value={newTplName}
              onChange={e => setNewTplName(e.target.value)}
              placeholder={diagnosis || symptoms || t('templateName')}
              className={inputClass}
            />
          </Field>
        </form>
      </FullScreenForm>

      <PatientFormModal
        open={quickPatientOpen}
        onClose={() => setQuickPatientOpen(false)}
        onSaved={p => {
          if (p?.id) setSelectedPatientId(p.id);
        }}
      />

      {/* Unified Polymorphic Live 1:1 Prescription Pad Preview Modal */}
      <PrescriptionPadViewer
        mode="modal"
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={t('livePadPreview')}
        visit={draftVisit}
        patient={patient}
        settings={settings}
        preprintedMode={preprinted}
        filename={exportFileName}
        phone={patient?.phone || ''}
        whatsappText={waGreeting}
      />
    </div>
  );
}
