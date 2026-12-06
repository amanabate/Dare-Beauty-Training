import React, { useState } from 'react';
import { Link } from 'react-router';
import { Lock, Mail, Phone, Eye, EyeOff, ArrowRight, ArrowLeft, Clock, CheckCircle2, XCircle, Info } from 'lucide-react';
import { useAuthPage, type EnrollmentReview } from './useAuth';
import { isEthiopianPhone, sanitizePhoneInput } from '../../utils/phone';

export function SignInPage() {
  const { currentLang, isLoading, t, apiSignIn } = useAuthPage();

  const [login, setLogin]       = useState('');
  // Phone is the main way in; switch to the email icon once the text looks like an email.
  const isPhone = !/[@a-z]/i.test(login);
  const [password, setPassword] = useState('');
  const [showPw, setShowPw]     = useState(false);
  const [error, setError]       = useState('');
  const [review, setReview]     = useState<EnrollmentReview | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setReview(null);
    if (!login.trim() || !password) { setError(t.fillAll); return; }
    if (isPhone && !isEthiopianPhone(login)) { setError(t.badPhone); return; }
    apiSignIn(login, password, setError, setReview);
  };

  return (
    <div className="auth-page min-h-[100dvh] flex bg-[var(--bg-base)] lg:h-screen lg:overflow-hidden">

      {/* ── LEFT  ·  Image panel (desktop) ─────────────────────── */}
      <div className="hidden lg:flex lg:w-[52%] relative flex-shrink-0">
        <img src="/images/dare_institute_hero_1785909254437.jpg" alt="Dare Beauty Institute" className="absolute inset-0 h-full w-full object-cover object-center" fetchPriority="high" />
        {/* gradient overlays */}
        <div className="absolute inset-0 bg-gradient-to-r from-black/10 via-black/40 to-black/80" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/20" />

        <div className="surface-dark absolute inset-0 flex flex-col justify-between p-14 z-10">
          {/* Logo */}
          <Link to="/" className="group w-fit flex items-center gap-3">
            <img
              src="/images/dareLogo.jpeg"
              alt="Dare Institute Logo"
              className="w-12 h-12 rounded-full object-cover border-2 border-gold/60 shadow-lg shrink-0"
            />
            <div>
              <span className="font-serif text-2xl font-bold text-white drop-shadow-lg group-hover:text-gold-ink transition-colors leading-none block">
                Dare Institute
              </span>
              <span className="block text-[11px] tracking-[0.25em] text-gold-ink uppercase font-mono mt-1">
                {currentLang === 'en' ? 'Beauty Training Institute'
                : currentLang === 'am' ? 'ደሬ የውበት ማሰልጠኛ ተቋም'
                : 'Dhaabbata Leenjii Miidhaginaa'}
              </span>
            </div>
          </Link>

          {/* Bottom */}
          <div className="space-y-6">
            <p className="text-[2.25rem] font-serif font-bold text-white leading-tight drop-shadow-md max-w-xs">
              {currentLang === 'en' ? <>Transform your passion<br />into a profession.</>
                : currentLang === 'am' ? <>ስነ ውበትን ሙያ<br />አድርጉት።</>
                : <>Hawwii kee ogummaa<br />godhuu.</>}
            </p>
            <p className="text-sm text-gray-300 leading-relaxed max-w-xs">
              {currentLang === 'en'
                ? "Ethiopia's premier vocational beauty academy — accredited & government-recognized."
                : currentLang === 'am'
                ? 'የኢትዮጵያ ቀዳሚ የውበት ሙያ ትምህርት ቤት — ተቀባይነት ያለውና በመንግስት የተዋቀረ።'
                : "Akkaadaamii leenjii miidhaginaa biyyatti — mirkanaa'e."}
            </p>
            <div className="flex items-center space-x-8 pt-4 border-t border-white/20">
              {[
                { n: '500+', label: currentLang === 'en' ? 'Graduates' : currentLang === 'am' ? 'ተመርቀዋል' : 'Eebbifaman' },
                { n: '6',    label: currentLang === 'en' ? 'Programs'  : currentLang === 'am' ? 'ኮርሶች'   : 'Sagantaalee' },
                { n: '98%',  label: currentLang === 'en' ? 'Pass Rate' : currentLang === 'am' ? 'ማለፍ ደረጃ' : 'Darbi' },
              ].map((s) => (
                <div key={s.n}>
                  <div className="text-2xl font-bold text-gold-ink font-mono leading-none">{s.n}</div>
                  <div className="text-[10px] text-gray-400 uppercase tracking-wider mt-1">{s.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── RIGHT  ·  Form panel ─────────────────────────────────── */}
      <div className="flex-1 relative lg:bg-[var(--bg-surface)]">

        {/* Mobile blurred bg */}
        <div className="fixed inset-0 lg:hidden">
          <img src="/images/dare_institute_hero_1785909254437.jpg" alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
          <div className="absolute inset-0 bg-[var(--bg-base)]/90 backdrop-blur-sm" />
        </div>

        {/* Back link — pinned top-left */}
        <Link
          to="/"
          className="absolute top-5 left-5 sm:top-8 sm:left-8 z-20 flex items-center space-x-1.5 text-xs text-[var(--text-muted)] hover:text-gold-ink transition-colors group"
        >
          <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
          <span>{t.backHome}</span>
        </Link>

        {/* Perfectly centered content */}
        <div className="relative z-10 min-h-[100dvh] lg:min-h-0 lg:h-full flex items-center justify-center px-5 sm:px-6 pt-16 pb-10 lg:py-6">
          <div className="w-full max-w-[400px]">

            {/* Brand mark */}
            <div className="flex items-center space-x-2.5 mb-6 sm:mb-8">
              <img
                src="/images/dareLogo.jpeg"
                alt="Dare Institute Logo"
                className="w-9 h-9 rounded-full object-cover border border-gold/50 shadow-lg shrink-0"
              />
              <span className="text-[10px] font-mono tracking-[0.2em] text-gold-ink uppercase font-bold">
                Dare Institute Portal
              </span>
            </div>

            {/* Heading */}
            <h1 className="text-[1.75rem] sm:text-[2rem] font-serif font-bold text-[var(--text-primary)] leading-tight mb-1">
              {currentLang === 'en' ? 'Welcome back'
                : currentLang === 'am' ? 'እንኳን ደህና መጡ'
                : 'Baga nagaan dhuftan'}
            </h1>
            <p className="text-sm text-[var(--text-secondary)] mb-6 sm:mb-8">
              {currentLang === 'en' ? 'Sign in to access your training portal.'
                : currentLang === 'am' ? 'ወደ ስልጠና ፖርታልዎ ለመዳረስ ይግቡ።'
                : "Gara portal leenjii keessanitti seenuuf galmaa'aa."}
            </p>

            {/* Enrollment not approved yet: under review, rejected, or no application */}
            {review && <ReviewCard review={review} lang={currentLang} />}

            {/* Error banner */}
            {error && (
              <div className="mb-5 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/20 text-danger text-xs flex items-center space-x-2">
                <span className="shrink-0 text-base leading-none">⚠</span>
                <span>{error}</span>
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-5">

              {/* Email or phone */}
              <div className="space-y-1.5">
                <label htmlFor="signin-login" className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-widest">
                  {t.login}
                </label>
                <div className="relative">
                  {isPhone
                    ? <Phone className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                    : <Mail className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />}
                  <input
                    id="signin-login"
                    type="text" required autoComplete="username" autoCapitalize="none" spellCheck={false}
                    value={login}
                    // While it looks like a phone number, keep it to digits and the Ethiopian length.
                    onChange={(e) => { const v = e.target.value; setLogin(/[@a-z]/i.test(v) ? v : sanitizePhoneInput(v)); }}
                    placeholder={t.loginHint}
                    className="w-full bg-[var(--bg-input)] border border-[var(--border-default)] hover:border-[var(--border-strong)] focus:border-gold rounded-xl py-3.5 pl-11 pr-4 text-base sm:text-sm text-[var(--text-primary)] outline-none transition-all placeholder-[var(--text-muted)]"
                  />
                </div>
              </div>

              {/* Password */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-widest">
                    {t.password}
                  </label>
                  <button type="button" onClick={() => alert('Reset email sent.')}
                    className="text-[11px] text-gold-ink hover:text-gold-light transition-colors">
                    {t.forgot}
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type={showPw ? 'text' : 'password'} required autoComplete="current-password"
                    value={password} onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-[var(--bg-input)] border border-[var(--border-default)] hover:border-[var(--border-strong)] focus:border-gold rounded-xl py-3.5 pl-11 pr-11 text-base sm:text-sm text-[var(--text-primary)] outline-none transition-all"
                  />
                  <button type="button" onClick={() => setShowPw(!showPw)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-secondary)] transition-colors">
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Remember */}
              <div className="flex items-center space-x-2.5">
                <input type="checkbox" id="rm" defaultChecked className="accent-gold w-4 h-4 cursor-pointer rounded" />
                <label htmlFor="rm" className="text-xs text-[var(--text-muted)] cursor-pointer">{t.remember}</label>
              </div>

              {/* Submit */}
              <button type="submit" disabled={isLoading}
                className="w-full py-4 rounded-xl bg-gradient-to-r from-gold to-gold hover:brightness-110 active:scale-[.99] text-black font-bold text-sm uppercase tracking-widest flex items-center justify-center space-x-2.5 disabled:opacity-50 transition-all shadow-xl shadow-gold/20"
              >
                <span>{isLoading ? 'Signing in…' : t.signInBtn}</span>
                {!isLoading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>

            {/* Switch */}
            <p className="mt-6 sm:mt-8 text-center text-sm text-[var(--text-muted)]">
              {t.noAcct}{' '}
              <Link to="/?apply=1" className="text-gold-ink font-semibold hover:brightness-110 underline-offset-2 hover:underline transition-all">
                {t.goSignUp} →
              </Link>
            </p>

          </div>
        </div>
      </div>
    </div>
  );
}

/** Shown instead of signing in while the admin has not approved the enrollment yet. */
function ReviewCard({ review, lang }: { review: EnrollmentReview; lang: string }) {
  const am = lang === 'am';
  const om = lang === 'om';

  if (review.status === 'under_review') {
    const steps = [
      { done: true,  label: am ? 'ማመልከቻ ደርሷል' : om ? 'Iyyannoon gahe' : 'Application received' },
      { done: false, current: true, label: am ? 'ክፍያ በመረጋገጥ ላይ' : om ? 'Kaffaltiin mirkanaa\'aa jira' : 'Admin is checking your payment' },
      { done: false, label: am ? 'ከጸደቀ በኋላ ይግቡ' : om ? 'Erga mirkanaa\'ee booda seenaa' : 'Approved → you can log in' },
    ];
    return (
      <div role="status" className="mb-5 p-4 rounded-2xl border border-amber-500/40 bg-amber-500/10">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-full bg-amber-500/20 text-warning flex items-center justify-center shrink-0">
            <Clock className="w-4.5 h-4.5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-[var(--text-primary)]">{am ? 'በግምገማ ላይ' : om ? 'Sakatta\'amaa jira' : 'Under review'}</p>
            {review.applicationId && (
              <p className="text-[11px] font-mono text-[var(--text-muted)]">{review.applicationId}</p>
            )}
          </div>
        </div>
        <p className="mt-3 text-xs text-[var(--text-secondary)] leading-relaxed">
          {am ? 'ማመልከቻዎ በግምገማ ላይ ነው። አስተዳዳሪው ክፍያዎን እያረጋገጠ ነው፤ ከጸደቀ በኋላ መግባት ይችላሉ።'
            : om ? "Iyyannoon kee sakatta'amaa jira. Bulchaan kaffaltii kee mirkaneessaa jira; erga mirkanaa'ee booda seenuu dandeessa."
            : 'Your application is under review. The admin is checking your payment. You can log in once it is approved.'}
        </p>
        <ol className="mt-3 space-y-2">
          {steps.map(s => (
            <li key={s.label} className="flex items-center gap-2 text-xs">
              {s.done
                ? <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                : <span className={`w-4 h-4 rounded-full border-2 shrink-0 ${s.current ? 'border-warning animate-pulse' : 'border-[var(--border-strong)]'}`} />}
              <span className={s.done || s.current ? 'text-[var(--text-primary)] font-semibold' : 'text-[var(--text-muted)]'}>{s.label}</span>
            </li>
          ))}
        </ol>
      </div>
    );
  }

  const rejected = review.status === 'rejected';
  return (
    <div role="status" className={`mb-5 p-4 rounded-2xl border ${rejected ? 'border-red-500/30 bg-red-500/10' : 'border-gold/30 bg-gold/5'}`}>
      <p className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
        {rejected ? <XCircle className="w-4 h-4 text-danger shrink-0" /> : <Info className="w-4 h-4 text-gold-ink shrink-0" />}
        {rejected
          ? (am ? 'ማመልከቻው አልጸደቀም' : om ? "Iyyannoon hin mirkanoofne" : 'Application not approved')
          : (am ? 'ገና አልተመዘገቡም' : om ? "Hin galmoofne" : 'Not enrolled yet')}
      </p>
      <p className="mt-2 text-xs text-[var(--text-secondary)] leading-relaxed">{review.message}</p>
      <Link to="/?apply=1" className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-gold-ink hover:underline underline-offset-2">
        {rejected ? (am ? 'እንደገና ያመልክቱ' : om ? "Irra deebi'ii iyyadhu" : 'Apply again') : (am ? 'አሁን ይመዝገቡ' : om ? "Amma galmaa'aa" : 'Enroll now')}
        <ArrowRight className="w-3.5 h-3.5" />
      </Link>
    </div>
  );
}
