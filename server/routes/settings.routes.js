// ========================================================================
// BEAUTY STUDIO OS 2.0 — SETTINGS & AUDIT LOGS ROUTER
// ========================================================================

import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate, authorizeRole, logAudit } from '../middleware/auth.js';

const router = Router();

// GET /api/settings — Retorna dados e configurações do Studio/Organização
router.get('/', authenticate, async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const org = await prisma.organization.findUnique({
      where: { id: orgId },
      select: {
        id: true,
        name: true,
        slug: true,
        logo_url: true,
        address: true,
        phone: true,
        whatsapp: true,
        instagram: true,
        email: true,
        website: true,
        business_hours: true,
        cancellation_policy: true,
        updated_at: true,
      },
    });

    if (!org) {
      return res.status(404).json({ error: 'Organização não encontrada.' });
    }

    res.json(org);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao carregar configurações do Studio.' });
  }
});

// PUT /api/settings — Atualiza dados do Studio (Apenas OWNER/ADMIN/MANAGER)
router.put('/', authenticate, authorizeRole(['OWNER', 'ADMIN', 'MANAGER']), async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const {
      name,
      logo_url,
      address,
      phone,
      whatsapp,
      instagram,
      email,
      website,
      business_hours,
      cancellation_policy,
    } = req.body;

    const updated = await prisma.organization.update({
      where: { id: orgId },
      data: {
        name: name !== undefined ? name : undefined,
        logo_url: logo_url !== undefined ? logo_url : undefined,
        address: address !== undefined ? address : undefined,
        phone: phone !== undefined ? phone : undefined,
        whatsapp: whatsapp !== undefined ? whatsapp : undefined,
        instagram: instagram !== undefined ? instagram : undefined,
        email: email !== undefined ? email : undefined,
        website: website !== undefined ? website : undefined,
        business_hours: business_hours !== undefined ? business_hours : undefined,
        cancellation_policy: cancellation_policy !== undefined ? cancellation_policy : undefined,
      },
    });

    await logAudit(
      orgId,
      req.user.userId,
      'settings',
      orgId,
      'UPDATE',
      'Configurações operacionais do Studio foram atualizadas.',
      req.body
    );

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao atualizar configurações do Studio.' });
  }
});

// GET /api/settings/audit-logs — Retorna logs de auditoria
router.get('/audit-logs', authenticate, authorizeRole(['OWNER', 'ADMIN']), async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const limit = Math.min(Number(req.query.limit) || 50, 100);

    const logs = await prisma.auditLog.findMany({
      where: { organization_id: orgId },
      include: {
        user: {
          select: { id: true, full_name: true, email: true, role: true },
        },
      },
      orderBy: { created_at: 'desc' },
      take: limit,
    });

    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao carregar logs de auditoria.' });
  }
});

export default router;
