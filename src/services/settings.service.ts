// ========================================================================
// SISTEMA DE GESTÃO — CAMILA RODRIGUES BEAUTY STUDIO
// Service: Settings Service (Configurações do Studio e Horários)
// ========================================================================

import { StudioSettings } from '../types';
import { apiClient } from '../lib/apiClient';

export const settingsService = {
  async getSettings(): Promise<StudioSettings> {
    return await apiClient.get<StudioSettings>('/settings');
  },

  async updateSettings(dto: Partial<StudioSettings>): Promise<StudioSettings> {
    return await apiClient.put<StudioSettings>('/settings', dto);
  },

  async get(): Promise<StudioSettings> {
    return this.getSettings();
  },

  async update(dto: Partial<StudioSettings>): Promise<StudioSettings> {
    return this.updateSettings(dto);
  },
};
