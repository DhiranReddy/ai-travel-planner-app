const ALLOWED_ROOTS = new Set([
  'dashboard',
  'explore',
  'forgot-password',
  'invitations',
  'itineraries',
  'login',
  'oauth',
  'passport',
  'register',
  'reset-password',
  'saved',
  'settings',
  'shared',
  'trips',
  'verify-email',
]);

/** Convert an app/universal link into a safe in-app route. */
export function routeFromDeepLink(value: string): string | null {
  try {
    const incoming = new URL(value);
    const isCustomScheme = incoming.protocol === 'wandrai:';
    const isWebLink = incoming.protocol === 'https:' || incoming.protocol === 'http:';
    if (!isCustomScheme && !isWebLink) return null;

    const path = isCustomScheme
      ? `/${[incoming.hostname, incoming.pathname.replace(/^\//, '')].filter(Boolean).join('/')}`
      : incoming.pathname;
    const normalizedPath = path.replace(/\/{2,}/g, '/');
    const root = normalizedPath.split('/').filter(Boolean)[0];
    if (!root || !ALLOWED_ROOTS.has(root)) return null;

    return `${normalizedPath}${incoming.search}${incoming.hash}`;
  } catch {
    return null;
  }
}
