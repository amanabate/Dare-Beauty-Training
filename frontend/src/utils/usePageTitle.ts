import { useEffect } from 'react';

export const DEFAULT_TITLE = 'Dare Beauty Training Institute | ደሬ የውበት ማሰልጠኛ ተቋም';

/** Sets document.title while the calling page is mounted. */
export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = title;
    return () => { document.title = DEFAULT_TITLE; };
  }, [title]);
}
