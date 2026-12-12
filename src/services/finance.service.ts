// ========================================================================
// SISTEMA DE GESTÃO — CAMILA RODRIGUES BEAUTY STUDIO
// Service: Finance Service (Connected to Express & PostgreSQL API)
// ========================================================================

import {
  FinancialEntry,
  FinancialExpense,
  PaymentMethod,
  ExpenseCategory,
  FinancialEntryCategory,
  FinancialStatus,
  ExpenseStatus,
  CostType,
  RecurrenceInterval,
} from '../types';
import { apiClient } from '../lib/apiClient';

export interface EntryDTO {
  client_id?: string;
  service_id?: string;
  appointment_id?: string;
  description: string;
  category: FinancialEntryCategory;
  amount: number;
  payment_method_id?: string;
  date: string; // YYYY-MM-DD
  due_date?: string;
  status: FinancialStatus;
  notes?: string;
}

export type FinancialEntryDTO = EntryDTO;

export interface ExpenseDTO {
  category_id?: string;
  description: string;
  amount: number;
  cost_type: CostType;
  payment_method_id?: string;
  supplier?: string;
  date: string; // YYYY-MM-DD
  due_date?: string;
  is_recurring?: boolean;
  recurrence_interval?: RecurrenceInterval;
  recurrence_day?: number;
  status: ExpenseStatus;
  notes?: string;
}

export type FinancialExpenseDTO = ExpenseDTO;

interface RawBackendEntry {
  id: string;
  user_id?: string;
  organization_id?: string;
  client_id?: string | null;
  service_id?: string | null;
  appointment_id?: string | null;
  description: string;
  category: string;
  amount_cents: number;
  payment_method_id?: string | null;
  date: string;
  status: string;
  notes?: string | null;
  created_at: string;
  updated_at: string;
  client?: { id: string; full_name: string } | null;
  service?: { id: string; name: string } | null;
  payment_method?: { id: string; name: string } | null;
}

interface RawBackendExpense {
  id: string;
  user_id?: string;
  organization_id?: string;
  category_id?: string | null;
  supplier_id?: string | null;
  description: string;
  amount_cents: number;
  payment_method_id?: string | null;
  date: string;
  due_date?: string | null;
  status: string;
  notes?: string | null;
  created_at: string;
  updated_at: string;
  category?: { id: string; name: string; cost_type: string } | null;
  payment_method?: { id: string; name: string } | null;
  supplier?: { id: string; name: string } | null;
}

interface FinancialOverviewResponse {
  period: { start: string; end: string };
  kpis: {
    total_revenue_cents: number;
    total_expenses_cents: number;
    fixed_expenses_cents: number;
    variable_expenses_cents: number;
    net_profit_cents: number;
    accounts_receivable_cents: number;
    accounts_payable_cents: number;
    completed_appointments_count: number;
    average_ticket_cents: number;
  };
  recent_entries: RawBackendEntry[];
  recent_expenses: RawBackendExpense[];
}

export interface FinancialOverviewSummary {
  totalRevenue: number;
  totalExpenses: number;
  fixedExpenses: number;
  variableExpenses: number;
  netProfit: number;
  accountsReceivable: number;
  accountsPayable: number;
  completedAppointmentsCount: number;
  averageTicket: number;
}

function mapCategory(cat: string): FinancialEntryCategory {
  const c = cat?.toLowerCase();
  if (c === 'deposit') return 'deposit';
  if (c === 'product') return 'product';
  if (c === 'course') return 'course';
  return 'service';
}

function mapStatus(status: string): FinancialStatus {
  const s = status?.toLowerCase();
  if (s === 'pending') return 'pending';
  if (s === 'cancelled') return 'cancelled';
  return 'received';
}

function mapExpenseStatus(status: string): ExpenseStatus {
  const s = status?.toLowerCase();
  if (s === 'pending') return 'pending';
  if (s === 'cancelled') return 'cancelled';
  return 'paid';
}

function mapBackendEntry(e: RawBackendEntry): FinancialEntry {
  return {
    id: e.id,
    user_id: e.user_id || e.organization_id || '',
    client_id: e.client_id || undefined,
    service_id: e.service_id || undefined,
    appointment_id: e.appointment_id || undefined,
    description: e.description,
    category: mapCategory(e.category),
    amount: (e.amount_cents || 0) / 100,
    payment_method_id: e.payment_method_id || undefined,
    date: e.date ? String(e.date).split('T')[0] : '',
    status: mapStatus(e.status),
    notes: e.notes || undefined,
    created_at: e.created_at,
    updated_at: e.updated_at,
    client: e.client ? { id: e.client.id, full_name: e.client.full_name } as any : undefined,
    service: e.service ? { id: e.service.id, name: e.service.name } as any : undefined,
    payment_method: e.payment_method ? { id: e.payment_method.id, name: e.payment_method.name, is_active: true } : undefined,
  };
}

function mapBackendExpense(e: RawBackendExpense): FinancialExpense {
  return {
    id: e.id,
    user_id: e.user_id || e.organization_id || '',
    category_id: e.category_id || undefined,
    description: e.description,
    amount: (e.amount_cents || 0) / 100,
    cost_type: e.category?.cost_type?.toLowerCase() === 'fixed' ? 'fixed' : 'variable',
    payment_method_id: e.payment_method_id || undefined,
    supplier: e.supplier?.name || undefined,
    date: e.date ? String(e.date).split('T')[0] : '',
    due_date: e.due_date ? String(e.due_date).split('T')[0] : undefined,
    is_recurring: false,
    status: mapExpenseStatus(e.status),
    notes: e.notes || undefined,
    created_at: e.created_at,
    updated_at: e.updated_at,
    category: e.category ? { id: e.category.id, name: e.category.name, cost_type: e.category.cost_type?.toLowerCase() === 'fixed' ? 'fixed' : 'variable', is_active: true } : undefined,
    payment_method: e.payment_method ? { id: e.payment_method.id, name: e.payment_method.name, is_active: true } : undefined,
  };
}

export const financeService = {
  async getEntries(): Promise<FinancialEntry[]> {
    const list = await apiClient.get<RawBackendEntry[]>('/finance/entries');
    return list.map(mapBackendEntry);
  },

  async createEntry(dto: EntryDTO): Promise<FinancialEntry> {
    const payload = {
      client_id: dto.client_id || null,
      service_id: dto.service_id || null,
      appointment_id: dto.appointment_id || null,
      description: dto.description.trim(),
      category: dto.category.toUpperCase(),
      amount: dto.amount,
      payment_method_id: dto.payment_method_id || null,
      date: dto.date,
      status: dto.status.toUpperCase(),
      notes: dto.notes || '',
    };

    const created = await apiClient.post<RawBackendEntry>('/finance/entries', payload);
    return mapBackendEntry(created);
  },

  async updateEntry(id: string, dto: Partial<EntryDTO>): Promise<FinancialEntry> {
    const payload: any = { ...dto };
    if (dto.category) payload.category = dto.category.toUpperCase();
    if (dto.status) payload.status = dto.status.toUpperCase();
    const updated = await apiClient.put<RawBackendEntry>(`/finance/entries/${id}`, payload);
    return mapBackendEntry(updated);
  },

  async deleteEntry(id: string): Promise<void> {
    await apiClient.delete(`/finance/entries/${id}`);
  },

  async getExpenses(): Promise<FinancialExpense[]> {
    const list = await apiClient.get<RawBackendExpense[]>('/finance/expenses');
    return list.map(mapBackendExpense);
  },

  async createExpense(dto: ExpenseDTO): Promise<FinancialExpense> {
    const payload = {
      category_id: dto.category_id || null,
      description: dto.description.trim(),
      amount: dto.amount,
      cost_type: dto.cost_type.toUpperCase(),
      payment_method_id: dto.payment_method_id || null,
      date: dto.date,
      due_date: dto.due_date || null,
      status: dto.status.toUpperCase(),
      notes: dto.notes || '',
    };

    const created = await apiClient.post<RawBackendExpense>('/finance/expenses', payload);
    return mapBackendExpense(created);
  },

  async updateExpense(id: string, dto: Partial<ExpenseDTO>): Promise<FinancialExpense> {
    const payload: any = { ...dto };
    if (dto.cost_type) payload.cost_type = dto.cost_type.toUpperCase();
    if (dto.status) payload.status = dto.status.toUpperCase();
    const updated = await apiClient.put<RawBackendExpense>(`/finance/expenses/${id}`, payload);
    return mapBackendExpense(updated);
  },

  async deleteExpense(id: string): Promise<void> {
    await apiClient.delete(`/finance/expenses/${id}`);
  },

  async getOverview(startDate?: string, endDate?: string): Promise<FinancialOverviewSummary> {
    let query = '';
    if (startDate && endDate) {
      query = `?start_date=${encodeURIComponent(startDate)}&end_date=${encodeURIComponent(endDate)}`;
    }
    const res = await apiClient.get<FinancialOverviewResponse>(`/finance/overview${query}`);
    const kpis = res.kpis || {
      total_revenue_cents: 0,
      total_expenses_cents: 0,
      fixed_expenses_cents: 0,
      variable_expenses_cents: 0,
      net_profit_cents: 0,
      accounts_receivable_cents: 0,
      accounts_payable_cents: 0,
      completed_appointments_count: 0,
      average_ticket_cents: 0,
    };

    return {
      totalRevenue: (kpis.total_revenue_cents || 0) / 100,
      totalExpenses: (kpis.total_expenses_cents || 0) / 100,
      fixedExpenses: (kpis.fixed_expenses_cents || 0) / 100,
      variableExpenses: (kpis.variable_expenses_cents || 0) / 100,
      netProfit: (kpis.net_profit_cents || 0) / 100,
      accountsReceivable: (kpis.accounts_receivable_cents || 0) / 100,
      accountsPayable: (kpis.accounts_payable_cents || 0) / 100,
      completedAppointmentsCount: kpis.completed_appointments_count || 0,
      averageTicket: (kpis.average_ticket_cents || 0) / 100,
    };
  },

  async getPaymentMethods(): Promise<PaymentMethod[]> {
    const list = await apiClient.get<PaymentMethod[]>('/finance/payment-methods');
    return list;
  },

  async createPaymentMethod(name: string, code?: string, fee_percentage?: number): Promise<PaymentMethod> {
    return await apiClient.post<PaymentMethod>('/finance/payment-methods', {
      name,
      code: code || name.toLowerCase().replace(/\s+/g, '_'),
      fee_percentage: fee_percentage || 0,
    });
  },

  async getExpenseCategories(): Promise<ExpenseCategory[]> {
    const list = await apiClient.get<Array<{ id: string; name: string; cost_type: string; is_active: boolean }>>('/finance/expense-categories');
    return list.map((c) => ({
      id: c.id,
      name: c.name,
      cost_type: c.cost_type?.toLowerCase() === 'fixed' ? 'fixed' : 'variable',
      is_active: c.is_active,
    }));
  },

  async createExpenseCategory(name: string, cost_type: CostType = 'variable'): Promise<ExpenseCategory> {
    const res = await apiClient.post<{ id: string; name: string; cost_type: string; is_active: boolean }>('/finance/expense-categories', {
      name,
      cost_type: cost_type.toUpperCase(),
    });
    return {
      id: res.id,
      name: res.name,
      cost_type: res.cost_type?.toLowerCase() === 'fixed' ? 'fixed' : 'variable',
      is_active: res.is_active,
    };
  },

  async getDRE(year?: number, month?: number) {
    let query = `?year=${year || new Date().getFullYear()}`;
    if (month) query += `&month=${month}`;
    return await apiClient.get<{ period: any; dre: any }>(`/finance/dre${query}`);
  },
};
