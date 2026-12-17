// ========================================================================
// SISTEMA DE GESTÃO — CAMILA RODRIGUES BEAUTY STUDIO
// Service: Notifications Service (100% PostgreSQL REST API)
// ========================================================================

import { AppNotification, SystemAlert } from '../types';
import { apiClient } from '../lib/apiClient';

interface RawNotification {
  id: string;
  organization_id: string;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  action_url?: string | null;
  created_at: string;
}

interface NotificationsPayload {
  notifications: RawNotification[];
  systemAlerts: Array<{
    id: string;
    title: string;
    message: string;
    severity: 'info' | 'warning' | 'error';
    link?: string;
  }>;
}

export const notificationsService = {
  async getFeed(): Promise<{ notifications: AppNotification[]; systemAlerts: SystemAlert[] }> {
    const data = await apiClient.get<NotificationsPayload>('/notifications');

    const notifications: AppNotification[] = (data.notifications || []).map((n) => ({
      id: n.id,
      user_id: n.organization_id,
      title: n.title,
      message: n.message,
      type: n.type?.toLowerCase() === 'alert' ? 'warning' : 'info',
      is_read: n.is_read,
      link: n.action_url || undefined,
      created_at: n.created_at,
    }));

    const systemAlerts: SystemAlert[] = (data.systemAlerts || []).map((a) => ({
      id: a.id,
      title: a.title,
      description: a.message,
      type: a.severity === 'error' ? 'urgent' : a.severity === 'warning' ? 'warning' : 'info',
      timestamp: new Date().toISOString(),
      link: a.link,
    }));

    return { notifications, systemAlerts };
  },

  async markAsRead(id: string): Promise<void> {
    await apiClient.put(`/notifications/${id}/read`, {});
  },

  async markAllAsRead(): Promise<void> {
    await apiClient.put('/notifications/read-all', {});
  },
};
