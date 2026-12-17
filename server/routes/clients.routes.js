// ========================================================================
// BEAUTY STUDIO OS 2.0 — CLIENTS & CRM 360 ROUTES
// ========================================================================

import { Router } from 'express';
import { z } from 'zod';
import prisma from '../lib/prisma.js';
import { authenticate, authorize, logAudit } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

const VALID_CLIENT_STATUSES = new Set(['ACTIVE', 'INACTIVE', 'VIP', 'BLOCKED']);

const clientSchema = z.object({
  full_name: z.string().min(2, 'Nome deve ter no mínimo 2 caracteres'),
  phone: z.string().min(8, 'Telefone inválido'),
  whatsapp: z.string().optional().nullable(),
  email: z.string().email('E-mail inválido').optional().nullable().or(z.literal('')),
  birth_date: z.string().optional().nullable(),
  origin: z.string().optional().nullable(),
  status: z.enum(['ACTIVE', 'INACTIVE', 'VIP', 'BLOCKED']).default('ACTIVE'),
  notes: z.string().optional().nullable(),
  allergies: z.string().optional().nullable(),
});

// GET /api/clients - List with search, filters & pagination
router.get('/', async (req, res) => {
  try {
    const { search, status, page = 1, limit = 50 } = req.query;
    const orgId = req.user.organizationId;

    const where = {
      organization_id: orgId,
      ...(status && VALID_CLIENT_STATUSES.has(String(status)) ? { status: String(status) } : {}),
      ...(search
        ? {
            OR: [
              { full_name: { contains: String(search), mode: 'insensitive' } },
              { phone: { contains: String(search) } },
              { email: { contains: String(search), mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, clients] = await Promise.all([
      prisma.client.count({ where }),
      prisma.client.findMany({
        where,
        include: {
          appointments: {
            orderBy: { start_time: 'desc' },
            take: 5,
            include: { service: true },
          },
          lash_charts: {
            orderBy: { created_at: 'desc' },
            take: 1,
          },
          loyalty_account: true,
        },
        orderBy: { full_name: 'asc' },
        skip: (Number(page) - 1) * Number(limit),
        take: Number(limit),
      }),
    ]);

    res.json({
      data: clients,
      meta: {
        total,
        page: Number(page),
        limit: Number(limit),
        pages: Math.ceil(total / Number(limit)),
      },
    });
  } catch (err) {
    console.error('[CLIENTS_GET_ERROR]', err);
    res.status(500).json({ error: 'Erro ao listar clientes.' });
  }
});

// GET /api/clients/:id - 360 Client View
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const orgId = req.user.organizationId;

    const client = await prisma.client.findFirst({
      where: { id, organization_id: orgId },
      include: {
        appointments: {
          orderBy: { start_time: 'desc' },
          include: { service: true, payment_method: true },
        },
        financial_entries: {
          orderBy: { date: 'desc' },
          include: { payment_method: true },
        },
        lash_charts: {
          orderBy: { created_at: 'desc' },
        },
        loyalty_account: true,
      },
    });

    if (!client) {
      return res.status(404).json({ error: 'Cliente não encontrada.' });
    }

    res.json(client);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao buscar detalhes da cliente.' });
  }
});

// POST /api/clients - Create Client
router.post('/', async (req, res) => {
  try {
    const parseResult = clientSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({ error: parseResult.error.issues[0]?.message || 'Dados inválidos.' });
    }

    const orgId = req.user.organizationId;
    const data = parseResult.data;

    // Verificar telefone duplicado
    const existing = await prisma.client.findFirst({
      where: { organization_id: orgId, phone: data.phone },
    });

    if (existing) {
      return res.status(409).json({ error: 'Já existe uma cliente cadastrada com este telefone.' });
    }

    const client = await prisma.client.create({
      data: {
        organization_id: orgId,
        full_name: data.full_name,
        phone: data.phone,
        whatsapp: data.whatsapp || data.phone,
        email: data.email || null,
        birth_date: data.birth_date ? new Date(data.birth_date) : null,
        origin: data.origin,
        status: data.status,
        notes: data.notes,
        allergies: data.allergies,
      },
    });

    // Inicializar conta de fidelidade
    await prisma.loyaltyAccount.create({
      data: {
        organization_id: orgId,
        client_id: client.id,
        points_balance: 0,
      },
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'client', client.id, 'CREATE', null, client, req);

    res.status(201).json(client);
  } catch (err) {
    console.error('[CLIENT_CREATE_ERROR]', err);
    res.status(500).json({ error: 'Erro ao cadastrar cliente.' });
  }
});

// PUT /api/clients/:id - Update Client
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const orgId = req.user.organizationId;

    const existing = await prisma.client.findFirst({
      where: { id, organization_id: orgId },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Cliente não encontrada.' });
    }

    const body = req.body;
    const updated = await prisma.client.update({
      where: { id },
      data: {
        full_name: body.full_name ?? existing.full_name,
        phone: body.phone ?? existing.phone,
        whatsapp: body.whatsapp ?? existing.whatsapp,
        email: body.email !== undefined ? body.email || null : existing.email,
        birth_date: body.birth_date !== undefined ? (body.birth_date ? new Date(body.birth_date) : null) : existing.birth_date,
        origin: body.origin ?? existing.origin,
        status: body.status ?? existing.status,
        notes: body.notes !== undefined ? body.notes : existing.notes,
        allergies: body.allergies !== undefined ? body.allergies : existing.allergies,
      },
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'client', id, 'UPDATE', existing, updated, req);

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao atualizar dados da cliente.' });
  }
});

// DELETE /api/clients/:id - Safe Inactivate or Delete (RBAC)
router.delete('/:id', authorize('OWNER', 'ADMIN', 'MANAGER'), async (req, res) => {
  try {
    const { id } = req.params;
    const orgId = req.user.organizationId;

    const existing = await prisma.client.findFirst({
      where: { id, organization_id: orgId },
      include: { appointments: true },
    });

    if (!existing) {
      return res.status(404).json({ error: 'Cliente não encontrada.' });
    }

    // Se já tiver atendimentos históricos, inativar com integridade referencial
    if (existing.appointments.length > 0) {
      const inactivated = await prisma.client.update({
        where: { id },
        data: { status: 'INACTIVE' },
      });
      await logAudit(orgId, req.user.userId, req.user.fullName, 'client', id, 'UPDATE', existing, inactivated, req);
      return res.json({ message: 'Cliente inativada com sucesso para preservar histórico de atendimentos.', status: 'INACTIVE' });
    }

    await prisma.client.delete({ where: { id } });
    await logAudit(orgId, req.user.userId, req.user.fullName, 'client', id, 'DELETE', existing, null, req);

    res.json({ message: 'Cliente excluída com sucesso.' });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao excluir cliente.' });
  }
});

export default router;
