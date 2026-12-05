import { useEffect, useState, type MouseEvent } from 'react';
import { Menu, X } from 'lucide-react';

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
  ` bg-[var(--bg-sidebar)] border-r border-[var(--border-default)] flex flex-col justify-between shrink-0 overflow-y-auto p-3`;

export function SidebarToggle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={open ? 'Close menu' : 'Open menu'}
      aria-expanded={open}
      className="lg:hidden p-2 -ml-1 rounded-xl bg-[var(--bg-glass)] hover:bg-hover text-[var(--text-primary)] border border-[var(--border-default)] shrink-0"
    >
      {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
    </button>
  );
}

/** Dimmed overlay behind the open drawer; tapping it closes the drawer. */
export function SidebarBackdrop({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  return <div className="fixed inset-0 z-[65] bg-overlay backdrop-blur-[2px] lg:hidden" onClick={onClose} aria-hidden />;
}
