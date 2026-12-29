'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster, toast } from 'sonner';
import { ConfirmProvider } from '@/components/ui/confirm-dialog';
import { useEffect, useLayoutEffect, useState } from 'react';
import { persistQueryCache, restoreQueryCache } from '@/lib/query-persist';
import { logger } from '@/lib/logger';
import { initErrorTracking } from '@/lib/error-tracking';
import { useOfflineMode } from '@/lib/useOfflineMode';
import { NativeAppBridge } from '@/components/NativeAppBridge';
import '@/lib/install-prompt';
import { Analytics, type BeforeSendEvent } from '@vercel/analytics/next';

// Page views go to Vercel without query strings (reset/verify tokens) or share/invite tokens.
const TOKEN_PATH = /^\/(shared|invitations|passport\/share)\/[^/]+/;
const scrubUrl = (event: BeforeSendEvent): BeforeSendEvent => {
  const url = new URL(event.url);
  return { ...event, url: url.origin + url.pathname.replace(TOKEN_PATH, '/$1/[token]') };
};

// Errors stay up long enough to read (and act on); successes still clear quickly.
const showError = toast.error;
toast.error = ((message, data) => showError(message, { duration: 10000, ...data })) as typeof toast.error;

export function Providers({ children }: { children: React.ReactNode }) {
  useOfflineMode();
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            refetchOnWindowFocus: false,
            // Retry only what can succeed on a second try: no response, or a server error.
            // A 404 or 403 is an answer; retrying it just delays "not found" by seconds.
            retry: (failureCount, error: any) => {
              const status: number | undefined = error?.response?.status;
              return failureCount < 2 && (status === undefined || status >= 500);
            },
          },
          mutations: {
            onError: (error: any) => {
              logger.error('Mutation error', {
                component: 'QueryClient',
                action: 'MUTATION_ERROR',
              }, error);
            },
          },
        },
      })
  );

  // Last visit's profile, trips and photos draw the first screen; the queries refresh them.
  useLayoutEffect(() => {
    restoreQueryCache(queryClient);
    return persistQueryCache(queryClient);
  }, [queryClient]);

  useEffect(() => {
    void initErrorTracking();
    logger.info('WandrAI App initialized', {
      component: 'Providers',
      action: 'APP_INIT',
    });

    logger.debug('Environment', {
      component: 'Providers',
      action: 'ENV_INFO',
    }, {
      nodeEnv: process.env.NODE_ENV,
      apiUrl: process.env.NEXT_PUBLIC_API_URL,
    });

    // Log when page becomes visible/hidden
    const handleVisibilityChange = () => {
      if (document.hidden) {
        logger.debug('Page hidden', {
          component: 'Providers',
          action: 'PAGE_HIDDEN',
        });
      } else {
        logger.debug('Page visible', {
          component: 'Providers',
          action: 'PAGE_VISIBLE',
        });
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Log when user is online/offline
    const handleOnline = () => {
      logger.success('Connection restored', {
        component: 'Providers',
        action: 'ONLINE',
      });
    };

    const handleOffline = () => {
      logger.warn('Connection lost', {
        component: 'Providers',
        action: 'OFFLINE',
      });
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Log unhandled errors
    const handleError = (event: ErrorEvent) => {
      logger.error('Unhandled error', {
        component: 'Providers',
        action: 'UNHANDLED_ERROR',
      }, {
        message: event.message,
        filename: event.filename,
        lineno: event.lineno,
        colno: event.colno,
        error: event.error,
      });
    };

    window.addEventListener('error', handleError);

    // Log unhandled promise rejections
    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      logger.error('Unhandled promise rejection', {
        component: 'Providers',
        action: 'UNHANDLED_REJECTION',
      }, {
        reason: event.reason,
      });
    };

    window.addEventListener('unhandledrejection', handleUnhandledRejection);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('error', handleError);
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
      
      logger.debug('Providers cleanup', {
        component: 'Providers',
        action: 'CLEANUP',
      });
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <ConfirmProvider>
        <NativeAppBridge />
        <Analytics beforeSend={scrubUrl} />
        {children}
        <Toaster position="top-right" closeButton containerAriaLabel="Notifications" mobileOffset={{ top: "calc(env(safe-area-inset-top, 0px) + 8px)", left: 12, right: 12 }} />
      </ConfirmProvider>
    </QueryClientProvider>
  );
}

