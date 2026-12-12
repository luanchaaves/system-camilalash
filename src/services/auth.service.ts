// ========================================================================
// SISTEMA DE GESTÃO — CAMILA RODRIGUES BEAUTY STUDIO
// Service: Auth Service (Connected to Express & PostgreSQL API)
// ========================================================================

import { Profile } from '../types';
import { apiClient } from '../lib/apiClient';

export interface LoginCredentials {
  email: string;
  password?: string;
}

interface LoginResponse {
  user: {
    id: string;
    email: string;
    full_name: string;
    fullName?: string;
    role: string;
    organization_id?: string;
    organizationId?: string;
  };
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
}

interface UserMeResponse {
  userId: string;
  id?: string;
  email: string;
  fullName: string;
  full_name?: string;
  role: string;
  organizationId: string;
  organizationName: string;
}

export const authService = {
  async getCurrentUser(): Promise<Profile | null> {
    const token = apiClient.getAccessToken();
    if (!token) return null;

    try {
      const data = await apiClient.get<UserMeResponse>('/auth/me');
      const profile: Profile = {
        id: data.userId || data.id || '',
        email: data.email,
        full_name: data.fullName || data.full_name || '',
        role: (data.role?.toLowerCase() === 'owner' || data.role?.toLowerCase() === 'admin') ? 'admin' : 'staff',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      apiClient.setStoredUser(profile);
      return profile;
    } catch {
      // If token expired and refresh fails, return stored or null
      apiClient.clearTokens();
      return null;
    }
  },

  async login(credentials: LoginCredentials): Promise<Profile> {
    const data = await apiClient.post<LoginResponse>('/auth/login', {
      email: credentials.email,
      password: credentials.password || '',
    });

    apiClient.setTokens(data.accessToken, data.refreshToken);

    const profile: Profile = {
      id: data.user.id,
      email: data.user.email,
      full_name: data.user.full_name || data.user.fullName || '',
      role: (data.user.role?.toLowerCase() === 'owner' || data.user.role?.toLowerCase() === 'admin') ? 'admin' : 'staff',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    apiClient.setStoredUser(profile);
    return profile;
  },

  async logout(): Promise<void> {
    const refreshToken = apiClient.getRefreshToken();
    try {
      if (refreshToken) {
        await apiClient.post('/auth/logout', { refreshToken });
      }
    } catch {
      // ignore network logout errors
    } finally {
      apiClient.clearTokens();
    }
  },

  async resetPassword(email: string): Promise<void> {
    await apiClient.post('/auth/forgot-password', { email });
  },
};
