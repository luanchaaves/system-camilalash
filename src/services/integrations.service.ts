// ========================================================================
// SISTEMA DE GESTÃO — CAMILA RODRIGUES BEAUTY STUDIO
// Service: Integrations Service (Google Calendar & WhatsApp)
// ========================================================================

import { apiClient } from '../lib/apiClient';

export interface GoogleCalendarStatusResponse {
  configured?: boolean;
  is_connected: boolean;
  google_account_email?: string | null;
  last_sync_at?: string | null;
  sync_status: string;
  sync_message?: string;
}

export interface WhatsAppAutomationConfig {
  id: string;
  template_type: string;
  is_enabled: boolean;
  timing_hours?: number | null;
  message_template: string;
}

export const integrationsService = {
  async getGoogleCalendarStatus(): Promise<GoogleCalendarStatusResponse> {
    return await apiClient.get<GoogleCalendarStatusResponse>('/integrations/google-calendar/status');
  },

  async triggerGoogleCalendarSync(): Promise<{ success: boolean; message: string }> {
    return await apiClient.post('/integrations/google-calendar/sync-now');
  },

  async getWhatsAppStatus(): Promise<{ configured: boolean; status: string; provider: string; message: string }> {
    return await apiClient.get('/integrations/whatsapp/status');
  },

  async getWhatsAppAutomations(): Promise<{ provider_configured: boolean; automations: WhatsAppAutomationConfig[] }> {
    return await apiClient.get('/integrations/whatsapp/automations');
  },

  async updateWhatsAppAutomation(
    id: string,
    payload: { is_enabled?: boolean; message_template?: string; timing_hours?: number }
  ): Promise<WhatsAppAutomationConfig> {
    return await apiClient.put(`/integrations/whatsapp/automations/${id}`, payload);
  },
};
