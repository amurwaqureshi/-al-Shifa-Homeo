import React, { useState, useEffect, useRef } from 'react';
import { ArrowLeft, WifiOff, RefreshCw } from 'lucide-react';
import { useClinic } from '../../context/ClinicContext.jsx';
import { fetchPublicPortalPad } from '../../services/firebase.js';
import { navigateTo } from '../../services/router.js';
import { SingleSurface, Button, LanguageToggleButton } from '../../design-system/primitives.jsx';
import ExportShareBar from '../../design-system/ExportShareBar.jsx';
import PrescriptionPad, { ScaledPadPreview } from '../clinical/PrescriptionPad.jsx';

export default function PadViewPage({ token }) {
  const { lang, setLanguage, t } = useClinic();
  const padRef = useRef(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setData(null);
    fetchPublicPortalPad(token)
      .then(res => {
        if (active) {
          setData(res);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setData({ _networkError: true });
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [token, retryTick]);

  const topHeader = (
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
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)] flex flex-col">
        {topHeader}
        <div className="flex-1 flex items-center justify-center p-6 text-sm text-slate-500 dark:text-slate-400">
          {t('loading')}
        </div>
      </div>
    );
  }

  if (data?._networkError) {
    return (
      <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)] flex flex-col">
        {topHeader}
        <div className="flex-1 flex items-center justify-center p-4">
          <SingleSurface className="p-8 max-w-md w-full text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 mx-auto flex items-center justify-center">
              <WifiOff className="w-6 h-6" />
            </div>
            <p className="text-base font-semibold">
              {lang === 'ur'
                ? 'انٹرنیٹ کنکشن دستیاب نہیں یا رابطہ منقطع ہو گیا۔ براہِ کرم دوبارہ کوشش کریں۔'
                : 'Unable to load prescription. Please check your internet connection and try again.'}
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
        </div>
      </div>
    );
  }

  if (!data || data.revoked) {
    return (
      <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)] flex flex-col">
        {topHeader}
        <div className="flex-1 flex items-center justify-center p-4">
          <SingleSurface className="p-8 max-w-md w-full text-center space-y-4">
            <p className="text-base font-semibold">{t('portalNotFound')}</p>
            <Button variant="secondary" onClick={() => navigateTo('/')}>
              {t('backToWebsite')}
            </Button>
          </SingleSurface>
        </div>
      </div>
    );
  }

  const resolvedVisit = data.visit || data;
  const resolvedPatient =
    data.patient && typeof data.patient === 'object'
      ? data.patient
      : {
          id: data.patientId || '',
          name: (typeof data.patient === 'string' ? data.patient : '') || data.patientName || '',
          age: data.patientAge || data.age || '',
          gender: data.patientGender || data.gender || '',
          allergies: data.allergies || ''
        };
  const resolvedClinic = data.clinic || data;

  return (
    <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)]">
      {topHeader}
      <div className="py-6 px-4">
        <div className="max-w-4xl mx-auto mb-4 flex flex-wrap items-center justify-end gap-2">
          <ExportShareBar
            targetRef={padRef}
            filename={`prescription-${resolvedPatient?.id || token}`}
            pdfFormat="a5"
            showWhatsApp={false}
          />
        </div>
        <div className="max-w-4xl mx-auto overflow-x-auto bg-white rounded-2xl shadow-sm p-3">
          <ScaledPadPreview>
            <PrescriptionPad innerRef={padRef} visit={resolvedVisit} patient={resolvedPatient} settings={resolvedClinic} />
          </ScaledPadPreview>
        </div>
      </div>
    </div>
  );
}
