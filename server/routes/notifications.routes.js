// ========================================================================
// BEAUTY STUDIO OS 2.0 — NOTIFICATIONS & LIVE OPERATIONAL ALERTS ROUTES
// Backed by PostgreSQL Notification Table + Real-Time Operational Checks
// ========================================================================

import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

// GET /api/notifications - List persisted notifications + live operational alerts
router.get('/', async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const now = new Date();
    const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    const [persisted, lowStockItems, upcomingAppointments, overdueExpenses] = await Promise.all([
      prisma.notification.findMany({
        where: { organization_id: orgId },
        orderBy: { created_at: 'desc' },
        take: 30,
      }),
      prisma.inventoryItem.findMany({
        where: { organization_id: orgId },
        select: { id: true, name: true, quantity: true, min_quantity: true, unit: true },
      }),
      prisma.appointment.findMany({
        where: {
          organization_id: orgId,
          status: { in: ['PENDING_CONFIRMATION', 'SCHEDULED'] },
          start_time: { gte: now, lte: in24h },
        },
        include: { client: { select: { full_name: true } }, service: { select: { name: true } } },
        take: 10,
      }),
      prisma.financialExpense.count({
        where: {
          organization_id: orgId,
          status: { in: ['PENDING', 'OVERDUE'] },
          due_date: { lt: now },
        },
      }),
    ]);

    const systemAlerts = [];

    const criticalStock = lowStockItems.filter((i) => Number(i.quantity) <= Number(i.min_quantity));
    if (criticalStock.length > 0) {
      systemAlerts.push({
        id: 'alert_low_stock',
        title: 'Alerta de Estoque Mínimo',
        message: `${criticalStock.length} insumo(s) abaixo ou no limite mínimo (${criticalStock[0].name}).`,
        severity: 'warning',
        link: '/estoque',
      });
    }

    if (upcomingAppointments.length > 0) {
      systemAlerts.push({
        id: 'alert_upcoming_24h',
        title: 'Atendimentos nas Próximas 24h',
        message: `${upcomingAppointments.length} atendimento(s) aguardando confirmação ou previstos nas próximas 24h.`,
        severity: 'info',
        link: '/agenda',
      });
    }

    if (overdueExpenses > 0) {
      systemAlerts.push({
        id: 'alert_overdue_expenses',
        title: 'Contas a Pagar Vencidas',
        message: `${overdueExpenses} despesa(s) pendente(s) com vencimento ultrapassado.`,
        severity: 'error',
        link: '/financeiro',
      });
    }

    res.json({ notifications: persisted, systemAlerts });
  } catch (err) {
    console.error('[NOTIFICATIONS_GET_ERROR]', err.message);
    res.status(500).json({ error: 'Erro ao carregar notificações.' });
  }
});

// PUT /api/notifications/:id/read
router.put('/:id/read', async (req, res) => {
  try {
    const { id } = req.params;
    const orgId = req.user.organizationId;
    await prisma.notification.updateMany({
      where: { id, organization_id: orgId },
      data: { is_read: true },
    });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao marcar notificação como lida.' });
  }
});

// PUT /api/notifications/read-all
router.put('/read-all', async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    await prisma.notification.updateMany({
      where: { organization_id: orgId, is_read: false },
      data: { is_read: true },
    });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao marcar notificações como lidas.' });
  }
});

export default router;
