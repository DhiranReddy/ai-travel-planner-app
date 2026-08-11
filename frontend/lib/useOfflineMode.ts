/**
 * useOfflineMode Hook
 * Registers service worker and tracks online/offline status
 */

import { useEffect, useState } from 'react';

export const useOfflineMode = () => {
  const [isOnline, setIsOnline] = useState(true);
  const [swRegistered, setSwRegistered] = useState(false);
  const [pendingUpdates, setPendingUpdates] = useState(0);

  // Register service worker and set up offline detection
  useEffect(() => {
    // Set initial online status
    setIsOnline(navigator.onLine);

    // Register service worker if supported
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/service-worker.js', { scope: '/' })
        .then((registration) => {
          console.log('✓ Service Worker registered:', registration.scope);
          setSwRegistered(true);

          // Check for updates periodically
          const interval = setInterval(() => {
            registration.update();
          }, 60000); // Check every minute

          return () => clearInterval(interval);
        })
        .catch((error) => {
          console.warn('✗ Service Worker registration failed:', error);
        });
    }

    // Listen for online/offline events
    window.addEventListener('online', () => {
      console.log('✓ Coming online');
      setIsOnline(true);
      syncOfflineUpdates();
    });

    window.addEventListener('offline', () => {
      console.log('✗ Going offline');
      setIsOnline(false);
    });

    return () => {
      window.removeEventListener('online', () => {});
      window.removeEventListener('offline', () => {});
    };
  }, []);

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

  // Trigger sync of offline updates
  const syncOfflineUpdates = () => {
    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({
        type: 'SYNC_OFFLINE_UPDATES',
      });
      setPendingUpdates(0);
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
