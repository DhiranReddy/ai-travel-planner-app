/**
 * useOfflineMode Hook
 * Registers service worker and tracks online/offline status
 */

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

const subscribeToNetwork = (callback: () => void) => {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
};

const getOnlineSnapshot = () => navigator.onLine;
const getOnlineServerSnapshot = () => true;

export const useOfflineMode = () => {
  const isOnline = useSyncExternalStore(subscribeToNetwork, getOnlineSnapshot, getOnlineServerSnapshot);
  const [swRegistered, setSwRegistered] = useState(false);
  const [pendingUpdates, setPendingUpdates] = useState(0);

  const syncOfflineUpdates = useCallback(() => {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({ type: 'SYNC_OFFLINE_UPDATES' });
      setPendingUpdates(0);
    }
  }, []);

  // Register service worker and set up offline detection
  useEffect(() => {
    // Register service worker if supported
    let updateInterval: ReturnType<typeof setInterval> | undefined;
    let cancelled = false;

    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker
        .register('/service-worker.js', { scope: '/' })
        .then((registration) => {
          if (cancelled) return;
          setSwRegistered(true);

          // Check for updates periodically
          updateInterval = setInterval(() => {
            registration.update();
          }, 60 * 60 * 1000);
        })
        .catch((error) => {
          if (process.env.NODE_ENV === 'development') console.warn('Service worker registration failed', error);
        });
    }

    const handleOnline = () => syncOfflineUpdates();
    window.addEventListener('online', handleOnline);

    return () => {
      cancelled = true;
      if (updateInterval) clearInterval(updateInterval);
      window.removeEventListener('online', handleOnline);
    };
  }, [syncOfflineUpdates]);

  // Queue an update for offline sync
  const queueOfflineUpdate = (url: string, method = 'POST', body?: unknown) => {
    if ('indexedDB' in window) {
      const request = indexedDB.open('surfr-offline', 1);

      request.onsuccess = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        const transaction = db.transaction('pending-updates', 'readwrite');
        const store = transaction.objectStore('pending-updates');

        store.add({
          url,
          method,
          body: JSON.stringify(body),
          headers: { 'Content-Type': 'application/json' },
          timestamp: new Date().toISOString(),
          synced: false,
        });

        setPendingUpdates((prev) => prev + 1);
      };

      request.onerror = () => {
        console.error('Failed to queue offline update');
      };
    }
  };

  // Get offline indicator message
  const getOfflineMessage = () => {
    if (!isOnline) {
      return `Offline mode enabled. ${pendingUpdates > 0 ? `${pendingUpdates} pending update(s).` : 'Changes will sync when online.'}`;
    }
    return null;
  };

  return {
    isOnline,
    swRegistered,
    pendingUpdates,
    queueOfflineUpdate,
    syncOfflineUpdates,
    getOfflineMessage,
  };
};
