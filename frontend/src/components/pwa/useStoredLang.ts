import { useEffect, useState } from 'react';
import { Language } from '@/types';

const read = (): Language => {
  try {
    const l = localStorage.getItem('hc-lang');
    return l === 'am' || l === 'om' ? l : 'en';
  } catch {
    return 'en';
  }
};

/**
 * The UI language the pages store in localStorage ('hc-lang'). Pages keep their own
 * language state, so these app-wide PWA widgets re-read it when the tab regains focus,
 * when another tab changes it, and every few seconds while visible.
 */
export function useStoredLang(): Language {
  const [lang, setLang] = useState<Language>(read);
  useEffect(() => {
    const sync = () => setLang(read());
    window.addEventListener('storage', sync);
    window.addEventListener('focus', sync);
    const timer = window.setInterval(sync, 2000);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('focus', sync);
      window.clearInterval(timer);
    };
  }, []);
  return lang;
}

export const pick = (lang: Language, text: Record<Language, string>) => text[lang];
