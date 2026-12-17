'use client';

import { useEffect } from 'react';

const APP_NAME = 'WandrAI';

/**
 * Sets the tab title from the most specific part outward, e.g.
 * usePageTitle(['Expenses', 'Goa trip']) -> "Expenses · Goa trip · WandrAI".
 * Empty parts are skipped, so it can be called before data loads.
 */
export function usePageTitle(parts: Array<string | undefined | null>, enabled = true) {
  const title = [...parts.filter(Boolean), APP_NAME].join(' · ');
  useEffect(() => {
    if (enabled) document.title = title;
  }, [title, enabled]);
}
