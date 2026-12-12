// ========================================================================
// SISTEMA DE GESTÃO — CAMILA RODRIGUES BEAUTY STUDIO
// Service: Public Booking Portal Service (`/agendar`)
// ========================================================================

import { apiClient } from '../lib/apiClient';

export interface PublicStudioInfo {
  name: string;
  logo_url?: string | null;
  address?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  instagram?: string | null;
  website?: string | null;
  business_hours?: Record<string, { open: string; close: string; isOpen: boolean }>;
  cancellation_policy?: string | null;
}

export interface PublicService {
  id: string;
  name: string;
  description?: string | null;
  price_cents: number;
  duration_minutes: number;
  maintenance_price_cents?: number | null;
  maintenance_duration_minutes?: number | null;
  min_deposit_cents?: number | null;
}

export interface AvailableSlotsResponse {
  available: boolean;
  message?: string;
  date?: string;
  slots: string[];
}

export interface PublicBookingDTO {
  client_name: string;
  client_phone: string;
  client_email?: string;
  service_id: string;
  date: string; // YYYY-MM-DD
  start_time: string; // HH:mm
  notes?: string;
}

export interface PublicBookingResult {
  message: string;
  appointment: {
    id: string;
    start_time: string;
    end_time: string;
    duration_minutes: number;
    total_amount_cents: number;
    deposit_amount_cents: number;
  };
  client: {
    id: string;
    full_name: string;
    whatsapp?: string;
  };
  service: {
    id: string;
    name: string;
  };
}

export const publicBookingService = {
  async getStudioInfo(): Promise<PublicStudioInfo> {
    return await apiClient.get<PublicStudioInfo>('/public/studio');
  },

  async getPublicServices(): Promise<PublicService[]> {
    return await apiClient.get<PublicService[]>('/public/services');
  },

  async getAvailableSlots(date: string, serviceId?: string): Promise<AvailableSlotsResponse> {
    let query = `?date=${encodeURIComponent(date)}`;
    if (serviceId) query += `&service_id=${encodeURIComponent(serviceId)}`;
    return await apiClient.get<AvailableSlotsResponse>(`/public/available-slots${query}`);
  },

  async bookAppointment(dto: PublicBookingDTO): Promise<PublicBookingResult> {
    return await apiClient.post<PublicBookingResult>('/public/book', dto);
  },
};
