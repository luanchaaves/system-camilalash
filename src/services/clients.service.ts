// ========================================================================
// SISTEMA DE GESTÃO — CAMILA RODRIGUES BEAUTY STUDIO
// Service: Clients Service (Connected to Express & PostgreSQL API)
// ========================================================================

import { Client } from '../types';
import { apiClient } from '../lib/apiClient';

export interface ClientDTO {
  full_name: string;
  phone?: string;
  whatsapp: string;
  email?: string;
  birth_date?: string;
  origin?: string;
  notes?: string;
  allergies?: string;
  status?: 'active' | 'inactive' | 'ACTIVE' | 'INACTIVE' | 'VIP' | 'BLOCKED';
}

interface RawBackendClient {
  id: string;
  user_id?: string;
  organization_id?: string;
  full_name: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  birth_date?: string;
  origin?: string;
  status: string;
  notes?: string;
  allergies?: string;
  first_visit_date?: string;
  total_spent_cents?: number;
  total_visits?: number;
  created_at: string;
  updated_at: string;
  appointments?: Array<{
    id: string;
    start_time: string;
    status: string;
    total_amount_cents?: number;
    total_cents?: number;
    total_amount?: number;
  }>;
  financial_entries?: Array<{
    id: string;
    amount_cents?: number;
    amount?: number;
    status: string;
  }>;
}

interface ClientsResponse {
  data: RawBackendClient[];
  meta: {
    total: number;
    page: number;
    limit: number;
    pages: number;
  };
}

function mapBackendClient(c: RawBackendClient): Client {
  const appointments = c.appointments || [];
  const entries = c.financial_entries || [];

  const completedApps = appointments.filter(
    (a) => a.status === 'COMPLETED' || a.status === 'completed'
  );

  const totalSpentFromEntries = entries
    .filter((e) => e.status === 'RECEIVED' || e.status === 'received')
    .reduce((acc, curr) => acc + (curr.amount_cents ? curr.amount_cents / 100 : curr.amount || 0), 0);

  const totalSpentFromApps = completedApps.reduce(
    (acc, curr) =>
      acc +
      (curr.total_amount_cents
        ? curr.total_amount_cents / 100
        : curr.total_cents
        ? curr.total_cents / 100
        : curr.total_amount || 0),
    0
  );

  const precomputedSpent = (c.total_spent_cents || 0) / 100;
  const totalSpent =
    precomputedSpent > 0
      ? precomputedSpent
      : totalSpentFromEntries > 0
      ? totalSpentFromEntries
      : totalSpentFromApps;

  const sortedApps = [...appointments].sort(
    (a, b) => new Date(b.start_time).getTime() - new Date(a.start_time).getTime()
  );

  const lastApp = sortedApps.find(
    (a) => a.status === 'COMPLETED' || a.status === 'completed' || new Date(a.start_time) < new Date()
  );

  const nextApp = [...appointments].find(
    (a) =>
      (a.status === 'SCHEDULED' || a.status === 'CONFIRMED' || a.status === 'scheduled' || a.status === 'confirmed') &&
      new Date(a.start_time) >= new Date()
  );

  return {
    id: c.id,
    user_id: c.user_id || c.organization_id || '',
    full_name: c.full_name,
    phone: c.phone || '',
    whatsapp: c.whatsapp || c.phone || '',
    email: c.email || '',
    birth_date: c.birth_date ? String(c.birth_date).split('T')[0] : '',
    origin: c.origin || 'Instagram',
    notes: c.notes || '',
    status: c.status?.toLowerCase() === 'inactive' ? 'inactive' : 'active',
    first_visit_date: c.first_visit_date ? String(c.first_visit_date).split('T')[0] : '',
    created_at: c.created_at,
    updated_at: c.updated_at,
    total_spent: totalSpent,
    total_appointments: c.total_visits ?? completedApps.length,
    last_appointment: lastApp?.start_time,
    next_appointment: nextApp?.start_time,
  };
}

export const clientsService = {
  async getAll(): Promise<Client[]> {
    const res = await apiClient.get<ClientsResponse | RawBackendClient[]>('/clients?limit=200');
    const list = Array.isArray(res) ? res : res.data || [];
    return list.map(mapBackendClient);
  },

  async getById(id: string): Promise<Client | null> {
    try {
      const client = await apiClient.get<RawBackendClient>(`/clients/${id}`);
      return mapBackendClient(client);
    } catch {
      return null;
    }
  },

  async create(dto: ClientDTO): Promise<Client> {
    const payload = {
      full_name: dto.full_name.trim(),
      phone: dto.phone?.trim() || dto.whatsapp.trim(),
      whatsapp: dto.whatsapp.trim(),
      email: dto.email?.trim() || null,
      birth_date: dto.birth_date || null,
      origin: dto.origin || 'Instagram',
      notes: dto.notes?.trim() || null,
      allergies: dto.allergies?.trim() || null,
      status: dto.status?.toUpperCase() === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
    };

    const created = await apiClient.post<RawBackendClient>('/clients', payload);
    return mapBackendClient(created);
  },

  async update(id: string, dto: Partial<ClientDTO>): Promise<Client> {
    const payload: Record<string, unknown> = {};
    if (dto.full_name !== undefined) payload.full_name = dto.full_name.trim();
    if (dto.phone !== undefined) payload.phone = dto.phone.trim();
    if (dto.whatsapp !== undefined) payload.whatsapp = dto.whatsapp.trim();
    if (dto.email !== undefined) payload.email = dto.email.trim() || null;
    if (dto.birth_date !== undefined) payload.birth_date = dto.birth_date || null;
    if (dto.origin !== undefined) payload.origin = dto.origin;
    if (dto.notes !== undefined) payload.notes = dto.notes?.trim() || null;
    if (dto.allergies !== undefined) payload.allergies = dto.allergies?.trim() || null;
    if (dto.status !== undefined) payload.status = dto.status.toUpperCase() === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';

    const updated = await apiClient.put<RawBackendClient>(`/clients/${id}`, payload);
    return mapBackendClient(updated);
  },

  async delete(id: string): Promise<void> {
    await apiClient.delete(`/clients/${id}`);
  },
};
