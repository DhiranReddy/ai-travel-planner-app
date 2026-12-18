'use client';

import { useEffect, useState } from 'react';

/**
 * Keeps something rendered for `exitMs` after `open` turns false, so it can play an
 * exit animation instead of vanishing. `closing` is true during that window.
 * Keep `exitMs` in step with the matching *-out animation in tailwind.config.ts.
 */
export function usePresence(open: boolean, exitMs = 200) {
  const [rendered, setRendered] = useState(open);
  // Opening shows immediately: adjust state during render rather than in an effect.
  if (open && !rendered) setRendered(true);

  useEffect(() => {
    if (open || !rendered) return;
    const timer = window.setTimeout(() => setRendered(false), exitMs);
    return () => window.clearTimeout(timer);
  }, [open, rendered, exitMs]);

  return { mounted: open || rendered, closing: !open && rendered };
}
