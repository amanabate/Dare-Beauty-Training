import React, { useState } from 'react';
import { Link } from 'react-router';
import {
  User, Phone, Eye, EyeOff, ArrowRight, Info,
  ArrowLeft, CheckCircle2,
} from 'lucide-react';
import { useAuthPage } from './useAuth';
import { isEthiopianPhone, sanitizePhoneInput, PHONE_PLACEHOLDER, PHONE_MAX_LENGTH } from '../../utils/phone';

export function SignUpPage() {
  const { currentLang, isLoading, t, apiSignUp } = useAuthPage();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone]       = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm]   = useState('');
  const [showPw, setShowPw]     = useState(false);
  const [error, setError]       = useState('');
  const [success, setSuccess]   = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!fullName.trim() || !phone.trim() || !password) { setError(t.fillAll); return; }
    if (!isEthiopianPhone(phone)) { setError(t.badPhone); return; }
    if (password !== confirm) { setError(t.pwMismatch); return; }
    setSuccess(t.created);
    // Phone only: an email can be added later from Settings.
    apiSignUp(
      { fullName, phone, password, role: 'Applicant' },
      (msg) => { setSuccess(''); setError(msg); },
    );
  };

  const inputClass = 'w-full bg-[var(--bg-input)] border border-[var(--border-default)] hover:border-[var(--border-strong)] focus:border-gold rounded-xl py-3 text-base sm:text-sm text-[var(--text-primary)] outline-none transition-all placeholder-[var(--text-muted)]';
  const labelClass = 'block text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-widest mb-1.5';
  const iconClass = 'w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[var(--text-muted)]';

  return (
    <div className="auth-page min-h-[100dvh] flex bg-[var(--bg-base)] lg:h-screen lg:overflow-hidden">

      {/* ── LEFT  ·  Form panel ──────────────────────────────────── */}
      <div className="flex-1 relative lg:bg-[var(--bg-surface)]">

        {/* Mobile blurred bg */}
        <div className="fixed inset-0 lg:hidden">
          <img src="/images/dare_about_training_1785909267732.jpg" alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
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
          <div className="w-full max-w-[420px]">

            {/* Brand mark */}
            <div className="flex items-center space-x-2.5 mb-5 sm:mb-7">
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
              {currentLang === 'en' ? 'Create your account'
                : currentLang === 'am' ? 'አካውንትዎን ይፍጠሩ'
                : 'Akkaawuntii kee Uumi'}
            </h1>
            <p className="text-sm text-[var(--text-secondary)] mb-5 sm:mb-7">
              {currentLang === 'en' ? 'Join Ethiopia\'s premier beauty training institute.'
                : currentLang === 'am' ? 'ሀገሪቱን ቀዳሚ የውበት ሙያ ተቋም ይቀላቀሉ።'
                : 'Dhaabbata leenjii miidhaginaa kutaa-duraatti biyyatti makama.'}
            </p>

            {/* Messages */}
            {error && (
              <div className="mb-4 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/20 text-danger text-xs flex items-center space-x-2">
                <span className="shrink-0 text-base leading-none">⚠</span><span>{error}</span>
              </div>
            )}
            {success && (
              <div className="mb-4 px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-success text-xs flex items-center space-x-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" /><span>{success}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">

              {/* Full name */}
              <div>
                <label className={labelClass}>{t.fullName} *</label>
                <div className="relative">
                  <User className={iconClass} />
                  <input type="text" required autoComplete="name"
                    value={fullName} onChange={(e) => setFullName(e.target.value)}
                    placeholder="Bethlehem Worku"
                    className={`${inputClass} pl-11 pr-4`} />
                </div>
              </div>

              {/* Phone (used to sign in) */}
              <div>
                <label htmlFor="signup-phone" className={labelClass}>{t.phone} *</label>
                <div className="relative">
                  <Phone className={iconClass} />
                  <input id="signup-phone" type="tel" inputMode="tel" required autoComplete="tel"
                    value={phone} onChange={(e) => setPhone(sanitizePhoneInput(e.target.value))}
                    maxLength={PHONE_MAX_LENGTH} placeholder={PHONE_PLACEHOLDER}
                    className={`${inputClass} pl-11 pr-4`} />
                </div>
                <p className="mt-1.5 flex items-start gap-1.5 text-[11px] text-[var(--text-muted)] leading-relaxed">
                  <Info className="w-3.5 h-3.5 shrink-0 mt-px text-gold-ink" />
                  {t.phoneHint}
                </p>
              </div>

              {/* Password + Confirm */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>{t.password} *</label>
                  <div className="relative">
                    <input type={showPw ? 'text' : 'password'} required autoComplete="new-password"
                      value={password} onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className={`${inputClass} px-4 pr-10`} />
                    <button type="button" onClick={() => setShowPw(!showPw)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-secondary)] transition-colors">
                      {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className={labelClass}>{t.confirm} *</label>
                  <input type={showPw ? 'text' : 'password'} required autoComplete="new-password"
                    value={confirm} onChange={(e) => setConfirm(e.target.value)}
                    placeholder="••••••••"
                    className={`${inputClass} px-4`} />
                </div>
              </div>

              {/* Submit */}
              <button type="submit" disabled={isLoading}
                className="w-full py-4 rounded-xl bg-gradient-to-r from-gold to-gold hover:brightness-110 active:scale-[.99] text-black font-bold text-sm uppercase tracking-widest flex items-center justify-center space-x-2.5 disabled:opacity-50 transition-all shadow-xl shadow-gold/20 mt-1"
              >
                <span>{isLoading ? 'Creating…' : t.signUpBtn}</span>
                {!isLoading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>

            <p className="mt-6 sm:mt-7 text-center text-sm text-[var(--text-muted)]">
              {t.haveAcct}{' '}
              <Link to="/auth/signin" className="text-gold-ink font-semibold hover:brightness-110 hover:underline underline-offset-2 transition-all">
                {t.goSignIn} →
              </Link>
            </p>
          </div>
        </div>
      </div>

      {/* ── RIGHT  ·  Image panel (desktop) ─────────────────────── */}
      <div className="hidden lg:flex lg:w-[52%] relative flex-shrink-0">
        <img src="/images/dare_about_training_1785909267732.jpg" alt="Dare Beauty Training" className="absolute inset-0 h-full w-full object-cover object-center" fetchPriority="high" />
        <div className="absolute inset-0 bg-gradient-to-l from-black/10 via-black/40 to-black/80" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/20" />

        <div className="surface-dark absolute inset-0 flex flex-col justify-between p-14 z-10">
          <div className="flex justify-end">
            <span className="px-3.5 py-1.5 rounded-full bg-gold/12 border border-gold/25 text-gold-ink text-[11px] font-mono font-bold uppercase tracking-widest backdrop-blur-sm">
              {currentLang === 'en' ? 'Gov. Accredited'
                : currentLang === 'am' ? 'መንግስት ተቀባይ'
                : "Mootummaan Mirkanaa'e"}
            </span>
          </div>

          <div className="text-right max-w-xs ml-auto space-y-5">
            <p className="text-[2.25rem] font-serif font-bold text-white leading-tight drop-shadow-md">
              {currentLang === 'en' ? <>Start your journey<br />with the best.</>
                : currentLang === 'am' ? <>ከምርጡ ጋር<br />ጉዞዎን ይጀምሩ።</>
                : <>Imala kee kan<br />gaarii ta'een jalqabi.</>}
            </p>
            <p className="text-sm text-gray-300 leading-relaxed">
              {currentLang === 'en'
                ? 'Hands-on practical training led by industry masters in Addis Ababa.'
                : currentLang === 'am'
                ? 'በአዲስ አበባ የኢንዱስትሪ ባለሙያዎች የሚመሩ ተግባራዊ ሥልጠናዎች።'
                : 'Leenjii harka-qabataa ogeeyyota iduustiriin hoogganamu Addiis Abaabaatti.'}
            </p>
            <div className="flex flex-wrap gap-2 justify-end">
              {['Hair Dressing', 'Makeup Artistry', 'Barbering', 'Nail Tech', 'Beauty Therapy'].map((p) => (
                <span key={p} className="px-2.5 py-1 rounded-full bg-black/35 border border-white/12 text-white text-[10px] font-mono backdrop-blur-sm">
                  {p}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
