// ========================================================================
// BEAUTY STUDIO OS 2.0 — SERVICES & CATEGORIES ROUTES
// Strict Multi-Tenant FK Verification, RBAC & Category CRUD
// ========================================================================

import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate, authorize, logAudit } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

// GET /api/services - List all services & categories
router.get('/', async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const [services, categories] = await Promise.all([
      prisma.service.findMany({
        where: { organization_id: orgId },
        include: { category: true },
        orderBy: [{ display_order: 'asc' }, { name: 'asc' }],
      }),
      prisma.serviceCategory.findMany({
        where: { organization_id: orgId },
        orderBy: { display_order: 'asc' },
      }),
    ]);

    res.json({ services, categories });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao listar serviços.' });
  }
});

// POST /api/services/categories - Create Category
router.post('/categories', authorize('OWNER', 'ADMIN', 'MANAGER'), async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const { name, description, display_order } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Nome da categoria é obrigatório.' });
    }

    const category = await prisma.serviceCategory.create({
      data: {
        organization_id: orgId,
        name: String(name).trim(),
        description: description || null,
        display_order: Number(display_order || 0),
        is_active: true,
      },
    });
    await logAudit(orgId, req.user.userId, req.user.fullName, 'service_category', category.id, 'CREATE', null, category, req);
    res.status(201).json(category);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao criar categoria de serviço.' });
  }
});

// POST /api/services - Create Service
router.post('/', authorize('OWNER', 'ADMIN', 'MANAGER'), async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const body = req.body || {};

    if (!body.name || !String(body.name).trim()) {
      return res.status(400).json({ error: 'Nome do procedimento é obrigatório.' });
    }

    const priceCents =
      body.price_cents !== undefined
        ? Number(body.price_cents)
        : Math.round(Number(body.price ?? 0) * 100);
    const duration = Number(body.duration_minutes ?? 120);

    if (!Number.isFinite(priceCents) || priceCents < 0 || !Number.isFinite(duration) || duration < 15) {
      return res.status(400).json({ error: 'Preço deve ser não-negativo e duração mínima de 15 minutos.' });
    }

    if (body.category_id) {
      const cat = await prisma.serviceCategory.findFirst({ where: { id: body.category_id, organization_id: orgId } });
      if (!cat) return res.status(404).json({ error: 'Categoria não encontrada nesta organização.' });
    }

    const service = await prisma.service.create({
      data: {
        organization_id: orgId,
        category_id: body.category_id || null,
        name: String(body.name).trim(),
        description: body.description || '',
        price_cents: Math.round(priceCents),
        duration_minutes: Math.round(duration),
        maintenance_price_cents:
          body.maintenance_price !== undefined && body.maintenance_price !== null && body.maintenance_price !== ''
            ? Math.max(0, Math.round(Number(body.maintenance_price) * 100))
            : null,
        maintenance_duration_minutes: body.maintenance_duration_minutes ? Number(body.maintenance_duration_minutes) : null,
        maintenance_interval_days: body.maintenance_interval_days ? Number(body.maintenance_interval_days) : 21,
        cost_price_cents: body.cost_price ? Math.max(0, Math.round(Number(body.cost_price) * 100)) : 0,
        min_deposit_cents: body.min_deposit ? Math.max(0, Math.round(Number(body.min_deposit) * 100)) : 0,
        is_active: body.is_active !== undefined ? Boolean(body.is_active) : true,
        is_public_booking: body.is_public_booking !== undefined ? Boolean(body.is_public_booking) : true,
      },
      include: { category: true },
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'service', service.id, 'CREATE', null, service, req);
    res.status(201).json(service);
  } catch (err) {
    console.error('[SERVICE_CREATE_ERROR]', err.message);
    res.status(500).json({ error: 'Erro ao criar serviço.' });
  }
});

// PUT /api/services/:id - Update Service
router.put('/:id', authorize('OWNER', 'ADMIN', 'MANAGER'), async (req, res) => {
  try {
    const { id } = req.params;
    const orgId = req.user.organizationId;
    const body = req.body || {};

    const existing = await prisma.service.findFirst({ where: { id, organization_id: orgId } });
    if (!existing) return res.status(404).json({ error: 'Serviço não encontrado.' });

    if (body.category_id) {
      const cat = await prisma.serviceCategory.findFirst({ where: { id: body.category_id, organization_id: orgId } });
      if (!cat) return res.status(404).json({ error: 'Categoria não encontrada nesta organização.' });
    }

    const nextPriceCents =
      body.price !== undefined
        ? Math.round(Number(body.price) * 100)
        : body.price_cents !== undefined
        ? Number(body.price_cents)
        : existing.price_cents;

    if (!Number.isFinite(nextPriceCents) || nextPriceCents < 0) {
      return res.status(400).json({ error: 'Preço inválido.' });
    }

    const updated = await prisma.service.update({
      where: { id },
      data: {
        category_id: body.category_id !== undefined ? body.category_id || null : existing.category_id,
        name: body.name !== undefined ? String(body.name).trim() : existing.name,
        description: body.description !== undefined ? body.description : existing.description,
        price_cents: Math.round(nextPriceCents),
        duration_minutes: body.duration_minutes ? Math.max(15, Number(body.duration_minutes)) : existing.duration_minutes,
        maintenance_price_cents:
          body.maintenance_price !== undefined
            ? body.maintenance_price === null || body.maintenance_price === ''
              ? null
              : Math.max(0, Math.round(Number(body.maintenance_price) * 100))
            : existing.maintenance_price_cents,
        maintenance_duration_minutes:
          body.maintenance_duration_minutes !== undefined ? Number(body.maintenance_duration_minutes) : existing.maintenance_duration_minutes,
        maintenance_interval_days:
          body.maintenance_interval_days !== undefined ? Number(body.maintenance_interval_days) : existing.maintenance_interval_days,
        cost_price_cents:
          body.cost_price !== undefined ? Math.max(0, Math.round(Number(body.cost_price) * 100)) : existing.cost_price_cents,
        min_deposit_cents:
          body.min_deposit !== undefined ? Math.max(0, Math.round(Number(body.min_deposit) * 100)) : existing.min_deposit_cents,
        is_active: body.is_active !== undefined ? Boolean(body.is_active) : existing.is_active,
        is_public_booking: body.is_public_booking !== undefined ? Boolean(body.is_public_booking) : existing.is_public_booking,
      },
      include: { category: true },
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'service', id, 'UPDATE', existing, updated, req);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao atualizar serviço.' });
  }
});

// DELETE /api/services/:id - Delete or Inactivate Service
router.delete('/:id', authorize('OWNER', 'ADMIN', 'MANAGER'), async (req, res) => {
  try {
    const { id } = req.params;
    const orgId = req.user.organizationId;

    const existing = await prisma.service.findFirst({
      where: { id, organization_id: orgId },
      include: { appointments: { take: 1 } },
    });

    if (!existing) return res.status(404).json({ error: 'Serviço não encontrado.' });

    if (existing.appointments.length > 0) {
      await prisma.service.update({ where: { id }, data: { is_active: false } });
      await logAudit(orgId, req.user.userId, req.user.fullName, 'service', id, 'UPDATE', existing, { is_active: false }, req);
      return res.json({ message: 'Serviço inativado para manter histórico dos atendimentos.' });
    }

    await prisma.service.delete({ where: { id } });
    await logAudit(orgId, req.user.userId, req.user.fullName, 'service', id, 'DELETE', existing, null, req);
    res.json({ message: 'Serviço removido com sucesso.' });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao excluir serviço.' });
  }
});

export default router;
