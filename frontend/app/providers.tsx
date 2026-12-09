'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { useEffect, useState } from 'react';
import { logger } from '@/lib/logger';
import { useOfflineMode } from '@/lib/useOfflineMode';
import { NativeAppBridge } from '@/components/NativeAppBridge';

export function Providers({ children }: { children: React.ReactNode }) {
  useOfflineMode();
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            refetchOnWindowFocus: false,
            retry: (failureCount, error: any) => {
              logger.warn('Query retry', {
                component: 'QueryClient',
                action: 'RETRY',
              }, {
                failureCount,
                error: error?.message,
              });
              return failureCount < 3;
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

  useEffect(() => {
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
      <NativeAppBridge />
      {children}
      <Toaster position="top-right" />
    </QueryClientProvider>
  );
}

