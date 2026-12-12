// ========================================================================
// SISTEMA DE GESTÃO — CAMILA RODRIGUES BEAUTY STUDIO
// Service: Loyalty Service (Connected to Express API)
// ========================================================================

import { apiClient } from '../lib/apiClient';

export interface LoyaltyAccount {
  id: string;
  client_id: string;
  points_balance: number;
  total_points_earned: number;
  tier: string;
  updated_at: string;
  client?: {
    id: string;
    full_name: string;
    phone?: string;
    email?: string;
  } | null;
}

export const loyaltyService = {
  async getRanking(): Promise<LoyaltyAccount[]> {
    return await apiClient.get<LoyaltyAccount[]>('/loyalty/ranking');
  },

  async adjustPoints(clientId: string, points: number, reason: string): Promise<LoyaltyAccount> {
    return await apiClient.post<LoyaltyAccount>('/loyalty/adjust', {
      client_id: clientId,
      points,
      reason,
    });
  },
};
