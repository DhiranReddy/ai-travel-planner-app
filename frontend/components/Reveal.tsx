'use client';

import { useEffect, useRef, useState } from 'react';

type RevealState = 'idle' | 'pending' | 'shown';

interface RevealProps {
  children: React.ReactNode;
  className?: string;
  /** Share of the element that must be visible before it plays. */
  threshold?: number;
}

/**
 * Plays the reveal styles of its children (.r-rise, .r-pop, .r-check, .r-bar, .r-draw in
 * globals.css) the first time it scrolls into view. Anything already on screen when the page
 * loads stays as it is, and so does everything when the visitor prefers reduced motion,
 * so content is never hidden without a reason to bring it back.
 */
export function Reveal({ children, className, threshold = 0.35 }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<RevealState>('idle');

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (el.getBoundingClientRect().top < window.innerHeight) return; // already visible: leave it

    setState('pending');
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setState('shown');
        observer.disconnect();
      },
      { threshold },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [threshold]);

  return (
    <div ref={ref} data-reveal={state} className={className}>
      {children}
    </div>
  );
}
