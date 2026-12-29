import React, { useState, useEffect, useMemo } from 'react';
import {
  Phone,
  MapPin,
  Clock,
  LogIn,
  LayoutDashboard,
  MessageCircle,
  QrCode,
  Stethoscope,
  ShieldAlert,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { useClinic } from '../../context/ClinicContext.jsx';
import { fetchClinicLandingPage } from '../../services/firebase.js';
import { DEFAULT_PATIENT_BANNERS, DEFAULT_WEEKLY_SCHEDULE, formatScheduleHours } from '../../services/seed.js';
import { navigateTo } from '../../services/router.js';
import { Button, LanguageToggleButton, ClinicMonogram } from '../../design-system/primitives.jsx';
import { normalizePhoneDigits, normalizePkWhatsAppPhone, extractPortalToken } from '../../domain/index.js';

export default function PublicClinicPage() {
  const { lang, setLanguage, settings, user, unauthorizedNotice, setUnauthorizedNotice, t } =
    useClinic();
  const [publicData, setPublicData] = useState(null);
  const [bannerIdx, setBannerIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [portalCode, setPortalCode] = useState('');

  useEffect(() => {
    let active = true;
    fetchClinicLandingPage(settings)
      .then(data => {
        if (active && data) setPublicData(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const banners = useMemo(() => {
    const raw =
      Array.isArray(publicData?.patientBanners) && publicData.patientBanners.length > 0
        ? publicData.patientBanners
        : DEFAULT_PATIENT_BANNERS;
    return raw.slice(0, 5);
  }, [publicData]);

  // 5-second auto-rotating 3-dot Health Guidance Banners
  useEffect(() => {
    if (paused || banners.length <= 1) return;
    const timer = setInterval(() => {
      setBannerIdx(i => (i + 1) % banners.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [paused, banners.length]);

  const schedule = useMemo(() => {
    if (Array.isArray(publicData?.weeklySchedule) && publicData.weeklySchedule.length > 0) {
      return publicData.weeklySchedule;
    }
    return DEFAULT_WEEKLY_SCHEDULE;
  }, [publicData]);

  const activeBanner = banners[bannerIdx % banners.length] || DEFAULT_PATIENT_BANNERS[0];

  const getBannerField = (b, base) => {
    if (lang === 'ur') {
      return b[`${base}Ur`] || b[base] || '';
    }
    return b[`${base}En`] || b[base] || '';
  };

  const getScheduleDay = row => (lang === 'ur' ? row.dayUr || row.day : row.dayEn || row.day);
  const getScheduleHours = row => formatScheduleHours(row, lang);

  const phoneClean = normalizePhoneDigits(publicData?.phone || settings?.phone || '03000000000');
  const waPhone = normalizePkWhatsAppPhone(phoneClean);
  const waText =
    lang === 'ur'
      ? 'السلام علیکم، مجھے الشفاء ہومیو کیئر میں معائنے کے لیے وقت لینا ہے۔'
      : 'Assalam-o-Alaikum, I would like to book an appointment at Al - Shifa Homoeo Care.';

  const doctors =
    lang === 'ur'
      ? [
          {
            name: publicData?.doc1NameUr || publicData?.doc1Name || 'ڈاکٹر اے خان',
            role: publicData?.doc1TitleUr || publicData?.doc1Title || 'ہومیوپیتھک معالج',
            quals: `${publicData?.doc1Degrees1 || 'ڈی ایچ ایم ایس (پنجاب)'} · ${
              publicData?.doc1Degrees2 || 'آر ایچ ایم پی'
            }`
          },
          {
            name: publicData?.doc2NameUr || publicData?.doc2Name || 'ڈاکٹر بی احمد',
            role: publicData?.doc2TitleUr || publicData?.doc2Title || 'کلاسیکل ہومیوپیتھ',
            quals: `${publicData?.doc2Degrees1 || 'ڈی ایچ ایم ایس (پنجاب)'} · ${
              publicData?.doc2Degrees2 || 'بی ایچ ایم ایس (پشاور یونیورسٹی)'
            }`
          }
        ]
      : [
          {
            name: publicData?.doc1Name || 'Dr. A. Khan',
            role: publicData?.doc1Title || 'Homoeopath',
            quals: `${publicData?.doc1Degrees1 || 'D.H.M.S (Punjab)'} · ${
              publicData?.doc1Degrees2 || 'R.H.M.P'
            }`
          },
          {
            name: publicData?.doc2Name || 'Dr. B. Ahmed',
            role: publicData?.doc2Title || 'Classical Homoeopath',
            quals: `${publicData?.doc2Degrees1 || 'D.H.M.S (Punjab)'} · ${
              publicData?.doc2Degrees2 || 'B.H.M.S (P.U. KPK)'
            }`
          }
        ];

  const mapsUrl =
    'https://www.google.com/maps/search/?api=1&query=Medical+Plaza+Main+Street';

  return (
    <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)] flex flex-col">
      {/* Top Header */}
      <header className="sticky top-0 z-30 h-16 bg-[var(--surface-card)]/95 backdrop-blur border-b border-[var(--border-hairline)]">
        <div className="max-w-5xl mx-auto h-full px-4 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center gap-2.5 text-start min-w-0"
          >
            <ClinicMonogram lang={lang} size="md" />
            <div className="min-w-0">
              <div className="font-heading font-bold text-base text-slate-900 dark:text-white truncate">
                <span className="sm:hidden">{lang === 'ur' ? 'الشفاء' : 'Al-Shifa'}</span>
                <span className="hidden sm:inline">{t('clinicName')}</span>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate hidden sm:block">
                {t('clinicSubtitle')}
              </div>
            </div>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <LanguageToggleButton lang={lang} onToggle={setLanguage} />
            <Button
              variant="secondary"
              aria-label={user ? t('navHome') : t('staffSignIn')}
              title={user ? t('navHome') : t('staffSignIn')}
              onClick={() => navigateTo(user ? '/dashboard' : '/staff')}
              className="min-w-[44px] min-h-[44px] !px-0 sm:!px-4"
            >
              {user ? <LayoutDashboard className="w-4 h-4" /> : <LogIn className="w-4 h-4" />}
              <span className="hidden sm:inline">{user ? t('navHome') : t('staffSignIn')}</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Unauthorized Account Auto-Signout Alert */}
      {unauthorizedNotice && (
        <div className="max-w-5xl w-full mx-auto px-4 pt-4">
          <div className="rounded-2xl border border-red-200 bg-red-50 dark:bg-red-950/40 dark:border-red-900 p-4 flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <p className="text-sm font-medium text-red-800 dark:text-red-200">
                {t('unauthorizedBanner')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setUnauthorizedNotice(false)}
              className="min-w-[44px] min-h-[44px] px-3 rounded-xl inline-flex items-center justify-center text-sm font-semibold text-red-700 dark:text-red-300 hover:bg-red-100/60 dark:hover:bg-red-900/40 shrink-0"
            >
              {t('close')}
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-6 sm:py-10 space-y-6">
        {/* Hero Single-Surface */}
        <section className="surface-shell overflow-hidden">
          <div className="p-6 sm:p-10 grid lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-4">
              <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold brand-soft-bg">
                <Stethoscope className="w-3.5 h-3.5" />
                <span>{t('heroBadge')}</span>
              </span>
              <h1 className="text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-white leading-tight">
                {t('heroTitle')}
              </h1>
              <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                {t('heroDesc')}
              </p>
              <div className="pt-2 flex flex-wrap gap-3">
                <a
                  href={`https://wa.me/${waPhone}?text=${encodeURIComponent(waText)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="min-h-[48px] px-5 rounded-xl brand-btn font-semibold text-sm inline-flex items-center gap-2 shadow-sm"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>{t('bookOnWhatsApp')}</span>
                </a>
                <a
                  href={`tel:${phoneClean}`}
                  className="min-h-[48px] px-5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 font-semibold text-sm inline-flex items-center gap-2 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700"
                >
                  <Phone className="w-4 h-4 brand-text" />
                  <span dir="ltr">{t('clinicPhone')}</span>
                </a>
              </div>
            </div>

            {/* 3-Dot Auto-Rotating Health Guidance Banner Card */}
            <div
              className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-900/60 p-5 sm:p-6 flex flex-col justify-between min-h-[250px]"
              onMouseEnter={() => setPaused(true)}
              onMouseLeave={() => setPaused(false)}
              onTouchStart={() => setPaused(true)}
              onTouchEnd={() => setPaused(false)}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide brand-text">
                    {getBannerField(activeBanner, 'tag') || t('healthGuidance')}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setBannerIdx(i => (i - 1 + banners.length) % banners.length)
                      }
                      title={lang === 'ur' ? 'پچھلی سلائیڈ' : 'Previous slide'}
                      aria-label={lang === 'ur' ? 'پچھلی سلائیڈ' : 'Previous slide'}
                      className="min-w-[44px] min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 inline-flex items-center justify-center text-slate-600 dark:text-slate-300"
                    >
                      {lang === 'ur' ? (
                        <ChevronRight className="w-4 h-4" />
                      ) : (
                        <ChevronLeft className="w-4 h-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setBannerIdx(i => (i + 1) % banners.length)}
                      title={lang === 'ur' ? 'اگلی سلائیڈ' : 'Next slide'}
                      aria-label={lang === 'ur' ? 'اگلی سلائیڈ' : 'Next slide'}
                      className="min-w-[44px] min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 inline-flex items-center justify-center text-slate-600 dark:text-slate-300"
                    >
                      {lang === 'ur' ? (
                        <ChevronLeft className="w-4 h-4" />
                      ) : (
                        <ChevronRight className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  {getBannerField(activeBanner, 'title')}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {getBannerField(activeBanner, 'text')}
                </p>
              </div>

              {/* 3-Dot Indicator Strip */}
              <div className="pt-4 flex items-center justify-center gap-1">
                {banners.map((b, idx) => {
                  const active = idx === bannerIdx % banners.length;
                  return (
                    <button
                      key={b.id || idx}
                      type="button"
                      onClick={() => setBannerIdx(idx)}
                      title={`${t('healthGuidance')} ${idx + 1}`}
                      aria-label={`${t('healthGuidance')} ${idx + 1}`}
                      aria-current={active ? 'true' : undefined}
                      className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center"
                    >
                      <span
                        className={`block h-2.5 rounded-full transition-all ${
                          active
                            ? 'w-7 brand-btn'
                            : 'w-2.5 bg-slate-300 dark:bg-slate-600 hover:bg-slate-400'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Doctors & Weekly Schedule Unified Surface */}
          <div className="surface-divider grid md:grid-cols-2 divide-y md:divide-y-0 md:divide-x rtl:md:divide-x-reverse divide-[var(--border-hairline)]">
            <div className="p-6 space-y-4">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {t('ourDoctors')}
              </h2>
              <div className="space-y-3">
                {doctors.map(doc => (
                  <div
                    key={doc.name}
                    className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800"
                  >
                    <div className="text-base font-bold text-slate-900 dark:text-white">
                      {doc.name}
                    </div>
                    <div className="text-sm font-medium brand-text mt-0.5">{doc.role}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {doc.quals}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 brand-text" />
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  {t('clinicTimings')}
                </h2>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {schedule.map(row => (
                  <div
                    key={row.id || row.dayEn}
                    className="py-2.5 flex items-center justify-between gap-4 text-sm"
                  >
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {getScheduleDay(row)}
                    </span>
                    <span className="text-slate-600 dark:text-slate-400">
                      {getScheduleHours(row)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Patient Portal QR Info & Location */}
          <div className="surface-divider p-6 grid md:grid-cols-2 gap-6 bg-slate-50/50 dark:bg-slate-900/30">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-xl brand-soft-bg flex items-center justify-center shrink-0">
                <QrCode className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {t('havePortalQr')}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                  {t('havePortalQrDesc')}
                </p>
                <form
                  onSubmit={e => {
                    e.preventDefault();
                    const clean = extractPortalToken(portalCode);
                    if (clean) navigateTo(`/p/${encodeURIComponent(clean)}`);
                  }}
                  className="mt-3 flex items-center gap-2 max-w-sm"
                >
                  <input
                    type="text"
                    dir="ltr"
                    enterKeyHint="go"
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    value={portalCode}
                    onChange={e => setPortalCode(e.target.value)}
                    placeholder={t('enterPortalCode')}
                    className="min-w-0 flex-1 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-base"
                  />
                  <Button type="submit" size="sm" disabled={!portalCode.trim()} className="shrink-0">
                    {t('previewPortal')}
                  </Button>
                </form>
              </div>
            </div>

            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-xl brand-soft-bg flex items-center justify-center shrink-0">
                <MapPin className="w-5 h-5" />
              </div>
              <div className="space-y-1 min-w-0 flex-1">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {t('visitClinic')}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400">{t('clinicAddress')}</p>
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold brand-text hover:underline"
                >
                  <span>{t('openInMaps')}</span>
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border-hairline)] bg-[var(--surface-card)] py-5 px-4 text-center text-xs text-slate-500">
        {t('clinicName')} · {t('nchReg')} · {t('publicFooterRights')}
      </footer>
    </div>
  );
}
