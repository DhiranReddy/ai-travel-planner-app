'use client';

/**
 * React Error Boundary Component for graceful error handling
 */

import React, { ReactNode, ReactElement } from 'react';
import { ErrorIcon, RefreshIcon } from './Icons';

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
    return { hasError: true };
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
  <div className="min-h-screen bg-gradient-to-br from-red-50 to-red-100 flex items-center justify-center p-4">
    <div className="bg-white rounded-lg shadow-xl p-8 max-w-md w-full text-center">
      <div className="text-6xl mb-4">⚠️</div>
      <h1 className="text-3xl font-bold text-red-600 mb-2">Something went wrong</h1>
      <p className="text-gray-600 mb-4">
        We encountered an unexpected error. Please try refreshing the page or contact support if the problem persists.
      </p>
      
      {process.env.NODE_ENV === 'development' && error && (
        <details className="mb-6 text-left bg-red-50 p-3 rounded text-sm text-red-700 border border-red-200">
          <summary className="font-semibold cursor-pointer">Error Details</summary>
          <pre className="mt-2 whitespace-pre-wrap break-words text-xs">{error.message}</pre>
        </details>
      )}

      <button
        onClick={retry}
        className="w-full bg-blue-500 text-white font-semibold py-2 px-4 rounded-lg hover:bg-blue-600 transition-colors mb-3"
      >
        Try Again
      </button>
      
      <a
        href="/"
        className="w-full block text-blue-500 hover:text-blue-600 font-semibold"
      >
        Go to Home
      </a>
    </div>
  </div>
);

const SectionErrorFallback: React.FC<FallbackProps> = ({ error, retry }) => (
  <div className="bg-amber-50 border-l-4 border-amber-500 p-6 rounded-lg my-4">
    <div className="flex items-start gap-3">
      <span className="text-2xl flex-shrink-0">⚠️</span>
      <div className="flex-1">
        <h3 className="font-bold text-amber-900 mb-1">Unable to load this section</h3>
        <p className="text-amber-800 text-sm mb-4">
          This part of the page encountered an error. Try refreshing or contact support.
        </p>
        
        {process.env.NODE_ENV === 'development' && error && (
          <details className="text-left bg-white p-2 rounded text-xs text-gray-600 border border-amber-200 mb-3">
            <summary className="font-semibold cursor-pointer">Error Details</summary>
            <pre className="mt-2 whitespace-pre-wrap text-amber-700">{error.message}</pre>
          </details>
        )}

        <button
          onClick={retry}
          className="px-4 py-2 bg-amber-500 text-white rounded hover:bg-amber-600 transition-colors text-sm font-semibold"
        >
          Retry
        </button>
      </div>
    </div>
  </div>
);

const ComponentErrorFallback: React.FC<FallbackProps> = ({ error, retry }) => (
  <div className="bg-red-50 border border-red-200 rounded-lg p-4 inline-block">
    <p className="text-red-700 font-semibold text-sm mb-2">❌ Component Error</p>
    {process.env.NODE_ENV === 'development' && error && (
      <p className="text-red-600 text-xs mb-3 bg-white p-2 rounded border border-red-200">
        {error.message}
      </p>
    )}
    <button
      onClick={retry}
      className="text-xs px-3 py-1 bg-red-600 text-white rounded hover:bg-red-700 transition-colors"
    >
      Retry
    </button>
  </div>
);

export default ErrorBoundary;
