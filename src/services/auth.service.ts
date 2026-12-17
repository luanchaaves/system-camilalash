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

interface BackendUser {
  id: string;
  email: string;
  full_name?: string;
  fullName?: string;
  role: string;
  organization_id?: string;
  organization_name?: string;
  avatar_url?: string | null;
}

interface LoginResponse {
  user: BackendUser;
  accessToken?: string;
  token?: string;
  refreshToken: string;
}

interface UserMeResponse {
  user?: BackendUser;
  id?: string;
  userId?: string;
  email?: string;
  full_name?: string;
  fullName?: string;
  role?: string;
  avatar_url?: string | null;
}

function mapUserToProfile(u: BackendUser): Profile {
  const roleLower = (u.role || '').toLowerCase();
  return {
    id: u.id,
    email: u.email,
    full_name: u.full_name || u.fullName || '',
    role: roleLower === 'owner' || roleLower === 'admin' ? 'admin' : 'staff',
    avatar_url: u.avatar_url || undefined,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

export const authService = {
  async getCurrentUser(): Promise<Profile | null> {
    const token = apiClient.getAccessToken();
    if (!token) return null;

    try {
      const data = await apiClient.get<UserMeResponse>('/auth/me');
      const rawUser: BackendUser = data.user || {
        id: data.id || data.userId || '',
        email: data.email || '',
        full_name: data.full_name || data.fullName || '',
        role: data.role || 'staff',
        avatar_url: data.avatar_url || null,
      };
      if (!rawUser.id || !rawUser.email) {
        apiClient.clearTokens();
        return null;
      }
      const profile = mapUserToProfile(rawUser);
      apiClient.setStoredUser(profile);
      return profile;
    } catch {
      apiClient.clearTokens();
      return null;
    }
  },

  async login(credentials: LoginCredentials): Promise<Profile> {
    const data = await apiClient.post<LoginResponse>('/auth/login', {
      email: credentials.email,
      password: credentials.password || '',
    });

    const accessToken = data.accessToken || data.token;
    if (!accessToken) {
      throw new Error('Resposta de autenticação inválida do servidor.');
    }

    apiClient.setTokens(accessToken, data.refreshToken);
    const profile = mapUserToProfile(data.user);
    apiClient.setStoredUser(profile);
    return profile;
  },

  async logout(): Promise<void> {
    const refreshToken = apiClient.getRefreshToken();
    try {
      await apiClient.post('/auth/logout', refreshToken ? { refreshToken } : {});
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
