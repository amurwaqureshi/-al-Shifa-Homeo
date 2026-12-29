import React, { useState, useRef, useEffect } from 'react';
import { Plus, Stethoscope, AlertTriangle, Camera, Copy } from 'lucide-react';
import { navigateTo } from '../../services/router.js';
import { generateQrDataUrl } from '../../services/qrcode.js';
import {
  Button,
  Modal,
  FullScreenForm,
  Field,
  SearchSelect,
  inputClass
} from '../../design-system/primitives.jsx';
import ExportShareBar from '../../design-system/ExportShareBar.jsx';

function IntakeVitalsFields({ vitals, onChange, colsClass = 'grid-cols-2 sm:grid-cols-4', t }) {
  return (
    <div className={`grid ${colsClass} items-end gap-3`}>
      <Field label={t('bp')}>
        <input
          type="text"
          dir="ltr"
          inputMode="tel"
          enterKeyHint="next"
          autoComplete="off"
          placeholder="120/80"
          value={vitals.bp}
          onChange={e => onChange(v => ({ ...v, bp: e.target.value }))}
          className={inputClass}
        />
      </Field>
      <Field label={t('weight')}>
        <input
          type="text"
          inputMode="decimal"
          enterKeyHint="next"
          autoComplete="off"
          dir="ltr"
          placeholder="65"
          value={vitals.weight}
          onChange={e => onChange(v => ({ ...v, weight: e.target.value }))}
          className={inputClass}
        />
      </Field>
      <Field label={t('temp')}>
        <input
          type="text"
          inputMode="decimal"
          enterKeyHint="next"
          autoComplete="off"
          dir="ltr"
          placeholder="98.6"
          value={vitals.temp}
          onChange={e => onChange(v => ({ ...v, temp: e.target.value }))}
          className={inputClass}
        />
      </Field>
      <Field label={t('bsr')}>
        <input
          type="text"
          inputMode="numeric"
          enterKeyHint="done"
          autoComplete="off"
          dir="ltr"
          placeholder="110"
          value={vitals.bsr}
          onChange={e => onChange(v => ({ ...v, bsr: e.target.value }))}
          className={inputClass}
        />
      </Field>
    </div>
  );
}

export function buildOfflineHandoffCode(token, patient) {
  const safe = v => String(v || '').replace(/\|/g, ' ').trim();
  const shortTid = safe(token.id).slice(-12);
  let name = safe(token.patientName || patient?.name);
  const tail = [
    safe(token.patientPhone || patient?.phone),
    safe(patient?.age),
    safe(patient?.gender),
    safe(token.tokenNo),
    safe(token.vitals?.bp),
    safe(token.vitals?.weight),
    safe(token.vitals?.temp),
    safe(token.vitals?.bsr),
    shortTid
  ].join('|');
  const prefix = `SHC1|${safe(token.patientId)}|`;
  const encoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
  let full = `${prefix}${name}|${tail}`;
  if (encoder) {
    while (encoder.encode(full).length > 128 && name.length > 4) {
      name = name.slice(0, -1);
      full = `${prefix}${name}|${tail}`;
    }
  }
  return full;
}

export function IssueTokenModal({
  open,
  onClose,
  onSubmit,
  patientsById,
  patientOptions,
  selectedPatientId,
  onSelectPatient,
  onOpenQuickPatient,
  assignedDoctor,
  onChangeDoctor,
  settings,
  reason,
  onChangeReason,
  intakeVitals,
  onChangeIntakeVitals,
  existingActiveForSelected,
  isPriority,
  onChangePriority,
  isSaving,
  t
}) {
  const isDirty = Boolean(
    selectedPatientId ||
      reason.trim() ||
      isPriority ||
      intakeVitals.bp.trim() ||
      intakeVitals.weight.trim() ||
      intakeVitals.temp.trim() ||
      intakeVitals.bsr.trim()
  );

  return (
    <FullScreenForm
      open={open}
      onClose={onClose}
      title={t('issueNewToken')}
      isDirty={isDirty}
      footer={({ requestClose }) => (
        <>
          <Button variant="secondary" onClick={requestClose}>
            {t('cancel')}
          </Button>
          <Button
            type="submit"
            form="issue-token-form"
            disabled={!selectedPatientId}
            loading={isSaving}
          >
            {t('issueToken')}
          </Button>
        </>
      )}
    >
      <form id="issue-token-form" onSubmit={onSubmit} className="space-y-5">
        <div className="flex items-end gap-2">
          <Field label={t('selectPatient')} className="flex-1">
            <SearchSelect
              value={patientsById?.get(selectedPatientId)?.name || ''}
              onChange={(val, opt) => {
                if (opt?.value) onSelectPatient(opt.value);
                else if (!val) onSelectPatient('');
              }}
              options={patientOptions}
              placeholder={t('selectPatient')}
              allowCustom={false}
            />
          </Field>
          <Button
            variant="secondary"
            title={t('addPatient')}
            aria-label={t('addPatient')}
            onClick={onOpenQuickPatient}
            className="min-w-[44px] min-h-[44px] !px-0 sm:!px-4 shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">{t('addPatient')}</span>
          </Button>
        </div>

        <Field label={t('selectDoctor')}>
          <select
            value={assignedDoctor}
            onChange={e => onChangeDoctor(e.target.value)}
            className={inputClass}
          >
            <option value={settings?.doc1Name || 'Dr. A. Khan'}>
              {settings?.doc1Name || 'Dr. A. Khan'}
            </option>
            <option value={settings?.doc2Name || 'Dr. B. Ahmed'}>
              {settings?.doc2Name || 'Dr. B. Ahmed'}
            </option>
          </select>
        </Field>

        <Field label={t('visitReason')}>
          <input
            type="text"
            enterKeyHint="next"
            autoComplete="off"
            value={reason}
            onChange={e => onChangeReason(e.target.value)}
            className={inputClass}
          />
        </Field>

        <div className="space-y-2.5 pt-2 border-t border-[var(--border-hairline)]">
          <div className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            {t('intakeVitalsOptional')}
          </div>
          <IntakeVitalsFields vitals={intakeVitals} onChange={onChangeIntakeVitals} t={t} />
        </div>

        {existingActiveForSelected && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs font-semibold text-amber-800 dark:text-amber-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              {t('duplicateTokenWarning')} #{existingActiveForSelected.tokenNo} ({t(`status_${existingActiveForSelected.status}`)})
            </span>
          </div>
        )}

        <label className="min-h-[44px] inline-flex items-center gap-2.5 text-sm font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={isPriority}
            onChange={e => onChangePriority(e.target.checked)}
            className="w-5 h-5 rounded border-slate-300"
          />
          <span>{t('markPriority')}</span>
        </label>
      </form>
    </FullScreenForm>
  );
}

export function EditVitalsModal({
  vitalsTarget,
  onClose,
  onSubmit,
  vitalsDraft,
  onChangeVitalsDraft,
  isSaving,
  t
}) {
  const isDirty = Boolean(
    vitalsTarget &&
      (vitalsDraft.bp !== (vitalsTarget.vitals?.bp || '') ||
        vitalsDraft.weight !== (vitalsTarget.vitals?.weight || '') ||
        vitalsDraft.temp !== (vitalsTarget.vitals?.temp || '') ||
        vitalsDraft.bsr !== (vitalsTarget.vitals?.bsr || ''))
  );

  return (
    <FullScreenForm
      open={Boolean(vitalsTarget)}
      onClose={onClose}
      title={t('editVitals')}
      subtitle={vitalsTarget ? `#${vitalsTarget.tokenNo} · ${vitalsTarget.patientName}` : ''}
      isDirty={isDirty}
      maxWidth="max-w-xl"
      footer={({ requestClose }) => (
        <>
          <Button variant="secondary" onClick={requestClose}>
            {t('cancel')}
          </Button>
          <Button type="submit" form="edit-vitals-form" loading={isSaving}>
            {t('save')}
          </Button>
        </>
      )}
    >
      <form id="edit-vitals-form" onSubmit={onSubmit} className="space-y-4">
        <IntakeVitalsFields
          vitals={vitalsDraft}
          onChange={onChangeVitalsDraft}
          colsClass="grid-cols-1 sm:grid-cols-2"
          t={t}
        />
      </form>
    </FullScreenForm>
  );
}

export function TokenSlipModal({ slipToken, onClose, patientsById, settings, showToast, t }) {
  const slipRef = useRef(null);

  return (
    <Modal
      open={Boolean(slipToken)}
      onClose={onClose}
      title={t('printTokenSlip')}
      maxWidth="max-w-md"
      footer={
        slipToken && (
          <ExportShareBar
            targetRef={slipRef}
            filename={`token-${slipToken.tokenNo}-${slipToken.date}`}
            pdfFormat="thermal"
            phone={slipToken.waPhone || ''}
            whatsappText={slipToken.waMsg || ''}
            directPrintData={{ kind: 'token', data: slipToken }}
          />
        )
      }
    >
      {slipToken && (() => {
        const pObj = patientsById.get(slipToken.patientId);
        const handoffCode = buildOfflineHandoffCode(slipToken, pObj);
        const qrDataUrl = generateQrDataUrl(handoffCode, 132);
        return (
          <div className="space-y-3">
            <div className="flex justify-center max-w-full overflow-x-auto">
              <div
                ref={slipRef}
                dir="ltr"
                className="w-[302px] p-4 bg-white text-slate-900 font-mono text-xs border border-dashed border-slate-300 text-center space-y-1.5"
              >
                <div className="border-b border-dashed border-slate-400 pb-2">
                  <div className="font-bold text-sm uppercase">{settings?.clinicName || 'AL - SHIFA HOMOEO CARE'}</div>
                  <div className="text-[10px] text-slate-500">{settings?.phone || '0300-0000000'}</div>
                </div>
                <div className="text-[10px] uppercase tracking-widest text-slate-500 pt-1">OPD TOKEN</div>
                <div className="text-5xl font-extrabold text-slate-900 py-1">#{slipToken.tokenNo}</div>
                <div className="border-t border-b border-dashed border-slate-400 py-2 space-y-1 text-start">
                  <div className="flex justify-between">
                    <span>PATIENT</span>
                    <span className="font-bold truncate max-w-[170px]">{slipToken.patientName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>DOCTOR</span>
                    <span className="truncate max-w-[170px]">{slipToken.doctorName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>TIME</span>
                    <span>
                      {slipToken.date} {slipToken.time}
                    </span>
                  </div>
                </div>
                {qrDataUrl && (
                  <div className="pt-2 flex flex-col items-center">
                    <img src={qrDataUrl} alt="Offline Handoff QR" className="w-32 h-32 p-1 bg-white border border-slate-200 rounded-lg" />
                    <div className="text-[9px] text-slate-500 mt-1">OFFLINE DOCTOR HANDOFF QR</div>
                  </div>
                )}
                <div className="text-[10px] text-slate-500 pt-1">Please wait for your turn</div>
              </div>
            </div>
            <div className="flex justify-center">
              <Button
                size="sm"
                variant="secondary"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(handoffCode);
                    showToast(t('offlineCodeCopied'));
                  } catch {
                    showToast(handoffCode);
                  }
                }}
              >
                <Copy className="w-4 h-4" />
                <span>{t('copyOfflineCode')}</span>
              </Button>
            </div>
          </div>
        );
      })()}
    </Modal>
  );
}

export function ReceiveOfflineQrModal({ open, onClose, importOfflineHandoff, showToast, t }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const scanRafRef = useRef(null);
  const cameraTimerRef = useRef(null);
  const importingRef = useRef(false);
  const [handoffInput, setHandoffInput] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [importing, setImporting] = useState(false);

  const stopQrCamera = () => {
    if (cameraTimerRef.current) {
      clearTimeout(cameraTimerRef.current);
      cameraTimerRef.current = null;
    }
    if (scanRafRef.current) {
      cancelAnimationFrame(scanRafRef.current);
      scanRafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(tr => tr.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!open) stopQrCamera();
    return () => stopQrCamera();
  }, [open]);

  const handleImportOfflineCode = async codeStr => {
    if (importingRef.current || !String(codeStr || '').trim()) return false;
    importingRef.current = true;
    setImporting(true);
    try {
      const res = await importOfflineHandoff(codeStr);
      if (!res?.ok) {
        showToast(res?.error || t('invalidHandoffCode'), 'error');
        return false;
      }
      stopQrCamera();
      onClose();
      setHandoffInput('');
      showToast(`${res.patientName} (#${res.tokenNo})`);
      navigateTo(`/consultation/new/${encodeURIComponent(res.patientId)}`);
      return true;
    } finally {
      importingRef.current = false;
      setImporting(false);
    }
  };

  const startQrCamera = async () => {
    setCameraError('');
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia || !('BarcodeDetector' in window)) {
      setCameraError(t('cameraUnavailable'));
      return;
    }
    try {
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      setCameraActive(true);
      cameraTimerRef.current = setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
        const loop = async () => {
          if (!videoRef.current || !streamRef.current || importingRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes && codes.length > 0 && codes[0].rawValue) {
              const ok = await handleImportOfflineCode(codes[0].rawValue);
              if (ok || !streamRef.current) return;
              cameraTimerRef.current = setTimeout(() => {
                if (streamRef.current) {
                  scanRafRef.current = requestAnimationFrame(loop);
                }
              }, 1200);
              return;
            }
          } catch {}
          if (streamRef.current) {
            scanRafRef.current = requestAnimationFrame(loop);
          }
        };
        scanRafRef.current = requestAnimationFrame(loop);
      }, 150);
    } catch {
      setCameraError(t('cameraUnavailable'));
      stopQrCamera();
    }
  };

  const handleClose = () => {
    stopQrCamera();
    setHandoffInput('');
    onClose();
  };

  return (
    <FullScreenForm
      open={open}
      onClose={handleClose}
      title={t('receiveOfflinePatient')}
      isDirty={Boolean(handoffInput.trim())}
      maxWidth="max-w-xl"
      footer={({ requestClose }) => (
        <>
          <Button variant="secondary" onClick={requestClose}>
            {t('cancel')}
          </Button>
          <Button
            type="submit"
            form="receive-offline-qr-form"
            disabled={!handoffInput.trim()}
            loading={importing}
          >
            <Stethoscope className="w-4 h-4" />
            <span>{t('importAndConsult')}</span>
          </Button>
        </>
      )}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {!cameraActive ? (
            <Button variant="secondary" onClick={startQrCamera} className="w-full">
              <Camera className="w-4 h-4 brand-text" />
              <span>{t('scanQrCamera')}</span>
            </Button>
          ) : (
            <Button variant="dangerOutline" onClick={stopQrCamera} className="w-full">
              <span>{t('stopCamera')}</span>
            </Button>
          )}
        </div>
        {cameraError && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
            {cameraError}
          </div>
        )}
        {cameraActive && (
          <div className="rounded-xl overflow-hidden border border-[var(--border-hairline)] bg-black">
            <video ref={videoRef} playsInline muted className="w-full max-h-60 object-cover" />
          </div>
        )}
        <form
          id="receive-offline-qr-form"
          onSubmit={e => {
            e.preventDefault();
            handleImportOfflineCode(handoffInput);
          }}
          className="space-y-3 pt-2 border-t border-[var(--border-hairline)]"
        >
          <Field label={t('pasteHandoffCode')}>
            <input
              type="text"
              dir="ltr"
              required
              enterKeyHint="done"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder="SHC1|SHC-0001|..."
              value={handoffInput}
              onChange={e => setHandoffInput(e.target.value)}
              className={`${inputClass} font-mono text-base sm:text-sm`}
            />
          </Field>
        </form>
      </div>
    </FullScreenForm>
  );
}
