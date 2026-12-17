// ========================================================================
// BEAUTY STUDIO OS 2.0 — LASH ANAMNESE & TECHNICAL CHART ROUTES
// Strict Multi-Tenant Ownership Verification, Full CRUD & LGPD Protection
// ========================================================================

import { Router } from 'express';
import { z } from 'zod';
import prisma from '../lib/prisma.js';
import { authenticate, authorize, logAudit } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

const lashChartSchema = z
  .object({
    client_id: z.string().min(1, 'Cliente é obrigatória'),
    appointment_id: z.string().optional().nullable(),
    mapping_style: z.enum(['CAT_EYE', 'DOLL', 'SQUIRREL', 'NATURAL', 'OPEN_EYE', 'FOXY', 'WISPY']).default('NATURAL'),
    curve: z.string().min(1, 'Curvatura é obrigatória').max(20),
    thickness: z.string().min(1, 'Espessura é obrigatória').max(20),
    length_min_mm: z.number().int().min(5).max(18).default(7),
    length_max_mm: z.number().int().min(5).max(20).default(14),
    glue_brand: z.string().max(100).optional().nullable(),
    glue_lot: z.string().max(60).optional().nullable(),
    room_humidity_pct: z.number().min(0).max(100).optional().nullable(),
    room_temperature_c: z.number().min(0).max(50).optional().nullable(),
    reported_allergies: z.string().max(1000).optional().nullable(),
    eye_sensitivities: z.string().max(1000).optional().nullable(),
    before_photo_url: z.string().max(500).optional().nullable(),
    after_photo_url: z.string().max(500).optional().nullable(),
    consent_signed: z.boolean().default(false),
    notes: z.string().max(2000).optional().nullable(),
  })
  .refine((d) => d.length_min_mm <= d.length_max_mm, {
    message: 'O comprimento mínimo deve ser menor ou igual ao comprimento máximo.',
  });

function getClientIp(req) {
  const raw = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1';
  return typeof raw === 'string' ? raw.split(',')[0].trim().slice(0, 100) : '127.0.0.1';
}

// GET /api/lash-charts - List by client
router.get('/', async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const { client_id } = req.query;

    const charts = await prisma.lashChart.findMany({
      where: {
        organization_id: orgId,
        ...(client_id ? { client_id: String(client_id) } : {}),
      },
      include: {
        client: true,
        appointment: { include: { service: true } },
        professional: { select: { id: true, full_name: true } },
      },
      orderBy: { created_at: 'desc' },
    });

    res.json(charts);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao listar prontuários estéticos.' });
  }
});

// POST /api/lash-charts - Create Anamnese / Technical Chart (Anti-IDOR verified)
router.post('/', async (req, res) => {
  try {
    const parseResult = lashChartSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({ error: parseResult.error.issues[0]?.message || 'Dados inválidos.' });
    }

    const orgId = req.user.organizationId;
    const data = parseResult.data;

    // Anti-IDOR: verifica que client_id e appointment_id pertencem à organização autenticada
    const [client, appointment] = await Promise.all([
      prisma.client.findFirst({ where: { id: data.client_id, organization_id: orgId } }),
      data.appointment_id
        ? prisma.appointment.findFirst({ where: { id: data.appointment_id, organization_id: orgId } })
        : Promise.resolve(null),
    ]);

    if (!client) {
      return res.status(404).json({ error: 'Cliente não encontrada nesta organização.' });
    }
    if (data.appointment_id && !appointment) {
      return res.status(404).json({ error: 'Agendamento não encontrado nesta organização.' });
    }

    const chart = await prisma.lashChart.create({
      data: {
        organization_id: orgId,
        client_id: data.client_id,
        appointment_id: data.appointment_id || null,
        professional_id: req.user.userId,
        mapping_style: data.mapping_style,
        curve: data.curve,
        thickness: data.thickness,
        length_min_mm: data.length_min_mm,
        length_max_mm: data.length_max_mm,
        glue_brand: data.glue_brand || null,
        glue_lot: data.glue_lot || null,
        room_humidity_pct: data.room_humidity_pct ?? null,
        room_temperature_c: data.room_temperature_c ?? null,
        reported_allergies: data.reported_allergies || null,
        eye_sensitivities: data.eye_sensitivities || null,
        before_photo_url: data.before_photo_url || null,
        after_photo_url: data.after_photo_url || null,
        consent_signed: data.consent_signed,
        consent_signed_at: data.consent_signed ? new Date() : null,
        consent_ip: getClientIp(req),
        notes: data.notes || null,
      },
      include: {
        client: true,
        appointment: { include: { service: true } },
        professional: { select: { id: true, full_name: true } },
      },
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'lash_chart', chart.id, 'CREATE', null, {
      id: chart.id,
      client_id: chart.client_id,
      mapping_style: chart.mapping_style,
      consent_signed: chart.consent_signed,
    }, req);

    res.status(201).json(chart);
  } catch (err) {
    console.error('[LASH_CHART_CREATE_ERROR]', err.message);
    res.status(500).json({ error: 'Erro ao registrar prontuário estético.' });
  }
});

// PUT /api/lash-charts/:id - Update Technical Chart
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const orgId = req.user.organizationId;

    const existing = await prisma.lashChart.findFirst({
      where: { id, organization_id: orgId },
    });
    if (!existing) return res.status(404).json({ error: 'Prontuário não encontrado.' });

    const body = req.body || {};
    const lengthMin = body.length_min_mm !== undefined ? Number(body.length_min_mm) : existing.length_min_mm;
    const lengthMax = body.length_max_mm !== undefined ? Number(body.length_max_mm) : existing.length_max_mm;
    if (lengthMin > lengthMax) {
      return res.status(400).json({ error: 'O comprimento mínimo deve ser menor ou igual ao comprimento máximo.' });
    }

    const updated = await prisma.lashChart.update({
      where: { id },
      data: {
        mapping_style: body.mapping_style ?? existing.mapping_style,
        curve: body.curve ?? existing.curve,
        thickness: body.thickness ?? existing.thickness,
        length_min_mm: lengthMin,
        length_max_mm: lengthMax,
        glue_brand: body.glue_brand !== undefined ? body.glue_brand : existing.glue_brand,
        glue_lot: body.glue_lot !== undefined ? body.glue_lot : existing.glue_lot,
        room_humidity_pct: body.room_humidity_pct !== undefined ? body.room_humidity_pct : existing.room_humidity_pct,
        room_temperature_c: body.room_temperature_c !== undefined ? body.room_temperature_c : existing.room_temperature_c,
        reported_allergies: body.reported_allergies !== undefined ? body.reported_allergies : existing.reported_allergies,
        eye_sensitivities: body.eye_sensitivities !== undefined ? body.eye_sensitivities : existing.eye_sensitivities,
        before_photo_url: body.before_photo_url !== undefined ? body.before_photo_url : existing.before_photo_url,
        after_photo_url: body.after_photo_url !== undefined ? body.after_photo_url : existing.after_photo_url,
        consent_signed: body.consent_signed !== undefined ? Boolean(body.consent_signed) : existing.consent_signed,
        consent_signed_at:
          body.consent_signed && !existing.consent_signed ? new Date() : existing.consent_signed_at,
        notes: body.notes !== undefined ? body.notes : existing.notes,
      },
      include: {
        client: true,
        appointment: { include: { service: true } },
        professional: { select: { id: true, full_name: true } },
      },
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'lash_chart', id, 'UPDATE', {
      mapping_style: existing.mapping_style,
    }, { mapping_style: updated.mapping_style }, req);

    res.json(updated);
  } catch (err) {
    console.error('[LASH_CHART_UPDATE_ERROR]', err.message);
    res.status(500).json({ error: 'Erro ao atualizar prontuário estético.' });
  }
});

// DELETE /api/lash-charts/:id - Delete Technical Chart (RBAC)
router.delete('/:id', authorize('OWNER', 'ADMIN', 'MANAGER'), async (req, res) => {
  try {
    const { id } = req.params;
    const orgId = req.user.organizationId;

    const existing = await prisma.lashChart.findFirst({ where: { id, organization_id: orgId } });
    if (!existing) return res.status(404).json({ error: 'Prontuário não encontrado.' });

    await prisma.lashChart.delete({ where: { id } });
    await logAudit(orgId, req.user.userId, req.user.fullName, 'lash_chart', id, 'DELETE', { id }, null, req);

    res.json({ message: 'Prontuário excluído com sucesso.' });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao excluir prontuário.' });
  }
});

export default router;
