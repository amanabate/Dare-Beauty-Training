import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { AlertTriangle, Eye, EyeOff, KeyRound, Loader2 } from 'lucide-react';
import { usePageTitle } from '@/utils/usePageTitle';
import { acceptInvite, getInvite, InviteError, type InviteDetails } from '@/data/instructorsApi';
import { dashboardPathFor, TOKEN_KEY, USER_KEY } from '@/data/session';

/**
 * /invite/:token — the sign-in link the admin sends a newly registered instructor. They create
 * their own password here and are signed in straight away.
 */
export function InviteRoute() {
  usePageTitle('Create your password | Dare Beauty Institute');
  const { token = '' } = useParams();
  const navigate = useNavigate();
  const [invite, setInvite] = useState<InviteDetails | null>(null);
  const [problem, setProblem] = useState<InviteError | null>(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = () => {
    setProblem(null);
    getInvite(token).then(setInvite).catch(e => setProblem(e instanceof InviteError ? e : new InviteError('Something went wrong.', 'other')));
  };
  useEffect(load, [token]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) { setError('Use at least 8 characters for your password.'); return; }
    if (password !== confirm) { setError('The two passwords do not match.'); return; }
    setSaving(true);
    try {
      const res = await acceptInvite(token, password, confirm);
      try {
        localStorage.setItem(USER_KEY, JSON.stringify(res.user));
        localStorage.setItem(TOKEN_KEY, res.token);
      } catch { /* storage blocked: they can still sign in normally */ }
      navigate(dashboardPathFor(res.user.role) ?? '/auth/signin', { replace: true });
    } catch (err) {
      if (err instanceof InviteError && ['used', 'replaced', 'expired', 'invalid'].includes(err.reason)) setProblem(err);
      else setError(err instanceof InviteError ? Object.values(err.fieldErrors)[0]?.[0] ?? err.message : 'Something went wrong.');
    } finally {
      setSaving(false);
    }
  };

  const input = 'w-full px-3 py-2.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-default)] text-sm text-[var(--text-primary)] outline-none focus:border-gold';

  return (
    <main className="min-h-screen bg-[var(--bg-base)] text-[var(--text-primary)] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[var(--bg-panel)] border border-[var(--border-default)] rounded-lg shadow-[var(--shadow-card)] p-6 space-y-5">
        <div className="flex items-center gap-3">
          <img src="/images/dareLogo.jpeg" alt="" className="w-11 h-11 rounded-md" />
          <div>
            <h1 className="text-lg font-bold font-serif">Create your password</h1>
            <p className="text-xs text-[var(--text-secondary)]">Dare Beauty Institute</p>
          </div>
        </div>

        {problem ? (
          <div className="space-y-4">
            <div className="flex items-start gap-2 p-3 rounded-md border border-red-500/40 bg-red-500/10 text-sm">
              <AlertTriangle className="w-4 h-4 text-danger shrink-0 mt-0.5" /> <span>{problem.message}</span>
            </div>
            {problem.reason === 'network' ? (
              <button onClick={load} className="w-full py-2.5 rounded-md bg-gold text-black font-bold text-sm hover:brightness-110">Try again</button>
            ) : (
              <Link to="/auth/signin" className="block w-full py-2.5 rounded-md bg-gold text-black font-bold text-sm text-center hover:brightness-110">Go to sign in</Link>
            )}
          </div>
        ) : !invite ? (
          <p className="text-sm text-[var(--text-secondary)] flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Opening your link…</p>
        ) : (
          <form onSubmit={e => void submit(e)} className="space-y-4">
            <div className="p-3 rounded-md bg-inset text-sm">
              <p>Welcome, <b>{invite.name}</b>.</p>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                You were registered as {invite.role === 'Instructor' ? 'an instructor' : invite.role}. Create a password for your account.
                {invite.phone && <> You will sign in with your phone number <span className="font-mono font-semibold text-[var(--text-primary)]">{invite.phone}</span>{invite.email ? <> or your email {invite.email}</> : null}.</>}
              </p>
            </div>

            <div>
              <label htmlFor="new-password" className="block text-xs font-bold text-[var(--text-secondary)] mb-1">New password</label>
              <div className="relative">
                <input id="new-password" type={show ? 'text' : 'password'} autoComplete="new-password" required minLength={8} maxLength={255}
                  value={password} onChange={e => setPassword(e.target.value)} className={`${input} pr-10`} placeholder="At least 8 characters" autoFocus />
                <button type="button" onClick={() => setShow(s => !s)} aria-label={show ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                  {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div>
              <label htmlFor="confirm-password" className="block text-xs font-bold text-[var(--text-secondary)] mb-1">Type it again</label>
              <input id="confirm-password" type={show ? 'text' : 'password'} autoComplete="new-password" required maxLength={255}
                value={confirm} onChange={e => setConfirm(e.target.value)} className={input} />
            </div>

            {error && <p role="alert" className="text-xs text-danger">{error}</p>}

            <button type="submit" disabled={saving} className="w-full py-2.5 rounded-md bg-gold text-black font-bold text-sm flex items-center justify-center gap-2 hover:brightness-110 disabled:opacity-60">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />} Create password and sign in
            </button>
            <p className="text-[11px] text-[var(--text-muted)] text-center">This link works once, until {new Date(invite.expiresAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.</p>
          </form>
        )}
      </div>
    </main>
  );
}
