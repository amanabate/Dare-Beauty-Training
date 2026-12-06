import { useEffect, useState } from 'react';
import { Check, Copy, KeyRound, Link2, MessageSquare, Send, Share2, X } from 'lucide-react';
import { inviteUrl, type InviteLink } from '../../data/instructorsApi';

/** "+251 91 234 5678" / "0912345678" → "251912345678" for WhatsApp links. */
const internationalDigits = (phone: string | null) => {
  const d = (phone ?? '').replace(/\D/g, '');
  if (d.startsWith('251')) return d;
  if (d.startsWith('0')) return `251${d.slice(1)}`;
  return d.length === 9 ? `251${d}` : d;
};

/**
 * Shown to the admin after registering an instructor (or making a new link): the one-time link
 * the instructor opens to create their password, with ways to send it. The link is shown only
 * now: it is not stored in readable form, so a lost link is replaced with a new one.
 */
export function InviteLinkDialog({ name, phone, invite, isNew, onClose }: {
  name: string;
  phone: string | null;
  invite: InviteLink;
  /** True right after registering the instructor. */
  isNew: boolean;
  onClose: () => void;
}) {
  const url = inviteUrl(invite.token);
  const [copied, setCopied] = useState<'' | 'link' | 'message'>('');
  const expires = new Date(invite.expiresAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const message = `Hello ${name}, you have been registered as an instructor at Dare Beauty Institute. `
    + `Open this link to create your password and sign in (it works once, until ${expires}):\n${url}\n`
    + (phone ? `Afterwards, sign in with your phone number ${phone} and your password.` : 'Afterwards, sign in with your password.');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const copy = async (what: 'link' | 'message') => {
    const text = what === 'link' ? url : message;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Older browsers / plain http: fall back to a hidden text box.
      const box = document.createElement('textarea');
      box.value = text;
      box.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(box);
      box.select();
      document.execCommand('copy');
      box.remove();
    }
    setCopied(what);
    window.setTimeout(() => setCopied(''), 2000);
  };

  const canShare = typeof navigator.share === 'function';
  const wa = internationalDigits(phone);
  const shareBtn = 'flex items-center justify-center gap-2 px-3 py-2.5 rounded-md text-xs font-bold border border-[var(--border-default)] text-[var(--text-primary)] hover:bg-hover transition-colors';

  return (
    <div className="fixed inset-0 z-[60] bg-overlay backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`Sign-in link for ${name}`} onClick={e => e.stopPropagation()}
        className="w-full max-w-lg bg-[var(--bg-panel)] border border-gold/40 rounded-lg shadow-2xl">
        <div className="flex items-start justify-between gap-3 p-5 border-b border-[var(--border-default)]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-md bg-gold/15 text-gold-ink flex items-center justify-center"><KeyRound className="w-5 h-5" /></div>
            <div>
              <h3 className="text-base font-bold font-serif text-[var(--text-primary)]">{isNew ? 'Instructor registered' : 'New sign-in link'}</h3>
              <p className="text-xs text-[var(--text-secondary)]">Send this link to <b>{name}</b> so they can create their password.</p>
            </div>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-hover"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <label className="block text-[10px] font-mono font-bold uppercase tracking-widest text-[var(--text-muted)] mb-1.5">Sign-in link</label>
            <div className="flex gap-2">
              <input readOnly value={url} onFocus={e => e.currentTarget.select()}
                className="flex-1 min-w-0 px-3 py-2.5 rounded-md bg-inset border border-[var(--border-default)] text-xs font-mono text-[var(--text-primary)]" />
              <button onClick={() => void copy('link')} className="px-3.5 py-2.5 rounded-md bg-gold text-black text-xs font-bold flex items-center gap-1.5 hover:bg-gold-light">
                {copied === 'link' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} {copied === 'link' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
              Works once, until {expires}. {phone ? <>They then sign in with their phone number <span className="font-mono">{phone}</span>.</> : null}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {canShare && (
              <button className={`${shareBtn} col-span-2 bg-gold/10 border-gold/30`} onClick={() => void navigator.share({ title: 'Dare Beauty Institute sign-in', text: message }).catch(() => {})}>
                <Share2 className="w-4 h-4" /> Share…
              </button>
            )}
            {wa && (
              <a className={shareBtn} target="_blank" rel="noopener noreferrer" href={`https://wa.me/${wa}?text=${encodeURIComponent(message)}`}>
                <MessageSquare className="w-4 h-4 text-emerald-500" /> WhatsApp
              </a>
            )}
            <a className={shareBtn} target="_blank" rel="noopener noreferrer"
              href={`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(message.replace(`\n${url}`, ''))}`}>
              <Send className="w-4 h-4 text-sky-500" /> Telegram
            </a>
            {phone && (
              <a className={shareBtn} href={`sms:${phone.replace(/\s/g, '')}?body=${encodeURIComponent(message)}`}>
                <MessageSquare className="w-4 h-4" /> SMS
              </a>
            )}
            <button className={shareBtn} onClick={() => void copy('message')}>
              {copied === 'message' ? <Check className="w-4 h-4 text-success" /> : <Link2 className="w-4 h-4" />} {copied === 'message' ? 'Message copied' : 'Copy message'}
            </button>
          </div>

          <p className="text-[11px] text-[var(--text-muted)] p-3 rounded-md bg-inset">
            Keep this link private: anyone who opens it can set the password for this account. It is shown only now; if it gets lost
            or expires, use <b>Sign-in link</b> on the instructor to make a new one (the old one then stops working).
          </p>
        </div>

        <div className="p-5 pt-0 flex justify-end">
          <button onClick={onClose} className="px-4 py-2 rounded-md bg-hover text-[var(--text-primary)] text-xs font-bold hover:bg-hover-strong">Done</button>
        </div>
      </div>
    </div>
  );
}
