// ========================================================================
// BEAUTY STUDIO OS 2.0 — SERVICES & CATEGORIES ROUTES
// ========================================================================

import { Router } from 'express';
import { z } from 'zod';
import prisma from '../lib/prisma.js';
import { authenticate, logAudit } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

// GET /api/services - List all active services grouped by category
router.get('/', async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const services = await prisma.service.findMany({
      where: { organization_id: orgId },
      include: { category: true },
      orderBy: [{ display_order: 'asc' }, { name: 'asc' }],
    });

    const categories = await prisma.serviceCategory.findMany({
      where: { organization_id: orgId },
      orderBy: { display_order: 'asc' },
    });

    res.json({ services, categories });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao listar serviços.' });
  }
});

// POST /api/services - Create Service
router.post('/', async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const body = req.body;

    const service = await prisma.service.create({
      data: {
        organization_id: orgId,
        category_id: body.category_id || null,
        name: body.name,
        description: body.description || '',
        price_cents: Math.round(Number(body.price || body.price_cents / 100) * 100),
        duration_minutes: Number(body.duration_minutes || 120),
        maintenance_price_cents: body.maintenance_price ? Math.round(Number(body.maintenance_price) * 100) : null,
        maintenance_duration_minutes: body.maintenance_duration_minutes ? Number(body.maintenance_duration_minutes) : null,
        maintenance_interval_days: body.maintenance_interval_days ? Number(body.maintenance_interval_days) : 21,
        cost_price_cents: body.cost_price ? Math.round(Number(body.cost_price) * 100) : 0,
        min_deposit_cents: body.min_deposit ? Math.round(Number(body.min_deposit) * 100) : 0,
        is_active: body.is_active !== undefined ? body.is_active : true,
        is_public_booking: body.is_public_booking !== undefined ? body.is_public_booking : true,
      },
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'service', service.id, 'CREATE', null, service, req);

    res.status(201).json(service);
  } catch (err) {
    console.error('[SERVICE_CREATE_ERROR]', err);
    res.status(500).json({ error: 'Erro ao criar serviço.' });
  }
});

// PUT /api/services/:id - Update Service
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const orgId = req.user.organizationId;
    const body = req.body;

    const existing = await prisma.service.findFirst({ where: { id, organization_id: orgId } });
    if (!existing) return res.status(404).json({ error: 'Serviço não encontrado.' });

    const updated = await prisma.service.update({
      where: { id },
      data: {
        category_id: body.category_id !== undefined ? body.category_id : existing.category_id,
        name: body.name ?? existing.name,
        description: body.description ?? existing.description,
        price_cents: body.price !== undefined ? Math.round(Number(body.price) * 100) : (body.price_cents ?? existing.price_cents),
        duration_minutes: body.duration_minutes ? Number(body.duration_minutes) : existing.duration_minutes,
        maintenance_price_cents: body.maintenance_price !== undefined ? Math.round(Number(body.maintenance_price) * 100) : existing.maintenance_price_cents,
        maintenance_duration_minutes: body.maintenance_duration_minutes !== undefined ? Number(body.maintenance_duration_minutes) : existing.maintenance_duration_minutes,
        maintenance_interval_days: body.maintenance_interval_days !== undefined ? Number(body.maintenance_interval_days) : existing.maintenance_interval_days,
        cost_price_cents: body.cost_price !== undefined ? Math.round(Number(body.cost_price) * 100) : existing.cost_price_cents,
        min_deposit_cents: body.min_deposit !== undefined ? Math.round(Number(body.min_deposit) * 100) : existing.min_deposit_cents,
        is_active: body.is_active !== undefined ? body.is_active : existing.is_active,
        is_public_booking: body.is_public_booking !== undefined ? body.is_public_booking : existing.is_public_booking,
      },
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'service', id, 'UPDATE', existing, updated, req);

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao atualizar serviço.' });
  }
});

// DELETE /api/services/:id - Delete or Inactivate Service
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const orgId = req.user.organizationId;

    const existing = await prisma.service.findFirst({
      where: { id, organization_id: orgId },
      include: { appointments: true },
    });

    if (!existing) return res.status(404).json({ error: 'Serviço não encontrado.' });

    if (existing.appointments.length > 0) {
      await prisma.service.update({ where: { id }, data: { is_active: false } });
      return res.json({ message: 'Serviço inativado para manter histórico dos atendimentos.' });
    }

    await prisma.service.delete({ where: { id } });
    res.json({ message: 'Serviço removido com sucesso.' });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao excluir serviço.' });
  }
});

export default router;
