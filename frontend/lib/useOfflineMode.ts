/**
 * useOfflineMode Hook
 * Registers service worker and tracks online/offline status
 */

import { useEffect, useState, useSyncExternalStore } from 'react';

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

    return () => {
      cancelled = true;
      if (updateInterval) clearInterval(updateInterval);
    };
  }, []);

  // Get offline indicator message
  const getOfflineMessage = () => {
    if (!isOnline) {
      return "You're offline. Pages you've opened stay readable; changes need a connection.";
    }
    return null;
  };

  return {
    isOnline,
    swRegistered,
    getOfflineMessage,
  };
};
