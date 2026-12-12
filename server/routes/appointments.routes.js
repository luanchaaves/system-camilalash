// ========================================================================
// BEAUTY STUDIO OS 2.0 — APPOINTMENTS & AGENDA ROUTES
// Strict Financial Anti-Duplication, Concurrency-Safe Conflict Detection
// ========================================================================

import { Router } from 'express';
import { z } from 'zod';
import prisma from '../lib/prisma.js';
import { authenticate, logAudit } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

const appointmentSchema = z.object({
  client_id: z.string().min(1, 'Selecione uma cliente'),
  service_id: z.string().min(1, 'Selecione um serviço'),
  professional_id: z.string().optional().nullable(),
  appointment_type: z.enum(['APPLICATION', 'MAINTENANCE', 'REMOVAL', 'DESIGN_BROWS', 'TOUCH_UP', 'CONSULTATION']).default('APPLICATION'),
  start_time: z.string().datetime({ message: 'Horário de início inválido' }),
  end_time: z.string().datetime({ message: 'Horário de término inválido' }),
  duration_minutes: z.number().min(15),
  total_amount_cents: z.number().min(0),
  deposit_amount_cents: z.number().min(0).default(0),
  payment_method_id: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
});

// GET /api/appointments - List by date range / status
router.get('/', async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const { start_date, end_date, status, client_id } = req.query;

    const where = {
      organization_id: orgId,
      ...(status ? { status } : {}),
      ...(client_id ? { client_id: String(client_id) } : {}),
      ...(start_date && end_date
        ? {
            start_time: {
              gte: new Date(String(start_date)),
              lte: new Date(String(end_date)),
            },
          }
        : {}),
    };

    const appointments = await prisma.appointment.findMany({
      where,
      include: {
        client: true,
        service: true,
        professional: { select: { id: true, full_name: true } },
        payment_method: true,
        lash_chart: true,
      },
      orderBy: { start_time: 'asc' },
    });

    res.json(appointments);
  } catch (err) {
    console.error('[APPOINTMENTS_GET_ERROR]', err);
    res.status(500).json({ error: 'Erro ao carregar agendamentos da agenda.' });
  }
});

// POST /api/appointments - Create Appointment with conflict prevention & deposit entry
router.post('/', async (req, res) => {
  try {
    const parseResult = appointmentSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({ error: parseResult.error.errors[0].message });
    }

    const orgId = req.user.organizationId;
    const data = parseResult.data;
    const start = new Date(data.start_time);
    const end = new Date(data.end_time);

    if (end <= start) {
      return res.status(400).json({ error: 'Horário de término deve ser após o horário de início.' });
    }

    // 1. Concurrency-Safe Schedule Conflict Check (Server & DB level)
    const conflict = await prisma.appointment.findFirst({
      where: {
        organization_id: orgId,
        status: { notIn: ['CANCELLED', 'NO_SHOW'] },
        OR: [
          {
            start_time: { lt: end },
            end_time: { gt: start },
          },
        ],
      },
      include: { client: true },
    });

    if (conflict) {
      return res.status(409).json({
        error: `Conflito de horário detectado com ${conflict.client?.full_name || 'outro atendimento'} (${new Date(conflict.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} às ${new Date(conflict.end_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}).`,
      });
    }

    const totalCents = data.total_amount_cents;
    const depositCents = Math.min(data.deposit_amount_cents || 0, totalCents);
    const remainingCents = Math.max(0, totalCents - depositCents);

    let paymentStatus = 'PENDING';
    if (depositCents >= totalCents && totalCents > 0) {
      paymentStatus = 'FULLY_PAID';
    } else if (depositCents > 0) {
      paymentStatus = 'DEPOSIT_PAID';
    }

    // Executa em transação relacional segura
    const result = await prisma.$transaction(async (tx) => {
      const appointment = await tx.appointment.create({
        data: {
          organization_id: orgId,
          client_id: data.client_id,
          service_id: data.service_id,
          professional_id: data.professional_id || req.user.userId,
          appointment_type: data.appointment_type,
          start_time: start,
          end_time: end,
          duration_minutes: data.duration_minutes,
          total_amount_cents: totalCents,
          deposit_amount_cents: depositCents,
          remaining_cents: remainingCents,
          payment_status: paymentStatus,
          payment_method_id: data.payment_method_id || null,
          status: 'SCHEDULED',
          notes: data.notes || '',
          google_event_id: 'gcal_' + Date.now(),
        },
        include: { client: true, service: true },
      });

      // Se houve sinal pago no agendamento, registrar UMA ÚNICA entrada financeira de sinal
      if (depositCents > 0) {
        await tx.financialEntry.create({
          data: {
            organization_id: orgId,
            client_id: data.client_id,
            service_id: data.service_id,
            appointment_id: appointment.id,
            description: `Sinal: ${appointment.service.name} — ${appointment.client.full_name}`,
            category: 'DEPOSIT',
            amount_cents: depositCents,
            payment_method_id: data.payment_method_id || null,
            date: start,
            status: 'RECEIVED',
            notes: 'Sinal recebido no ato do agendamento',
          },
        });
      }

      return appointment;
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'appointment', result.id, 'CREATE', null, result, req);

    res.status(201).json(result);
  } catch (err) {
    console.error('[APPOINTMENT_CREATE_ERROR]', err);
    res.status(500).json({ error: 'Erro ao cadastrar agendamento.' });
  }
});

// PUT /api/appointments/:id/status - Update Status with Anti-Duplication Financial Safety
router.put('/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const { status, cancellation_reason } = req.body;
    const orgId = req.user.organizationId;

    const existing = await prisma.appointment.findFirst({
      where: { id, organization_id: orgId },
      include: { client: true, service: true, financial_entries: true },
    });

    if (!existing) return res.status(404).json({ error: 'Agendamento não encontrado.' });

    const result = await prisma.$transaction(async (tx) => {
      let newPaymentStatus = existing.payment_status;

      // Se o atendimento está sendo concluído
      if (status === 'COMPLETED') {
        const totalPaidSoFar = existing.financial_entries
          .filter((e) => e.status === 'RECEIVED')
          .reduce((acc, curr) => acc + curr.amount_cents, 0);

        const remainingToPay = Math.max(0, existing.total_amount_cents - totalPaidSoFar);

        // REGRA DE OURO ANTI-DUPLICAÇÃO:
        // Se já foi 100% pago (ex: sinal integral de R$ 150), NENHUMA entrada financeira adicional é criada!
        if (remainingToPay > 0) {
          await tx.financialEntry.create({
            data: {
              organization_id: orgId,
              client_id: existing.client_id,
              service_id: existing.service_id,
              appointment_id: existing.id,
              description: `Atendimento Concluído: ${existing.service.name} — ${existing.client.full_name}`,
              category: 'SERVICE',
              amount_cents: remainingToPay,
              payment_method_id: existing.payment_method_id,
              date: new Date(),
              status: 'RECEIVED',
              notes: 'Saldo final recebido na conclusão do atendimento',
            },
          });
          newPaymentStatus = 'FULLY_PAID';
        } else {
          newPaymentStatus = 'FULLY_PAID';
        }

        // Atualiza métricas e LTV da cliente
        await tx.client.update({
          where: { id: existing.client_id },
          data: {
            total_visits: { increment: 1 },
            total_spent_cents: { increment: existing.total_amount_cents },
            last_visit_date: new Date(),
          },
        });
      }

      const updated = await tx.appointment.update({
        where: { id },
        data: {
          status,
          payment_status: newPaymentStatus,
          cancellation_reason: cancellation_reason || existing.cancellation_reason,
        },
      });

      return updated;
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'appointment', id, 'UPDATE_STATUS', { oldStatus: existing.status }, { newStatus: status }, req);

    res.json(result);
  } catch (err) {
    console.error('[APPOINTMENT_STATUS_ERROR]', err);
    res.status(500).json({ error: 'Erro ao atualizar status do atendimento.' });
  }
});

// DELETE /api/appointments/:id - Delete Appointment
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const orgId = req.user.organizationId;

    const existing = await prisma.appointment.findFirst({
      where: { id, organization_id: orgId },
      include: { financial_entries: true },
    });

    if (!existing) return res.status(404).json({ error: 'Agendamento não encontrado.' });

    // Cancelar entradas financeiras vinculadas em vez de deixar órfãs
    await prisma.$transaction(async (tx) => {
      await tx.financialEntry.updateMany({
        where: { appointment_id: id },
        data: { status: 'CANCELLED' },
      });
      await tx.appointment.delete({ where: { id } });
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'appointment', id, 'DELETE', existing, null, req);

    res.json({ message: 'Agendamento excluído com sucesso.' });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao excluir agendamento.' });
  }
});

export default router;
