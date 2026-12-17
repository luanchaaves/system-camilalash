// ========================================================================
// SISTEMA DE GESTÃO — CAMILA RODRIGUES BEAUTY STUDIO
// Context: NotificationContext.tsx (100% Real PostgreSQL Backend)
// ========================================================================

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { AppNotification, SystemAlert } from '../types';
import { notificationsService } from '../services/notifications.service';
import { useAuth } from './AuthContext';

interface NotificationContextType {
  notifications: AppNotification[];
  unreadCount: number;
  systemAlerts: SystemAlert[];
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated } = useAuth();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [systemAlerts, setSystemAlerts] = useState<SystemAlert[]>([]);

  const refreshNotifications = useCallback(async () => {
    if (!isAuthenticated) {
      setNotifications([]);
      setSystemAlerts([]);
      return;
    }
    try {
      const feed = await notificationsService.getFeed();
      setNotifications(feed.notifications);
      setSystemAlerts(feed.systemAlerts);
    } catch {
      // Silently ignore when unauthenticated or offline
    }
  }, [isAuthenticated]);

  useEffect(() => {
    refreshNotifications();
    if (!isAuthenticated) return;
    const timer = setInterval(refreshNotifications, 60000);
    return () => clearInterval(timer);
  }, [isAuthenticated, refreshNotifications]);

  const markAsRead = async (id: string) => {
    await notificationsService.markAsRead(id);
    await refreshNotifications();
  };

  const markAllAsRead = async () => {
    await notificationsService.markAllAsRead();
    await refreshNotifications();
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length + systemAlerts.length;

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        systemAlerts,
        markAsRead,
        markAllAsRead,
        refreshNotifications,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotifications = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications deve ser utilizado dentro de um NotificationProvider');
  }
  return context;
};
