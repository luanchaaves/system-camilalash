// ========================================================================
// SISTEMA DE GESTÃO — CAMILA RODRIGUES BEAUTY STUDIO
// Service: Integrations Service (Google Calendar & WhatsApp)
// ========================================================================

import { apiClient } from '../lib/apiClient';

export interface GoogleCalendarStatusResponse {
  is_connected: boolean;
  google_account_email?: string | null;
  last_sync_at?: string | null;
  sync_status: string;
  sync_message?: string;
}

export interface WhatsAppAutomationConfig {
  id?: string;
  trigger_type: string;
  is_active: boolean;
  delay_minutes: number;
  message_template: string;
}

export const integrationsService = {
  async getGoogleCalendarStatus(): Promise<GoogleCalendarStatusResponse> {
    return await apiClient.get<GoogleCalendarStatusResponse>('/integrations/google-calendar/status');
  },

  async triggerGoogleCalendarSync(): Promise<{ success: boolean; message: string }> {
    return await apiClient.post('/integrations/google-calendar/sync');
  },

  async getWhatsAppSettings(): Promise<{ automations: WhatsAppAutomationConfig[] }> {
    return await apiClient.get<{ automations: WhatsAppAutomationConfig[] }>('/integrations/whatsapp/settings');
  },

  async updateWhatsAppSettings(automations: WhatsAppAutomationConfig[]): Promise<unknown> {
    return await apiClient.put('/integrations/whatsapp/settings', { automations });
  },
};
