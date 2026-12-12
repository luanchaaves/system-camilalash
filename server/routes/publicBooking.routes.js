// ========================================================================
// BEAUTY STUDIO OS 2.0 — PUBLIC BOOKING PORTAL ROUTES (`/agendar`)
// Safe Public Endpoints, Availability Computation & Slot Hold
// ========================================================================

import { Router } from 'express';
import { z } from 'zod';
import prisma from '../lib/prisma.js';

const router = Router();

// GET /api/public/studio
router.get('/studio', async (req, res) => {
  try {
    const org = await prisma.organization.findFirst({
      where: { slug: 'camilalash', is_active: true },
      select: {
        name: true,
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
    const org = await prisma.organization.findFirst({ where: { slug: 'camilalash' } });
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
    if (!date) return res.status(400).json({ error: 'Data não informada.' });

    const org = await prisma.organization.findFirst({ where: { slug: 'camilalash' } });
    if (!org) return res.status(404).json({ error: 'Estúdio não encontrado.' });

    let durationMinutes = 120;
    if (service_id) {
      const srv = await prisma.service.findUnique({ where: { id: String(service_id) } });
      if (srv) durationMinutes = srv.duration_minutes;
    }

    const targetDate = new Date(`${date}T00:00:00.000Z`);
    const dayOfWeek = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][targetDate.getUTCDay()];

    const businessHours = (org.business_hours || {})[dayOfWeek];
    if (!businessHours || !businessHours.isOpen) {
      return res.json({ available: false, message: 'Estúdio fechado neste dia.', slots: [] });
    }

    const startOfDay = new Date(`${date}T00:00:00.000Z`);
    const endOfDay = new Date(`${date}T23:59:59.999Z`);

    const existingAppointments = await prisma.appointment.findMany({
      where: {
        organization_id: org.id,
        status: { notIn: ['CANCELLED', 'NO_SHOW'] },
        start_time: { gte: startOfDay, lte: endOfDay },
      },
      select: { start_time: true, end_time: true },
    });

    // Gerar slots candidatos a cada 30 minutos entre open e close
    const [openH, openM] = (businessHours.open || '09:00').split(':').map(Number);
    const [closeH, closeM] = (businessHours.close || '19:00').split(':').map(Number);

    const slots = [];
    let currentSlot = new Date(`${date}T${String(openH).padStart(2, '0')}:${String(openM).padStart(2, '0')}:00.000`);
    const closingTime = new Date(`${date}T${String(closeH).padStart(2, '0')}:${String(closeM).padStart(2, '0')}:00.000`);

    while (true) {
      const slotEnd = new Date(currentSlot.getTime() + durationMinutes * 60000);
      if (slotEnd > closingTime) break;

      // Verificar colisão
      const hasConflict = existingAppointments.some((app) => {
        const appStart = new Date(app.start_time);
        const appEnd = new Date(app.end_time);
        return currentSlot < appEnd && slotEnd > appStart;
      });

      if (!hasConflict) {
        slots.push({
          start_time: currentSlot.toISOString(),
          end_time: slotEnd.toISOString(),
          time_label: currentSlot.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        });
      }

      currentSlot = new Date(currentSlot.getTime() + 30 * 60000); // Passo de 30m
    }

    res.json({ available: true, slots });
  } catch (err) {
    console.error('[PUBLIC_SLOTS_ERROR]', err);
    res.status(500).json({ error: 'Erro ao calcular horários disponíveis.' });
  }
});

// POST /api/public/book
router.post('/book', async (req, res) => {
  try {
    const { service_id, client_name, client_phone, client_email, start_time, notes } = req.body;

    if (!service_id || !client_name || !client_phone || !start_time) {
      return res.status(400).json({ error: 'Preencha todos os campos obrigatórios para o agendamento.' });
    }

    const org = await prisma.organization.findFirst({ where: { slug: 'camilalash' } });
    if (!org) return res.status(404).json({ error: 'Estúdio não encontrado.' });

    const service = await prisma.service.findUnique({ where: { id: service_id } });
    if (!service) return res.status(404).json({ error: 'Procedimento selecionado não encontrado.' });

    const start = new Date(start_time);
    const end = new Date(start.getTime() + service.duration_minutes * 60000);

    // Concurrency collision check
    const conflict = await prisma.appointment.findFirst({
      where: {
        organization_id: org.id,
        status: { notIn: ['CANCELLED', 'NO_SHOW'] },
        OR: [{ start_time: { lt: end }, end_time: { gt: start } }],
      },
    });

    if (conflict) {
      return res.status(409).json({ error: 'Este horário acabou de ser reservado. Por favor, selecione outro horário.' });
    }

    // Buscar ou criar cliente pelo telefone
    let client = await prisma.client.findFirst({
      where: { organization_id: org.id, phone: client_phone },
    });

    if (!client) {
      client = await prisma.client.create({
        data: {
          organization_id: org.id,
          full_name: client_name,
          phone: client_phone,
          whatsapp: client_phone,
          email: client_email || null,
          origin: 'Portal Online',
        },
      });
      await prisma.loyaltyAccount.create({
        data: { organization_id: org.id, client_id: client.id, points_balance: 0 },
      });
    }

    const totalCents = service.price_cents;
    const minDepositCents = service.min_deposit_cents || 0;

    const appointment = await prisma.appointment.create({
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
        notes: `Agendamento Online via Portal. ${notes || ''}`,
        google_event_id: 'gcal_public_' + Date.now(),
      },
      include: { service: true, client: true },
    });

    // Criar notificação para a Camila
    await prisma.notification.create({
      data: {
        organization_id: org.id,
        title: 'Novo Agendamento Online!',
        message: `${client.full_name} agendou ${service.name} para ${start.toLocaleDateString()} às ${start.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`,
        type: 'REMINDER',
        action_url: '/agenda',
      },
    });

    res.status(201).json({
      success: true,
      appointment_id: appointment.id,
      message: 'Solicitação de agendamento recebida com sucesso!',
      min_deposit_cents: minDepositCents,
      pix_key: org.phone || '11941070247',
    });
  } catch (err) {
    console.error('[PUBLIC_BOOKING_ERROR]', err);
    res.status(500).json({ error: 'Erro ao processar agendamento.' });
  }
});

export default router;
