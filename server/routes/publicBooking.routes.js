// ========================================================================
// BEAUTY STUDIO OS 2.0 — PUBLIC BOOKING PORTAL ROUTES (`/agendar`)
// Strict Multi-Tenant Isolation, America/Sao_Paulo TZ & Concurrency Lock
// ========================================================================

import { Router } from 'express';
import { z } from 'zod';
import prisma from '../lib/prisma.js';

const router = Router();

const BRT_OFFSET = '-03:00';
const DAY_KEY_PAIRS = [
  ['sun', 'sunday'],
  ['mon', 'monday'],
  ['tue', 'tuesday'],
  ['wed', 'wednesday'],
  ['thu', 'thursday'],
  ['fri', 'friday'],
  ['sat', 'saturday'],
];

function getBusinessHoursForDate(businessHoursObj, dateStr) {
  const bh = businessHoursObj || {};
  const d = new Date(`${dateStr}T12:00:00${BRT_OFFSET}`);
  const idx = d.getUTCDay();
  const [shortKey, longKey] = DAY_KEY_PAIRS[idx];
  return bh[longKey] || bh[shortKey] || null;
}

function resolveStudioSlug(req) {
  const raw = req.query.slug || req.body?.studio_slug || 'camilalash';
  return String(raw).trim().toLowerCase();
}

const publicBookSchema = z.object({
  service_id: z.string().min(1, 'Selecione um procedimento'),
  client_name: z.string().min(2, 'Informe seu nome completo').max(120),
  client_phone: z.string().min(8, 'Informe um WhatsApp/telefone válido').max(30),
  client_email: z.string().email('E-mail inválido').optional().or(z.literal('')).nullable(),
  start_time: z.string().datetime({ message: 'Horário inválido' }),
  notes: z.string().max(1000).optional().nullable(),
  studio_slug: z.string().optional(),
});

// GET /api/public/studio
router.get('/studio', async (req, res) => {
  try {
    const slug = resolveStudioSlug(req);
    const org = await prisma.organization.findFirst({
      where: { slug, is_active: true },
      select: {
        name: true,
        slug: true,
        logo_url: true,
        address: true,
        phone: true,
        whatsapp: true,
        instagram: true,
        website: true,
        business_hours: true,
        cancellation_policy: true,
      },
    });

    if (!org) {
      return res.status(404).json({ error: 'Estúdio não encontrado.' });
    }

    res.json(org);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao carregar dados do estúdio.' });
  }
});

// GET /api/public/services
router.get('/services', async (req, res) => {
  try {
    const slug = resolveStudioSlug(req);
    const org = await prisma.organization.findFirst({ where: { slug, is_active: true } });
    if (!org) return res.status(404).json({ error: 'Estúdio não encontrado.' });

    const services = await prisma.service.findMany({
      where: { organization_id: org.id, is_active: true, is_public_booking: true },
      select: {
        id: true,
        name: true,
        description: true,
        price_cents: true,
        duration_minutes: true,
        maintenance_price_cents: true,
        maintenance_duration_minutes: true,
        min_deposit_cents: true,
      },
      orderBy: { display_order: 'asc' },
    });

    res.json(services);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao listar serviços para agendamento online.' });
  }
});

// GET /api/public/available-slots?date=YYYY-MM-DD&service_id=xxx
router.get('/available-slots', async (req, res) => {
  try {
    const { date, service_id } = req.query;
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(String(date))) {
      return res.status(400).json({ error: 'Data inválida. Utilize o formato YYYY-MM-DD.' });
    }

    const dateStr = String(date);
    const slug = resolveStudioSlug(req);
    const org = await prisma.organization.findFirst({ where: { slug, is_active: true } });
    if (!org) return res.status(404).json({ error: 'Estúdio não encontrado.' });

    let durationMinutes = 120;
    if (service_id) {
      // Anti-IDOR: serviço precisa pertencer à organização e estar público/ativo
      const srv = await prisma.service.findFirst({
        where: {
          id: String(service_id),
          organization_id: org.id,
          is_active: true,
          is_public_booking: true,
        },
      });
      if (!srv) {
        return res.status(404).json({ error: 'Procedimento indisponível para agendamento online.' });
      }
      durationMinutes = srv.duration_minutes;
    }

    const businessHours = getBusinessHoursForDate(org.business_hours, dateStr);
    if (!businessHours || !businessHours.isOpen) {
      return res.json({ available: false, message: 'Estúdio fechado neste dia.', slots: [] });
    }

    const startOfDay = new Date(`${dateStr}T00:00:00.000${BRT_OFFSET}`);
    const endOfDay = new Date(`${dateStr}T23:59:59.999${BRT_OFFSET}`);

    const existingAppointments = await prisma.appointment.findMany({
      where: {
        organization_id: org.id,
        status: { notIn: ['CANCELLED', 'NO_SHOW', 'RESCHEDULED'] },
        start_time: { lt: endOfDay },
        end_time: { gt: startOfDay },
      },
      select: { start_time: true, end_time: true },
    });

    const [openH, openM] = (businessHours.open || '09:00').split(':').map(Number);
    const [closeH, closeM] = (businessHours.close || '19:00').split(':').map(Number);

    const openTimeStr = `${String(openH).padStart(2, '0')}:${String(openM).padStart(2, '0')}:00.000${BRT_OFFSET}`;
    const closeTimeStr = `${String(closeH).padStart(2, '0')}:${String(closeM).padStart(2, '0')}:00.000${BRT_OFFSET}`;

    let currentSlot = new Date(`${dateStr}T${openTimeStr}`);
    const closingTime = new Date(`${dateStr}T${closeTimeStr}`);

    let lunchStart = null;
    let lunchEnd = null;
    if (businessHours.lunchStart && businessHours.lunchEnd) {
      lunchStart = new Date(`${dateStr}T${businessHours.lunchStart}:00.000${BRT_OFFSET}`);
      lunchEnd = new Date(`${dateStr}T${businessHours.lunchEnd}:00.000${BRT_OFFSET}`);
    }

    const now = new Date();
    const slots = [];

    while (true) {
      const slotEnd = new Date(currentSlot.getTime() + durationMinutes * 60000);
      if (slotEnd > closingTime) break;

      const isPast = currentSlot <= now;
      const overlapsLunch = lunchStart && lunchEnd && currentSlot < lunchEnd && slotEnd > lunchStart;
      const hasConflict = existingAppointments.some((app) => {
        const appStart = new Date(app.start_time);
        const appEnd = new Date(app.end_time);
        return currentSlot < appEnd && slotEnd > appStart;
      });

      if (!isPast && !overlapsLunch && !hasConflict) {
        const timeLabel = new Intl.DateTimeFormat('pt-BR', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
          timeZone: 'America/Sao_Paulo',
        }).format(currentSlot);

        slots.push({
          start_time: currentSlot.toISOString(),
          end_time: slotEnd.toISOString(),
          time_label: timeLabel,
        });
      }

      currentSlot = new Date(currentSlot.getTime() + 30 * 60000);
    }

    res.json({ available: slots.length > 0, slots });
  } catch (err) {
    console.error('[PUBLIC_SLOTS_ERROR]', err.message);
    res.status(500).json({ error: 'Erro ao calcular horários disponíveis.' });
  }
});

// POST /api/public/book
router.post('/book', async (req, res) => {
  try {
    const parseResult = publicBookSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({ error: parseResult.error.issues[0]?.message || 'Dados inválidos.' });
    }

    const { service_id, client_name, client_phone, client_email, start_time, notes } = parseResult.data;
    const slug = resolveStudioSlug(req);

    const org = await prisma.organization.findFirst({ where: { slug, is_active: true } });
    if (!org) return res.status(404).json({ error: 'Estúdio não encontrado.' });

    // Anti-IDOR: serviço precisa pertencer à organização e estar ativo e público
    const service = await prisma.service.findFirst({
      where: {
        id: service_id,
        organization_id: org.id,
        is_active: true,
        is_public_booking: true,
      },
    });
    if (!service) {
      return res.status(404).json({ error: 'Procedimento selecionado não disponível para agendamento online.' });
    }

    const start = new Date(start_time);
    if (Number.isNaN(start.getTime()) || start <= new Date()) {
      return res.status(400).json({ error: 'Selecione uma data e horário futuros válidos.' });
    }

    const end = new Date(start.getTime() + service.duration_minutes * 60000);

    // Verifica horário de funcionamento em America/Sao_Paulo
    const brtDateStr = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(start);

    const bh = getBusinessHoursForDate(org.business_hours, brtDateStr);
    if (bh && !bh.isOpen) {
      return res.status(400).json({ error: 'O estúdio está fechado nesta data.' });
    }
    if (bh && bh.open && bh.close) {
      const openDt = new Date(`${brtDateStr}T${bh.open}:00.000${BRT_OFFSET}`);
      const closeDt = new Date(`${brtDateStr}T${bh.close}:00.000${BRT_OFFSET}`);
      if (start < openDt || end > closeDt) {
        return res.status(400).json({ error: 'Horário selecionado está fora do horário de funcionamento.' });
      }
    }

    const lockKey = `public_book:${org.id}:${brtDateStr}`;

    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${lockKey}))`;

      const conflict = await tx.appointment.findFirst({
        where: {
          organization_id: org.id,
          status: { notIn: ['CANCELLED', 'NO_SHOW', 'RESCHEDULED'] },
          start_time: { lt: end },
          end_time: { gt: start },
        },
      });

      if (conflict) {
        return { error: 'Este horário acabou de ser reservado. Por favor, selecione outro horário.', status: 409 };
      }

      const cleanPhone = client_phone.trim();
      let client = await tx.client.findFirst({
        where: { organization_id: org.id, phone: cleanPhone },
      });

      if (!client) {
        client = await tx.client.create({
          data: {
            organization_id: org.id,
            full_name: client_name.trim(),
            phone: cleanPhone,
            whatsapp: cleanPhone,
            email: client_email || null,
            origin: 'Portal Online',
          },
        });
        await tx.loyaltyAccount.create({
          data: { organization_id: org.id, client_id: client.id, points_balance: 0 },
        });
      }

      const totalCents = service.price_cents;
      const minDepositCents = service.min_deposit_cents || 0;

      const appointment = await tx.appointment.create({
        data: {
          organization_id: org.id,
          client_id: client.id,
          service_id: service.id,
          start_time: start,
          end_time: end,
          duration_minutes: service.duration_minutes,
          total_amount_cents: totalCents,
          deposit_amount_cents: 0,
          remaining_cents: totalCents,
          payment_status: 'PENDING',
          status: 'PENDING_CONFIRMATION',
          notes: `Agendamento Online via Portal.${notes ? ' ' + notes : ''}`,
          google_event_id: null,
        },
        include: { service: true, client: true },
      });

      const formattedDate = new Intl.DateTimeFormat('pt-BR', {
        timeZone: 'America/Sao_Paulo',
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }).format(start);

      await tx.notification.create({
        data: {
          organization_id: org.id,
          title: 'Novo Agendamento Online!',
          message: `${client.full_name} agendou ${service.name} para ${formattedDate}.`,
          type: 'REMINDER',
          action_url: '/agenda',
        },
      });

      return { status: 201, appointment, minDepositCents };
    }, { maxWait: 15000, timeout: 15000 });

    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }

    res.status(201).json({
      success: true,
      appointment_id: result.appointment.id,
      message: 'Solicitação de agendamento recebida com sucesso!',
      min_deposit_cents: result.minDepositCents,
      pix_key: org.phone || null,
    });
  } catch (err) {
    console.error('[PUBLIC_BOOKING_ERROR]', err.message);
    res.status(500).json({ error: 'Erro ao processar agendamento.' });
  }
});

export default router;
