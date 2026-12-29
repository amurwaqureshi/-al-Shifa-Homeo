// ============================================================================
// AL - SHIFA HOMOEO CARE — SIGNATURE BUILT-IN CLINICAL NOTIFICATION SOUNDS
// Zero external files, 0 KB Firebase bandwidth, 100% instant offline.
// End-user control: simple per-device Mute / Unmute toggle only.
// ============================================================================

const MUTE_KEY = 'alshifa_sound_muted_v1';
let audioCtx = null;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isSoundMuted() {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSoundMuted(muted) {
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {}
  return Boolean(muted);
}

export function toggleSoundMuted() {
  return setSoundMuted(!isSoundMuted());
}

function playTone(ctx, freq, startOffset, duration, peakGain = 0.14, type = 'sine') {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.03);
}

/**
 * Warm 2-note soft clinical doorbell chime (C5 -> E5) for New OPD Token arrivals.
 */
export function playNewTokenSound() {
  if (isSoundMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    playTone(ctx, 523.25, 0, 0.22, 0.14, 'sine');
    playTone(ctx, 659.25, 0.14, 0.34, 0.16, 'triangle');
  } catch {}
}

/**
 * Uplifting 3-note clinical triad (E5 -> G5 -> C6) when a consultation finishes
 * and a patient moves to Ready for Dispensing.
 */
export function playDispenseReadySound() {
  if (isSoundMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    playTone(ctx, 659.25, 0, 0.18, 0.13, 'sine');
    playTone(ctx, 783.99, 0.12, 0.2, 0.14, 'sine');
    playTone(ctx, 1046.5, 0.24, 0.38, 0.15, 'triangle');
  } catch {}
}

/**
 * Crisp, soft single ping (A5) for payment collection / important alerts.
 */
export function playAlertSound() {
  if (isSoundMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    playTone(ctx, 880, 0, 0.24, 0.12, 'sine');
  } catch {}
}
