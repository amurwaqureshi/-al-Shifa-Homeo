import React, { useState, useEffect } from 'react';
import {
  Building2,
  UserCog,
  FileCode2,
  Megaphone,
  Shield,
  Globe
} from 'lucide-react';
import { useClinic } from '../../context/ClinicContext.jsx';
import { loadPinLockState } from '../../services/firebase.js';
import { getConnectedPrinterName } from '../../services/printer.js';
import {
  DEFAULT_PATIENT_BANNERS,
  DEFAULT_WEEKLY_SCHEDULE,
  DEFAULT_WHATSAPP_TEMPLATES
} from '../../services/seed.js';
import { parseNonNegativeNumber } from '../../domain/index.js';
import {
  SingleSurface,
  PageHeader,
  TabBar,
  Button
} from '../../design-system/primitives.jsx';
import ClinicProfileTab from './ClinicProfileTab.jsx';
import StaffTab from './StaffTab.jsx';
import TemplatesTab from './TemplatesTab.jsx';
import BannersTab from './BannersTab.jsx';
import SecurityDataTab from './SecurityDataTab.jsx';

function buildClinicFormState(settings) {
  return {
    clinicName: settings.clinicName || 'AL - SHIFA HOMOEO CARE',
    clinicSubtitle: settings.clinicSubtitle || 'FAMILY HEALTH & WELLNESS CENTER',
    nch: settings.nch || 'NCH# 000000',
    phone: settings.phone || '0300-0000000',
    address: settings.address || '123 Main Street, Medical Plaza, City',
    doc1Name: settings.doc1Name || 'Dr. A. Khan',
    doc1Title: settings.doc1Title || 'Homoeopath',
    doc1Degrees1: settings.doc1Degrees1 || 'D.H.M.S (Punjab)',
    doc1Degrees2: settings.doc1Degrees2 || 'R.H.M.P',
    doc2Name: settings.doc2Name || 'Dr. B. Ahmed',
    doc2Title: settings.doc2Title || 'Classical Homoeopath',
    doc2Degrees1: settings.doc2Degrees1 || 'D.H.M.S (Punjab)',
    doc2Degrees2: settings.doc2Degrees2 || 'B.H.M.S (P.U. KPK)',
    activeDoctor: settings.activeDoctor || 'both',
    timingsUrdu: settings.timingsUrdu || 'جمعہ شام 4 سے 8 بجے تک',
    defaultFee: parseNonNegativeNumber(settings.defaultFee, 500),
    defaultPotency: settings.defaultPotency || '30C',
    autoCreateInvoice: settings.autoCreateInvoice !== false,
    defaultPreprinted: Boolean(settings.defaultPreprinted),
    thermalPaperWidth: settings.thermalPaperWidth === '58mm' ? '58mm' : '80mm'
  };
}

export default function SettingsModule({ initialTab = 'clinic' }) {
  const {
    user,
    workspaceUid,
    authRole,
    settings,
    isPinEnabled,
    updateSettings,
    publishPublicWebsite,
    importBackupJson,
    restoreDeletedRecord,
    permanentlyDelete,
    getCacheUsage,
    deletedPatients,
    deletedMedicines,
    deletedVisits,
    deletedBills,
    staffAccounts,
    rxTemplates,
    saveRxTemplatesList,
    saveExpensesList,
    savePinConfig,
    patients,
    visits,
    medicines,
    catalogRemedies,
    bills,
    expenses,
    lang,
    setLanguage,
    palette,
    colorMode,
    isDirty,
    setIsDirty,
    requestNavigation,
    showToast,
    t
  } = useClinic();

  const isOwner = authRole === 'owner_doctor';
  const safeInitialTab =
    !isOwner && !['templates', 'security'].includes(initialTab) ? 'templates' : initialTab;

  const [tab, setTab] = useState(safeInitialTab);
  const [isSaving, setIsSaving] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [pinError, setPinError] = useState('');

  // Sync tab with URL route prop
  useEffect(() => {
    const allowedForAssociate = ['templates', 'security'];
    if (!isOwner && !allowedForAssociate.includes(initialTab)) {
      setTab('templates');
    } else {
      setTab(initialTab);
    }
  }, [initialTab, isOwner]);

  useEffect(() => () => setIsDirty(false), [setIsDirty]);

  const [clinicForm, setClinicForm] = useState(() => buildClinicFormState(settings));
  const [connectedPrinter, setConnectedPrinter] = useState(() => getConnectedPrinterName());

  const [weeklySchedule, setWeeklySchedule] = useState(
    Array.isArray(settings.weeklySchedule) && settings.weeklySchedule.length > 0
      ? settings.weeklySchedule
      : DEFAULT_WEEKLY_SCHEDULE
  );

  const [waTemplates, setWaTemplates] = useState({
    ...DEFAULT_WHATSAPP_TEMPLATES,
    ...(settings.whatsappTemplates || {})
  });

  const [banners, setBanners] = useState(
    Array.isArray(settings.patientBanners) && settings.patientBanners.length > 0
      ? settings.patientBanners
      : DEFAULT_PATIENT_BANNERS
  );

  // Explicit Draft State for Appearance & Security (NO unintended auto-save until Save Changes is clicked!)
  const [appearanceDraft, setAppearanceDraft] = useState({
    theme: palette,
    colorMode: colorMode,
    language: lang,
    pinEnabled: Boolean(isPinEnabled),
    pinCode: '',
    confirmPin: ''
  });

  // Sync local drafts whenever remote Firestore settings finish loading — ONLY if user has no unsaved edits!
  useEffect(() => {
    if (isDirty) return;
    setClinicForm(buildClinicFormState(settings));
    if (Array.isArray(settings.weeklySchedule) && settings.weeklySchedule.length > 0) {
      setWeeklySchedule(settings.weeklySchedule);
    }
    if (settings.whatsappTemplates) {
      setWaTemplates({ ...DEFAULT_WHATSAPP_TEMPLATES, ...settings.whatsappTemplates });
    }
    if (Array.isArray(settings.patientBanners) && settings.patientBanners.length > 0) {
      setBanners(settings.patientBanners);
    }
    setAppearanceDraft(prev => ({
      ...prev,
      theme: isOwner ? (settings.theme || palette) : palette,
      colorMode: isOwner ? (settings.colorMode || colorMode) : colorMode,
      language: isOwner ? (settings.language || lang) : lang,
      pinEnabled: Boolean(isPinEnabled)
    }));
  }, [settings.updatedAt, isOwner, palette, colorMode, lang, isPinEnabled, isDirty]);

  const handleSaveClinic = async e => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    try {
      const feeVal = parseNonNegativeNumber(clinicForm.defaultFee, 500);
      await updateSettings({
        ...clinicForm,
        weeklySchedule,
        name: clinicForm.clinicName,
        tagline: clinicForm.clinicSubtitle,
        fee: feeVal,
        defaultFee: feeVal
      });
      setIsDirty(false);
      showToast(t('settingsSaved'));
    } catch {
      showToast(t('actionFailed'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveWaTemplates = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      await updateSettings({ whatsappTemplates: waTemplates });
      setIsDirty(false);
      showToast(t('settingsSaved'));
    } catch {
      showToast(t('actionFailed'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveBanners = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const nextSettings = await updateSettings({ patientBanners: banners });
      await publishPublicWebsite(nextSettings);
      setIsDirty(false);
    } catch {
      showToast(t('actionFailed'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handlePublishPublicSite = async () => {
    if (isPublishing) return;
    setIsPublishing(true);
    try {
      await publishPublicWebsite();
    } finally {
      setIsPublishing(false);
    }
  };

  const handleSaveAppearanceAndSecurity = async e => {
    e.preventDefault();
    if (isSaving) return;

    const trimmedPin = appearanceDraft.pinCode.trim();
    const trimmedConfirm = (appearanceDraft.confirmPin || '').trim();
    const existingHash = loadPinLockState(user?.uid)?.pinHash || '';

    if (appearanceDraft.pinEnabled) {
      if (trimmedPin) {
        if (!/^\d{4,6}$/.test(trimmedPin)) {
          setPinError(t('invalidPin'));
          showToast(t('invalidPin'), 'error');
          return;
        }
        if (trimmedPin !== trimmedConfirm) {
          setPinError(t('pinMismatch'));
          showToast(t('pinMismatch'), 'error');
          return;
        }
      } else if (!isPinEnabled && !existingHash) {
        setPinError(t('invalidPin'));
        showToast(t('invalidPin'), 'error');
        return;
      }
    }

    setPinError('');
    setIsSaving(true);
    try {
      await updateSettings({
        theme: appearanceDraft.theme,
        colorMode: appearanceDraft.colorMode,
        language: appearanceDraft.language
      });
      if (appearanceDraft.language !== lang) {
        await setLanguage(appearanceDraft.language);
      }

      if (!appearanceDraft.pinEnabled && isPinEnabled) {
        await savePinConfig(false, '');
      } else if (appearanceDraft.pinEnabled && (trimmedPin || !isPinEnabled)) {
        const res = await savePinConfig(true, trimmedPin);
        if (!res?.enabled) {
          setPinError(t('invalidPin'));
          showToast(t('invalidPin'), 'error');
          return;
        }
      }

      setAppearanceDraft(prev => ({ ...prev, pinCode: '', confirmPin: '' }));
      setIsDirty(false);
      showToast(t('settingsSaved'));
    } catch {
      showToast(t('actionFailed'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const activeStaffCount = (staffAccounts || []).filter(s => s && !s._deleted).length;
  const activeTemplatesCount = (rxTemplates || []).filter(tpl => tpl && !tpl._deleted).length;

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('settingsTitle')}
        dir={lang === 'ur' ? 'rtl' : 'ltr'}
        onBack={() => requestNavigation('/dashboard')}
        actions={
          isOwner && (tab === 'clinic' || tab === 'banners') ? (
            <Button
              variant="secondary"
              size="sm"
              loading={isPublishing}
              title={t('publishPublicSite')}
              aria-label={t('publishPublicSite')}
              className="min-w-[44px] min-h-[44px] !px-0 sm:!px-3.5"
              onClick={handlePublishPublicSite}
            >
              <Globe className="w-4 h-4 brand-text" />
              <span className="hidden sm:inline">{t('publishPublicSite')}</span>
            </Button>
          ) : null
        }
      />

      <SingleSurface>
        <TabBar
          activeTab={tab}
          onChange={next => {
            requestNavigation(next === 'clinic' ? '/settings' : `/settings/${next}`);
          }}
          tabs={[
            ...(isOwner
              ? [
                  { id: 'clinic', label: t('tabClinic'), icon: Building2 },
                  { id: 'staff', label: t('tabStaff'), icon: UserCog, count: activeStaffCount }
                ]
              : []),
            { id: 'templates', label: t('tabTemplates'), icon: FileCode2, count: activeTemplatesCount },
            ...(isOwner
              ? [{ id: 'banners', label: t('tabBanners'), icon: Megaphone, count: banners.length }]
              : []),
            { id: 'security', label: t('tabAppearance'), icon: Shield }
          ]}
        />

        <div className="p-4 sm:p-6">
          {tab === 'clinic' && isOwner && (
            <ClinicProfileTab
              clinicForm={clinicForm}
              setClinicForm={setClinicForm}
              weeklySchedule={weeklySchedule}
              setWeeklySchedule={setWeeklySchedule}
              connectedPrinter={connectedPrinter}
              setConnectedPrinter={setConnectedPrinter}
              onSaveClinic={handleSaveClinic}
              isSaving={isSaving}
              isDirty={isDirty}
              setIsDirty={setIsDirty}
              lang={lang}
              showToast={showToast}
              t={t}
            />
          )}

          {tab === 'staff' && isOwner && (
            <StaffTab
              user={user}
              settings={settings}
              staffAccounts={staffAccounts}
              updateSettings={updateSettings}
              showToast={showToast}
              t={t}
            />
          )}

          {tab === 'templates' && (
            <TemplatesTab
              authRole={authRole}
              rxTemplates={rxTemplates}
              medicines={medicines}
              catalogRemedies={catalogRemedies}
              saveRxTemplatesList={saveRxTemplatesList}
              waTemplates={waTemplates}
              setWaTemplates={setWaTemplates}
              onSaveWaTemplates={handleSaveWaTemplates}
              isSaving={isSaving}
              setIsDirty={setIsDirty}
              showToast={showToast}
              t={t}
            />
          )}

          {tab === 'banners' && isOwner && (
            <BannersTab
              banners={banners}
              setBanners={setBanners}
              onSaveBanners={handleSaveBanners}
              isSaving={isSaving}
              setIsDirty={setIsDirty}
              showToast={showToast}
              t={t}
            />
          )}

          {tab === 'security' && (
            <SecurityDataTab
              user={user}
              workspaceUid={workspaceUid}
              authRole={authRole}
              isPinEnabled={isPinEnabled}
              settings={settings}
              patients={patients}
              visits={visits}
              medicines={medicines}
              bills={bills}
              expenses={expenses}
              rxTemplates={rxTemplates}
              deletedPatients={deletedPatients}
              deletedMedicines={deletedMedicines}
              deletedVisits={deletedVisits}
              deletedBills={deletedBills}
              appearanceDraft={appearanceDraft}
              setAppearanceDraft={setAppearanceDraft}
              pinError={pinError}
              isSaving={isSaving}
              onSaveAppearanceAndSecurity={handleSaveAppearanceAndSecurity}
              importBackupJson={importBackupJson}
              restoreDeletedRecord={restoreDeletedRecord}
              permanentlyDelete={permanentlyDelete}
              saveExpensesList={saveExpensesList}
              saveRxTemplatesList={saveRxTemplatesList}
              updateSettings={updateSettings}
              getCacheUsage={getCacheUsage}
              setIsDirty={setIsDirty}
              showToast={showToast}
              t={t}
            />
          )}
        </div>
      </SingleSurface>
    </div>
  );
}
