import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Download, FileDown, Loader2, Printer } from 'lucide-react';
import { exportToPDF, type PdfExportOptions } from '../../utils/exportUtils';

interface Props {
  /** Called on click, so the PDF uses the rows on screen at that moment (filters included). */
  build: () => PdfExportOptions;
  label?: string;
  className?: string;
  /** Icon only on phones, text from sm up. */
  compact?: boolean;
}

type Mode = 'print' | 'download';

/** "Save as PDF" for a list or table: opens a menu to print or download a branded PDF of the visible rows. */
export default function SavePdfButton({ build, label = 'Save as PDF', className = '', compact = false }: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<Mode | null>(null);
  const [failed, setFailed] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (!open) return;
    itemRefs.current[0]?.focus();
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); triggerRef.current?.focus(); }
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const run = async (mode: Mode) => {
    setOpen(false);
    setBusy(mode);
    setFailed(false);
    try {
      await exportToPDF(build(), mode);
    } catch (err) {
      console.error('PDF export failed', err);
      setFailed(true);
      setTimeout(() => setFailed(false), 3000);
    } finally {
      setBusy(null);
    }
  };

  const onMenuKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const items = itemRefs.current.filter(Boolean) as HTMLButtonElement[];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus();
  };

  const text = failed ? 'Could not make PDF' : busy === 'print' ? 'Preparing…' : busy === 'download' ? 'Saving…' : label;
  const items: { mode: Mode; icon: React.ReactNode; title: string; hint: string }[] = [
    { mode: 'print', icon: <Printer className="w-4 h-4" />, title: 'Print', hint: 'Open the print dialog' },
    { mode: 'download', icon: <Download className="w-4 h-4" />, title: 'Download PDF', hint: 'Save the file to this device' },
  ];

  return (
    <div ref={wrapRef} className="relative shrink-0" onClick={e => e.stopPropagation()}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(o => !o)}
        disabled={!!busy}
        title={label}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-panel)] text-[var(--text-primary)] hover:border-gold hover:text-gold-ink text-xs font-bold transition-colors disabled:opacity-60 ${open ? 'border-gold text-gold-ink' : ''} ${className}`}
      >
        {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
        <span className={compact ? 'hidden sm:inline' : ''}>{text}</span>
        <ChevronDown className={`w-3 h-3 transition-transform ${open ? 'rotate-180' : ''} ${compact ? 'hidden sm:block' : ''}`} />
      </button>

      {open && (
        <div
          role="menu"
          aria-label={label}
          onKeyDown={onMenuKey}
          className="absolute right-0 top-full mt-2 z-40 w-56 p-1.5 rounded-2xl bg-[var(--bg-panel)] border border-[var(--border-default)] shadow-[var(--shadow-card)] shadow-xl"
        >
          {items.map((item, i) => (
            <button
              key={item.mode}
              ref={el => { itemRefs.current[i] = el; }}
              type="button"
              role="menuitem"
              onClick={() => void run(item.mode)}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-hover focus-visible:bg-hover outline-none transition-colors"
            >
              <span className="w-8 h-8 rounded-lg bg-gold/15 text-gold-ink flex items-center justify-center shrink-0">{item.icon}</span>
              <span className="min-w-0">
                <span className="block text-xs font-bold text-[var(--text-primary)]">{item.title}</span>
                <span className="block text-[10px] text-[var(--text-muted)]">{item.hint}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
