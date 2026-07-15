import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse, AxiosError } from 'axios';
import { logger } from './logger';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

// Create axios instance
const apiClient: AxiosInstance = axios.create({
  baseURL: API_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor - adds auth token and logs requests
apiClient.interceptors.request.use(
  (config) => {
    const startTime = Date.now();
    config.metadata = { startTime };

    // Add auth token if available
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
      logger.debug('Added auth token to request', {
        component: 'ApiClient',
        action: 'AUTH_TOKEN_ADDED',
      });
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
  (error: AxiosError) => {
    const { config, response } = error;
    const duration = config?.metadata?.startTime 
      ? Date.now() - config.metadata.startTime 
      : 0;

    if (response) {
      // Server responded with error status
      const { status, data } = response;
      
      logger.apiError(
        config?.method?.toUpperCase() || 'GET',
        config?.url || '',
        error,
        {
          component: 'ApiClient',
        }
      );

      logger.error(`API Error ${status}`, {
        component: 'ApiClient',
        action: 'API_ERROR',
      }, {
        status,
        data,
        duration,
      });

      // Handle specific error codes
      if (status === 401) {
        logger.warn('Unauthorized - clearing auth token', {
          component: 'ApiClient',
          action: 'UNAUTHORIZED',
        });
        
        if (typeof window !== 'undefined') {
          localStorage.removeItem('auth_token');
          localStorage.removeItem('user');
          window.location.href = '/login';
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

// Type augmentation for metadata
declare module 'axios' {
  export interface AxiosRequestConfig {
    metadata?: {
      startTime?: number;
    };
  }
}
