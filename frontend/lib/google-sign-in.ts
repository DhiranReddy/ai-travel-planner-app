import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';

// Google sign-in goes through the shared auth service, which sends the browser back to
// /oauth/callback with a one-time code (see app/(auth)/oauth/callback).
const AUTH_URL = (process.env.NEXT_PUBLIC_AUTH_SERVICE_URL || 'https://auth.dhiranreddy.cyou').replace(/\/$/, '');
const PROJECT_ID = process.env.NEXT_PUBLIC_AUTH_PROJECT_ID || 'wandrai';
const PENDING_KEY = 'wandrai.googleSignIn';
const PENDING_MAX_MS = 10 * 60 * 1000;

/**
 * Leave for Google. The phone apps open it in an in-app browser tab: Google refuses to sign in
 * inside an app's web view, and the tab comes back through the wandrai:// link.
 */
export async function startGoogleSignIn(): Promise<void> {
  const native = Capacitor.isNativePlatform();
  const redirect = native ? 'wandrai://oauth/callback' : `${window.location.origin}/oauth/callback`;
  const { href: url } = new URL(`${AUTH_URL}/oauth/google?${new URLSearchParams({ project_id: PROJECT_ID, redirect_uri: redirect })}`);
  // Only a sign-in started here may finish here, so a code in someone else's link can't
  // sign this browser into their account.
  sessionStorage.setItem(PENDING_KEY, String(Date.now()));
  if (native && Capacitor.isPluginAvailable('Browser')) await Browser.open({ url, presentationStyle: 'popover' });
  // Older installed app builds without the plugin hand the page to the system browser.
  else window.location.assign(url);
}

/** True once per sign-in this browser started in the last few minutes. */
export function takePendingGoogleSignIn(): boolean {
  const started = Number(sessionStorage.getItem(PENDING_KEY));
  sessionStorage.removeItem(PENDING_KEY);
  return Number.isFinite(started) && started > 0 && Date.now() - started < PENDING_MAX_MS;
}

export async function closeGoogleSignInTab(): Promise<void> {
  if (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Browser')) await Browser.close().catch(() => undefined);
}
