import axios, { AxiosInstance, AxiosResponse, AxiosError } from 'axios';
import { logger } from './logger';
import { clearQueryCache } from './query-persist';
import { clearNativeTokens, getNativeAccessToken, getNativeRefreshToken, isNativeApp, storeNativeTokens } from './native-auth';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
// AI-backed endpoints wait on model inference (backend allows 120s), plus up to ~60s for a
// sleeping Render free-plan API to wake.
export const AI_REQUEST_TIMEOUT_MS = 200_000;

// Pages a signed-out visitor may stay on when a request comes back 401.
const PUBLIC_PATHS = ['/login', '/register', '/forgot-password', '/reset-password', '/verify-email', '/shared/', '/invitations/', '/passport/share/'];
export const isPublicPath = (path: string) => path === '/' || PUBLIC_PATHS.some((p) => path.startsWith(p));

let refreshPromise: Promise<void> | null = null;

const refreshSession = async (): Promise<void> => {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const nativeRefreshToken = await getNativeRefreshToken();
      const refreshResponse = await apiClient.post(
        '/auth/refresh',
        nativeRefreshToken ? { refresh_token: nativeRefreshToken } : undefined,
        { skipAuthRefresh: true },
      );
      await storeNativeTokens(refreshResponse.data.access_token, refreshResponse.data.refresh_token);
    })().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
};

const readCookie = (name: string): string | null => {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.split('; ').find((item) => item.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.substring(name.length + 1)) : null;
};

// Create axios instance
const apiClient: AxiosInstance = axios.create({
  baseURL: API_URL,
  withCredentials: true,
  // Render's free plan wakes a sleeping API in up to about a minute.
  timeout: 90_000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor - adds auth token and logs requests
apiClient.interceptors.request.use(
  async (config) => {
    const startTime = Date.now();
    config.metadata = { startTime };

    // Browser sessions use HttpOnly cookies. Native clients may provide a bearer token.
    const csrfToken = readCookie('csrf_token');
    if (csrfToken && ['post', 'put', 'patch', 'delete'].includes(config.method?.toLowerCase() || '')) {
      config.headers['X-CSRF-Token'] = csrfToken;
    }
    if (isNativeApp()) {
      config.headers['X-Client-Platform'] = CapacitorPlatform();
      const accessToken = await getNativeAccessToken();
      if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
    }

    // Log request
    logger.apiRequest(
      config.method?.toUpperCase() || 'GET',
      config.url || '',
      {
        component: 'ApiClient',
      }
    );

    logger.debug('Request details', {
      component: 'ApiClient',
      action: 'REQUEST_DETAILS',
    }, {
      method: config.method,
      url: config.url,
      params: config.params,
      data: config.data,
    });

    return config;
  },
  (error) => {
    logger.error('Request interceptor error', {
      component: 'ApiClient',
      action: 'REQUEST_ERROR',
    }, error);
    return Promise.reject(error);
  }
);

// Response interceptor - logs responses and handles errors
apiClient.interceptors.response.use(
  (response: AxiosResponse) => {
    const { config, status, data } = response;
    const duration = Date.now() - (config.metadata?.startTime || 0);

    // Log successful response
    logger.apiResponse(
      config.method?.toUpperCase() || 'GET',
      config.url || '',
      status,
      duration,
      {
        component: 'ApiClient',
      }
    );

    logger.debug('Response data', {
      component: 'ApiClient',
      action: 'RESPONSE_DATA',
    }, data);

    return response;
  },
  async (error: AxiosError) => {
    const { config, response } = error;
    const duration = config?.metadata?.startTime 
      ? Date.now() - config.metadata.startTime 
      : 0;

    if (response) {
      // Server responded with error status
      const { status, data } = response;
      
      // A 4xx is an answer (session expired and refreshed below, not found, "answer the
      // questionnaire first"), so it is a warning. Only server faults reach error tracking.
      const log = status >= 500 ? logger.error.bind(logger) : logger.warn.bind(logger);
      log(`← ✗ ${config?.method?.toUpperCase() || 'GET'} ${config?.url || ''} failed (${status})`, {
        component: 'ApiClient',
        action: 'API_ERROR',
      }, {
        status,
        data,
        duration,
      });

      // Handle specific error codes
      if (status === 401 && config && !config._retry && !config.skipAuthRefresh && config.url !== '/auth/refresh') {
        config._retry = true;
        try {
          await refreshSession();
          return apiClient(config);
        } catch (refreshError) {
          // Offline or timed out: keep the session (and native tokens) and let the caller retry.
          // Only a refresh the server rejects falls through to signing out below.
          if (!(refreshError as AxiosError).response) return Promise.reject(error);
        }
      }

      if (status === 401) {
        logger.warn('Unauthorized - clearing local user cache', {
          component: 'ApiClient',
          action: 'UNAUTHORIZED',
        });
        
        if (typeof window !== 'undefined') {
          localStorage.removeItem('user');
          clearQueryCache();
          await clearNativeTokens();
          // Full reload on purpose: drops all in-memory state of the signed-out session.
          if (!isPublicPath(window.location.pathname)) window.location.assign(new URL('/login', window.location.origin).href);
        }
      }
    } else if (error.request) {
      // Request made but no response received
      logger.error('No response from server', {
        component: 'ApiClient',
        action: 'NO_RESPONSE',
      }, {
        url: config?.url,
        timeout: config?.timeout,
      });
    } else {
      // Error setting up the request
      logger.error('Request setup error', {
        component: 'ApiClient',
        action: 'SETUP_ERROR',
      }, error.message);
    }

    return Promise.reject(error);
  }
);

// Helper function to handle API errors
export const handleApiError = (error: any, context?: string) => {
  logger.error(`API call failed${context ? ` in ${context}` : ''}`, {
    component: 'ApiClient',
    action: 'API_CALL_FAILED',
  }, error);

  if (error.response?.data?.detail) {
    return error.response.data.detail;
  }
  
  if (error.message) {
    return error.message;
  }
  
  return 'An unexpected error occurred';
};

export default apiClient;

function CapacitorPlatform(): string {
  if (!isNativeApp()) return 'web';
  return navigator.userAgent.toLowerCase().includes('android') ? 'android' : 'ios';
}

// Type augmentation for metadata
declare module 'axios' {
  export interface AxiosRequestConfig {
    metadata?: {
      startTime?: number;
    };
    _retry?: boolean;
    skipAuthRefresh?: boolean;
  }
}
