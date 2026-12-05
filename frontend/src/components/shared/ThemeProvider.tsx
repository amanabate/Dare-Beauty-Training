import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ThemeMode } from '@/types';

interface ThemeContextValue {
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  themeMode: 'dark',
  setThemeMode: () => {},
});

function applyTheme(mode: ThemeMode) {
  const root = document.documentElement;
  root.setAttribute('data-theme', mode);
  root.classList.toggle('dark', mode !== 'light');
  root.style.colorScheme = mode === 'light' ? 'light' : 'dark';
}

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // Read the saved theme up front: hydrating it in an effect raced the save
  // effect below, which wrote 'dark' back first and lost the choice on reload.
  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem('hc-theme');
      if (saved === 'dark' || saved === 'light' || saved === 'navy' || saved === 'forest') return saved;
    } catch { /* ignore */ }
    return 'dark';
  });

  // Where the user last pressed, so the theme reveal grows from the toggle they clicked.
  const lastPointer = useRef<{ x: number; y: number } | null>(null);
  const switchTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const onDown = (e: PointerEvent) => { lastPointer.current = { x: e.clientX, y: e.clientY }; };
    document.addEventListener('pointerdown', onDown, { capture: true, passive: true });
    return () => document.removeEventListener('pointerdown', onDown, { capture: true });
  }, []);

  // Apply + persist theme whenever it changes (also covers the first render).
  useEffect(() => {
    try { localStorage.setItem('hc-theme', themeMode); } catch { /* ignore */ }
    applyTheme(themeMode);
  }, [themeMode]);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    if (mode === document.documentElement.getAttribute('data-theme')) {
      setThemeModeState(mode);
      return;
    }

    if (prefersReducedMotion()) {
      setThemeModeState(mode);
      return;
    }

    const commit = () => {
      flushSync(() => setThemeModeState(mode));
      applyTheme(mode);
    };

    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void> };
    };

    // Modern browsers: snapshot old/new page and reveal the new theme in a circle.
    if (typeof doc.startViewTransition === 'function') {
      const { x, y } = lastPointer.current ?? { x: window.innerWidth - 48, y: 32 };
      const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
      const transition = doc.startViewTransition(commit);
      transition.ready
        .then(() => {
          document.documentElement.animate(
            { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
            { duration: 550, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', pseudoElement: '::view-transition-new(root)' },
          );
        })
        .catch(() => { /* transition skipped: theme is already applied */ });
      return;
    }

    // Fallback: cross-fade every element's colours for a moment.
    const root = document.documentElement;
    root.classList.add('theme-switching');
    commit();
    window.clearTimeout(switchTimer.current);
    switchTimer.current = window.setTimeout(() => root.classList.remove('theme-switching'), 400);
  }, []);

  return (
    <ThemeContext.Provider value={{ themeMode, setThemeMode }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
