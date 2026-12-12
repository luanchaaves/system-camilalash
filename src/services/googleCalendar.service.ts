// ========================================================================
// SISTEMA DE GESTÃO — CAMILA RODRIGUES BEAUTY STUDIO
// Service: Google Calendar Integration Service
// ========================================================================

import { GoogleCalendarConnection } from '../types';
import { apiClient } from '../lib/apiClient';

export const googleCalendarService = {
  async getConnectionStatus(): Promise<GoogleCalendarConnection> {
    return await apiClient.get<GoogleCalendarConnection>('/integrations/google-calendar/status');
  },

  async connect(googleEmail: string = 'camilarodrigues.studio@gmail.com'): Promise<GoogleCalendarConnection> {
    return await apiClient.post<GoogleCalendarConnection>('/integrations/google-calendar/connect', { email: googleEmail });
  },

  async disconnect(): Promise<GoogleCalendarConnection> {
    return await apiClient.post<GoogleCalendarConnection>('/integrations/google-calendar/disconnect', {});
  },

  async syncNow(): Promise<{ success: boolean; syncedCount?: number; message: string }> {
    return await apiClient.post<{ success: boolean; syncedCount?: number; message: string }>('/integrations/google-calendar/sync-now', {});
  },
};
