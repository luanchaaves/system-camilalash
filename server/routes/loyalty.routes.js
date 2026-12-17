// ========================================================================
// BEAUTY STUDIO OS 2.0 — LOYALTY & REWARDS ROUTES
// Transactional Point Adjustment, Duplicate Guard & RBAC
// ========================================================================

import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate, authorize, logAudit } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

// GET /api/loyalty/ranking - Client Loyalty Leaderboard
router.get('/ranking', async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const accounts = await prisma.loyaltyAccount.findMany({
      where: { organization_id: orgId },
      include: { client: true },
      orderBy: { points_balance: 'desc' },
      take: 100,
    });
    res.json(accounts);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao carregar ranking de fidelidade.' });
  }
});

// POST /api/loyalty/adjust - Add / Redeem Points manually (Transactional)
router.post('/adjust', authorize('OWNER', 'ADMIN', 'MANAGER', 'RECEPTIONIST'), async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const { client_id, points, reason } = req.body || {};

    if (!client_id) return res.status(400).json({ error: 'Cliente é obrigatória.' });
    const delta = Number(points);
    if (!Number.isInteger(delta) || delta === 0) {
      return res.status(400).json({ error: 'Informe uma quantidade inteira de pontos diferente de zero.' });
    }

    const lockKey = `loyalty:${orgId}:${client_id}`;
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${lockKey}))`;

      let account = await tx.loyaltyAccount.findFirst({
        where: { client_id, organization_id: orgId },
      });

      if (!account) {
        const client = await tx.client.findFirst({ where: { id: client_id, organization_id: orgId } });
        if (!client) return { error: 'Cliente não encontrada nesta organização.', status: 404 };
        account = await tx.loyaltyAccount.create({
          data: { organization_id: orgId, client_id, points_balance: 0 },
        });
      }

      if (delta < 0 && account.points_balance + delta < 0) {
        return { error: `Saldo insuficiente de pontos (atual: ${account.points_balance} pts).`, status: 400 };
      }

      const newBalance = account.points_balance + delta;
      const newTotalEarned = delta > 0 ? account.total_points_earned + delta : account.total_points_earned;
      let tier = 'STANDARD';
      if (newTotalEarned >= 500) tier = 'VIP';
      else if (newTotalEarned >= 300) tier = 'GOLD';
      else if (newTotalEarned >= 150) tier = 'SILVER';

      const updated = await tx.loyaltyAccount.update({
        where: { id: account.id },
        data: {
          points_balance: newBalance,
          total_points_earned: newTotalEarned,
          tier,
        },
        include: { client: true },
      });

      return { status: 200, updated, oldBalance: account.points_balance };
    });

    if (result.error) return res.status(result.status).json({ error: result.error });

    await logAudit(
      orgId,
      req.user.userId,
      req.user.fullName,
      'loyalty',
      result.updated.id,
      'UPDATE',
      { oldPoints: result.oldBalance },
      { newPoints: result.updated.points_balance, delta, reason: reason || null },
      req
    );

    res.json(result.updated);
  } catch (err) {
    console.error('[LOYALTY_ADJUST_ERROR]', err.message);
    res.status(500).json({ error: 'Erro ao ajustar pontos de fidelidade.' });
  }
});

export default router;
