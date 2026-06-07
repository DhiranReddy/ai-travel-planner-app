'use client';

/**
 * Standardized loading state components for consistent UX across the app
 */

import React from 'react';

interface LoadingSpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  variant?: 'primary' | 'secondary' | 'success' | 'warning' | 'danger';
  label?: string;
  fullScreen?: boolean;
}

/**
 * Loading spinner component
 */
export const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({
  size = 'md',
  variant = 'primary',
  label,
  fullScreen = false
}) => {
  const sizeClasses = {
    sm: 'h-6 w-6',
    md: 'h-12 w-12',
    lg: 'h-16 w-16'
  };

  const colorClasses = {
    primary: 'border-b-blue-500',
    secondary: 'border-b-gray-500',
    success: 'border-b-green-500',
    warning: 'border-b-amber-500',
    danger: 'border-b-red-500'
  };

  const containerClass = fullScreen
    ? 'fixed inset-0 flex items-center justify-center bg-white/80 backdrop-blur-sm z-50'
    : 'flex flex-col items-center justify-center gap-3';

  return (
    <div className={containerClass}>
      <div
        className={`
          animate-spin rounded-full border-4 border-gray-200
          ${sizeClasses[size]}
          ${colorClasses[variant]}
        `}
        role="status"
        aria-label={label || 'Loading'}
      />
      {label && (
        <p className="text-gray-600 text-sm font-medium">{label}</p>
      )}
    </div>
  );
};

/**
 * Skeleton loading component
 */
export const Skeleton: React.FC<{
  width?: string;
  height?: string;
  rounded?: boolean;
  count?: number;
  className?: string;
}> = ({ width = '100%', height = '1rem', rounded = false, count = 1, className = '' }) => (
  <>
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className={`
          animate-pulse bg-gradient-to-r from-gray-200 via-gray-100 to-gray-200
          ${rounded ? 'rounded-lg' : 'rounded'}
          ${className}
          ${count > 1 ? 'mb-3' : ''}
        `}
        style={{ width, height }}
        aria-label="Loading skeleton"
      />
    ))}
  </>
);

/**
 * Skeleton card for loading list items
 */
export const SkeletonCard: React.FC<{ count?: number }> = ({ count = 1 }) => (
  <>
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="bg-white rounded-lg border border-gray-100 p-4 mb-4">
        <div className="flex items-start gap-4">
          <Skeleton width="48px" height="48px" rounded />
          <div className="flex-1 space-y-3">
            <Skeleton width="60%" height="1.25rem" />
            <Skeleton width="40%" height="1rem" />
            <Skeleton width="80%" height="1rem" />
          </div>
        </div>
      </div>
    ))}
  </>
);

/**
 * Loading overlay component
 */
export const LoadingOverlay: React.FC<{ isLoading: boolean }> = ({ isLoading }) => {
  if (!isLoading) return null;

  return (
    <div className="absolute inset-0 bg-white/50 backdrop-blur-sm flex items-center justify-center z-40 rounded-lg">
      <LoadingSpinner />
    </div>
  );
};

/**
 * Progress bar component
 */
export const ProgressBar: React.FC<{
  progress: number;
  label?: string;
  showLabel?: boolean;
}> = ({ progress, label, showLabel = true }) => {
  const percentage = Math.max(0, Math.min(100, progress));

  return (
    <div className="w-full">
      <div className="flex justify-between items-center mb-2">
        <span className="text-sm font-medium text-gray-700">{label}</span>
        {showLabel && (
          <span className="text-sm text-gray-600">{Math.round(percentage)}%</span>
        )}
      </div>
      <div className="w-full bg-gray-200 rounded-full h-2.5 overflow-hidden">
        <div
          className="bg-gradient-to-r from-blue-500 to-blue-600 h-full transition-all duration-300 ease-out"
          style={{ width: `${percentage}%` }}
          role="progressbar"
          aria-valuenow={percentage}
          aria-valuemin={0}
          aria-valuemax={100}
        />
      </div>
    </div>
  );
};

/**
 * Lazy component wrapper for code splitting
 */
export const LazyLoad: React.FC<{
  children: React.ReactNode;
  fallback?: React.ReactNode;
  onLoad?: () => void;
}> = ({ children, fallback = <LoadingSpinner />, onLoad }) => {
  React.useEffect(() => {
    onLoad?.();
  }, [onLoad]);

  return (
    <React.Suspense fallback={fallback}>
      {children}
    </React.Suspense>
  );
};

/**
 * Hook for managing loading states
 */
export const useLoadingState = (initialState = false) => {
  const [isLoading, setIsLoading] = React.useState(initialState);

  const startLoading = React.useCallback(() => setIsLoading(true), []);
  const stopLoading = React.useCallback(() => setIsLoading(false), []);
  const toggle = React.useCallback(() => setIsLoading(prev => !prev), []);

  const withLoading = React.useCallback(
    async <T,>(promise: Promise<T>): Promise<T> => {
      startLoading();
      try {
        return await promise;
      } finally {
        stopLoading();
      }
    },
    [startLoading, stopLoading]
  );

  return {
    isLoading,
    setIsLoading,
    startLoading,
    stopLoading,
    toggle,
    withLoading
  };
};

/**
 * Hook for managing async operations
 */
export const useAsync = <T, E = string>(
  asyncFunction: () => Promise<T>,
  immediate = true
) => {
  const [status, setStatus] = React.useState<'idle' | 'pending' | 'success' | 'error'>('idle');
  const [data, setData] = React.useState<T | null>(null);
  const [error, setError] = React.useState<E | null>(null);

  const execute = React.useCallback(async () => {
    setStatus('pending');
    setData(null);
    setError(null);

    try {
      const response = await asyncFunction();
      setData(response);
      setStatus('success');
      return response;
    } catch (error) {
      setError(error as E);
      setStatus('error');
      throw error;
    }
  }, [asyncFunction]);

  React.useEffect(() => {
    if (immediate) {
      execute();
    }
  }, [execute, immediate]);

  return { execute, status, data, error };
};

export default {
  LoadingSpinner,
  Skeleton,
  SkeletonCard,
  LoadingOverlay,
  ProgressBar,
  LazyLoad,
  useLoadingState,
  useAsync
};
