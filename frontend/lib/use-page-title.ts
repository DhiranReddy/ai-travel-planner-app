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
    if (!enabled) return;
    // Next.js writes the root metadata title back after a client navigation, which can
    // land after this effect, so re-apply ours whenever the <title> changes.
    const apply = () => { if (document.title !== title) document.title = title; };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => observer.disconnect();
  }, [title, enabled]);
}
