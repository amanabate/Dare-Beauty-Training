import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, KeyRound, Loader2, Mail, Phone } from 'lucide-react';
import { UserAccount } from '../../types';
import { isEthiopianPhone, sanitizePhoneInput, PHONE_ERROR, PHONE_PLACEHOLDER, PHONE_MAX_LENGTH } from '../../utils/phone';

const USER_KEY = 'dare_user_account';
const TOKEN_KEY = 'dare_auth_token';
/** Fired after the account changes so the dashboard can refresh the signed-in user. */
export const USER_UPDATED_EVENT = 'dare-user-updated';

function readUser(): UserAccount | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function readToken(): string | null {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
}

const INPUT =
  'w-full bg-[var(--bg-input)] border border-[var(--border-default)] hover:border-[var(--border-strong)] ' +
  'focus:border-gold rounded-xl py-3 pl-10 pr-4 text-base sm:text-sm text-[var(--text-primary)] outline-none ' +
  'transition-colors placeholder-[var(--text-muted)] disabled:opacity-60 disabled:cursor-not-allowed';
const LABEL = 'block text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5';

/**
 * Settings card for the phone number and email used to sign in. Accounts are made with a
 * phone number only, so this is where people add an email later. Saves to PATCH /api/auth/me.
 */
export function AccountSettingsCard() {
  const [user, setUser] = useState<UserAccount | null>(readUser);
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const hasToken = !!readToken();

  // Pick up changes made elsewhere (another tab, or a fresh sign-in).
  useEffect(() => {
    const sync = () => {
      const u = readUser();
      setUser(u);
      setPhone(u?.phone ?? '');
      setEmail(u?.email ?? '');
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  const dirty = phone.trim() !== (user?.phone ?? '') || email.trim() !== (user?.email ?? '');

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phone.trim()) {
      setStatus('error');
      setMessage('Phone number cannot be empty; you sign in with it.');
      return;
    }
    if (!isEthiopianPhone(phone)) {
      setStatus('error');
      setMessage(PHONE_ERROR);
      return;
    }
    setStatus('saving');
    setMessage('');
    try {
      const res = await fetch('/api/auth/me', {
        method: 'PATCH',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${readToken() ?? ''}`,
        },
        body: JSON.stringify({ phone: phone.trim(), email: email.trim() }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus('error');
        setMessage(
          res.status === 401
            ? 'Your session has expired. Please sign out and sign in again.'
            : body.error || body.message || 'Could not save your details.',
        );
        return;
      }
      const updated: UserAccount = { ...(user ?? {}), ...body.user };
      try {
        localStorage.setItem(USER_KEY, JSON.stringify(updated));
        if (body.token) localStorage.setItem(TOKEN_KEY, body.token);
      } catch { /* ignore */ }
      setUser(updated);
      setPhone(updated.phone ?? '');
      setEmail(updated.email ?? '');
      setStatus('saved');
      setMessage(updated.email ? 'Saved. You can sign in with your phone number or your email.' : 'Saved. You sign in with your phone number.');
      window.dispatchEvent(new CustomEvent(USER_UPDATED_EVENT, { detail: updated }));
    } catch {
      setStatus('error');
      setMessage('Cannot reach the server. Check your connection and try again.');
    }
  };

  return (
    <form
      onSubmit={save}
      className="p-6 rounded-3xl bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border border-[var(--border-default)] space-y-5"
    >
      <div className="border-b border-[var(--border-default)] pb-4">
        <h2 className="text-xl font-bold font-serif text-[var(--text-primary)] flex items-center gap-2">
          <KeyRound className="w-5 h-5 text-gold-ink" />
          Sign-in Details
        </h2>
        <p className="text-xs text-[var(--text-secondary)] mt-1">
          You sign in with your phone number. Add an email if you have one, to sign in with it too.
        </p>
      </div>

      {!hasToken && (
        <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-warning">
          <AlertCircle className="w-4 h-4 shrink-0 mt-px" />
          You're using an offline demo sign-in, so changes can't be saved. Sign in with your phone number or email to edit these.
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="acct-phone" className={LABEL}>Phone Number *</label>
          <div className="relative">
            <Phone className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
            <input
              id="acct-phone" type="tel" inputMode="tel" autoComplete="tel"
              value={phone} onChange={e => { setPhone(sanitizePhoneInput(e.target.value)); setStatus('idle'); }}
              maxLength={PHONE_MAX_LENGTH} placeholder={PHONE_PLACEHOLDER} disabled={!hasToken} className={INPUT}
            />
          </div>
        </div>
        <div>
          <label htmlFor="acct-email" className={LABEL}>
            Email Address <span className="normal-case font-sans font-normal text-[var(--text-muted)]">(optional)</span>
          </label>
          <div className="relative">
            <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
            <input
              id="acct-email" type="email" autoComplete="email"
              value={email} onChange={e => { setEmail(e.target.value); setStatus('idle'); }}
              placeholder={user?.email ? '' : 'Add your email'} disabled={!hasToken} className={INPUT}
            />
          </div>
        </div>
      </div>

      <div className="flex flex-col-reverse sm:flex-row sm:items-center gap-3">
        <div className="flex-1 min-h-[1.25rem]" role="status" aria-live="polite">
          {message && (
            <p className={`text-xs flex items-start gap-1.5 ${status === 'error' ? 'text-danger' : 'text-success'}`}>
              {status === 'error' ? <AlertCircle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
              {message}
            </p>
          )}
        </div>
        <button
          type="submit"
          disabled={!hasToken || !dirty || status === 'saving'}
          className="px-6 py-3 rounded-xl bg-gold text-black text-xs font-bold uppercase tracking-wider hover:brightness-110 transition-all disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {status === 'saving' && <Loader2 className="w-4 h-4 animate-spin" />}
          Save Changes
        </button>
      </div>
    </form>
  );
}
