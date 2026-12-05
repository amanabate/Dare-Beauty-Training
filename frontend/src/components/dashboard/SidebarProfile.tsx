import { LogOut } from 'lucide-react';

const initials = (name: string) =>
  name
    .replace(/^(Director|Dr\.?|Mr\.?|Mrs\.?|Ms\.?)\s+/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(w => w[0]!.toUpperCase())
    .join('');

/**
 * Account footer of every dashboard sidebar: who is signed in, with sign-out beside it.
 * Clicking the name opens the account settings.
 */
export function SidebarProfile({
  name, role, photo, active = false, onOpenSettings, onSignOut,
}: {
  name: string;
  role: string;
  photo?: string;
  /** Settings page is open: tint the card like an active nav item. */
  active?: boolean;
  onOpenSettings: () => void;
  onSignOut?: () => void;
}) {
  return (
    <div className="pt-3 mt-4 border-t border-[var(--border-default)]">
      <div
        className={`flex items-center gap-1 p-1.5 rounded-2xl border transition-colors ${
          active ? 'bg-gold/10 border-gold/30' : 'bg-[var(--bg-glass)] border-[var(--border-default)]'
        }`}
      >
        <button
          type="button"
          onClick={onOpenSettings}
          title="Account settings"
          className="group flex flex-1 min-w-0 items-center gap-3 p-1.5 rounded-xl text-left hover:bg-hover transition-colors"
        >
          {photo ? (
            <img src={photo} alt="" className="w-9 h-9 rounded-full object-cover ring-2 ring-gold/40 shrink-0" />
          ) : (
            <span
              aria-hidden
              className="w-9 h-9 rounded-full bg-gradient-to-br from-gold-light to-gold-dark text-black text-xs font-bold flex items-center justify-center ring-2 ring-gold/30 shrink-0"
            >
              {initials(name) || '?'}
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-bold text-[var(--text-primary)] truncate group-hover:text-gold-ink transition-colors">{name}</span>
            <span className="block text-[10px] text-[var(--text-muted)] truncate">{role}</span>
          </span>
        </button>

        {onSignOut && (
          <button
            type="button"
            onClick={onSignOut}
            title="Sign out"
            aria-label="Sign out"
            className="p-2 rounded-xl text-[var(--text-muted)] hover:text-danger hover:bg-red-500/10 transition-colors shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
