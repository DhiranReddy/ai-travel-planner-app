'use client';

/**
 * React Error Boundary Component for graceful error handling
 */

import React, { ReactNode, ReactElement } from 'react';
import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: (error: Error, retry: () => void) => ReactElement;
  onError?: (error: Error, errorInfo: React.ErrorInfo) => void;
  boundary?: 'page' | 'section' | 'component';
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  errorInfo: React.ErrorInfo | null;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    this.setState({
      error,
      errorInfo
    });

    // Call onError callback if provided
    this.props.onError?.(error, errorInfo);

    // Log error to console in development
    if (process.env.NODE_ENV === 'development') {
      console.error('Error caught by boundary:', error);
      console.error('Error info:', errorInfo);
    }
  }

  handleRetry = () => {
    this.setState({
      hasError: false,
      error: null,
      errorInfo: null
    });
  };

  render() {
    if (this.state.hasError) {
      // Use custom fallback if provided
      if (this.props.fallback) {
        return this.props.fallback(this.state.error!, this.handleRetry);
      }

      // Default error UI based on boundary type
      const boundary = this.props.boundary || 'component';
      
      if (boundary === 'page') {
        return <PageErrorFallback error={this.state.error} retry={this.handleRetry} />;
      } else if (boundary === 'section') {
        return <SectionErrorFallback error={this.state.error} retry={this.handleRetry} />;
      } else {
        return <ComponentErrorFallback error={this.state.error} retry={this.handleRetry} />;
      }
    }

    return this.props.children;
  }
}

interface FallbackProps {
  error: Error | null;
  retry: () => void;
}

const PageErrorFallback: React.FC<FallbackProps> = ({ error, retry }) => (
  <div className="min-h-screen bg-fog flex items-center justify-center p-4">
    <div className="bg-fog border border-neutral-200 rounded-2xl p-8 max-w-md w-full text-center shadow-[0_18px_50px_rgba(87,72,53,0.10)]">
      <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-xl bg-red-50">
        <AlertTriangle className="h-7 w-7 text-red-600" />
      </div>
      <h1 className="text-2xl font-semibold text-neutral-950 mb-2">Something went wrong</h1>
      <p className="text-neutral-500 text-sm mb-5">
        We encountered an unexpected error. Please try refreshing the page or contact support if the problem persists.
      </p>
      
      {process.env.NODE_ENV === 'development' && error && (
        <details className="mb-6 text-left bg-white/70 p-3 rounded-xl text-sm text-red-700 border border-red-100">
          <summary className="font-semibold cursor-pointer">Error Details</summary>
          <pre className="mt-2 whitespace-pre-wrap break-words text-xs">{error.message}</pre>
        </details>
      )}

      <button
        onClick={retry}
        className="w-full bg-neutral-950 text-fog font-medium py-3 px-4 rounded-full hover:bg-neutral-800 transition-colors mb-3"
      >
        Try Again
      </button>
      
      <Link
        href="/"
        className="w-full block text-neutral-500 hover:text-neutral-950 text-sm font-medium"
      >
        Go to Home
      </Link>
    </div>
  </div>
);

const SectionErrorFallback: React.FC<FallbackProps> = ({ error, retry }) => (
  <div className="bg-amber-50 border border-amber-100 p-6 rounded-2xl my-4">
    <div className="flex items-start gap-3">
      <AlertTriangle className="h-5 w-5 flex-shrink-0 text-amber-600" />
      <div className="flex-1">
        <h3 className="font-semibold text-neutral-950 mb-1">Unable to load this section</h3>
        <p className="text-neutral-600 text-sm mb-4">
          This part of the page encountered an error. Try refreshing or contact support.
        </p>
        
        {process.env.NODE_ENV === 'development' && error && (
          <details className="text-left bg-white/70 p-3 rounded-xl text-xs text-amber-900 border border-amber-100 mb-3">
            <summary className="font-semibold cursor-pointer">Error Details</summary>
            <pre className="mt-2 whitespace-pre-wrap">{error.message}</pre>
          </details>
        )}

        <button
          onClick={retry}
          className="px-4 py-2 bg-neutral-950 text-fog rounded-full hover:bg-neutral-800 transition-colors text-sm font-medium"
        >
          Retry
        </button>
      </div>
    </div>
  </div>
);

const ComponentErrorFallback: React.FC<FallbackProps> = ({ error, retry }) => (
  <div className="bg-red-50 border border-red-100 rounded-xl p-4 inline-block">
    <p className="text-red-700 font-semibold text-sm mb-2">Component error</p>
    {process.env.NODE_ENV === 'development' && error && (
      <p className="text-red-700 text-xs mb-3 bg-white/70 p-2 rounded-lg border border-red-100">
        {error.message}
      </p>
    )}
    <button
      onClick={retry}
      className="text-xs px-3 py-1.5 bg-neutral-950 text-fog rounded-full hover:bg-neutral-800 transition-colors"
    >
      Retry
    </button>
  </div>
);

export default ErrorBoundary;
