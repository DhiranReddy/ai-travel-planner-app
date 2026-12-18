'use client';

import { useLayoutEffect, useRef } from 'react';

const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';

/**
 * Plays a short fade-and-rise when a route template mounts.
 *
 * Templates are nested (dashboard → trips → a trip), and one navigation can mount
 * several at once. Only the outermost new one animates: effects run child-first, so a
 * child sees its parent still unsettled when both mounted in the same commit and
 * stays still. A parent that was already on screen is settled, so switching a trip's
 * tab animates just the tab content under the persistent header.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const settle = window.setTimeout(() => { el.dataset.settled = 'true'; }, 0);

    const parent = el.parentElement?.closest<HTMLElement>('[data-page-transition]');
    const parentJustMounted = parent && parent.dataset.settled !== 'true';
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!parentJustMounted && !reduceMotion && typeof el.animate === 'function') {
      // `backwards` fill: no transform is left on the element afterwards, which would
      // otherwise turn it into the containing block for position:fixed descendants.
      el.animate(
        [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }],
        { duration: 320, easing: EASE_OUT, fill: 'backwards' },
      );
    }
    return () => window.clearTimeout(settle);
  }, []);

  return <div ref={ref} data-page-transition>{children}</div>;
}
