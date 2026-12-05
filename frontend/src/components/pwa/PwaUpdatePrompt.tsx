import { useRegisterSW } from 'virtual:pwa-register/react';
import { RefreshCw, X } from 'lucide-react';
import { pick, useStoredLang } from './useStoredLang';

const CHECK_FOR_UPDATES_MS = 60 * 60 * 1000; // hourly, for tabs left open

/**
 * Registers the service worker. When a new version has been downloaded it asks the
 * user before reloading, so nobody loses a half-filled form to an automatic refresh.
 */
export function PwaUpdatePrompt() {
  const lang = useStoredLang();
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (registration) setInterval(() => { registration.update().catch(() => {}); }, CHECK_FOR_UPDATES_MS);
    },
  });

  if (!needRefresh) return null;

  return (
    <div
      role="alertdialog"
      aria-live="polite"
      aria-label={pick(lang, { en: 'Update available', am: 'አዲስ ስሪት አለ', om: 'Fooyya\'iinsi jira' })}
      className="fixed bottom-6 left-1/2 z-[1000] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-2xl border border-gold/40 bg-[#141617]/95 surface-dark p-4 text-white shadow-2xl backdrop-blur-md"
    >
      <div className="flex items-start gap-3">
        <RefreshCw className="mt-0.5 h-5 w-5 shrink-0 text-gold-ink" aria-hidden />
        <div className="flex-1">
          <p className="text-sm font-semibold">
            {pick(lang, { en: 'A new version is available', am: 'አዲስ ስሪት ተዘጋጅቷል', om: 'Fooyya\'iinsi haaraan qophaa\'eera' })}
          </p>
          <p className="mt-0.5 text-xs text-gray-400">
            {pick(lang, {
              en: 'Save anything you are working on, then refresh to update.',
              am: 'እየሰሩበት ያለውን ያስቀምጡ፣ ከዚያ ለማዘመን ያድሱ።',
              om: 'Waan hojjechaa jirtan olkaa\'aatii, haaromsuuf irra deebi\'aa banaa.',
            })}
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => updateServiceWorker(true)}
              className="rounded-lg bg-gold px-3 py-1.5 text-xs font-bold text-black hover:brightness-110"
            >
              {pick(lang, { en: 'Refresh now', am: 'አሁን አድስ', om: 'Amma haaromsi' })}
            </button>
            <button
              type="button"
              onClick={() => setNeedRefresh(false)}
              className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-gray-300 hover:bg-white/5"
            >
              {pick(lang, { en: 'Later', am: 'በኋላ', om: 'Booda' })}
            </button>
          </div>
        </div>
        <button type="button" onClick={() => setNeedRefresh(false)} aria-label="Close" className="text-gray-400 hover:text-white">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
