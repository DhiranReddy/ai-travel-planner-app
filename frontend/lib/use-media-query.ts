import { useSyncExternalStore } from 'react';

/** Whether a CSS media query matches; false while server rendering. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia(query);
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Tablet and up: the md breakpoint. */
export const useIsDesktop = () => useMediaQuery('(min-width: 768px)');
