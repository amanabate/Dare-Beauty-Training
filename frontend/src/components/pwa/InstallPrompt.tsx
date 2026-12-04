import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { pick, useStoredLang } from './useStoredLang';

/** Chrome/Edge/Android event; not in the standard DOM typings. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISSED_KEY = 'dare_install_dismissed_until';
const SNOOZE_MS = 14 * 24 * 60 * 60 * 1000; // ask again after two weeks

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

// iPhone/iPad Safari has no install event; users install via Share → Add to Home Screen.
const isIosSafari = () => {
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
};

const snoozed = () => {
  try {
    return Number(localStorage.getItem(DISMISSED_KEY) ?? 0) > Date.now();
  } catch {
    return false;
  }
};

/** A small "Install app" button (or iOS instructions) until the app is installed or dismissed. */
export function InstallPrompt() {
  const lang = useStoredLang();
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosHint, setShowIosHint] = useState(false);
  const [hidden, setHidden] = useState(() => isStandalone() || snoozed());

  useEffect(() => {
    if (hidden) return;
    const onPrompt = (e: Event) => {
      e.preventDefault(); // show our own button instead of the browser's mini-infobar
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => { setDeferred(null); setHidden(true); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    if (isIosSafari()) setShowIosHint(true);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [hidden]);

  const dismiss = () => {
    try { localStorage.setItem(DISMISSED_KEY, String(Date.now() + SNOOZE_MS)); } catch { /* ignore */ }
    setHidden(true);
  };

  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    setDeferred(null);
    if (outcome === 'dismissed') dismiss();
  };

  if (hidden || (!deferred && !showIosHint)) return null;

  const closeLabel = pick(lang, { en: 'Dismiss', am: 'ዝጋ', om: 'Cufi' });

  if (deferred) {
    return (
      <div className="fixed bottom-6 left-6 z-[900] flex items-center gap-1 rounded-full border border-[#E9C349]/40 bg-[#141617]/95 py-1 pl-1 pr-2 shadow-2xl backdrop-blur-md">
        <button
          type="button"
          onClick={install}
          className="flex items-center gap-2 rounded-full bg-[#E9C349] px-4 py-2 text-xs font-bold text-black hover:brightness-110"
        >
          <Download className="h-4 w-4" aria-hidden />
          {pick(lang, { en: 'Install app', am: 'መተግበሪያውን ይጫኑ', om: 'Appii fe\'i' })}
        </button>
        <button type="button" onClick={dismiss} aria-label={closeLabel} className="p-1 text-gray-400 hover:text-white">
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="fixed bottom-6 left-4 right-24 z-[900] max-w-sm rounded-2xl border border-[#E9C349]/40 bg-[#141617]/95 p-3 text-xs text-gray-200 shadow-2xl backdrop-blur-md">
      <div className="flex items-start gap-2">
        <Share className="mt-0.5 h-4 w-4 shrink-0 text-[#E9C349]" aria-hidden />
        <p className="flex-1">
          {pick(lang, {
            en: 'Install this app: tap Share, then "Add to Home Screen".',
            am: 'ይህን መተግበሪያ ለመጫን፦ Share ይንኩ፣ ከዚያ "Add to Home Screen" ይምረጡ።',
            om: 'Appii kana fe\'uuf: Share tuqaatii, "Add to Home Screen" filadhaa.',
          })}
        </p>
        <button type="button" onClick={dismiss} aria-label={closeLabel} className="text-gray-500 hover:text-white">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
