import { useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import { MoreHorizontal } from 'lucide-react';

/**
 * Below the lg breakpoint (1024px) the dashboard sidebar becomes a slide-in drawer.
 * At lg and up it stays a normal fixed-width column, exactly as before.
 */
export function useMobileSidebar() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    // Close if the window grows to desktop width while open.
    const mq = window.matchMedia('(min-width: 1024px)');
    const onResize = () => { if (mq.matches) setOpen(false); };
    window.addEventListener('keydown', onKey);
    mq.addEventListener('change', onResize);
    return () => {
      window.removeEventListener('keydown', onKey);
      mq.removeEventListener('change', onResize);
    };
  }, [open]);

  return {
    open,
    toggle: () => setOpen(o => !o),
    close: () => setOpen(false),
    /** Put on the <aside>: picking any navigation button closes the drawer on phones. */
    closeOnNavigate: (e: MouseEvent<HTMLElement>) => {
      if ((e.target as HTMLElement).closest('button')) setOpen(false);
    },
  };
}

/** Classes for the <aside>: drawer on phones/tablets, static column on desktop. */
export const sidebarClasses = (open: boolean) =>
  `fixed inset-y-0 left-0 z-[70] w-72 max-w-[85vw] shadow-2xl transition-transform duration-200 ease-out ` +
  `lg:static lg:z-auto lg:w-64 lg:max-w-none lg:shadow-none lg:translate-x-0 ` +
  (open ? 'translate-x-0' : '-translate-x-full') +
  ` bg-[var(--bg-sidebar)] border-r border-[var(--border-default)] flex flex-col shrink-0 overflow-hidden p-3 ` +
  // The nav list (first child) scrolls on short screens; the account card (last child) stays pinned at the bottom.
  `[&>*:first-child]:flex-1 [&>*:first-child]:min-h-0 [&>*:first-child]:overflow-y-auto [&>*:first-child]:-mx-1 [&>*:first-child]:px-1 [&>*:last-child]:shrink-0`;

/** Dimmed overlay behind the open drawer; tapping it closes the drawer. */
export function SidebarBackdrop({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  return <div className="fixed inset-0 z-[65] bg-overlay backdrop-blur-[2px] lg:hidden" onClick={onClose} aria-hidden />;
}

export interface TabBarItem<T extends string> {
  id: T;
  label: string;
  icon: ReactNode;
  /** Small count shown on the icon (pending items, unread). Hidden when 0. */
  badge?: number;
}

/**
 * Bottom tab bar for phones and tablets (hidden at lg and up, where the sidebar is always
 * shown). Holds the pages used most; "More" opens the full sidebar drawer for the rest.
 */
export function MobileTabBar<T extends string>({
  items, active, onSelect, moreOpen, onMore,
}: {
  items: TabBarItem<T>[];
  active: T;
  onSelect: (id: T) => void;
  moreOpen: boolean;
  onMore: () => void;
}) {
  const inBar = items.some(i => i.id === active);
  const tab = (selected: boolean) =>
    `relative flex-1 min-w-0 flex flex-col items-center justify-center gap-1 py-2 rounded-xl text-[10px] font-semibold transition-colors ${
      selected ? 'text-gold-ink' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
    }`;
  const pill = (selected: boolean) =>
    `relative flex items-center justify-center w-12 h-7 rounded-full transition-colors [&>svg]:w-[18px] [&>svg]:h-[18px] ${
      selected ? 'bg-gold/15' : ''
    }`;

  return (
    <nav
      aria-label="Main pages"
      className="mobile-tabbar lg:hidden fixed bottom-0 inset-x-0 z-[60] bg-[var(--bg-sidebar)]/95 backdrop-blur-md border-t border-[var(--border-default)] shadow-[0_-8px_24px_-12px_rgba(0,0,0,0.35)] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="flex items-stretch gap-1 px-2 max-w-xl mx-auto">
        {items.map(item => {
          const selected = active === item.id && !moreOpen;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              aria-current={selected ? 'page' : undefined}
              className={tab(selected)}
            >
              <span className={pill(selected)}>
                {item.icon}
                {!!item.badge && (
                  <span className="absolute -top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-gold text-black text-[9px] font-bold font-mono leading-4 text-center">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </span>
              <span className="truncate max-w-full">{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={onMore}
          aria-expanded={moreOpen}
          aria-label="More pages"
          className={tab(moreOpen || !inBar)}
        >
          <span className={pill(moreOpen || !inBar)}>
            <MoreHorizontal />
          </span>
          <span>More</span>
        </button>
      </div>
    </nav>
  );
}
