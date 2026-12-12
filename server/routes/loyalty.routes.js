// ========================================================================
// BEAUTY STUDIO OS 2.0 — LOYALTY & REWARDS ROUTES
// ========================================================================

import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate, logAudit } from '../middleware/auth.js';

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
      take: 50,
    });
    res.json(accounts);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao carregar ranking de fidelidade.' });
  }
});

// POST /api/loyalty/adjust - Add / Redeem Points manually
router.post('/adjust', async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const { client_id, points, reason } = req.body;

    const account = await prisma.loyaltyAccount.findFirst({
      where: { client_id, organization_id: orgId },
    });

    if (!account) return res.status(404).json({ error: 'Conta de fidelidade não encontrada.' });

    const newBalance = Math.max(0, account.points_balance + Number(points));
    let tier = 'STANDARD';
    if (newBalance >= 500) tier = 'VIP';
    else if (newBalance >= 300) tier = 'GOLD';
    else if (newBalance >= 150) tier = 'SILVER';

    const updated = await prisma.loyaltyAccount.update({
      where: { id: account.id },
      data: {
        points_balance: newBalance,
        total_points_earned: points > 0 ? account.total_points_earned + points : account.total_points_earned,
        tier: tier,
      },
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'loyalty', account.id, 'UPDATE', { oldPoints: account.points_balance }, { newPoints: newBalance, reason }, req);

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao ajustar pontos de fidelidade.' });
  }
});

export default router;
