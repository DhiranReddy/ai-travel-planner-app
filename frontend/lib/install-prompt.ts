'use client';

import { useSyncExternalStore } from 'react';

// Chrome offers to install the site once per page load, before anyone opens /get-app, so the
// offer is caught here (imported by Providers) and kept for the "Install from Chrome" button.
type InstallPromptEvent = Event & { prompt: () => Promise<void> };

let offer: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { offer = e as InstallPromptEvent; notify(); });
  window.addEventListener('appinstalled', () => { offer = null; notify(); });
}

/** Already running from the home screen (installed web app). */
export const isInstalled = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

const subscribe = (fn: () => void) => { listeners.add(fn); return () => listeners.delete(fn); };

/** Chrome's install offer, or null where the browser has none (iPhone, already installed). */
export function useInstallPrompt() {
  const current = useSyncExternalStore(subscribe, () => offer, () => null);
  return current && (async () => { await current.prompt(); offer = null; notify(); });
}
