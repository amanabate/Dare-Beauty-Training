import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, CircleHelp, Lock, MonitorDown, MoreVertical, PlusSquare, Share, X } from 'lucide-react';
import { Language } from '@/types';
import { InstallPhase, isBusy, startInstall, usePwaInstall } from './pwaInstall';

/* ── Text ─────────────────────────────────────────────────────────────── */

type L = Record<Language, string>;
type ResultPhase = 'installed' | 'cancelled' | 'failed' | 'unconfirmed';

const LABEL: Record<Language, { full: string; short: string }> = {
  en: { full: 'Install App', short: 'Install' },
  am: { full: 'መተግበሪያ ጫን', short: 'ጫን' },
  om: { full: "Appii Fe'i", short: "Fe'i" },
};

/** What the button says in each phase (short enough for the phone header). */
const PHASE_LABEL: Record<Exclude<InstallPhase, 'idle'>, L> = {
  downloading: { en: 'Downloading…', am: 'በማውረድ ላይ…', om: 'Buufachaa jira…' },
  confirming:  { en: 'Confirm…', am: 'ያረጋግጡ…', om: 'Mirkaneessi…' },
  installing:  { en: 'Installing…', am: 'በመጫን ላይ…', om: "Fe'aa jira…" },
  installed:   { en: 'Installed', am: 'ተጭኗል', om: "Fe'ameera" },
  cancelled:   { en: 'Cancelled', am: 'ተሰርዟል', om: 'Haqameera' },
  failed:      { en: 'Failed', am: 'አልተሳካም', om: 'Hin milkoofne' },
  unconfirmed: { en: 'Not confirmed', am: 'አልተረጋገጠም', om: 'Hin mirkanoofne' },
};

/** The result bubble shown under the button. */
const RESULT: Record<ResultPhase, { title: L; body: L }> = {
  installed: {
    title: { en: 'App Installed Successfully', am: 'መተግበሪያው በተሳካ ሁኔታ ተጭኗል', om: "Appiin milkaa'inaan fe'ameera" },
    body: { en: 'Open Dare Beauty from your home screen or app list.', am: 'Dare Beautyን ከመነሻ ገጽዎ ወይም ከመተግበሪያዎች ዝርዝር ይክፈቱ።', om: 'Dare Beauty fuula jalqabaa ykn tarree appii irraa banaa.' },
  },
  cancelled: {
    title: { en: 'Installation cancelled', am: 'መጫኑ ተሰርዟል', om: "Fe'iinsi haqameera" },
    body: { en: 'Nothing was installed. You can install any time.', am: 'ምንም አልተጫነም። በማንኛውም ጊዜ መጫን ይችላሉ።', om: "Homaa hin fe'amne. Yeroo barbaaddanitti fe'uu dandeessu." },
  },
  failed: {
    title: { en: 'Installation failed', am: 'መጫኑ አልተሳካም', om: "Fe'iinsi hin milkoofne" },
    body: { en: 'Please try again, or install from the browser menu.', am: 'እባክዎ እንደገና ይሞክሩ፣ ወይም ከአሳሹ ሜኑ ይጫኑ።', om: "Irra deebi'aa yaalaa, ykn menuu browser irraa fe'aa." },
  },
  unconfirmed: {
    title: { en: "Couldn't confirm the install", am: 'መጫኑን ማረጋገጥ አልተቻለም', om: "Fe'iinsa mirkaneessuu hin dandeenye" },
    body: { en: "If it finished, you'll find Dare Beauty in your apps.", am: 'ከተጠናቀቀ Dare Beautyን በመተግበሪያዎችዎ ውስጥ ያገኙታል።', om: 'Yoo xumurame, Dare Beauty appii keessan keessatti argattu.' },
  },
};

const CLOSE: L = { en: 'Close', am: 'ዝጋ', om: 'Cufi' };

type HintKind = 'ios' | 'android' | 'desktop' | 'macSafari' | 'insecure' | 'unsupported';

/** Manual install steps, for when the browser's own install dialog isn't available. */
const HINTS: Record<HintKind, L> = {
  ios: {
    en: "iPhone and iPad don't let websites install apps by themselves. It takes 3 taps:",
    am: 'iPhone እና iPad ድረ-ገጾች መተግበሪያ በራሳቸው እንዲጭኑ አይፈቅዱም። 3 ንክኪ ብቻ ይወስዳል፦',
    om: "iPhone fi iPad marsariitiin appii ofiin akka fe'u hin hayyaman. Tuqaa 3 qofa fudhata:",
  },
  insecure: {
    en: 'Installing needs a secure address. Open this site through its https:// link (not an http:// or IP address), then tap Install App again.',
    am: 'መጫን ደህንነቱ የተጠበቀ አድራሻ ይፈልጋል። ይህን ገጽ በ https:// አድራሻው ይክፈቱ (http:// ወይም IP አድራሻ ሳይሆን)፣ ከዚያ እንደገና "መተግበሪያ ጫን" ይንኩ።',
    om: "Fe'uun teessoo nageenya qabu barbaada. Marsariitii kana teessoo https:// isaatiin banaa (http:// ykn teessoo IP miti), achiis irra deebi'aa \"Appii Fe'i\" tuqaa.",
  },
  android: {
    en: 'Open the browser menu (⋮), then tap "Install app" or "Add to Home screen".',
    am: 'የአሳሹን ሜኑ (⋮) ይክፈቱ፣ ከዚያ "Install app" ወይም "Add to Home screen" ይንኩ።',
    om: 'Menuu browser (⋮) banaatii, "Install app" ykn "Add to Home screen" tuqaa.',
  },
  desktop: {
    en: 'Click the install icon at the right of the address bar, or open the browser menu (⋮) and choose "Install".',
    am: 'በአድራሻ መስመሩ በስተቀኝ ያለውን የመጫኛ ምልክት ይጫኑ፣ ወይም የአሳሹን ሜኑ (⋮) ከፍተው "Install" ይምረጡ።',
    om: 'Mallattoo install bitaa address bar jiru cuqaasaa, ykn menuu browser (⋮) banaatii "Install" filadhaa.',
  },
  macSafari: {
    en: 'In the menu bar choose File, then "Add to Dock".',
    am: 'ከላይ ባለው ሜኑ File ን ይምረጡ፣ ከዚያ "Add to Dock" ይጫኑ።',
    om: 'Menuu gubbaa irraa File filadhaatii, "Add to Dock" cuqaasaa.',
  },
  unsupported: {
    en: "This browser can't install apps. Open this site in Chrome, Edge or Safari to install it.",
    am: 'ይህ አሳሽ መተግበሪያ መጫን አይችልም። ለመጫን ይህን ገጽ በChrome፣ Edge ወይም Safari ይክፈቱ።',
    om: "Browser kun appii fe'uu hin danda'u. Fe'uuf marsariitii kana Chrome, Edge ykn Safari irratti banaa.",
  },
};

function detectHint(isIosSafari: boolean): HintKind {
  if (isIosSafari) return 'ios';
  const ua = navigator.userAgent;
  if (/iPad|iPhone|iPod/.test(ua)) return 'ios'; // Chrome/Firefox on iOS also add via Share
  // Browsers only install from https:// (or localhost), e.g. not a phone opening http://192.168.x.x.
  if (!window.isSecureContext) return 'insecure';
  if (/Android/.test(ua)) return 'android';
  if (/Firefox\//.test(ua)) return 'unsupported';
  if (/Chrome\/|Chromium\/|Edg\//.test(ua)) return 'desktop';
  if (/Macintosh/.test(ua) && /Safari\//.test(ua)) return 'macSafari';
  return 'unsupported';
}

const HINT_ICON = { ios: Share, android: MoreVertical, desktop: MonitorDown, macSafari: MonitorDown, insecure: Lock, unsupported: MonitorDown };

/** iPhone/iPad: the three taps, with the icon the user will actually see. */
const IOS_STEPS: { icon: typeof Share; text: L }[] = [
  {
    icon: Share,
    text: {
      en: 'Tap the Share button (bottom of the screen on iPhone, top on iPad).',
      am: 'የ Share ቁልፉን ይንኩ (በiPhone ከገጹ ግርጌ፣ በiPad ከላይ)።',
      om: 'Qabduu Share tuqaa (iPhone irratti gadii, iPad irratti olii).',
    },
  },
  {
    icon: PlusSquare,
    text: {
      en: 'Scroll down and tap "Add to Home Screen".',
      am: 'ወደ ታች ያሸብልሉና "Add to Home Screen" ይንኩ።',
      om: 'Gadi sochoosaatii "Add to Home Screen" tuqaa.',
    },
  },
  {
    icon: Check,
    text: {
      en: 'Tap "Add". Dare Beauty appears on your home screen.',
      am: '"Add" ይንኩ። Dare Beauty በመነሻ ገጽዎ ላይ ይታያል።',
      om: '"Add" tuqaa. Dare Beauty fuula jalqabaa keessan irratti mul\'ata.',
    },
  },
];
const RESULT_ICON = { installed: Check, cancelled: X, failed: AlertCircle, unconfirmed: CircleHelp };

/* ── Icons ────────────────────────────────────────────────────────────── */

function DownloadGlyph() {
  // The arrow drops into the tray on a loop; reduced motion keeps it still.
  return (
    <svg viewBox="0 0 20 20" className="w-full h-full" aria-hidden>
      <g className="motion-safe:animate-dl-arrow">
        <path d="M10 3v8.5M6.5 8.5 10 12l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <path d="M3.5 13.5v1.5a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5v-1.5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Indeterminate progress ring, as on the Play Store: a faint track with an arc that rotates while
 * growing and shrinking. No percentage, because browsers don't report install progress.
 * Under reduced motion the arc keeps a fixed length but still turns, so activity stays visible.
 */
function Spinner() {
  return (
    <svg viewBox="0 0 20 20" className="w-full h-full animate-ring-rotate" data-testid="install-spinner" aria-hidden>
      <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.4" />
      <circle
        cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"
        strokeDasharray="20 60" className="motion-safe:animate-ring-dash"
      />
    </svg>
  );
}

/* ── Button ───────────────────────────────────────────────────────────── */

/**
 * "Install App" button for the navbar, shown until the app is installed.
 * With the browser's install dialog (Chrome, Edge, Android): Downloading… (only while the service
 * worker is still caching) → Confirm… (dialog open) → Installing… → App Installed Successfully,
 * the last only after the browser's `appinstalled` confirmation. Cancel and failure are reported.
 * Without the dialog (dev server, Firefox, Safari, after a dismissal) it shows the manual steps.
 */
export function InstallAppButton({ currentLang, compact = false }: { currentLang: Language; compact?: boolean }) {
  const { canPrompt, isIosSafari, installed, phase } = usePwaInstall();
  const [hintOpen, setHintOpen] = useState(false);
  const [closedResult, setClosedResult] = useState<InstallPhase | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  // Close the steps popover on outside click or Escape.
  useEffect(() => {
    if (!hintOpen) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setHintOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setHintOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [hintOpen]);

  // A new result shows its bubble again, even if an earlier one was closed.
  useEffect(() => { if (closedResult && closedResult !== phase) setClosedResult(null); }, [phase, closedResult]);

  // Installed and the success message has been shown: the button is no longer needed.
  if (installed && phase === 'idle') return null;

  const busy = isBusy(phase);
  const result: ResultPhase | null =
    phase === 'installed' || phase === 'cancelled' || phase === 'failed' || phase === 'unconfirmed' ? phase : null;
  const hint = detectHint(isIosSafari);
  const HintIcon = HINT_ICON[hint];
  const ResultIcon = result ? RESULT_ICON[result] : null;
  const popId = compact ? 'install-pop-mobile' : 'install-pop';
  const label = phase === 'idle' ? null : PHASE_LABEL[phase][currentLang];
  const showsHint = !canPrompt && phase === 'idle';

  const onClick = () => {
    if (busy || phase === 'installed') return; // never start a second installation
    if (canPrompt) {
      setHintOpen(false);
      void startInstall(); // prompt() runs inside this click, as browsers require
    } else {
      setHintOpen(v => !v);
    }
  };

  const popClass = `z-50 rounded-xl border border-gold/40 bg-tile p-3 text-xs text-ink shadow-2xl ${
    // Phones: the button sits mid-header, so span the screen just under the header instead.
    compact ? 'fixed inset-x-4 top-16' : 'absolute right-0 top-full mt-2 w-64'
  }`;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={onClick}
        aria-label={label ?? LABEL[currentLang].full}
        aria-disabled={busy || undefined}
        aria-busy={busy || undefined}
        aria-expanded={showsHint ? hintOpen : undefined}
        aria-controls={showsHint ? popId : undefined}
        title={LABEL[currentLang].full}
        data-phase={phase}
        className={`relative flex items-center gap-1.5 whitespace-nowrap bg-gold text-[#0F0F10] font-bold uppercase tracking-wider transition-all shadow-sm ${
          phase === 'idle' ? 'hover:brightness-110 motion-safe:animate-dl-halo' : busy ? 'cursor-progress' : 'cursor-default'
        } ${compact ? 'rounded-lg px-2 py-1.5 text-[10px]' : 'px-3 py-1.5 text-[11px]'}`}
      >
        <span className={`shrink-0 ${compact ? 'w-4 h-4' : 'w-3.5 h-3.5'}`}>
          {phase === 'idle' && <DownloadGlyph />}
          {busy && <Spinner />}
          {ResultIcon && <ResultIcon className="w-full h-full" strokeWidth={3} aria-hidden />}
        </span>

        {label ? (
          <span>{label}</span>
        ) : compact ? (
          <>
            {/* The word always shows: "Install" on small phones, "Install App" once it fits. */}
            <span className="min-[420px]:hidden">{LABEL[currentLang].short}</span>
            <span className="hidden min-[420px]:inline">{LABEL[currentLang].full}</span>
          </>
        ) : (
          <span>{LABEL[currentLang].full}</span>
        )}
      </button>

      {/* Screen readers hear each step, and the result's full sentence. */}
      <span className="sr-only" aria-live="polite">
        {result ? RESULT[result].title[currentLang] : label ?? ''}
      </span>

      {/* Result bubble: success, cancellation, failure or no confirmation */}
      {result && closedResult !== result && ResultIcon && (
        <div id={popId} className={popClass} data-testid="install-result">
          <div className="flex items-start gap-2">
            <ResultIcon
              className={`mt-0.5 h-4 w-4 shrink-0 ${
                result === 'installed' ? 'text-success' : result === 'failed' ? 'text-danger' : 'text-gold-ink'
              }`}
              aria-hidden
            />
            <div className="flex-1">
              <p className="font-bold">{RESULT[result].title[currentLang]}</p>
              <p className="mt-0.5 leading-relaxed text-body">{RESULT[result].body[currentLang]}</p>
            </div>
            <button
              type="button"
              onClick={() => setClosedResult(result)}
              aria-label={CLOSE[currentLang]}
              className="text-[var(--text-muted)] hover:text-gold-ink"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </div>
      )}

      {/* Manual steps when the browser has no install dialog */}
      {hintOpen && showsHint && (
        <div id={popId} role="status" className={popClass}>
          <div className="flex items-start gap-2">
            <HintIcon className="mt-0.5 h-4 w-4 shrink-0 text-gold-ink" aria-hidden />
            <div className="flex-1">
              <p className="leading-relaxed">{HINTS[hint][currentLang]}</p>
              {hint === 'ios' && (
                <ol className="mt-2.5 space-y-2">
                  {IOS_STEPS.map(({ icon: StepIcon, text }, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-gold text-[10px] font-bold text-[#0F0F10]">
                        {i + 1}
                      </span>
                      <StepIcon className="mt-0.5 h-4 w-4 shrink-0 text-gold-ink" aria-hidden />
                      <span className="leading-relaxed">{text[currentLang]}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
            <button
              type="button"
              onClick={() => setHintOpen(false)}
              aria-label={CLOSE[currentLang]}
              className="text-[var(--text-muted)] hover:text-gold-ink"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
