import type { ReactNode } from 'react';

export type StatTone = 'neutral' | 'gold' | 'success' | 'warning' | 'danger' | 'info';

const TONE_TEXT: Record<StatTone, string> = {
  neutral: 'text-[var(--text-secondary)]',
  gold: 'text-gold-ink',
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
  info: 'text-info',
};

const TONE_CHIP: Record<StatTone, string> = {
  neutral: 'bg-hover text-[var(--text-secondary)]',
  gold: 'bg-gold/15 text-gold-ink',
  success: 'bg-emerald-500/12 text-success',
  warning: 'bg-amber-500/12 text-warning',
  danger: 'bg-red-500/12 text-danger',
  info: 'bg-blue-500/12 text-info',
};

interface StatCardProps {
  label: string;
  value: ReactNode;
  /** Small unit shown after the value, e.g. "ETB" or "sessions". */
  unit?: string;
  icon?: ReactNode;
  /** Colours the icon chip (and the hint, unless hintTone is given). */
  tone?: StatTone;
  hint?: ReactNode;
  hintTone?: StatTone;
  /** Colour the value itself: only for figures whose sign matters (net balance). */
  valueTone?: StatTone;
  size?: 'md' | 'sm';
  /** The value is words (a name, a status), not a figure. */
  textValue?: boolean;
}

/** The one stat/KPI card used by every dashboard, so all roles look the same. */
export function StatCard({ label, value, unit, icon, tone = 'neutral', hint, hintTone, valueTone, size = 'md', textValue = false }: StatCardProps) {
  const sm = size === 'sm';
  return (
    <div
      className={`group relative flex flex-col justify-between gap-3 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-panel)] shadow-[var(--shadow-card)] transition-all duration-300 hover:-translate-y-0.5 hover:border-gold/40 ${sm ? 'p-3.5' : 'p-5'}`}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] leading-tight">
          {label}
        </span>
        {icon && (
          <span className={`flex shrink-0 items-center justify-center rounded-xl [&>svg]:h-4 [&>svg]:w-4 ${sm ? 'h-7 w-7' : 'h-9 w-9'} ${TONE_CHIP[tone]}`}>
            {icon}
          </span>
        )}
      </div>

      <div className="min-w-0">
        <div className={`flex items-baseline gap-1.5 leading-none ${textValue ? 'font-sans font-bold text-lg' : `font-mono font-bold tabular-nums ${sm ? 'text-lg' : 'text-2xl'}`} ${valueTone ? TONE_TEXT[valueTone] : 'text-[var(--text-primary)]'}`}>
          <span className="truncate">{value}</span>
          {unit && <span className="font-sans text-xs font-semibold text-[var(--text-muted)]">{unit}</span>}
        </div>
        {hint && (
          <p className={`mt-2 text-xs font-medium leading-snug ${TONE_TEXT[hintTone ?? (tone === 'neutral' ? 'neutral' : tone)]}`}>
            {hint}
          </p>
        )}
      </div>
    </div>
  );
}
