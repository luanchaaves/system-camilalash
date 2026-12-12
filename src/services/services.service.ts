// ========================================================================
// SISTEMA DE GESTÃO — CAMILA RODRIGUES BEAUTY STUDIO
// Service: Services Service (Connected to Express & PostgreSQL API)
// ========================================================================

import { Service, ServiceCategory } from '../types';
import { apiClient } from '../lib/apiClient';

export interface ServiceDTO {
  name: string;
  category_id?: string;
  description?: string;
  price: number;
  duration_minutes: number;
  maintenance_price?: number;
  maintenance_duration_minutes?: number;
  is_active?: boolean;
}

interface RawBackendCategory {
  id: string;
  organization_id?: string;
  name: string;
  description?: string;
  is_active: boolean;
  created_at: string;
}

interface RawBackendService {
  id: string;
  organization_id?: string;
  user_id?: string;
  category_id?: string | null;
  name: string;
  description?: string | null;
  price_cents: number;
  duration_minutes: number;
  maintenance_price_cents?: number | null;
  maintenance_duration_minutes?: number | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  category?: RawBackendCategory | null;
}

interface ServicesListResponse {
  services: RawBackendService[];
  categories: RawBackendCategory[];
}

function mapBackendService(s: RawBackendService): Service {
  return {
    id: s.id,
    user_id: s.user_id || s.organization_id || '',
    category_id: s.category_id || undefined,
    name: s.name,
    description: s.description || '',
    price: (s.price_cents || 0) / 100,
    duration_minutes: s.duration_minutes || 120,
    maintenance_price: s.maintenance_price_cents ? s.maintenance_price_cents / 100 : 0,
    maintenance_duration_minutes: s.maintenance_duration_minutes || 90,
    is_active: s.is_active !== undefined ? s.is_active : true,
    created_at: s.created_at,
    updated_at: s.updated_at,
    category: s.category
      ? {
          id: s.category.id,
          user_id: s.category.organization_id || '',
          name: s.category.name,
          description: s.category.description || '',
          is_active: s.category.is_active,
          created_at: s.category.created_at,
        }
      : undefined,
  };
}

export const servicesService = {
  async getAll(): Promise<Service[]> {
    const res = await apiClient.get<ServicesListResponse | RawBackendService[]>('/services');
    const services = Array.isArray(res) ? res : res.services || [];
    return services.map(mapBackendService);
  },

  async getCategories(): Promise<ServiceCategory[]> {
    const res = await apiClient.get<ServicesListResponse>('/services');
    const categories = res.categories || [];
    return categories.map((c) => ({
      id: c.id,
      user_id: c.organization_id || '',
      name: c.name,
      description: c.description || '',
      is_active: c.is_active,
      created_at: c.created_at,
    }));
  },

  async create(dto: ServiceDTO): Promise<Service> {
    const payload = {
      name: dto.name.trim(),
      category_id: dto.category_id || null,
      description: dto.description?.trim() || '',
      price: dto.price,
      duration_minutes: dto.duration_minutes,
      maintenance_price: dto.maintenance_price || 0,
      maintenance_duration_minutes: dto.maintenance_duration_minutes || 90,
      is_active: dto.is_active !== undefined ? dto.is_active : true,
    };

    const created = await apiClient.post<RawBackendService>('/services', payload);
    return mapBackendService(created);
  },

  async update(id: string, dto: Partial<ServiceDTO>): Promise<Service> {
    const payload: Record<string, unknown> = {};
    if (dto.name !== undefined) payload.name = dto.name.trim();
    if (dto.category_id !== undefined) payload.category_id = dto.category_id || null;
    if (dto.description !== undefined) payload.description = dto.description.trim();
    if (dto.price !== undefined) payload.price = dto.price;
    if (dto.duration_minutes !== undefined) payload.duration_minutes = dto.duration_minutes;
    if (dto.maintenance_price !== undefined) payload.maintenance_price = dto.maintenance_price;
    if (dto.maintenance_duration_minutes !== undefined) payload.maintenance_duration_minutes = dto.maintenance_duration_minutes;
    if (dto.is_active !== undefined) payload.is_active = dto.is_active;

    const updated = await apiClient.put<RawBackendService>(`/services/${id}`, payload);
    return mapBackendService(updated);
  },

  async delete(id: string): Promise<void> {
    await apiClient.delete(`/services/${id}`);
  },
};
