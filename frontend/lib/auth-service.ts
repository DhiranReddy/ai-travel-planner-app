import apiClient, { handleApiError } from './api-client';
import { logger } from './logger';

export interface RegisterData {
  email: string;
  password: string;
  name: string;
}

export interface LoginData {
  email: string;
  password: string;
}

export interface User {
  id: string;
  email: string;
  name: string;
  phone?: string;
  avatar_url?: string;
  currency_preference: string;
  is_active: boolean;
  is_verified: boolean;
  created_at: string;
  last_login?: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

class AuthService {
  async register(data: RegisterData): Promise<AuthResponse> {
    logger.info('Registering new user', { component: 'AuthService', action: 'REGISTER' });
    
    try {
      const response = await apiClient.post<AuthResponse>('/auth/register', data);
      const { access_token, user } = response.data;
      
      // Store token and user
      localStorage.setItem('auth_token', access_token);
      localStorage.setItem('user', JSON.stringify(user));
      
      logger.success('Registration successful', { component: 'AuthService', userId: user.id });
      return response.data;
    } catch (error: any) {
      logger.error('Registration failed', { component: 'AuthService' }, error);
      throw error;
    }
  }

  async login(data: LoginData): Promise<AuthResponse> {
    logger.info('Logging in user', { component: 'AuthService', action: 'LOGIN' });
    
    try {
      const response = await apiClient.post<AuthResponse>('/auth/login', data);
      const { access_token, user } = response.data;
      
      // Store token and user
      localStorage.setItem('auth_token', access_token);
      localStorage.setItem('user', JSON.stringify(user));
      
      logger.success('Login successful', { component: 'AuthService', userId: user.id });
      return response.data;
    } catch (error: any) {
      logger.error('Login failed', { component: 'AuthService' }, error);
      throw error;
    }
  }

  async logout(): Promise<void> {
    logger.info('Logging out user', { component: 'AuthService', action: 'LOGOUT' });
    
    localStorage.removeItem('auth_token');
    localStorage.removeItem('user');
    
    logger.success('Logout successful', { component: 'AuthService' });
  }

  async getCurrentUser(): Promise<User> {
    logger.debug('Fetching current user', { component: 'AuthService', action: 'GET_CURRENT_USER' });
    
    try {
      const response = await apiClient.get<User>('/auth/me');
      logger.success('Current user fetched', { component: 'AuthService' });
      return response.data;
    } catch (error: any) {
      logger.error('Failed to fetch current user', { component: 'AuthService' }, error);
      throw error;
    }
  }

  async updateProfile(data: { name?: string; phone?: string; avatar_url?: string; currency_preference?: string }): Promise<User> {
    logger.info('Updating user profile', { component: 'AuthService', action: 'UPDATE_PROFILE' });

    try {
      const response = await apiClient.put<User>('/auth/me', data);
      // Refresh stored user
      localStorage.setItem('user', JSON.stringify(response.data));
      logger.success('Profile updated', { component: 'AuthService' });
      return response.data;
    } catch (error: any) {
      logger.error('Failed to update profile', { component: 'AuthService' }, error);
      throw error;
    }
  }

  async changePassword(data: { current_password: string; new_password: string }): Promise<void> {
    logger.info('Changing password', { component: 'AuthService', action: 'CHANGE_PASSWORD' });

    try {
      await apiClient.post('/auth/change-password', data);
      logger.success('Password changed', { component: 'AuthService' });
    } catch (error: any) {
      logger.error('Failed to change password', { component: 'AuthService' }, error);
      throw error;
    }
  }

  async sendVerificationEmail(): Promise<void> {
    try {
      await apiClient.post('/auth/send-verification-email');
    } catch (error: any) {
      logger.error('Failed to send verification email', { component: 'AuthService' }, error);
      throw error;
    }
  }

  async verifyEmail(token: string): Promise<void> {
    try {
      await apiClient.post('/auth/verify-email', null, {
        params: { token },
      });
    } catch (error: any) {
      logger.error('Failed to verify email', { component: 'AuthService' }, error);
      throw error;
    }
  }

  async forgotPassword(email: string): Promise<void> {
    try {
      await apiClient.post('/auth/forgot-password', { email });
    } catch (error: any) {
      logger.error('Forgot password request failed', { component: 'AuthService' }, error);
      throw error;
    }
  }

  async resetPassword(token: string, new_password: string): Promise<void> {
    try {
      await apiClient.post('/auth/reset-password', { token, new_password });
    } catch (error: any) {
      logger.error('Reset password failed', { component: 'AuthService' }, error);
      throw error;
    }
  }

  getStoredUser(): User | null {
    const userStr = localStorage.getItem('user');
    if (userStr) {
      try {
        return JSON.parse(userStr);
      } catch (error) {
        logger.error('Failed to parse stored user', { component: 'AuthService' }, error);
        return null;
      }
    }
    return null;
  }

  isAuthenticated(): boolean {
    return !!localStorage.getItem('auth_token');
  }
}

export const authService = new AuthService();
