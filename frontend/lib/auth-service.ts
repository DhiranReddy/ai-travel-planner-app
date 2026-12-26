import apiClient from './api-client';
import { logger } from './logger';
import { clearQueryCache } from './query-persist';
import { clearNativeTokens, getNativeRefreshToken, isNativeApp, storeNativeTokens } from './native-auth';

export interface RegisterData {
  email: string;
  password: string;
  name: string;
  hometown: string;
}

export interface Hometown {
  label: string;
  city: string;
  country: string;
  verified: boolean;
  verified_via?: 'photo' | 'selfie' | null;
  verified_at?: string | null;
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
  hometown?: Hometown | null;
  /** False for accounts made with Google until a password is set. */
  has_password?: boolean;
}

export interface AuthResponse {
  access_token?: string;
  refresh_token?: string;
  token_type: string;
  user: User;
}

export interface AuthSession {
  id: string;
  created_at: string;
  expires_at: string;
  user_agent?: string;
  ip_address?: string;
  current: boolean;
}

/** Set once someone has signed in on this device; the phone welcome screen is for newcomers. */
export const SIGNED_IN_BEFORE_KEY = 'wandrai.signedInBefore';

class AuthService {
  async register(data: RegisterData): Promise<AuthResponse> {
    logger.info('Registering new user', { component: 'AuthService', action: 'REGISTER' });
    
    try {
      const response = await apiClient.post<AuthResponse>('/auth/register', data);
      const { user } = response.data;
      await storeNativeTokens(response.data.access_token, response.data.refresh_token);
      
      // The browser credential is an HttpOnly cookie; only cache display data here.
      localStorage.setItem('user', JSON.stringify(user));
      localStorage.setItem(SIGNED_IN_BEFORE_KEY, '1');
      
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
      const { user } = response.data;
      await storeNativeTokens(response.data.access_token, response.data.refresh_token);
      
      // The browser credential is an HttpOnly cookie; only cache display data here.
      localStorage.setItem('user', JSON.stringify(user));
      localStorage.setItem(SIGNED_IN_BEFORE_KEY, '1');
      
      logger.success('Login successful', { component: 'AuthService', userId: user.id });
      return response.data;
    } catch (error: any) {
      logger.error('Login failed', { component: 'AuthService' }, error);
      throw error;
    }
  }

  /** Finish Google sign-in with the one-time code the shared auth service sent back. */
  async signInWithGoogleCode(code: string): Promise<AuthResponse> {
    const response = await apiClient.post<AuthResponse>('/auth/oauth/exchange', { code });
    await storeNativeTokens(response.data.access_token, response.data.refresh_token);
    localStorage.setItem('user', JSON.stringify(response.data.user));
    localStorage.setItem(SIGNED_IN_BEFORE_KEY, '1');
    return response.data;
  }

  async logout(): Promise<void> {
    logger.info('Logging out user', { component: 'AuthService', action: 'LOGOUT' });
    
    try {
      const refreshToken = isNativeApp() ? await getNativeRefreshToken() : null;
      // Short timeout: signing out locally must not wait on a sleeping or unreachable API.
      await apiClient.post('/auth/logout', refreshToken ? { refresh_token: refreshToken } : undefined, { timeout: 15_000 });
    } catch (error) {
      logger.warn('Server sign-out failed; signing out on this device anyway', { component: 'AuthService' }, error);
    } finally {
      await clearNativeTokens();
      localStorage.removeItem('user');
      clearQueryCache();
    }
    
    logger.success('Logout successful', { component: 'AuthService' });
  }

  /** Permanently delete the signed-in account; the server clears the session cookies. */
  /** Accounts without a password (made with Google) confirm with their email instead. */
  async deleteAccount(confirm: { password: string } | { confirm_email: string }): Promise<void> {
    await apiClient.post('/auth/delete-account', confirm);
    await clearNativeTokens();
    localStorage.removeItem('user');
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
      const response = await apiClient.post('/auth/change-password', data);
      // Native apps get a fresh session in the body; browsers get new cookies.
      await storeNativeTokens(response.data?.access_token, response.data?.refresh_token);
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

  async getSessions(): Promise<AuthSession[]> {
    const response = await apiClient.get<AuthSession[]>('/auth/sessions');
    return response.data;
  }

  async revokeSession(sessionId: string): Promise<void> {
    await apiClient.delete(`/auth/sessions/${sessionId}`);
  }

  /** Sign out every device except this one. */
  async revokeOtherSessions(keepSessionId: string): Promise<number> {
    const response = await apiClient.delete<{ signed_out: number }>('/auth/sessions', { params: { keep: keepSessionId } });
    return response.data.signed_out;
  }

  getStoredUser(): User | null {
    if (typeof window === 'undefined') return null;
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
    // This is only an optimistic UI hint; /auth/me remains authoritative.
    return typeof window !== 'undefined' && !!localStorage.getItem('user');
  }
}

export const authService = new AuthService();
