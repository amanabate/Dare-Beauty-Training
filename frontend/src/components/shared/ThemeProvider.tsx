import React, { createContext, useContext, useEffect, useState } from 'react';
import { ThemeMode } from '@/types';

interface ThemeContextValue {
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  themeMode: 'dark',
  setThemeMode: () => {},
});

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

  // Apply theme to document whenever it changes
  useEffect(() => {
    try { localStorage.setItem('hc-theme', themeMode); } catch { /* ignore */ }
    const root = document.documentElement;
    root.setAttribute('data-theme', themeMode);
    root.classList.toggle('dark', themeMode !== 'light');
  }, [themeMode]);

  const setThemeMode = (mode: ThemeMode) => setThemeModeState(mode);

  return (
    <ThemeContext.Provider value={{ themeMode, setThemeMode }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
