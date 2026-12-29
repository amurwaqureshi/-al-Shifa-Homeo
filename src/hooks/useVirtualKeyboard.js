import { useEffect, useRef, useState } from 'react';

const NON_TEXT_INPUT_TYPES = new Set([
  'checkbox',
  'radio',
  'button',
  'submit',
  'reset',
  'file',
  'range',
  'color',
  'hidden',
  'image',
]);

export function isTextEditableElement(el) {
  if (!el || typeof el.tagName !== 'string') return false;
  const tag = el.tagName.toUpperCase();
  if (tag === 'TEXTAREA') return !el.readOnly && !el.disabled;
  if (tag === 'INPUT') {
    const type = (el.getAttribute('type') || 'text').toLowerCase();
    return !NON_TEXT_INPUT_TYPES.has(type) && !el.readOnly && !el.disabled;
  }
  return el.isContentEditable === true;
}

export function isCoarsePointerDevice() {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function') {
    if (window.matchMedia('(pointer: coarse)').matches) return true;
    if (window.matchMedia('(hover: none)').matches) return true;
  }
  return 'ontouchstart' in window && window.innerWidth < 1024;
}

// Singleton store so multiple components (AppShell, FullScreenForm, Modal, ConsultationPage)
// share a single set of visualViewport + focus listeners with zero overhead.
let listeners = new Set();
let initialized = false;
let blurTimer = null;
let baselineHeight = typeof window !== 'undefined' ? window.innerHeight : 0;
let lastWidth = typeof window !== 'undefined' ? window.innerWidth : 0;

let state = {
  isKeyboardOpen: false,
  viewportHeight: typeof window !== 'undefined' ? (window.visualViewport?.height || window.innerHeight) : 0,
  viewportOffsetTop: typeof window !== 'undefined' ? (window.visualViewport?.offsetTop || 0) : 0,
  isCoarsePointer: isCoarsePointerDevice(),
};

function notify() {
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('keyboard-open', state.isKeyboardOpen);
  }
  listeners.forEach((fn) => fn(state));
}

function recompute(forceInputFocused = null) {
  if (typeof window === 'undefined') return;
  const vv = window.visualViewport;
  const currentWidth = window.innerWidth;
  if (Math.abs(currentWidth - lastWidth) > 80) {
    // Orientation change — reset baseline height
    baselineHeight = window.innerHeight;
    lastWidth = currentWidth;
  } else if (window.innerHeight > baselineHeight) {
    baselineHeight = window.innerHeight;
  }

  const vpHeight = vv ? Math.round(vv.height) : window.innerHeight;
  const vpOffsetTop = vv ? Math.round(vv.offsetTop) : 0;
  const coarse = isCoarsePointerDevice();
  const activeEditable = forceInputFocused !== null
    ? forceInputFocused
    : isTextEditableElement(document.activeElement);

  const heightDrop = Math.max(window.innerHeight - vpHeight, baselineHeight - vpHeight);
  // Keyboard is considered open on touch/mobile when viewport shrinks >= 120px OR a text input is focused on a coarse device
  const keyboardOpen = (coarse || currentWidth < 1024) && (heightDrop >= 120 || (coarse && activeEditable));

  if (
    state.isKeyboardOpen !== keyboardOpen ||
    state.viewportHeight !== vpHeight ||
    state.viewportOffsetTop !== vpOffsetTop ||
    state.isCoarsePointer !== coarse
  ) {
    state = {
      isKeyboardOpen: keyboardOpen,
      viewportHeight: vpHeight,
      viewportOffsetTop: vpOffsetTop,
      isCoarsePointer: coarse,
    };
    notify();
  }
}

function initGlobalListeners() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  const onViewportChange = () => recompute();
  const onFocusIn = (e) => {
    if (blurTimer) {
      clearTimeout(blurTimer);
      blurTimer = null;
    }
    if (isTextEditableElement(e.target)) {
      recompute(true);
    }
  };
  const onFocusOut = () => {
    if (blurTimer) clearTimeout(blurTimer);
    // Short debounce prevents flicker when tabbing/tapping directly from one input to another
    blurTimer = setTimeout(() => {
      blurTimer = null;
      recompute();
    }, 120);
  };

  window.visualViewport?.addEventListener('resize', onViewportChange);
  window.visualViewport?.addEventListener('scroll', onViewportChange);
  window.addEventListener('resize', onViewportChange);
  document.addEventListener('focusin', onFocusIn, true);
  document.addEventListener('focusout', onFocusOut, true);
  recompute();
}

export function useVirtualKeyboard() {
  const [snap, setSnap] = useState(() => {
    initGlobalListeners();
    return state;
  });

  useEffect(() => {
    initGlobalListeners();
    setSnap(state);
    listeners.add(setSnap);
    return () => {
      listeners.delete(setSnap);
    };
  }, []);

  return snap;
}

let overlaySeq = 0;
const overlayStack = [];
let popstateBound = false;
let ignoringProgrammaticBack = 0;

function handleGlobalPopState() {
  if (ignoringProgrammaticBack > 0) {
    ignoringProgrammaticBack -= 1;
    return;
  }
  const top = overlayStack.pop();
  if (top) {
    top.closedByPop = true;
    top.onCloseRef.current?.();
  }
}

function ensurePopstateListener() {
  if (popstateBound || typeof window === 'undefined') return;
  popstateBound = true;
  window.addEventListener('popstate', handleGlobalPopState);
}

/**
 * Intercepts Android hardware/swipe Back button while an overlay (Modal, FullScreenForm, Drawer) is open.
 * Uses a LIFO stack so nested overlays (e.g. FullScreenForm + ConfirmDialog) close cleanly one at a time.
 */
export function useOverlayBackButton(open, onClose) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open || typeof window === 'undefined') return undefined;
    ensurePopstateListener();

    const entry = {
      id: `shifa_ov_${++overlaySeq}`,
      onCloseRef,
      closedByPop: false,
    };

    try {
      const currentState = window.history.state && typeof window.history.state === 'object'
        ? window.history.state
        : {};
      window.history.pushState({ ...currentState, __shifaOverlay: entry.id }, '');
      overlayStack.push(entry);
    } catch {
      return undefined;
    }

    return () => {
      const idx = overlayStack.indexOf(entry);
      if (idx !== -1) overlayStack.splice(idx, 1);
      if (!entry.closedByPop) {
        try {
          if (window.history.state?.__shifaOverlay === entry.id) {
            ignoringProgrammaticBack += 1;
            window.history.back();
          }
        } catch {
          ignoringProgrammaticBack = Math.max(0, ignoringProgrammaticBack - 1);
        }
      }
    };
  }, [open]);
}
