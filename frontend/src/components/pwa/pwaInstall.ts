import { useSyncExternalStore } from 'react';

/**
 * Install state for the "Install App" button, shared by every instance (desktop and phone
 * headers), so only one installation can ever run at a time.
 *
 * Chrome/Edge/Android fire `beforeinstallprompt` once per page load, possibly before the navbar
 * mounts, so the listeners live here at module level (imported from main.tsx).
 *
 * Honesty rules: browsers expose no install progress, so there is no percentage, only a spinner;
 * and "installed" is only ever set by the browser's own `appinstalled` event.
 */

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type InstallPhase =
  | 'idle'
  | 'downloading'   // waiting for the service worker to finish caching the app's files
  | 'confirming'    // the browser's install dialog is open
  | 'installing'    // the user accepted; waiting for the browser to confirm
  | 'installed'     // the browser fired `appinstalled`
  | 'cancelled'     // the user dismissed the dialog
  | 'failed'        // prompt() threw
  | 'unconfirmed';  // accepted, but the browser never confirmed

export interface InstallState {
  /** Browser install dialog is available (Chrome, Edge, Android). */
  canPrompt: boolean;
  /** iPhone/iPad Safari: no dialog, user installs via Share → Add to Home Screen. */
  isIosSafari: boolean;
  /** Already running as an installed app. */
  installed: boolean;
  phase: InstallPhase;
}

/** How long a result message stays before the button returns to normal. */
const MESSAGE_MS = { installed: 4000, cancelled: 3000, failed: 4500, unconfirmed: 5000 } as const;
/** How long to wait for the service worker before opening the dialog anyway. */
const SW_WAIT_MS = 4000;
/** How long to wait for `appinstalled` after the user accepts. */
const CONFIRM_WAIT_MS = 30000;

let deferred: BeforeInstallPromptEvent | null = null;
let confirmTimer: number | undefined;
let messageTimer: number | undefined;
const listeners = new Set<() => void>();

const detectStandalone = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true);

const detectIosSafari = () => {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
};

let state: InstallState = {
  canPrompt: false,
  isIosSafari: detectIosSafari(),
  installed: detectStandalone(),
  phase: 'idle',
};

const set = (patch: Partial<InstallState>) => {
  state = { ...state, ...patch };
  listeners.forEach(l => l());
};

/** Show a result for a while, then return the button to normal. */
const showResult = (phase: 'installed' | 'cancelled' | 'failed' | 'unconfirmed') => {
  window.clearTimeout(messageTimer);
  set({ phase });
  messageTimer = window.setTimeout(() => {
    if (state.phase === phase) set({ phase: 'idle' });
  }, MESSAGE_MS[phase]);
};

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault(); // we show our own "Install App" button instead of the browser's mini-infobar
    deferred = e as BeforeInstallPromptEvent;
    set({ canPrompt: true });
  });
  window.addEventListener('appinstalled', () => {
    // The only place success is ever declared: the browser's own confirmation.
    deferred = null;
    window.clearTimeout(confirmTimer);
    set({ canPrompt: false, installed: true });
    showResult('installed');
  });
}

/** Resolves when the service worker is active (app files cached), or after `ms`. */
async function waitForServiceWorker(ms: number): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg || reg.active) return; // nothing registered, or already done: no download step
  await Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(r, ms))]);
}

const BUSY: InstallPhase[] = ['downloading', 'confirming', 'installing'];
export const isBusy = (phase: InstallPhase) => BUSY.includes(phase);

/**
 * Runs the install: download (if needed) → browser dialog → installing → confirmed.
 * Returns false without doing anything if no dialog is available or one is already running.
 */
export async function startInstall(): Promise<boolean> {
  if (!deferred || isBusy(state.phase)) return false; // one installation at a time
  const event = deferred;
  deferred = null; // a prompt event can only be used once
  window.clearTimeout(messageTimer);

  try {
    // Only show "Downloading…" if the service worker is genuinely still caching files.
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
    if (reg && !reg.active) {
      set({ phase: 'downloading' });
      await waitForServiceWorker(SW_WAIT_MS);
    }

    set({ phase: 'confirming', canPrompt: false });
    await event.prompt();
    const { outcome } = await event.userChoice;

    if (outcome !== 'accepted') {
      showResult('cancelled');
      return false;
    }
    if (state.installed) return true; // `appinstalled` already arrived

    set({ phase: 'installing' });
    window.clearTimeout(confirmTimer);
    confirmTimer = window.setTimeout(() => {
      // Never claim success without the browser's word.
      if (state.phase === 'installing') showResult('unconfirmed');
    }, CONFIRM_WAIT_MS);
    return true;
  } catch {
    showResult('failed');
    return false;
  }
}

export function usePwaInstall(): InstallState {
  return useSyncExternalStore(
    cb => { listeners.add(cb); return () => { listeners.delete(cb); }; },
    () => state,
    () => state,
  );
}
