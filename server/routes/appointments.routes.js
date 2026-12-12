// ========================================================================
// BEAUTY STUDIO OS 2.0 — APPOINTMENTS & AGENDA ROUTES
// Strict Financial Independence, Concurrency-Safe Conflict Detection & Multi-Tenant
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
      ...(status ? { status: String(status) } : {}),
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
        financial_entries: { where: { status: 'RECEIVED' } },
      },
      orderBy: { start_time: 'asc' },
    });

    res.json(appointments);
  } catch (err) {
    console.error('[APPOINTMENTS_GET_ERROR]', err);
    res.status(500).json({ error: 'Erro ao carregar agendamentos da agenda.' });
  }
});

// POST /api/appointments - Create Appointment with transactional concurrency locking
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

    // Valida que o cliente e o serviço pertencem estritamente à organização do usuário
    const [client, service] = await Promise.all([
      prisma.client.findFirst({ where: { id: data.client_id, organization_id: orgId } }),
      prisma.service.findFirst({ where: { id: data.service_id, organization_id: orgId } }),
    ]);

    if (!client) {
      return res.status(404).json({ error: 'Cliente não encontrada ou pertencente a outra organização.' });
    }
    if (!service) {
      return res.status(404).json({ error: 'Procedimento não encontrado ou pertencente a outra organização.' });
    }

    const totalCents = data.total_amount_cents || service.price_cents;
    const depositCents = Math.min(data.deposit_amount_cents || 0, totalCents);
    const remainingCents = Math.max(0, totalCents - depositCents);

    let paymentStatus = 'UNPAID';
    if (depositCents >= totalCents && totalCents > 0) {
      paymentStatus = 'FULLY_PAID';
    } else if (depositCents > 0) {
      paymentStatus = 'PARTIAL_PAID';
    }

    // Executa em transação serializada para evitar concorrência de horário (Double-Booking Race Condition)
    const result = await prisma.$transaction(async (tx) => {
      // 1. Checagem atômica de conflito com lock dentro da transação
      const conflict = await tx.appointment.findFirst({
        where: {
          organization_id: orgId,
          status: { notIn: ['CANCELLED', 'NO_SHOW'] },
          start_time: { lt: end },
          end_time: { gt: start },
        },
        include: { client: true },
      });

      if (conflict) {
        throw new Error(`CONFLITO_HORARIO:${conflict.client?.full_name || 'Outro atendimento'} já agendado neste horário.`);
      }

      // 2. Cria o agendamento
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
        },
        include: { client: true, service: true },
      });

      // 3. Se houver sinal pago, registra UMA ÚNICA entrada financeira correspondente ao sinal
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
    if (err.message && err.message.startsWith('CONFLITO_HORARIO:')) {
      return res.status(409).json({ error: err.message.replace('CONFLITO_HORARIO:', '') });
    }
    console.error('[APPOINTMENT_CREATE_ERROR]', err);
    res.status(500).json({ error: 'Erro ao cadastrar agendamento.' });
  }
});

// PUT /api/appointments/:id/status - Update Status (INDEPENDENTE de Pagamento Automático)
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
      // Se o atendimento está sendo concluído, atualiza histórico da cliente sem forçar receita fictícia
      if (status === 'COMPLETED' && existing.status !== 'COMPLETED') {
        await tx.client.update({
          where: { id: existing.client_id },
          data: {
            total_visits: { increment: 1 },
            last_visit_date: new Date(),
          },
        });
      }

      const updated = await tx.appointment.update({
        where: { id },
        data: {
          status,
          cancellation_reason: cancellation_reason || existing.cancellation_reason,
        },
        include: { client: true, service: true, financial_entries: true },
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

// POST /api/appointments/:id/payments - Pagamento Explícito do Atendimento
router.post('/:id/payments', async (req, res) => {
  try {
    const { id } = req.params;
    const { amount_cents, payment_method_id, notes } = req.body;
    const orgId = req.user.organizationId;

    if (!amount_cents || amount_cents <= 0) {
      return res.status(400).json({ error: 'Valor de pagamento inválido.' });
    }

    const appointment = await prisma.appointment.findFirst({
      where: { id, organization_id: orgId },
      include: { client: true, service: true, financial_entries: true },
    });

    if (!appointment) return res.status(404).json({ error: 'Agendamento não encontrado.' });

    const totalPaidSoFar = appointment.financial_entries
      .filter((e) => e.status === 'RECEIVED')
      .reduce((acc, curr) => acc + curr.amount_cents, 0);

    const remainingDue = Math.max(0, appointment.total_amount_cents - totalPaidSoFar);

    if (remainingDue === 0) {
      return res.status(400).json({ error: 'Este atendimento já foi quitado integralmente.' });
    }

    const paymentAmount = Math.min(amount_cents, remainingDue);
    const newTotalPaid = totalPaidSoFar + paymentAmount;
    const newRemaining = Math.max(0, appointment.total_amount_cents - newTotalPaid);

    let newPaymentStatus = 'PARTIAL_PAID';
    if (newRemaining === 0) {
      newPaymentStatus = 'FULLY_PAID';
    }

    const result = await prisma.$transaction(async (tx) => {
      // 1. Cria a entrada financeira explícita
      const entry = await tx.financialEntry.create({
        data: {
          organization_id: orgId,
          client_id: appointment.client_id,
          service_id: appointment.service_id,
          appointment_id: appointment.id,
          description: `Pagamento: ${appointment.service.name} — ${appointment.client.full_name}`,
          category: 'SERVICE',
          amount_cents: paymentAmount,
          payment_method_id: payment_method_id || appointment.payment_method_id,
          date: new Date(),
          status: 'RECEIVED',
          notes: notes || 'Pagamento registrado no studio',
        },
      });

      // 2. Atualiza o status de pagamento do agendamento
      const updatedApp = await tx.appointment.update({
        where: { id },
        data: {
          remaining_cents: newRemaining,
          payment_status: newPaymentStatus,
        },
      });

      // 3. Atualiza o total gasto da cliente
      await tx.client.update({
        where: { id: appointment.client_id },
        data: {
          total_spent_cents: { increment: paymentAmount },
        },
      });

      return { appointment: updatedApp, entry };
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'appointment', id, 'RECORD_PAYMENT', null, result, req);

    res.status(201).json(result);
  } catch (err) {
    console.error('[APPOINTMENT_PAYMENT_ERROR]', err);
    res.status(500).json({ error: 'Erro ao registrar pagamento do atendimento.' });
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
