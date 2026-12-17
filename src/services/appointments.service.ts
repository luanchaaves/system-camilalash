// ========================================================================
// SISTEMA DE GESTÃO — CAMILA RODRIGUES BEAUTY STUDIO
// Service: Appointments Service (Aligned with Express & PostgreSQL API)
// ========================================================================

import {
  Appointment,
  AppointmentStatus,
  AppointmentType,
  PaymentStatus,
  Client,
  Service,
  PaymentMethod,
} from '../types';
import { apiClient } from '../lib/apiClient';

export interface AppointmentDTO {
  client_id: string;
  service_id: string;
  appointment_type: AppointmentType;
  start_time: string; // ISO
  end_time: string; // ISO
  duration_minutes: number;
  total_amount: number;
  deposit_amount?: number;
  payment_status?: PaymentStatus;
  payment_method_id?: string;
  status?: AppointmentStatus;
  notes?: string;
}

interface RawBackendAppointment {
  id: string;
  user_id?: string;
  organization_id?: string;
  client_id: string;
  service_id: string;
  appointment_type: string;
  start_time: string;
  end_time: string;
  duration_minutes: number;
  total_amount_cents?: number;
  total_cents?: number;
  deposit_amount_cents?: number;
  deposit_cents?: number;
  remaining_cents?: number;
  payment_status: string;
  payment_method_id?: string | null;
  status: string;
  cancellation_reason?: string | null;
  notes?: string | null;
  google_event_id?: string | null;
  created_at: string;
  updated_at: string;
  client?: {
    id: string;
    full_name: string;
    phone?: string;
    whatsapp?: string;
    email?: string;
  } | null;
  service?: {
    id: string;
    name: string;
    price_cents: number;
    duration_minutes: number;
  } | null;
  payment_method?: {
    id: string;
    name: string;
    is_active?: boolean;
  } | null;
}

function mapStatus(status: string): AppointmentStatus {
  const s = status?.toLowerCase();
  if (s === 'confirmed') return 'confirmed';
  if (s === 'in_progress') return 'in_progress';
  if (s === 'completed') return 'completed';
  if (s === 'cancelled') return 'cancelled';
  if (s === 'no_show') return 'no_show';
  if (s === 'rescheduled') return 'rescheduled';
  return 'scheduled';
}

function mapPaymentStatus(status: string): PaymentStatus {
  const s = status?.toLowerCase();
  if (s === 'deposit_paid' || s === 'partial_paid') return 'deposit_paid';
  if (s === 'fully_paid' || s === 'paid') return 'fully_paid';
  if (s === 'refunded') return 'refunded';
  return 'pending';
}

function mapAppointmentType(type: string): AppointmentType {
  return type?.toLowerCase() === 'maintenance' ? 'maintenance' : 'application';
}

function mapBackendAppointment(a: RawBackendAppointment): Appointment {
  const totalCents = a.total_amount_cents ?? a.total_cents ?? 0;
  const depositCents = a.deposit_amount_cents ?? a.deposit_cents ?? 0;
  const remainingCents = a.remaining_cents ?? Math.max(0, totalCents - depositCents);

  return {
    id: a.id,
    user_id: a.user_id || a.organization_id || '',
    client_id: a.client_id,
    service_id: a.service_id,
    appointment_type: mapAppointmentType(a.appointment_type),
    start_time: a.start_time,
    end_time: a.end_time,
    duration_minutes: a.duration_minutes || 120,
    total_amount: totalCents / 100,
    deposit_amount: depositCents / 100,
    remaining_amount: remainingCents / 100,
    payment_status: mapPaymentStatus(a.payment_status),
    payment_method_id: a.payment_method_id || undefined,
    status: mapStatus(a.status),
    cancellation_reason: a.cancellation_reason || undefined,
    notes: a.notes || undefined,
    google_event_id: a.google_event_id || undefined,
    created_at: a.created_at,
    updated_at: a.updated_at,
    client: a.client
      ? ({
          id: a.client.id,
          user_id: a.organization_id || '',
          full_name: a.client.full_name,
          phone: a.client.phone || '',
          whatsapp: a.client.whatsapp || a.client.phone || '',
          email: a.client.email || '',
          status: 'active',
          created_at: a.created_at,
          updated_at: a.updated_at,
        } as Client)
      : undefined,
    service: a.service
      ? ({
          id: a.service.id,
          user_id: a.organization_id || '',
          name: a.service.name,
          price: (a.service.price_cents || 0) / 100,
          duration_minutes: a.service.duration_minutes || 120,
          maintenance_price: 0,
          maintenance_duration_minutes: 90,
          is_active: true,
          created_at: a.created_at,
          updated_at: a.updated_at,
        } as Service)
      : undefined,
    payment_method: a.payment_method
      ? ({
          id: a.payment_method.id,
          name: a.payment_method.name,
          is_active: a.payment_method.is_active !== undefined ? a.payment_method.is_active : true,
        } as PaymentMethod)
      : undefined,
  };
}

export const appointmentsService = {
  async getAll(): Promise<Appointment[]> {
    const list = await apiClient.get<RawBackendAppointment[]>('/appointments');
    return list.map(mapBackendAppointment);
  },

  async getById(id: string): Promise<Appointment | null> {
    try {
      const app = await apiClient.get<RawBackendAppointment>(`/appointments/${id}`);
      return mapBackendAppointment(app);
    } catch {
      return null;
    }
  },

  async create(dto: AppointmentDTO): Promise<Appointment> {
    const payload = {
      client_id: dto.client_id,
      service_id: dto.service_id,
      appointment_type: dto.appointment_type.toUpperCase(),
      start_time: dto.start_time,
      end_time: dto.end_time,
      duration_minutes: Math.round(dto.duration_minutes),
      total_amount_cents: Math.round(dto.total_amount * 100),
      deposit_amount_cents: Math.round((dto.deposit_amount || 0) * 100),
      payment_method_id: dto.payment_method_id || null,
      status: (dto.status || 'scheduled').toUpperCase(),
      notes: dto.notes || null,
    };

    const created = await apiClient.post<RawBackendAppointment>('/appointments', payload);
    return mapBackendAppointment(created);
  },

  async update(id: string, dto: Partial<AppointmentDTO>): Promise<Appointment> {
    const payload: Record<string, unknown> = {};
    if (dto.client_id !== undefined) payload.client_id = dto.client_id;
    if (dto.service_id !== undefined) payload.service_id = dto.service_id;
    if (dto.appointment_type !== undefined) payload.appointment_type = dto.appointment_type.toUpperCase();
    if (dto.start_time !== undefined) payload.start_time = dto.start_time;
    if (dto.end_time !== undefined) payload.end_time = dto.end_time;
    if (dto.duration_minutes !== undefined) payload.duration_minutes = Math.round(dto.duration_minutes);
    if (dto.total_amount !== undefined) payload.total_amount_cents = Math.round(dto.total_amount * 100);
    if (dto.deposit_amount !== undefined) payload.deposit_amount_cents = Math.round(dto.deposit_amount * 100);
    if (dto.payment_method_id !== undefined) payload.payment_method_id = dto.payment_method_id || null;
    if (dto.status !== undefined) payload.status = dto.status.toUpperCase();
    if (dto.notes !== undefined) payload.notes = dto.notes;

    const updated = await apiClient.put<RawBackendAppointment>(`/appointments/${id}`, payload);
    return mapBackendAppointment(updated);
  },

  async updateStatus(id: string, status: AppointmentStatus, cancellationReason?: string): Promise<Appointment> {
    const updated = await apiClient.put<RawBackendAppointment>(`/appointments/${id}/status`, {
      status: status.toUpperCase(),
      cancellation_reason: cancellationReason || null,
    });
    return mapBackendAppointment(updated);
  },

  async recordPayment(
    id: string,
    payment: { amount: number; payment_method_id?: string; notes?: string; idempotency_key?: string }
  ): Promise<Appointment> {
    const res = await apiClient.post<{ appointment: RawBackendAppointment; entry: unknown }>(
      `/appointments/${id}/payments`,
      {
        amount_cents: Math.round(payment.amount * 100),
        payment_method_id: payment.payment_method_id || null,
        notes: payment.notes || undefined,
        idempotency_key: payment.idempotency_key || `pay_${id}_${Date.now()}`,
      }
    );
    return mapBackendAppointment(res.appointment);
  },

  async refund(id: string, payload: { amount?: number; reason?: string }): Promise<Appointment> {
    const res = await apiClient.post<{ appointment: RawBackendAppointment }>(`/appointments/${id}/refund`, {
      ...(payload.amount !== undefined ? { amount_cents: Math.round(payload.amount * 100) } : {}),
      reason: payload.reason || undefined,
    });
    return mapBackendAppointment(res.appointment);
  },

  async delete(id: string): Promise<void> {
    await apiClient.delete(`/appointments/${id}`);
  },
};
