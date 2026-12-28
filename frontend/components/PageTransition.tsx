'use client';

import { useLayoutEffect, useRef } from 'react';
import { Capacitor } from '@capacitor/core';
import { takeDirection } from '@/lib/nav-direction';

const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';
/** The tab bar's screens: switching between them fades, as native tab bars do. */
const TAB_ROOTS = new Set(['/dashboard', '/trips', '/trips/new', '/explore', '/passport']);

function keyframes(): Keyframe[] | null {
  if (!window.matchMedia('(max-width: 767px)').matches) {
    return [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }];
  }
  const direction = takeDirection();
  // The iPhone's edge swipe has already slid the screen in.
  if (direction === 'pop' && Capacitor.getPlatform() === 'ios') return null;
  if (direction === 'forward' && TAB_ROOTS.has(window.location.pathname)) {
    return [{ opacity: 0 }, { opacity: 1 }];
  }
  const from = direction === 'forward' ? '32px' : '-32px';
  return [{ opacity: 0.5, transform: `translateX(${from})` }, { opacity: 1, transform: 'none' }];
}

/**
 * Plays a short entrance when a route template mounts: on phones the new screen slides in
 * from the side it came from; wider screens get a fade-and-rise.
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
      const frames = keyframes();
      // `backwards` fill: no transform is left on the element afterwards, which would
      // otherwise turn it into the containing block for position:fixed descendants.
      if (frames) el.animate(frames, { duration: 280, easing: EASE_OUT, fill: 'backwards' });
    }
    return () => window.clearTimeout(settle);
  }, []);

  return <div ref={ref} data-page-transition>{children}</div>;
}
