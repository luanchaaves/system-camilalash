// ========================================================================
// BEAUTY STUDIO OS 2.0 — SETTINGS, RBAC USERS & AUDIT LOGS ROUTER
// ========================================================================

import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import prisma from '../lib/prisma.js';
import { authenticate, authorize, logAudit } from '../middleware/auth.js';

const router = Router();

const DEFAULT_BUSINESS_HOURS = {
  monday: { isOpen: false, open: '09:00', close: '19:00' },
  tuesday: { isOpen: true, open: '09:00', close: '19:00' },
  wednesday: { isOpen: true, open: '09:00', close: '19:00' },
  thursday: { isOpen: true, open: '09:00', close: '19:00' },
  friday: { isOpen: true, open: '09:00', close: '19:00' },
  saturday: { isOpen: true, open: '09:00', close: '17:00' },
  sunday: { isOpen: false, open: '09:00', close: '18:00' },
};

const SHORT_TO_LONG_DAYS = {
  mon: 'monday',
  tue: 'tuesday',
  wed: 'wednesday',
  thu: 'thursday',
  fri: 'friday',
  sat: 'saturday',
  sun: 'sunday',
};

function normalizeBusinessHours(raw) {
  if (!raw || typeof raw !== 'object') return DEFAULT_BUSINESS_HOURS;
  const out = { ...DEFAULT_BUSINESS_HOURS };
  for (const [k, v] of Object.entries(raw)) {
    const longKey = SHORT_TO_LONG_DAYS[k] || k;
    if (longKey in out && v && typeof v === 'object') {
      out[longKey] = {
        isOpen: Boolean(v.isOpen),
        open: v.open || '09:00',
        close: v.close || '19:00',
        ...(v.lunchStart ? { lunchStart: v.lunchStart } : {}),
        ...(v.lunchEnd ? { lunchEnd: v.lunchEnd } : {}),
      };
    }
  }
  return out;
}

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

    res.json({
      ...org,
      studio_name: org.name,
      business_hours: normalizeBusinessHours(org.business_hours),
    });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao carregar configurações do Studio.' });
  }
});

// PUT /api/settings — Atualiza dados do Studio (Apenas OWNER/ADMIN/MANAGER)
router.put('/', authenticate, authorize('OWNER', 'ADMIN', 'MANAGER'), async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const {
      name,
      studio_name,
      logo_url,
      address,
      phone,
      whatsapp,
      instagram,
      email,
      website,
      business_hours,
      cancellation_policy,
    } = req.body || {};

    const resolvedName = name !== undefined ? name : studio_name;

    const updated = await prisma.organization.update({
      where: { id: orgId },
      data: {
        name: resolvedName !== undefined ? String(resolvedName).trim() : undefined,
        logo_url: logo_url !== undefined ? logo_url : undefined,
        address: address !== undefined ? address : undefined,
        phone: phone !== undefined ? phone : undefined,
        whatsapp: whatsapp !== undefined ? whatsapp : undefined,
        instagram: instagram !== undefined ? instagram : undefined,
        email: email !== undefined ? email : undefined,
        website: website !== undefined ? website : undefined,
        business_hours: business_hours !== undefined ? normalizeBusinessHours(business_hours) : undefined,
        cancellation_policy: cancellation_policy !== undefined ? cancellation_policy : undefined,
      },
    });

    await logAudit(
      orgId,
      req.user.userId,
      req.user.fullName,
      'settings',
      orgId,
      'UPDATE',
      null,
      { name: updated.name, updated_fields: Object.keys(req.body || {}) },
      req
    );

    res.json({
      ...updated,
      studio_name: updated.name,
      business_hours: normalizeBusinessHours(updated.business_hours),
    });
  } catch (err) {
    console.error('[SETTINGS_UPDATE_ERROR]', err.message);
    res.status(500).json({ error: 'Erro ao atualizar configurações do Studio.' });
  }
});

// GET /api/settings/users — Lista usuários da organização (OWNER/ADMIN)
router.get('/users', authenticate, authorize('OWNER', 'ADMIN'), async (req, res) => {
  try {
    const users = await prisma.user.findMany({
      where: { organization_id: req.user.organizationId },
      select: {
        id: true,
        email: true,
        full_name: true,
        role: true,
        is_active: true,
        last_login_at: true,
        created_at: true,
      },
      orderBy: { created_at: 'asc' },
    });
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao listar usuários.' });
  }
});

const createUserSchema = z.object({
  email: z.string().email('E-mail inválido').transform((v) => v.trim().toLowerCase()),
  full_name: z.string().min(2, 'Nome inválido'),
  password: z.string().min(8, 'Senha deve ter no mínimo 8 caracteres'),
  role: z.enum(['ADMIN', 'MANAGER', 'PROFESSIONAL', 'RECEPTIONIST', 'FINANCIAL']),
});

// POST /api/settings/users — Cria novo usuário na organização (OWNER/ADMIN)
router.post('/users', authenticate, authorize('OWNER', 'ADMIN'), async (req, res) => {
  try {
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Dados inválidos.' });
    }

    const { email, full_name, password, role } = parsed.data;
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return res.status(409).json({ error: 'Já existe um usuário com este e-mail.' });
    }

    const password_hash = await bcrypt.hash(password, 12);
    const created = await prisma.user.create({
      data: {
        organization_id: req.user.organizationId,
        email,
        full_name,
        password_hash,
        role,
        is_active: true,
      },
      select: { id: true, email: true, full_name: true, role: true, is_active: true, created_at: true },
    });

    await logAudit(req.user.organizationId, req.user.userId, req.user.fullName, 'user', created.id, 'CREATE', null, {
      email: created.email,
      role: created.role,
    }, req);

    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao criar usuário.' });
  }
});

// PUT /api/settings/users/:id — Atualiza perfil ou status ativo do usuário (OWNER/ADMIN)
router.put('/users/:id', authenticate, authorize('OWNER', 'ADMIN'), async (req, res) => {
  try {
    const { id } = req.params;
    const { role, is_active, full_name } = req.body || {};

    const target = await prisma.user.findFirst({
      where: { id, organization_id: req.user.organizationId },
    });
    if (!target) return res.status(404).json({ error: 'Usuário não encontrado.' });

    if (target.role === 'OWNER' && req.user.role !== 'OWNER') {
      return res.status(403).json({ error: 'Apenas o proprietário (OWNER) pode alterar a conta principal.' });
    }
    if (target.id === req.user.userId && is_active === false) {
      return res.status(400).json({ error: 'Você não pode desativar a própria conta.' });
    }

    const updated = await prisma.user.update({
      where: { id },
      data: {
        ...(role && target.role !== 'OWNER' ? { role } : {}),
        ...(typeof is_active === 'boolean' ? { is_active } : {}),
        ...(full_name ? { full_name } : {}),
      },
      select: { id: true, email: true, full_name: true, role: true, is_active: true },
    });

    if (is_active === false) {
      await prisma.refreshToken.updateMany({
        where: { user_id: id, revoked_at: null },
        data: { revoked_at: new Date() },
      });
    }

    await logAudit(req.user.organizationId, req.user.userId, req.user.fullName, 'user', id, 'UPDATE', {
      role: target.role,
      is_active: target.is_active,
    }, { role: updated.role, is_active: updated.is_active }, req);

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao atualizar usuário.' });
  }
});

// GET /api/settings/audit-logs — Retorna logs de auditoria (OWNER/ADMIN)
router.get('/audit-logs', authenticate, authorize('OWNER', 'ADMIN'), async (req, res) => {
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
