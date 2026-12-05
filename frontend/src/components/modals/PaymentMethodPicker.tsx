import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, Check, Copy, Landmark, Smartphone } from 'lucide-react';
import { PaymentAccount, findPaymentAccount, initialsOf } from '../../data/paymentAccounts';

/** Bank logo, or a badge in the bank's colour when there is no logo or it fails to load. */
export function BankMark({ account, size = 'md' }: { account: Pick<PaymentAccount, 'logo' | 'color' | 'shortName' | 'name'>; size?: 'sm' | 'md' | 'lg' }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [account.logo]);
  const box = size === 'lg' ? 'w-11 h-11 rounded-xl' : size === 'sm' ? 'w-7 h-7 rounded-md' : 'w-9 h-9 rounded-lg';
  const initials = initialsOf(account);

  if (account.logo && !failed) {
    return (
      <span className={`${box} bg-white flex items-center justify-center overflow-hidden shrink-0 border border-black/5`}>
        <img src={account.logo} alt="" className="w-full h-full object-contain p-1" onError={() => setFailed(true)} />
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`${box} flex items-center justify-center shrink-0 text-white font-bold shadow-sm ${
        initials.length > 2 ? 'text-[10px]' : 'text-xs'
      }`}
      style={{ backgroundColor: account.color }}
    >
      {initials}
    </span>
  );
}

/** Copies text. Falls back to a hidden textarea where the Clipboard API is not available (plain http). */
async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* use the fallback */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

interface Props {
  accounts: PaymentAccount[];
  value: string;
  onChange: (id: string) => void;
  label: string;
}

/** Choose where to pay the registration fee, and see (and copy) that account's number. */
export function PaymentMethodPicker({ accounts, value, onChange, label }: Props) {
  const account = findPaymentAccount(accounts, value) as PaymentAccount | undefined;
  const [copied, setCopied] = useState<'idle' | 'ok' | 'fail'>('idle');
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => setCopied('idle'), [value]);

  const copy = async () => {
    if (!account) return;
    const ok = await copyText(account.accountNumber.replace(/[\s-]+/g, ''));
    setCopied(ok ? 'ok' : 'fail');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied('idle'), 2000);
  };

  // Arrow keys move between methods, like a radio group.
  const onKeyDown = (e: React.KeyboardEvent, index: number) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = accounts[(index + step + accounts.length) % accounts.length];
    onChange(next.id);
    document.getElementById(`pay-${next.id}`)?.focus();
  };

  if (!account) {
    return (
      <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-warning">
        <AlertCircle className="w-4 h-4 shrink-0 mt-px" />
        Payment details are not available right now. Please call the institute to ask where to pay.
      </div>
    );
  }

  return (
    <div>
      <span id="pay-method-label" className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-widest mb-1.5">
        {label} *
      </span>

      {/* Method tabs */}
      <div role="radiogroup" aria-labelledby="pay-method-label" className="grid grid-cols-2 min-[360px]:grid-cols-3 sm:grid-cols-5 gap-2">
        {accounts.map((a, i) => {
          const active = a.id === account.id;
          return (
            <button
              key={a.id}
              id={`pay-${a.id}`}
              type="button"
              role="radio"
              aria-checked={active}
              tabIndex={active ? 0 : -1}
              onClick={() => onChange(a.id)}
              onKeyDown={e => onKeyDown(e, i)}
              className={`relative flex flex-col items-center gap-1.5 px-2 py-3 rounded-xl border text-center transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-gold/60 ${
                active
                  ? 'border-gold bg-gold/10 shadow-md shadow-gold/10'
                  : 'border-[var(--border-default)] bg-[var(--bg-input)] hover:border-[var(--border-strong)] hover:-translate-y-px'
              }`}
            >
              {active && (
                <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-gold text-black flex items-center justify-center">
                  <Check className="w-2.5 h-2.5" strokeWidth={3} />
                </span>
              )}
              <BankMark account={a} />
              <span className={`text-[11px] font-semibold leading-tight truncate max-w-full ${active ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'}`}>
                {a.shortName}
              </span>
            </button>
          );
        })}
      </div>

      {/* Account details */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={account.id}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.18 }}
          className="mt-3 p-4 rounded-2xl border border-gold/40 bg-gradient-to-br from-gold/[0.12] via-gold/[0.04] to-transparent"
        >
          <div className="flex items-center gap-3">
            <BankMark account={account} size="lg" />
            <div className="min-w-0">
              <div className="text-sm font-bold text-[var(--text-primary)] truncate">{account.name}</div>
              <div className="flex items-center gap-1 text-[10px] font-mono uppercase tracking-widest text-[var(--text-muted)] mt-0.5">
                {account.type === 'mobile' ? <Smartphone className="w-3 h-3" /> : <Landmark className="w-3 h-3" />}
                {account.type === 'mobile' ? 'Mobile money' : 'Bank transfer'}
              </div>
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-gold/20">
            <div className="text-[10px] font-mono uppercase tracking-widest text-[var(--text-muted)]">
              {account.type === 'mobile' ? 'Mobile money number' : 'Account number'}
            </div>
            <div className="flex items-center justify-between gap-3 mt-1">
              <span className="font-mono text-xl min-[400px]:text-2xl font-bold text-gold-ink tracking-wider break-all">
                {account.accountNumber}
              </span>
              <button
                type="button"
                onClick={copy}
                aria-label={`Copy ${account.type === 'mobile' ? 'mobile money number' : 'account number'}`}
                className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold border transition-all ${
                  copied === 'ok'
                    ? 'border-emerald-500/50 bg-emerald-500/10 text-success'
                    : 'border-gold/40 bg-gold/10 text-gold-ink hover:bg-gold/20'
                }`}
              >
                {copied === 'ok' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied === 'ok' ? 'Copied!' : 'Copy'}
              </button>
            </div>
            <span className="sr-only" role="status" aria-live="polite">
              {copied === 'ok' ? 'Account number copied' : copied === 'fail' ? 'Could not copy. Please copy it by hand.' : ''}
            </span>
            {copied === 'fail' && (
              <p className="text-[11px] text-danger mt-1">Could not copy. Please copy it by hand.</p>
            )}

            <div className="mt-3 text-[10px] font-mono uppercase tracking-widest text-[var(--text-muted)]">Account name</div>
            <div className="text-sm font-semibold text-[var(--text-primary)] mt-0.5">{account.accountName}</div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
