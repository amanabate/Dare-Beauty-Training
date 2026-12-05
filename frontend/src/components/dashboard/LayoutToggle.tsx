import { useState } from 'react';
import { LayoutGrid, List } from 'lucide-react';

export type ListLayout = 'cards' | 'table';

/** Cards/table choice for one list (table by default), remembered in this browser under `storageKey`. */
export function usePersistedLayout(storageKey: string, fallback: ListLayout = 'table') {
  const [layout, setLayoutState] = useState<ListLayout>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved === 'cards' || saved === 'table' ? saved : fallback;
    } catch {
      return fallback;
    }
  });
  const setLayout = (next: ListLayout) => {
    setLayoutState(next);
    try { localStorage.setItem(storageKey, next); } catch { /* ignore */ }
  };
  return [layout, setLayout] as const;
}

const OPTIONS = [
  { id: 'cards', label: 'Cards', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
  { id: 'table', label: 'Table', icon: <List className="w-3.5 h-3.5" /> },
] as const;

/** The Cards | Table switch shown above dashboard lists. */
export function LayoutToggle({ value, onChange }: { value: ListLayout; onChange: (layout: ListLayout) => void }) {
  return (
    <div role="group" aria-label="Layout" className="flex gap-1 p-1 rounded-2xl bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border border-[var(--border-default)]">
      {OPTIONS.map(o => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          title={`Show as ${o.label.toLowerCase()}`}
          onClick={() => onChange(o.id)}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
            value === o.id
              ? 'bg-hover-strong text-[var(--text-primary)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-glass)]'
          }`}
        >
          {o.icon}
          <span className="hidden sm:inline">{o.label}</span>
        </button>
      ))}
    </div>
  );
}
