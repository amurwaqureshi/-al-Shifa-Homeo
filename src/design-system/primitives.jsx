import React, { useState, useRef, useEffect, useId, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronUp, ArrowLeft, ArrowRight, X, Search, Loader2, AlertTriangle, MoreVertical } from 'lucide-react';
import { addLocalDays, normalizePhoneDigits } from '../domain/index.js';
import { useVirtualKeyboard, useOverlayBackButton, isCoarsePointerDevice } from '../hooks/useVirtualKeyboard.js';

// Ref-counted body scroll lock (iOS Safari + Android Chrome safe)
// Note: `position: fixed` on body is ONLY applied on iOS Safari; on Android Chrome it breaks soft keyboard IME focus.
let bodyScrollLockCount = 0;
let savedBodyStyles = null;
let savedScrollY = 0;
function isIOSDevice() {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}
export function lockBodyScroll() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  if (bodyScrollLockCount === 0) {
    savedScrollY = window.scrollY || window.pageYOffset || 0;
    savedBodyStyles = {
      overflow: document.body.style.overflow,
      position: document.body.style.position,
      top: document.body.style.top,
      left: document.body.style.left,
      right: document.body.style.right,
      width: document.body.style.width,
    };
    document.body.style.overflow = 'hidden';
    if (isIOSDevice()) {
      document.body.style.position = 'fixed';
      document.body.style.top = `-${savedScrollY}px`;
      document.body.style.left = '0';
      document.body.style.right = '0';
      document.body.style.width = '100%';
    }
  }
  bodyScrollLockCount += 1;
}
export function unlockBodyScroll() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  bodyScrollLockCount = Math.max(0, bodyScrollLockCount - 1);
  if (bodyScrollLockCount === 0 && savedBodyStyles) {
    const wasFixed = document.body.style.position === 'fixed';
    document.body.style.overflow = savedBodyStyles.overflow;
    document.body.style.position = savedBodyStyles.position;
    document.body.style.top = savedBodyStyles.top;
    document.body.style.left = savedBodyStyles.left;
    document.body.style.right = savedBodyStyles.right;
    document.body.style.width = savedBodyStyles.width;
    savedBodyStyles = null;
    if (wasFixed) {
      window.scrollTo(0, savedScrollY);
    }
  }
}

// ============================================================================
// SINGLE-SURFACE DESIGN SYSTEM PRIMITIVES (V1.0.0 Production Grade)
// - Loading / Double-Submit Lock on Button
// - Inline Error messages on Field
// - 1-Step & 2-Step Double Confirmation Dialog (safe default focus on Cancel)
// ============================================================================

export function SingleSurface({ children, className = '' }) {
  return <div className={`surface-shell overflow-hidden ${className}`}>{children}</div>;
}

export function SurfaceSection({ children, className = '', noTopBorder = false }) {
  return (
    <section className={`${noTopBorder ? '' : 'surface-divider'} p-4 sm:p-6 ${className}`}>
      {children}
    </section>
  );
}

export function PageHeader({ title, subtitle, backLabel, onBack, actions, dir = 'ltr' }) {
  const BackIcon = dir === 'rtl' ? ArrowRight : ArrowLeft;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 sm:pb-4">
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label={backLabel || 'Back'}
            title={backLabel || 'Back'}
            className="touch-target shrink-0 inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 active:scale-[0.97] transition"
          >
            <BackIcon className="w-5 h-5" />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="text-lg sm:text-2xl font-bold text-slate-900 dark:text-white truncate leading-snug py-0.5">
            {title}
          </h1>
          {subtitle && (
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 truncate mt-0.5">{subtitle}</p>
          )}
        </div>
      </div>
      {actions && <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  className = '',
  type = 'button',
  ...props
}) {
  const base =
    'inline-flex items-center justify-center gap-2 font-semibold rounded-xl transition active:scale-[0.98] focus-ring disabled:opacity-55 disabled:cursor-not-allowed disabled:active:scale-100';
  const sizes = {
    sm: 'min-h-[44px] lg:min-h-[40px] px-3.5 text-sm',
    md: 'min-h-[44px] px-4 text-sm',
    lg: 'min-h-[48px] px-5 text-base'
  };
  const variants = {
    primary: 'brand-btn shadow-sm',
    secondary:
      'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700',
    ghost:
      'bg-transparent text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800',
    danger: 'bg-red-600 text-white hover:bg-red-700 shadow-sm',
    dangerOutline:
      'bg-white dark:bg-slate-800 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-900 hover:bg-red-50 dark:hover:bg-red-950/40'
  };
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`${base} ${sizes[size] || sizes.md} ${variants[variant] || variants.primary} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
      {children}
    </button>
  );
}

export function Field({ label, hint, error, children, className = '' }) {
  return (
    <label className={`flex flex-col justify-end gap-1.5 min-w-0 ${className}`}>
      {label && (
        <span className="block text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300 leading-snug">
          {label}
        </span>
      )}
      {children}
      {error ? (
        <span className="block text-xs font-medium text-red-600 dark:text-red-400" role="alert">
          {error}
        </span>
      ) : (
        hint && <span className="block text-xs text-slate-500 dark:text-slate-400">{hint}</span>
      )}
    </label>
  );
}

export const inputClass =
  'w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none brand-focus focus-ring transition';

export function Badge({ children, tone = 'neutral', className = '' }) {
  const tones = {
    neutral: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    brand: 'brand-soft-bg',
    success: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
    warning: 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
    danger: 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300',
    info: 'bg-sky-50 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
  };
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${tones[tone] || tones.neutral} ${className}`}
    >
      {children}
    </span>
  );
}

export function TabBar({ tabs, activeTab, onChange }) {
  const tabRefs = useRef([]);
  const listRef = useRef(null);
  const [fades, setFades] = useState({ left: false, right: false });

  const updateFades = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 4) {
      setFades({ left: false, right: false });
      return;
    }
    const sl = Math.abs(el.scrollLeft);
    setFades({ left: sl > 4, right: sl < maxScroll - 4 });
  }, []);

  useEffect(() => {
    const activeIdx = tabs.findIndex(t => t.id === activeTab);
    if (activeIdx >= 0 && tabRefs.current[activeIdx]) {
      try {
        tabRefs.current[activeIdx].scrollIntoView({ inline: 'nearest', block: 'nearest' });
      } catch {}
    }
    updateFades();
  }, [activeTab, tabs, updateFades]);

  useEffect(() => {
    updateFades();
    window.addEventListener('resize', updateFades);
    return () => window.removeEventListener('resize', updateFades);
  }, [updateFades]);

  const handleKeyDown = (e, idx) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const isRtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
    const delta = (e.key === 'ArrowRight' ? 1 : -1) * (isRtl ? -1 : 1);
    const nextIdx = (idx + delta + tabs.length) % tabs.length;
    if (tabs[nextIdx]) {
      onChange(tabs[nextIdx].id);
      tabRefs.current[nextIdx]?.focus();
    }
  };
  return (
    <div className="relative border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40">
      <div
        ref={listRef}
        role="tablist"
        onScroll={updateFades}
        className="flex items-center gap-1 overflow-x-auto no-scrollbar px-3 sm:px-5 pt-2"
      >
      {tabs.map((tab, idx) => {
        const active = tab.id === activeTab;
        const Icon = tab.icon;
        return (
          <button
            key={tab.id}
            ref={el => {
              tabRefs.current[idx] = el;
            }}
            role="tab"
            type="button"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onKeyDown={e => handleKeyDown(e, idx)}
            onClick={() => onChange(tab.id)}
            className={`min-h-[44px] px-3.5 py-2 inline-flex items-center gap-2 text-sm font-semibold whitespace-nowrap border-b-2 transition ${
              active
                ? 'brand-border brand-text'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {Icon && <Icon className="w-4 h-4 shrink-0" />}
            <span>{tab.label}</span>
            {typeof tab.count === 'number' && (
              <span
                className={`text-xs px-1.5 py-0.5 rounded-full ${
                  active
                    ? 'brand-soft-bg'
                    : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
      </div>
      {fades.left && (
        <div className="pointer-events-none absolute inset-y-0 start-0 w-6 bg-gradient-to-r rtl:bg-gradient-to-l from-slate-50/95 dark:from-slate-900/95 to-transparent sm:hidden" />
      )}
      {fades.right && (
        <div className="pointer-events-none absolute inset-y-0 end-0 w-6 bg-gradient-to-l rtl:bg-gradient-to-r from-slate-50/95 dark:from-slate-900/95 to-transparent sm:hidden" />
      )}
    </div>
  );
}

export function CollapsibleSection({
  title,
  count,
  badgeTone = 'neutral',
  defaultOpen = true,
  rightAction,
  children
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="surface-divider">
      <div className="flex items-center justify-between gap-2 px-4 sm:px-6 py-3.5">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(v => !v)}
          className="min-h-[44px] flex-1 flex items-center gap-2.5 text-start font-semibold text-slate-900 dark:text-white"
        >
          {open ? (
            <ChevronUp className="w-5 h-5 text-slate-500 dark:text-slate-400 shrink-0" />
          ) : (
            <ChevronDown className="w-5 h-5 text-slate-500 dark:text-slate-400 shrink-0" />
          )}
          <span className="text-base">{title}</span>
          {typeof count === 'number' && <Badge tone={badgeTone}>{count}</Badge>}
        </button>
        {rightAction && <div className="shrink-0">{rightAction}</div>}
      </div>
      {open && <div className="px-4 sm:px-6 pb-5">{children}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, children, footer, maxWidth = 'max-w-lg', zIndexClass = 'z-50' }) {
  const titleId = useId();
  const { isKeyboardOpen, viewportHeight, viewportOffsetTop } = useVirtualKeyboard();
  const dragStartYRef = useRef(null);
  const [dragOffset, setDragOffset] = useState(0);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useOverlayBackButton(open, () => onCloseRef.current?.());

  useEffect(() => {
    if (!open) {
      setDragOffset(0);
      return;
    }
    const prevActive = document.activeElement;
    const onKey = e => {
      if (e.key === 'Escape') onCloseRef.current?.();
    };
    lockBodyScroll();
    window.addEventListener('keydown', onKey);
    return () => {
      unlockBodyScroll();
      window.removeEventListener('keydown', onKey);
      if (prevActive && typeof prevActive.focus === 'function') {
        try { prevActive.focus(); } catch {}
      }
    };
  }, [open]);

  if (!open) return null;

  // Only override height when browser did NOT already resize innerHeight (e.g. iOS Safari)
  const needsVisualViewportOverride =
    isKeyboardOpen &&
    viewportHeight > 0 &&
    typeof window !== 'undefined' &&
    window.innerHeight - viewportHeight > 80;

  const overlayStyle = needsVisualViewportOverride
    ? { height: `${viewportHeight}px`, top: `${viewportOffsetTop}px`, bottom: 'auto' }
    : undefined;
  const sheetStyle = {
    ...(needsVisualViewportOverride ? { maxHeight: `${Math.max(200, viewportHeight - 12)}px` } : {}),
    ...(dragOffset > 0 ? { transform: `translateY(${dragOffset}px)`, transition: 'none' } : {}),
  };

  return (
    <div
      style={overlayStyle}
      className={`fixed inset-0 ${zIndexClass} flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-0 sm:p-3 overflow-y-auto`}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        style={sheetStyle}
        className={`w-full ${maxWidth} bg-white dark:bg-slate-900 rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl max-h-[92dvh] sm:max-h-[calc(100dvh-1.5rem)] flex flex-col overflow-hidden sm:my-auto transition-transform`}
        onClick={e => e.stopPropagation()}
      >
        {/* Native Mobile Bottom-Sheet Swipe-Down Drag Handle */}
        <div
          className="sm:hidden pt-2.5 pb-1.5 flex justify-center shrink-0 touch-none cursor-grab"
          onTouchStart={e => {
            dragStartYRef.current = e.touches[0]?.clientY ?? null;
          }}
          onTouchMove={e => {
            if (dragStartYRef.current === null) return;
            const dy = (e.touches[0]?.clientY ?? 0) - dragStartYRef.current;
            if (dy > 0) setDragOffset(dy);
          }}
          onTouchEnd={() => {
            if (dragOffset > 64) {
              setDragOffset(0);
              dragStartYRef.current = null;
              onClose();
            } else {
              setDragOffset(0);
              dragStartYRef.current = null;
            }
          }}
        >
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 sm:py-3.5 border-b border-slate-200 dark:border-slate-800 shrink-0 safe-area-x">
          <h2 id={titleId} className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate leading-snug py-0.5">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            title="Close"
            aria-label="Close"
            className="touch-target inline-flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        {/* min-h-0 guarantees smooth vertical scrolling inside modals on short screens */}
        <div className="p-4 sm:p-5 overflow-y-auto overscroll-contain flex-1 min-h-0">{children}</div>
        {footer && (
          <div className="px-4 sm:px-5 pt-3 pb-3 safe-sheet-footer border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex flex-wrap items-center justify-end gap-2 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Dedicated Full-Screen Form View (All Screen Sizes: Mobile, Tablet, Laptop, Desktop)
 * - One clean sticky header with Back/Close action
 * - Smooth scrollable body with generous spacing (no cramped modal clipping)
 * - Sticky bottom action footer (stays reachable when mobile keyboard is open)
 * - Built-in Unsaved Changes Guard: warns before closing if `isDirty` is true!
 */
export function FullScreenForm({
  open,
  onClose,
  title,
  subtitle,
  isDirty = false,
  children,
  footer,
  maxWidth = 'max-w-3xl',
  zIndexClass = 'z-[60]',
  unsavedTitle,
  unsavedMessage,
  discardLabel,
  stayLabel
}) {
  const titleId = useId();
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);
  const { isKeyboardOpen, viewportHeight, viewportOffsetTop } = useVirtualKeyboard();

  const requestClose = useCallback(() => {
    if (isDirty) {
      setConfirmCloseOpen(true);
    } else {
      onClose();
    }
  }, [isDirty, onClose]);

  const requestCloseRef = useRef(requestClose);
  requestCloseRef.current = requestClose;
  const confirmCloseOpenRef = useRef(confirmCloseOpen);
  confirmCloseOpenRef.current = confirmCloseOpen;

  useOverlayBackButton(open, () => requestCloseRef.current?.());

  useEffect(() => {
    if (!open) {
      setConfirmCloseOpen(false);
      return;
    }
    const prevActive = document.activeElement;
    const onKey = e => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (confirmCloseOpenRef.current) {
          setConfirmCloseOpen(false);
        } else {
          requestCloseRef.current?.();
        }
      }
    };
    lockBodyScroll();
    window.addEventListener('keydown', onKey);
    return () => {
      unlockBodyScroll();
      window.removeEventListener('keydown', onKey);
      if (prevActive && typeof prevActive.focus === 'function') {
        try { prevActive.focus(); } catch {}
      }
    };
  }, [open]);

  if (!open) return null;

  const isRtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
  const BackIcon = isRtl ? ArrowRight : ArrowLeft;
  const fallbackTitle = isRtl ? 'تبدیلیاں محفوظ نہیں ہوئیں' : 'Unsaved Changes';
  const fallbackMsg = isRtl
    ? 'آپ نے فارم میں کچھ تبدیلیاں لکھی ہیں جو محفوظ نہیں ہوئیں۔ کیا آپ واقعی بغیر محفوظ کیے بند کرنا چاہتے ہیں؟'
    : 'You have unsaved changes in this form. Are you sure you want to close and discard them?';
  const fallbackDiscard = isRtl ? 'بند کریں' : 'Discard & Close';
  const fallbackStay = isRtl ? 'یہیں رہیں' : 'Keep Editing';

  // Only override height when browser did NOT already resize innerHeight (e.g. iOS Safari)
  const needsVisualViewportOverride =
    isKeyboardOpen &&
    viewportHeight > 0 &&
    typeof window !== 'undefined' &&
    window.innerHeight - viewportHeight > 80;

  const containerStyle = needsVisualViewportOverride
    ? { height: `${viewportHeight}px`, top: `${viewportOffsetTop}px`, bottom: 'auto' }
    : undefined;

  const content = (
    <div
      style={containerStyle}
      className={`fixed inset-0 !m-0 ${zIndexClass} flex flex-col bg-[var(--surface-canvas)]`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      {/* Single Clean Sticky Header (with notch/safe-area support, single Back button) */}
      <header className="safe-area-top safe-area-x bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0">
        <div className="h-14 sm:h-16 px-3 sm:px-6 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={requestClose}
              title="Back"
              aria-label="Back"
              className="touch-target shrink-0 inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 active:scale-95 transition"
            >
              <BackIcon className="w-5 h-5" />
            </button>
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate leading-snug py-0.5">
                {title}
              </h2>
              {subtitle && (
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">{subtitle}</p>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Smooth Full-Height Scrollable Form Body */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain safe-area-x">
        <div className={`w-full ${maxWidth} mx-auto px-3.5 sm:px-6 py-4 sm:py-6 pb-20`}>
          <div className="surface-shell p-4 sm:p-6">
            {children}
          </div>
        </div>
      </div>

      {/* Sticky Footer Actions */}
      {footer && (
        <div className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shrink-0 safe-area-x">
          <div className={`w-full ${maxWidth} mx-auto px-3.5 sm:px-6 pt-2.5 pb-2.5 safe-sheet-footer flex flex-wrap items-center justify-end gap-2`}>
            {typeof footer === 'function' ? footer({ requestClose }) : footer}
          </div>
        </div>
      )}

      {/* Unsaved Changes Warning Dialog */}
      <ConfirmDialog
        open={confirmCloseOpen}
        onClose={() => setConfirmCloseOpen(false)}
        onConfirm={() => {
          setConfirmCloseOpen(false);
          onClose();
        }}
        title={unsavedTitle || fallbackTitle}
        description={unsavedMessage || fallbackMsg}
        confirmLabel={discardLabel || fallbackDiscard}
        cancelLabel={stayLabel || fallbackStay}
        tone="danger"
      />
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}

/**
 * Industry-Standard 1-Step & 2-Step Double Confirmation Dialog
 * - Safe default focus on Cancel button
 * - When `requireTypedText` is provided, Confirm button remains disabled until exact text matches
 */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  requireTypedText = '',
  typePromptLabel = 'Type to confirm',
  tone = 'danger',
  loading = false
}) {
  const [typed, setTyped] = useState('');
  const cancelBtnRef = useRef(null);

  useEffect(() => {
    if (open) {
      setTyped('');
      setTimeout(() => cancelBtnRef.current?.focus(), 40);
    }
  }, [open]);

  const needsTyping = Boolean(requireTypedText && requireTypedText.trim());
  const canConfirm = !needsTyping || typed.trim().toLowerCase() === requireTypedText.trim().toLowerCase();

  return (
    <Modal open={open} onClose={onClose} title={title} maxWidth="max-w-md" zIndexClass="z-[70]">
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              tone === 'danger'
                ? 'bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400'
                : 'bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400'
            }`}
          >
            <AlertTriangle className="w-5 h-5" />
          </div>
          <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{description}</p>
        </div>

        {needsTyping && (
          <Field label={`${typePromptLabel}: "${requireTypedText}"`}>
            <input
              type="text"
              value={typed}
              onChange={e => setTyped(e.target.value)}
              placeholder={requireTypedText}
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              enterKeyHint="done"
              className={inputClass}
            />
          </Field>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            ref={cancelBtnRef}
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-600 font-semibold text-sm hover:bg-slate-50 dark:hover:bg-slate-700 focus-ring"
          >
            {cancelLabel}
          </button>
          <Button
            variant={tone === 'danger' ? 'danger' : 'primary'}
            disabled={!canConfirm}
            loading={loading}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function SearchSelect({
  value,
  onChange,
  options = [],
  placeholder = '',
  allowCustom = true,
  compact = false,
  customLabel = 'Use'
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(value || '');
  const [isFiltering, setIsFiltering] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const [menuStyle, setMenuStyle] = useState(null);
  const ref = useRef(null);
  const inputRef = useRef(null);
  const menuRef = useRef(null);
  const scrollTimerRef = useRef(null);
  const listId = useId();

  useEffect(() => {
    setQuery(value || '');
  }, [value]);

  useEffect(() => {
    return () => {
      if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
    };
  }, []);

  const updateMenuPosition = useCallback(() => {
    const inputEl = inputRef.current;
    if (!inputEl || typeof window === 'undefined') return;
    const rect = inputEl.getBoundingClientRect();
    const vv = window.visualViewport;
    const vpHeight = vv ? vv.height : window.innerHeight;
    const vpOffsetTop = vv ? vv.offsetTop : 0;
    const vpWidth = vv ? vv.width : window.innerWidth;

    const spaceBelow = vpOffsetTop + vpHeight - rect.bottom - 10;
    const spaceAbove = rect.top - vpOffsetTop - 10;
    const openUpward = spaceBelow < 200 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(120, Math.min(240, openUpward ? spaceAbove : spaceBelow));

    const width = Math.min(Math.max(rect.width, 180), vpWidth - 16);
    const left = Math.max(8, Math.min(rect.left, vpWidth - width - 8));

    if (openUpward) {
      setMenuStyle({
        position: 'fixed',
        left: `${Math.round(left)}px`,
        bottom: `${Math.round(window.innerHeight - rect.top + 4)}px`,
        width: `${Math.round(width)}px`,
        maxHeight: `${Math.round(maxHeight)}px`,
        zIndex: 75,
      });
    } else {
      setMenuStyle({
        position: 'fixed',
        left: `${Math.round(left)}px`,
        top: `${Math.round(rect.bottom + 4)}px`,
        width: `${Math.round(width)}px`,
        maxHeight: `${Math.round(maxHeight)}px`,
        zIndex: 75,
      });
    }
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    updateMenuPosition();
    const onReposition = () => updateMenuPosition();
    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onReposition, true);
    window.visualViewport?.addEventListener('resize', onReposition);
    window.visualViewport?.addEventListener('scroll', onReposition);
    return () => {
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
      window.visualViewport?.removeEventListener('resize', onReposition);
      window.visualViewport?.removeEventListener('scroll', onReposition);
    };
  }, [open, updateMenuPosition]);

  useEffect(() => {
    const onDocPointerDown = e => {
      const inTrigger = ref.current && ref.current.contains(e.target);
      const inMenu = menuRef.current && menuRef.current.contains(e.target);
      if (!inTrigger && !inMenu) {
        setOpen(false);
        setIsFiltering(false);
        setActiveIdx(-1);
        if (!allowCustom) {
          setQuery(value || '');
        }
      }
    };
    document.addEventListener('pointerdown', onDocPointerDown);
    return () => document.removeEventListener('pointerdown', onDocPointerDown);
  }, [allowCustom, value]);

  const trimmedQuery = (query || '').trim();
  const normalizedQuery = trimmedQuery.toLowerCase();
  const queryDigits = normalizePhoneDigits(trimmedQuery);

  const filtered = options
    .filter(opt => {
      if (!isFiltering || !normalizedQuery) return true;
      const label = (typeof opt === 'string' ? opt : opt.label || '').toLowerCase();
      const sub = (typeof opt === 'string' ? '' : opt.sublabel || '').toLowerCase();
      const val = (typeof opt === 'string' ? opt : String(opt.value || '')).toLowerCase();
      if (label.includes(normalizedQuery) || sub.includes(normalizedQuery) || val.includes(normalizedQuery)) {
        return true;
      }
      if (queryDigits.length >= 3) {
        return normalizePhoneDigits(sub).includes(queryDigits) || normalizePhoneDigits(label).includes(queryDigits);
      }
      return false;
    })
    .slice(0, 30);

  const hasExactMatch =
    !trimmedQuery ||
    options.some(opt => {
      const label = (typeof opt === 'string' ? opt : opt.label || '').trim().toLowerCase();
      const val = (typeof opt === 'string' ? opt : String(opt.value || '')).trim().toLowerCase();
      return label === normalizedQuery || val === normalizedQuery;
    });

  const showCustomAction = allowCustom && trimmedQuery.length > 0 && !hasExactMatch;

  const selectOption = opt => {
    const val = typeof opt === 'string' ? opt : opt.value;
    const label = typeof opt === 'string' ? opt : opt.label;
    onChange(val, opt);
    setQuery(label);
    setOpen(false);
    setIsFiltering(false);
    setActiveIdx(-1);
  };

  const showMenu = open && menuStyle && (filtered.length > 0 || showCustomAction || (isFiltering && normalizedQuery.length > 0));

  const menuEl = showMenu ? (
    <ul
      ref={menuRef}
      id={listId}
      role="listbox"
      style={menuStyle}
      className="overflow-y-auto overscroll-contain rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl py-1"
    >
      {filtered.length === 0 && !showCustomAction && (
        <li className="px-3.5 py-2.5 text-xs text-slate-500 dark:text-slate-400 text-center">
          {typeof document !== 'undefined' && document.documentElement.dir === 'rtl'
            ? 'کوئی نتیجہ نہیں ملا'
            : 'No matching results'}
        </li>
      )}
      {filtered.map((opt, idx) => {
        const val = typeof opt === 'string' ? opt : opt.value;
        const label = typeof opt === 'string' ? opt : opt.label;
        const sub = typeof opt === 'string' ? '' : opt.sublabel;
        const isSelected = value && (val === value || label === value);
        const isActive = idx === activeIdx;
        return (
          <li
            key={`${val}-${idx}`}
            role="option"
            aria-selected={Boolean(isSelected)}
            ref={el => {
              if (isActive && el) el.scrollIntoView({ block: 'nearest' });
            }}
          >
            <button
              type="button"
              onPointerDown={e => e.preventDefault()}
              onClick={() => selectOption(opt)}
              className={`w-full min-h-[44px] lg:min-h-[40px] px-3.5 py-2 text-start hover:bg-slate-50 dark:hover:bg-slate-800 active:bg-slate-100 dark:active:bg-slate-800 flex flex-col justify-center ${
                isActive
                  ? 'bg-slate-100 dark:bg-slate-800'
                  : isSelected
                  ? 'bg-slate-100/70 dark:bg-slate-800/60'
                  : ''
              }`}
            >
              <span className="text-sm font-medium text-slate-900 dark:text-white">{label}</span>
              {sub && <span className="text-xs text-slate-500 dark:text-slate-400">{sub}</span>}
            </button>
          </li>
        );
      })}
      {showCustomAction && (
        <li className={filtered.length > 0 ? 'border-t border-slate-100 dark:border-slate-800 mt-1 pt-1' : ''}>
          <button
            type="button"
            onPointerDown={e => e.preventDefault()}
            onClick={() => {
              onChange(trimmedQuery);
              setQuery(trimmedQuery);
              setOpen(false);
              setIsFiltering(false);
              setActiveIdx(-1);
            }}
            className="w-full min-h-[44px] lg:min-h-[40px] px-3.5 py-2 text-start hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 text-sm font-semibold brand-text"
          >
            <span>+ {customLabel} &ldquo;{trimmedQuery}&rdquo;</span>
          </button>
        </li>
      )}
    </ul>
  ) : null;

  return (
    <div className="relative" ref={ref}>
      <div className="relative">
        {!compact && (
          <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
        )}
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="search"
          value={query}
          placeholder={placeholder}
          onFocus={e => {
            setOpen(true);
            setIsFiltering(false);
            setActiveIdx(-1);
            updateMenuPosition();
            if (isCoarsePointerDevice()) {
              if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
              const target = e.target;
              scrollTimerRef.current = setTimeout(() => {
                scrollTimerRef.current = null;
                if (!target || document.activeElement !== target) return;
                const r = target.getBoundingClientRect();
                const vh = window.visualViewport?.height || window.innerHeight;
                if (r.bottom > vh - 40 || r.top < 64) {
                  try {
                    target.scrollIntoView({ block: 'center', behavior: 'auto' });
                  } catch {}
                }
                updateMenuPosition();
              }, 300);
            }
          }}
          onChange={e => {
            const next = e.target.value;
            setQuery(next);
            setIsFiltering(true);
            setActiveIdx(0);
            if (allowCustom) {
              onChange(next);
            } else if (next === '') {
              onChange('', null);
            }
            setOpen(true);
          }}
          onKeyDown={e => {
            if (e.key === 'Escape') {
              setOpen(false);
              setIsFiltering(false);
              setActiveIdx(-1);
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              if (!open) setOpen(true);
              if (filtered.length > 0) {
                setActiveIdx(prev => (prev + 1) % filtered.length);
              }
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              if (filtered.length > 0) {
                setActiveIdx(prev => (prev <= 0 ? filtered.length - 1 : prev - 1));
              }
            } else if (e.key === 'Enter' && open) {
              e.preventDefault();
              if (activeIdx >= 0 && filtered[activeIdx]) {
                selectOption(filtered[activeIdx]);
              } else if (filtered.length === 1 && !showCustomAction) {
                selectOption(filtered[0]);
              } else if (allowCustom && trimmedQuery) {
                onChange(trimmedQuery);
                setQuery(trimmedQuery);
                setOpen(false);
                setIsFiltering(false);
                setActiveIdx(-1);
              }
            }
          }}
          className={`${inputClass} ${compact ? 'pe-11' : 'ps-10 pe-11'}`}
        />
        {query && (
          <button
            type="button"
            tabIndex={-1}
            title="Clear"
            aria-label="Clear"
            onPointerDown={e => e.preventDefault()}
            onClick={() => {
              setQuery('');
              setIsFiltering(true);
              setActiveIdx(-1);
              onChange('', null);
              setOpen(true);
              inputRef.current?.focus();
            }}
            className="absolute top-1/2 -translate-y-1/2 end-0 min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
      {menuEl && typeof document !== 'undefined' ? createPortal(menuEl, document.body) : menuEl}
    </div>
  );
}

export function FilterChip({ active = false, label, count, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`min-h-[44px] lg:min-h-[40px] px-3.5 rounded-xl text-sm font-semibold shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 transition ${
        active
          ? 'brand-soft-bg'
          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
      }`}
    >
      <span>{label}</span>
      {typeof count === 'number' && (
        <span className="tabular-nums text-xs opacity-80">({count})</span>
      )}
    </button>
  );
}

export function LanguageToggleButton({ lang, onToggle, className = '' }) {
  const label = lang === 'ur' ? 'Switch to English' : 'اردو میں تبدیل کریں';
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={() => onToggle(lang === 'ur' ? 'en' : 'ur')}
      className={`min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition shrink-0 ${className}`}
    >
      {lang === 'ur' ? 'English' : 'اردو'}
    </button>
  );
}

/**
 * WhatsApp/Gmail-style Three-Dots Overflow Action Menu (⋮)
 * - Portaled to document.body so SingleSurface overflow-hidden never clips it
 * - Auto-flips upward when near the bottom of visualViewport
 * - Supports both onClick actions and href links (tel:, https://wa.me/...)
 */
export function ActionMenu({ items = [], label, buttonClassName = '' }) {
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const visibleItems = items.filter(Boolean);

  const updatePos = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn || typeof window === 'undefined') return;
    const rect = btn.getBoundingClientRect();
    const isRtl = document.documentElement.dir === 'rtl';
    const vpH = window.visualViewport?.height || window.innerHeight;
    const vpW = window.visualViewport?.width || window.innerWidth;
    const menuW = 204;
    const estH = Math.min(320, visibleItems.length * 46 + 12);
    const openUp = vpH - rect.bottom < estH + 12 && rect.top > estH + 12;
    const rawLeft = isRtl ? rect.left : rect.right - menuW;
    const left = Math.max(8, Math.min(rawLeft, vpW - menuW - 8));

    setMenuStyle(
      openUp
        ? {
            position: 'fixed',
            left: `${Math.round(left)}px`,
            bottom: `${Math.round(window.innerHeight - rect.top + 6)}px`,
            width: `${menuW}px`,
            zIndex: 75,
          }
        : {
            position: 'fixed',
            left: `${Math.round(left)}px`,
            top: `${Math.round(rect.bottom + 6)}px`,
            width: `${menuW}px`,
            zIndex: 75,
          }
    );
  }, [visibleItems.length]);

  useEffect(() => {
    if (!open) return undefined;
    updatePos();
    const onPointerDown = e => {
      if (triggerRef.current?.contains(e.target) || menuRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onKey = e => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onScroll = () => updatePos();
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, [open, updatePos]);

  if (visibleItems.length === 0) return null;

  const isRtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
  const menuLabel = label || (isRtl ? 'مزید اختیارات' : 'More actions');

  const menuEl =
    open && menuStyle ? (
      <div
        ref={menuRef}
        role="menu"
        style={menuStyle}
        className="no-print rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl py-1.5 max-h-[65dvh] overflow-y-auto overscroll-contain"
      >
        {visibleItems.map((item, idx) => {
          const Icon = item.icon;
          const toneClass =
            item.tone === 'danger'
              ? 'text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40'
              : item.tone === 'brand'
              ? 'brand-text hover:bg-slate-50 dark:hover:bg-slate-800'
              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800';
          const cls = `w-full min-h-[44px] px-3.5 py-2 text-start text-sm font-medium flex items-center gap-2.5 transition disabled:opacity-50 ${toneClass}`;
          if (item.href) {
            return (
              <a
                key={item.key || idx}
                role="menuitem"
                href={item.href}
                target={item.external ? '_blank' : undefined}
                rel={item.external ? 'noopener noreferrer' : undefined}
                onClick={() => setOpen(false)}
                className={cls}
              >
                {Icon && <Icon className="w-4 h-4 shrink-0" />}
                <span className="truncate">{item.label}</span>
              </a>
            );
          }
          return (
            <button
              key={item.key || idx}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              onClick={() => {
                setOpen(false);
                item.onClick?.();
              }}
              className={cls}
            >
              {Icon && <Icon className="w-4 h-4 shrink-0" />}
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>
    ) : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        title={menuLabel}
        aria-label={menuLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={e => {
          e.stopPropagation();
          setOpen(v => !v);
        }}
        className={`no-print touch-target shrink-0 inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 active:scale-95 transition ${buttonClassName}`}
      >
        <MoreVertical className="w-4 h-4" />
      </button>
      {menuEl && typeof document !== 'undefined' ? createPortal(menuEl, document.body) : menuEl}
    </>
  );
}

export function ClinicMonogram({ lang = 'en', size = 'md', className = '' }) {
  const sizes = {
    sm: 'w-8 h-8 text-xs rounded-lg',
    md: 'w-9 h-9 text-sm rounded-xl',
    lg: 'w-11 h-11 text-base rounded-xl'
  };
  return (
    <div
      aria-hidden="true"
      className={`${sizes[size] || sizes.md} brand-btn flex items-center justify-center font-bold shrink-0 shadow-sm ${className}`}
    >
      {lang === 'ur' ? 'ش' : 'AS'}
    </div>
  );
}

export function QuickDateButtons({ onSelect, daysList = [3, 7, 15, 30], lang = 'en' }) {
  return (
    <div className="flex flex-wrap gap-1.5 mt-1.5">
      {daysList.map(days => (
        <button
          key={days}
          type="button"
          onClick={() => onSelect(addLocalDays(days))}
          className="min-h-[44px] lg:min-h-[36px] px-3 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
        >
          +{days}{lang === 'ur' ? ' دن' : 'd'}
        </button>
      ))}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action, compact = false }) {
  return (
    <div className={`${compact ? 'py-5 px-3' : 'py-10 px-4'} text-center flex flex-col items-center justify-center`}>
      {Icon && (
        <div className={`${compact ? 'w-9 h-9 rounded-xl mb-2' : 'w-12 h-12 rounded-2xl mb-3'} brand-soft-bg flex items-center justify-center`}>
          <Icon className={compact ? 'w-4 h-4' : 'w-6 h-6'} />
        </div>
      )}
      <p className={`${compact ? 'text-sm font-medium text-slate-500 dark:text-slate-400' : 'text-base font-semibold text-slate-900 dark:text-white'}`}>{title}</p>
      {description && (
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
