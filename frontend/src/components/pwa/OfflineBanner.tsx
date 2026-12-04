import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { pick, useStoredLang } from './useStoredLang';

/** Shows a banner while the device is offline. */
export function OfflineBanner() {
  const lang = useStoredLang();
  const [offline, setOffline] = useState(() => typeof navigator !== 'undefined' && !navigator.onLine);

  useEffect(() => {
    const on = () => setOffline(false);
    const off = () => setOffline(true);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 top-0 z-[1000] flex items-center justify-center gap-2 bg-amber-500 px-4 py-2 text-center text-xs font-semibold text-black shadow-lg"
    >
      <WifiOff className="h-4 w-4 shrink-0" aria-hidden />
      {pick(lang, {
        en: "You're offline. You can browse, but signing in and sending forms need an internet connection.",
        am: 'ከኢንተርኔት ውጭ ነዎት። ማሰስ ይችላሉ፣ ነገር ግን መግባትና ቅጾችን መላክ የኢንተርኔት ግንኙነት ይፈልጋሉ።',
        om: "Interneetii irraa addaan cittaniittu. Ilaaluu ni dandeessu, garuu seenuu fi unka erguuf interneetiin barbaachisa.",
      })}
    </div>
  );
}
