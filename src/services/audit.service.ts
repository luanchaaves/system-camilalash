// ========================================================================
// SISTEMA DE GESTÃO — CAMILA RODRIGUES BEAUTY STUDIO
// Service: Audit Service (Histórico e Auditoria)
// ========================================================================

import { AuditLog, AuditAction } from '../types';
import { apiClient } from '../lib/apiClient';

export interface CreateAuditLogDTO {
  entity_type: string;
  entity_id?: string;
  action: AuditAction;
  description: string;
  changes?: Record<string, unknown>;
}

export const auditService = {
  async getAll(): Promise<AuditLog[]> {
    try {
      return await apiClient.get<AuditLog[]>('/settings/audit-logs?limit=100');
    } catch {
      return [];
    }
  },

  async getRecentLogs(limit: number = 30): Promise<AuditLog[]> {
    try {
      return await apiClient.get<AuditLog[]>(`/settings/audit-logs?limit=${limit}`);
    } catch {
      return [];
    }
  },

  async log(_dto: CreateAuditLogDTO): Promise<void> {
    // Audit logs are securely recorded on the backend middleware
  },
};
