import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';

/**
 * Right-side details panel shared by every dashboard: click a table row, its record slides in
 * from the right. Use with `rowProps` on the <tr> and `stopRowClick` on cells holding buttons.
 */
export function DetailPanel({
  open, onClose, label, children, footer,
}: {
  open: boolean;
  onClose: () => void;
  /** Accessible name, e.g. "Payment from Abebe Kebede". */
  label: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="detail-panel"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-overlay backdrop-blur-sm flex justify-end"
          onClick={onClose}
          onKeyDown={e => { if (e.key === 'Escape') onClose(); }}
        >
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            onClick={e => e.stopPropagation()}
            role="dialog"
            aria-label={label}
            className="h-full w-full md:w-1/2 md:min-w-[34rem] max-w-[60rem] bg-[var(--bg-panel)] border-l border-gold/40 shadow-2xl flex flex-col"
          >
            {children}
            {footer && <div className="p-5 border-t border-[var(--border-default)] flex gap-2">{footer}</div>}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Panel top bar: icon or avatar, small id line, title, badge, close button. */
export function DetailHeader({
  icon, eyebrow, title, badge, onClose,
}: {
  icon: React.ReactNode;
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  badge?: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="flex items-start justify-between gap-3 p-5 border-b border-[var(--border-default)]">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-12 h-12 rounded-2xl bg-gold/15 text-gold-ink flex items-center justify-center shrink-0 font-bold text-lg font-serif [&>svg]:w-6 [&>svg]:h-6">
          {icon}
        </div>
        <div className="min-w-0">
          {eyebrow && <span className="font-mono text-[10px] text-gold-ink font-bold">{eyebrow}</span>}
          <h3 className="text-lg font-bold font-serif text-[var(--text-primary)] truncate">{title}</h3>
          {badge}
        </div>
      </div>
      <button onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-hover transition-all">
        <X className="w-5 h-5" />
      </button>
    </div>
  );
}

/** Scrolling body of the panel. */
export function DetailBody({ children }: { children: React.ReactNode }) {
  return <div className="flex-1 overflow-y-auto p-5 space-y-5">{children}</div>;
}

/** A titled group of label/value rows. Rows with an empty value are skipped. */
export function DetailSection({
  title, rows, children,
}: {
  title: React.ReactNode;
  rows?: [string, React.ReactNode][];
  children?: React.ReactNode;
}) {
  const shown = (rows ?? []).filter(([, v]) => v !== null && v !== undefined && v !== '');
  return (
    <section className="space-y-2">
      <h4 className="text-[10px] font-mono font-bold uppercase tracking-widest text-[var(--text-muted)] flex items-center gap-1.5">{title}</h4>
      {shown.length > 0 && (
        <div className="p-4 rounded-2xl bg-inset text-xs space-y-2">
          {shown.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4">
              <span className="text-[var(--text-muted)] font-mono uppercase text-[10px] pt-0.5 shrink-0">{k}</span>
              <span className="text-[var(--text-primary)] font-medium text-right break-words min-w-0">{v}</span>
            </div>
          ))}
        </div>
      )}
      {children}
    </section>
  );
}

/** Image (receipt, screenshot) that opens full size in a new tab. */
export function DetailImage({ src, alt }: { src: string; alt: string }) {
  return (
    <a
      href={src}
      target="_blank"
      rel="noopener noreferrer"
      title="Open full size in a new tab"
      className="block rounded-2xl overflow-hidden border border-[var(--border-default)] bg-inset hover:border-gold/40 transition-colors"
    >
      <img src={src} alt={alt} className="w-full max-h-[50vh] object-contain" />
    </a>
  );
}

/** Text block for long free text (descriptions, notes, feedback). */
export function DetailText({ children }: { children: React.ReactNode }) {
  return <p className="p-4 rounded-2xl bg-inset text-xs text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap">{children}</p>;
}

/**
 * Props that make a table row open its details: click, Enter or Space. `selected` tints the
 * row while its panel is open. Spread onto the <tr>; extra classes go in `className`.
 */
export function rowProps(open: () => void, opts: { selected?: boolean; label: string; className?: string }) {
  return {
    onClick: open,
    onKeyDown: (e: React.KeyboardEvent<HTMLTableRowElement>) => {
      if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        open();
      }
    },
    tabIndex: 0,
    title: 'Click to view details',
    'aria-label': opts.label,
    className: `group cursor-pointer hover:bg-hover transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 ${opts.selected ? 'bg-gold/10' : ''} ${opts.className ?? ''}`,
  };
}

/** Spread onto a <td> holding buttons so using them doesn't also open the row's panel. */
export const stopRowClick = {
  onClick: (e: React.MouseEvent) => e.stopPropagation(),
  onKeyDown: (e: React.KeyboardEvent) => e.stopPropagation(),
};

/** Classes for the row's main name/title text: underlines on row hover to show it's clickable. */
export const rowTitleClass =
  'group-hover:text-gold-ink underline decoration-dotted decoration-[var(--border-strong)] underline-offset-4 group-hover:decoration-gold transition-colors';
