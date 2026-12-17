// ========================================================================
// SISTEMA DE GESTÃO — CAMILA RODRIGUES BEAUTY STUDIO
// Service: Lash Chart / Anamnese Service (Connected to Express API)
// ========================================================================

import { apiClient } from '../lib/apiClient';

export interface LashChartDTO {
  client_id: string;
  appointment_id?: string;
  mapping_style: string;
  curve: string;
  thickness: string;
  length_min_mm?: number;
  length_max_mm?: number;
  glue_brand?: string;
  glue_lot?: string;
  room_humidity_pct?: number;
  room_temperature_c?: number;
  reported_allergies?: string;
  eye_sensitivities?: string;
  consent_signed?: boolean;
  notes?: string;
}

export interface LashChartRecord {
  id: string;
  client_id: string;
  appointment_id?: string | null;
  mapping_style: string;
  curve: string;
  thickness: string;
  length_min_mm: number;
  length_max_mm: number;
  glue_brand?: string | null;
  glue_lot?: string | null;
  room_humidity_pct?: number | null;
  room_temperature_c?: number | null;
  reported_allergies?: string | null;
  eye_sensitivities?: string | null;
  consent_signed: boolean;
  notes?: string | null;
  created_at: string;
  client?: {
    id: string;
    full_name: string;
    phone?: string;
  } | null;
}

export const lashChartService = {
  async getAll(clientId?: string): Promise<LashChartRecord[]> {
    const query = clientId ? `?client_id=${encodeURIComponent(clientId)}` : '';
    return await apiClient.get<LashChartRecord[]>(`/lash-charts${query}`);
  },

  async create(dto: LashChartDTO): Promise<LashChartRecord> {
    return await apiClient.post<LashChartRecord>('/lash-charts', dto);
  },

  async update(id: string, dto: Partial<LashChartDTO>): Promise<LashChartRecord> {
    return await apiClient.put<LashChartRecord>(`/lash-charts/${id}`, dto);
  },

  async delete(id: string): Promise<void> {
    await apiClient.delete(`/lash-charts/${id}`);
  },
};
