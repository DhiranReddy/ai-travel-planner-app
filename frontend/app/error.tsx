'use client';

import { useEffect } from 'react';
import { AlertTriangle } from 'lucide-react';
import { logger } from '@/lib/logger';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    logger.error('Application error', { component: 'ErrorBoundary' }, error);
  }, [error]);

  return (
    <div className="min-h-screen bg-fog flex items-center justify-center px-4">
      <div className="max-w-md w-full text-center">
        <div className="mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-red-50 rounded-2xl mb-6">
            <AlertTriangle className="w-8 h-8 text-red-600" />
          </div>
          <h1 className="text-3xl font-semibold text-neutral-950 mb-4">Oops</h1>
          <h2 className="text-xl font-semibold text-neutral-950 mb-2">Something went wrong</h2>
          <p className="text-neutral-500 mb-8">
            We encountered an unexpected error. Please try again.
          </p>
          {process.env.NODE_ENV === 'development' && (
            <div className="bg-white/70 border border-red-100 rounded-xl p-4 mb-6 text-left">
              <p className="text-sm text-red-700 font-mono break-words">
                {error.message}
              </p>
            </div>
          )}
        </div>
        
        <button
          onClick={reset}
          className="w-full bg-neutral-950 text-fog px-8 py-3 rounded-full font-medium hover:bg-neutral-800 transition-colors"
        >
          Try Again
        </button>
      </div>
    </div>
  );
}
