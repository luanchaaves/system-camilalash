// ========================================================================
// BEAUTY STUDIO OS 2.0 — LASH ANAMNESE & TECHNICAL CHART ROUTES
// Mapping Styles, Curves, Thickness, Length, Glue Lot & Consent Forms
// ========================================================================

import { Router } from 'express';
import { z } from 'zod';
import prisma from '../lib/prisma.js';
import { authenticate, logAudit } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

const lashChartSchema = z.object({
  client_id: z.string().min(1, 'Cliente é obrigatória'),
  appointment_id: z.string().optional().nullable(),
  mapping_style: z.enum(['CAT_EYE', 'DOLL', 'SQUIRREL', 'NATURAL', 'OPEN_EYE', 'FOXY', 'WISPY']).default('NATURAL'),
  curve: z.string().min(1, 'Curvatura é obrigatória'), // B, C, D, CC, L, M
  thickness: z.string().min(1, 'Espessura é obrigatória'), // 0.05, 0.07, etc.
  length_min_mm: z.number().min(5).max(18).default(7),
  length_max_mm: z.number().min(5).max(20).default(14),
  glue_brand: z.string().optional().nullable(),
  glue_lot: z.string().optional().nullable(),
  room_humidity_pct: z.number().optional().nullable(),
  room_temperature_c: z.number().optional().nullable(),
  reported_allergies: z.string().optional().nullable(),
  eye_sensitivities: z.string().optional().nullable(),
  before_photo_url: z.string().optional().nullable(),
  after_photo_url: z.string().optional().nullable(),
  consent_signed: z.boolean().default(false),
  notes: z.string().optional().nullable(),
});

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

// POST /api/lash-charts - Create Anamnese / Technical Chart
router.post('/', async (req, res) => {
  try {
    const parseResult = lashChartSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({ error: parseResult.error.errors[0].message });
    }

    const orgId = req.user.organizationId;
    const data = parseResult.data;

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
        glue_brand: data.glue_brand || 'Sobelle Master Elite',
        glue_lot: data.glue_lot || 'L2026-09',
        room_humidity_pct: data.room_humidity_pct || 55,
        room_temperature_c: data.room_temperature_c || 23,
        reported_allergies: data.reported_allergies,
        eye_sensitivities: data.eye_sensitivities,
        before_photo_url: data.before_photo_url,
        after_photo_url: data.after_photo_url,
        consent_signed: data.consent_signed,
        consent_signed_at: data.consent_signed ? new Date() : null,
        consent_ip: req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1',
        notes: data.notes,
      },
      include: { client: true, appointment: true },
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'lash_chart', chart.id, 'CREATE', null, chart, req);

    res.status(201).json(chart);
  } catch (err) {
    console.error('[LASH_CHART_CREATE_ERROR]', err);
    res.status(500).json({ error: 'Erro ao registrar prontuário estético.' });
  }
});

export default router;
