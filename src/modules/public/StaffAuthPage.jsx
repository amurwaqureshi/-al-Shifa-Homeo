import React, { useState } from 'react';
import { Lock, LogIn, ArrowLeft, ShieldCheck } from 'lucide-react';
import { useClinic } from '../../context/ClinicContext.jsx';
import { navigateTo } from '../../services/router.js';
import {
  SingleSurface,
  Button,
  inputClass,
  LanguageToggleButton,
  ClinicMonogram
} from '../../design-system/primitives.jsx';
import { isCoarsePointerDevice } from '../../hooks/useVirtualKeyboard.js';

export function StaffAuthPage() {
  const { lang, setLanguage, handleGoogleSignIn, t } = useClinic();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const onSignIn = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await handleGoogleSignIn();
      if (!res.ok && res.error) {
        setError(res.error);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--surface-canvas)] flex flex-col items-center justify-center p-4">
      <SingleSurface className="w-full max-w-md p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between">
          <ClinicMonogram lang={lang} size="lg" />
          <LanguageToggleButton lang={lang} onToggle={setLanguage} />
        </div>

        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {t('staffPortalTitle')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">{t('staffPortalDesc')}</p>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300" role="alert">
            {error}
          </div>
        )}

        <div className="space-y-3">
          <Button onClick={onSignIn} loading={busy} size="lg" className="w-full">
            <LogIn className="w-5 h-5" />
            <span>{busy ? t('signingIn') : t('continueWithGoogle')}</span>
          </Button>
          <Button
            variant="ghost"
            onClick={() => navigateTo('/')}
            className="w-full"
          >
            <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
            <span>{t('backToWebsite')}</span>
          </Button>
        </div>
      </SingleSurface>
    </div>
  );
}

export function PinLockScreen() {
  const { handleUnlockPin, handleSignOut, pinResetRequired, savePinConfig, showToast, t } = useClinic();
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const onSubmit = async e => {
    e.preventDefault();
    if (busy) return;
    if (!pinResetRequired && !pin.trim()) {
      setError(t('invalidPin'));
      return;
    }
    setError('');
    setBusy(true);
    try {
      if (pinResetRequired) {
        const clean = pin.trim();
        if (!/^\d{4,6}$/.test(clean)) {
          setError(t('invalidPin'));
          return;
        }
        if (clean !== confirmPin.trim()) {
          setError(t('pinMismatch'));
          return;
        }
        await savePinConfig(true, clean);
        showToast(t('pinResetSuccess'));
        return;
      }
      const res = await handleUnlockPin(pin);
      const ok = typeof res === 'object' ? res.ok : Boolean(res);
      if (!ok) {
        if (res?.signedOut) return;
        const rem = typeof res?.remaining === 'number' ? res.remaining : null;
        setError(rem !== null ? `${t('wrongPin')} (${rem} ${t('attemptsRemaining')})` : t('wrongPin'));
        setPin('');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--surface-canvas)] flex items-center justify-center p-4">
      <SingleSurface className="w-full max-w-sm p-6 sm:p-8 space-y-5 text-center">
        <div className="w-12 h-12 mx-auto rounded-2xl brand-soft-bg flex items-center justify-center">
          <Lock className="w-6 h-6" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            {pinResetRequired ? t('pinResetRequiredTitle') : t('sessionLocked')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {pinResetRequired ? t('pinResetRequiredDesc') : t('enterPinPrompt')}
          </p>
        </div>
        <form onSubmit={onSubmit} className="space-y-3">
          <input
            type="password"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={6}
            autoFocus={!isCoarsePointerDevice()}
            enterKeyHint={pinResetRequired ? 'next' : 'done'}
            autoComplete="one-time-code"
            aria-label={pinResetRequired ? t('newPinPlaceholder') : t('enterPinPrompt')}
            value={pin}
            onChange={e => {
              if (error) setError('');
              setPin(e.target.value);
            }}
            className={`${inputClass} text-center font-mono text-xl tracking-[0.4em]`}
            placeholder={pinResetRequired ? t('newPinPlaceholder') : '••••'}
          />
          {pinResetRequired && (
            <input
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              enterKeyHint="done"
              autoComplete="one-time-code"
              aria-label={t('confirmPinPlaceholder')}
              value={confirmPin}
              onChange={e => {
                if (error) setError('');
                setConfirmPin(e.target.value);
              }}
              className={`${inputClass} text-center font-mono text-xl tracking-[0.4em]`}
              placeholder={t('confirmPinPlaceholder')}
            />
          )}
          {error && <p className="text-sm text-red-600 dark:text-red-400 font-medium" role="alert">{error}</p>}
          <Button type="submit" size="lg" loading={busy} className="w-full">
            <ShieldCheck className="w-4 h-4" />
            <span>{pinResetRequired ? t('saveChanges') : t('unlock')}</span>
          </Button>
        </form>
        <button
          type="button"
          onClick={handleSignOut}
          className="min-h-[44px] px-4 rounded-xl text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
        >
          {t('signOut')}
        </button>
      </SingleSurface>
    </div>
  );
}
