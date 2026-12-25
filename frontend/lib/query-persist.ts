import { dehydrate, hydrate, type QueryClient } from '@tanstack/react-query';

/**
 * Keeps a copy of a few read-mostly queries on the device, so the app opens on the last
 * known profile, trips and photos instead of waiting on the server, then refreshes them.
 * Signing out, or a session the server rejects, removes the copy (see clearQueryCache).
 */
const KEY = 'wandrai.qcache.v1';
const MAX_AGE = 7 * 24 * 60 * 60 * 1000;
const MAX_BYTES = 1_500_000;
const KEPT = new Set(['me', 'trips', 'trip', 'explore-feed', 'external-image', 'passport-card', 'passport-stamps']);

export function restoreQueryCache(client: QueryClient) {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return;
    const saved = JSON.parse(raw) as { at: number; state: Parameters<typeof hydrate>[1] };
    if (!saved?.state || Date.now() - saved.at > MAX_AGE) return localStorage.removeItem(KEY);
    hydrate(client, saved.state);
  } catch {
    localStorage.removeItem(KEY);
  }
}

/** Saves the kept queries a moment after they change. Returns the unsubscribe. */
export function persistQueryCache(client: QueryClient) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const save = () => {
    timer = undefined;
    try {
      const state = dehydrate(client, {
        shouldDehydrateQuery: (q) => q.state.status === 'success' && KEPT.has(String(q.queryKey[0])),
      });
      const json = JSON.stringify({ at: Date.now(), state });
      if (json.length < MAX_BYTES) localStorage.setItem(KEY, json);
    } catch {
      /* storage full or unavailable: the app still works, just without the copy */
    }
  };
  const unsubscribe = client.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated' && event.type !== 'removed') return;
    if (!KEPT.has(String(event.query.queryKey[0]))) return;
    if (!timer) timer = setTimeout(save, 1000);
  });
  return () => {
    unsubscribe();
    if (timer) clearTimeout(timer);
  };
}

export function clearQueryCache() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing to clear */
  }
}
