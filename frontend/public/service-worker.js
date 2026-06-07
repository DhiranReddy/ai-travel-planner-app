/**
 * Service Worker for Offline Mode & PWA Support
 * Caches responses and enables offline-first functionality
 */

const CACHE_VERSION = 'v1';
const CACHE_NAMES = {
  static: `surfr-static-${CACHE_VERSION}`,
  dynamic: `surfr-dynamic-${CACHE_VERSION}`,
  api: `surfr-api-${CACHE_VERSION}`,
};

// Static assets to cache on install
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/favicon.ico',
  '/manifest.json',
  '/_next/static/chunks/main.js',
  '/_next/static/chunks/pages/_app.js',
];

// API routes that support offline mode
const OFFLINE_API_ROUTES = [
  '/api/trips',
  '/api/itineraries',
  '/api/expenses',
  '/api/packing-list',
];

// Install event: cache static assets
self.addEventListener('install', (event) => {
  console.log('[ServiceWorker] Installing...');
  event.waitUntil(
    caches.open(CACHE_NAMES.static).then((cache) => {
      console.log('[ServiceWorker] Caching static assets');
      return cache.addAll(STATIC_ASSETS.filter((asset) => {
        // Only cache assets that likely exist
        return !asset.includes('_next/static/chunks');
      }));
    })
  );
  self.skipWaiting();
});

// Activate event: clean up old caches
self.addEventListener('activate', (event) => {
  console.log('[ServiceWorker] Activating...');
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (
            !Object.values(CACHE_NAMES).includes(cacheName)
          ) {
            console.log('[ServiceWorker] Deleting old cache:', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// Fetch event: network-first with fallback to cache
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET requests
  if (request.method !== 'GET') {
    return;
  }

  // Skip WebSocket requests
  if (request.url.startsWith('ws://') || request.url.startsWith('wss://')) {
    return;
  }

  // API requests: network-first, cache as fallback
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          // Cache successful API responses
          if (response.status === 200) {
            const cache = caches.open(CACHE_NAMES.api);
            cache.then((c) => c.put(request, response.clone()));
          }
          return response;
        })
        .catch(() => {
          // Return cached response if network fails
          return caches.match(request).then((cached) => {
            if (cached) {
              console.log(`[ServiceWorker] Returning cached API: ${url.pathname}`);
              // Mark response as served from cache
              const headers = new Headers(cached.headers);
              headers.append('X-Served-From', 'offline-cache');
              return new Response(cached.body, {
                status: cached.status,
                statusText: cached.statusText,
                headers,
              });
            }
            return new Response(
              JSON.stringify({ error: 'Offline and no cached data available' }),
              { status: 503, headers: { 'Content-Type': 'application/json' } }
            );
          });
        })
    );
  }

  // Static assets: cache-first, network as fallback
  if (
    request.url.includes('/_next/') ||
    request.url.includes('/static/') ||
    request.url.endsWith('.woff2') ||
    request.url.endsWith('.woff') ||
    request.url.endsWith('.ttf')
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) {
          return cached;
        }
        return fetch(request).then((response) => {
          if (response.status === 200) {
            const cache = caches.open(CACHE_NAMES.static);
            cache.then((c) => c.put(request, response.clone()));
          }
          return response;
        });
      })
    );
  }

  // HTML pages: network-first
  if (request.headers.get('accept')?.includes('text/html')) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.status === 200) {
            const cache = caches.open(CACHE_NAMES.dynamic);
            cache.then((c) => c.put(request, response.clone()));
          }
          return response;
        })
        .catch(() => {
          return caches.match(request).catch(() => {
            // Return offline page if neither network nor cache available
            return caches.match('/offline.html');
          });
        })
    );
  }
});

// Message event: enable offline sync functionality
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SYNC_OFFLINE_UPDATES') {
    console.log('[ServiceWorker] Syncing offline updates...');
    syncOfflineUpdates();
  }
});

// Background sync for offline changes
async function syncOfflineUpdates() {
  try {
    const db = await openIndexedDB();
    const pendingUpdates = await getPendingUpdates(db);

    for (const update of pendingUpdates) {
      try {
        // Retry network request
        const response = await fetch(update.url, {
          method: update.method,
          headers: update.headers,
          body: update.body,
        });

        if (response.ok) {
          // Mark as synced
          await markUpdateSynced(db, update.id);
          console.log(`[ServiceWorker] Synced: ${update.url}`);
        }
      } catch (err) {
        console.error(`[ServiceWorker] Sync failed for ${update.url}:`, err);
      }
    }
  } catch (err) {
    console.error('[ServiceWorker] Sync error:', err);
  }
}

// IndexedDB helpers
function openIndexedDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('surfr-offline', 1);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains('pending-updates')) {
        db.createObjectStore('pending-updates', { keyPath: 'id', autoIncrement: true });
      }
    };
  });
}

async function getPendingUpdates(db) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('pending-updates', 'readonly');
    const store = transaction.objectStore('pending-updates');
    const request = store.getAll();
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

async function markUpdateSynced(db, id) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('pending-updates', 'readwrite');
    const store = transaction.objectStore('pending-updates');
    const request = store.delete(id);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve();
  });
}
