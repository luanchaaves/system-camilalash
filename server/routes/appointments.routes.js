// ========================================================================
// BEAUTY STUDIO OS 2.0 — APPOINTMENTS & AGENDA ROUTES
// Strict Financial Independence, Transactional Concurrency Locking & Multi-Tenant
// ========================================================================

import { Router } from 'express';
import { z } from 'zod';
import prisma from '../lib/prisma.js';
import { authenticate, authorize, logAudit } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

const VALID_APPOINTMENT_STATUSES = [
  'PENDING_CONFIRMATION',
  'SCHEDULED',
  'CONFIRMED',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
  'NO_SHOW',
  'RESCHEDULED',
];

const appointmentSchema = z.object({
  client_id: z.string().min(1, 'Selecione uma cliente'),
  service_id: z.string().min(1, 'Selecione um serviço'),
  professional_id: z.string().optional().nullable(),
  appointment_type: z
    .enum(['APPLICATION', 'MAINTENANCE', 'REMOVAL', 'DESIGN_BROWS', 'TOUCH_UP', 'CONSULTATION'])
    .default('APPLICATION'),
  start_time: z.string().datetime({ message: 'Horário de início inválido' }),
  end_time: z.string().datetime({ message: 'Horário de término inválido' }),
  duration_minutes: z.number().int().min(15).max(720),
  total_amount_cents: z.number().int().min(0),
  deposit_amount_cents: z.number().int().min(0).default(0),
  payment_method_id: z.string().optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
  status: z.enum(VALID_APPOINTMENT_STATUSES).optional(),
});

const appointmentUpdateSchema = z.object({
  client_id: z.string().min(1).optional(),
  service_id: z.string().min(1).optional(),
  professional_id: z.string().optional().nullable(),
  appointment_type: z
    .enum(['APPLICATION', 'MAINTENANCE', 'REMOVAL', 'DESIGN_BROWS', 'TOUCH_UP', 'CONSULTATION'])
    .optional(),
  start_time: z.string().datetime().optional(),
  end_time: z.string().datetime().optional(),
  duration_minutes: z.number().int().min(15).max(720).optional(),
  total_amount_cents: z.number().int().min(0).optional(),
  deposit_amount_cents: z.number().int().min(0).optional(),
  payment_method_id: z.string().optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
  status: z.enum(VALID_APPOINTMENT_STATUSES).optional(),
});

function computePaymentStatus(totalCents, paidCents) {
  if (totalCents === 0) return 'FULLY_PAID';
  if (paidCents >= totalCents) return 'FULLY_PAID';
  if (paidCents > 0) return 'DEPOSIT_PAID';
  return 'PENDING';
}

// GET /api/appointments - List by date range / status
router.get('/', async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const { start_date, end_date, status, client_id } = req.query;

    if (status && !VALID_APPOINTMENT_STATUSES.includes(String(status))) {
      return res.status(400).json({ error: 'Status de agendamento inválido.' });
    }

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
    console.error('[APPOINTMENTS_GET_ERROR]', err.message);
    res.status(500).json({ error: 'Erro ao carregar agendamentos da agenda.' });
  }
});

// GET /api/appointments/:id
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const orgId = req.user.organizationId;

    const appointment = await prisma.appointment.findFirst({
      where: { id, organization_id: orgId },
      include: {
        client: true,
        service: true,
        professional: { select: { id: true, full_name: true } },
        payment_method: true,
        lash_chart: true,
        financial_entries: { orderBy: { created_at: 'asc' } },
      },
    });

    if (!appointment) {
      return res.status(404).json({ error: 'Agendamento não encontrado.' });
    }

    res.json(appointment);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao buscar agendamento.' });
  }
});

// POST /api/appointments - Create Appointment with PostgreSQL advisory lock
router.post('/', async (req, res) => {
  try {
    const parseResult = appointmentSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({ error: parseResult.error.issues[0]?.message || 'Dados inválidos.' });
    }

    const orgId = req.user.organizationId;
    const data = parseResult.data;
    const start = new Date(data.start_time);
    const end = new Date(data.end_time);

    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      return res.status(400).json({ error: 'Horário de término deve ser após o horário de início.' });
    }

    // Valida pertencimento de todas as FKs à organização autenticada (Anti-IDOR)
    const [client, service, professional, paymentMethod] = await Promise.all([
      prisma.client.findFirst({ where: { id: data.client_id, organization_id: orgId } }),
      prisma.service.findFirst({ where: { id: data.service_id, organization_id: orgId } }),
      data.professional_id
        ? prisma.user.findFirst({ where: { id: data.professional_id, organization_id: orgId, is_active: true } })
        : Promise.resolve(null),
      data.payment_method_id
        ? prisma.paymentMethod.findFirst({ where: { id: data.payment_method_id, organization_id: orgId } })
        : Promise.resolve(null),
    ]);

    if (!client) {
      return res.status(404).json({ error: 'Cliente não encontrada nesta organização.' });
    }
    if (!service) {
      return res.status(404).json({ error: 'Procedimento não encontrado nesta organização.' });
    }
    if (data.professional_id && !professional) {
      return res.status(404).json({ error: 'Profissional não encontrado nesta organização.' });
    }
    if (data.payment_method_id && !paymentMethod) {
      return res.status(404).json({ error: 'Forma de pagamento não encontrada nesta organização.' });
    }

    const effectiveProfessionalId = data.professional_id || req.user.userId;
    const totalCents = data.total_amount_cents ?? service.price_cents;
    const depositCents = Math.min(data.deposit_amount_cents ?? 0, totalCents);
    const remainingCents = Math.max(0, totalCents - depositCents);
    const paymentStatus = computePaymentStatus(totalCents, depositCents);

    const lockKey = `agenda:${orgId}:${effectiveProfessionalId}:${start.toISOString().slice(0, 10)}`;

    const result = await prisma.$transaction(async (tx) => {
      // Advisory lock transacional no PostgreSQL elimina double-booking sob concorrência real
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${lockKey}))`;

      const conflict = await tx.appointment.findFirst({
        where: {
          organization_id: orgId,
          professional_id: effectiveProfessionalId,
          status: { notIn: ['CANCELLED', 'NO_SHOW', 'RESCHEDULED'] },
          start_time: { lt: end },
          end_time: { gt: start },
        },
        include: { client: true },
      });

      if (conflict) {
        throw new Error(`CONFLITO_HORARIO:${conflict.client?.full_name || 'Outro atendimento'} já agendado neste horário.`);
      }

      const appointment = await tx.appointment.create({
        data: {
          organization_id: orgId,
          client_id: data.client_id,
          service_id: data.service_id,
          professional_id: effectiveProfessionalId,
          appointment_type: data.appointment_type,
          start_time: start,
          end_time: end,
          duration_minutes: data.duration_minutes,
          total_amount_cents: totalCents,
          deposit_amount_cents: depositCents,
          remaining_cents: remainingCents,
          payment_status: paymentStatus,
          payment_method_id: data.payment_method_id || null,
          status: data.status || 'SCHEDULED',
          notes: data.notes || '',
        },
        include: {
          client: true,
          service: true,
          professional: { select: { id: true, full_name: true } },
          payment_method: true,
          financial_entries: true,
        },
      });

      // Se houver sinal pago no agendamento, registra UMA entrada em regime de caixa (data de hoje)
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
            date: new Date(),
            status: 'RECEIVED',
            notes: 'Sinal recebido no ato do agendamento',
          },
        });

        await tx.client.update({
          where: { id: data.client_id },
          data: { total_spent_cents: { increment: depositCents } },
        });
      }

      return appointment;
    }, { maxWait: 15000, timeout: 15000 });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'appointment', result.id, 'CREATE', null, {
      id: result.id,
      start_time: result.start_time,
      total_amount_cents: result.total_amount_cents,
      deposit_amount_cents: result.deposit_amount_cents,
      payment_status: result.payment_status,
    }, req);

    res.status(201).json(result);
  } catch (err) {
    if (err.message && err.message.startsWith('CONFLITO_HORARIO:')) {
      return res.status(409).json({ error: err.message.replace('CONFLITO_HORARIO:', '') });
    }
    console.error('[APPOINTMENT_CREATE_ERROR]', err.message);
    res.status(500).json({ error: 'Erro ao cadastrar agendamento.' });
  }
});

// PUT /api/appointments/:id - Edit / Reschedule Appointment with concurrency lock
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const orgId = req.user.organizationId;

    const parseResult = appointmentUpdateSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({ error: parseResult.error.issues[0]?.message || 'Dados inválidos.' });
    }

    const existing = await prisma.appointment.findFirst({
      where: { id, organization_id: orgId },
      include: { financial_entries: { where: { status: 'RECEIVED' } } },
    });

    if (!existing) {
      return res.status(404).json({ error: 'Agendamento não encontrado.' });
    }

    const data = parseResult.data;
    const start = data.start_time ? new Date(data.start_time) : existing.start_time;
    const end = data.end_time ? new Date(data.end_time) : existing.end_time;
    if (end <= start) {
      return res.status(400).json({ error: 'Horário de término deve ser após o horário de início.' });
    }

    // Valida FKs caso alteradas
    if (data.client_id && data.client_id !== existing.client_id) {
      const c = await prisma.client.findFirst({ where: { id: data.client_id, organization_id: orgId } });
      if (!c) return res.status(404).json({ error: 'Cliente não encontrada nesta organização.' });
    }
    if (data.service_id && data.service_id !== existing.service_id) {
      const s = await prisma.service.findFirst({ where: { id: data.service_id, organization_id: orgId } });
      if (!s) return res.status(404).json({ error: 'Procedimento não encontrado nesta organização.' });
    }
    if (data.payment_method_id) {
      const pm = await prisma.paymentMethod.findFirst({ where: { id: data.payment_method_id, organization_id: orgId } });
      if (!pm) return res.status(404).json({ error: 'Forma de pagamento não encontrada nesta organização.' });
    }

    const effectiveProfessionalId = data.professional_id ?? existing.professional_id ?? req.user.userId;
    const totalCents = data.total_amount_cents ?? existing.total_amount_cents;
    const paidSoFar = existing.financial_entries.reduce((acc, e) => acc + e.amount_cents, 0);
    const remainingCents = Math.max(0, totalCents - paidSoFar);
    const paymentStatus = existing.payment_status === 'REFUNDED' ? 'REFUNDED' : computePaymentStatus(totalCents, paidSoFar);
    const nextStatus = data.status ?? existing.status;

    const lockKey = `agenda:${orgId}:${effectiveProfessionalId}:${start.toISOString().slice(0, 10)}`;

    const updated = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${lockKey}))`;

      if (!['CANCELLED', 'NO_SHOW', 'RESCHEDULED'].includes(nextStatus)) {
        const conflict = await tx.appointment.findFirst({
          where: {
            organization_id: orgId,
            professional_id: effectiveProfessionalId,
            id: { not: id },
            status: { notIn: ['CANCELLED', 'NO_SHOW', 'RESCHEDULED'] },
            start_time: { lt: end },
            end_time: { gt: start },
          },
          include: { client: true },
        });

        if (conflict) {
          throw new Error(`CONFLITO_HORARIO:${conflict.client?.full_name || 'Outro atendimento'} já agendado neste horário.`);
        }
      }

      return tx.appointment.update({
        where: { id },
        data: {
          client_id: data.client_id ?? existing.client_id,
          service_id: data.service_id ?? existing.service_id,
          professional_id: effectiveProfessionalId,
          appointment_type: data.appointment_type ?? existing.appointment_type,
          start_time: start,
          end_time: end,
          duration_minutes: data.duration_minutes ?? existing.duration_minutes,
          total_amount_cents: totalCents,
          remaining_cents: remainingCents,
          payment_status: paymentStatus,
          payment_method_id: data.payment_method_id !== undefined ? data.payment_method_id : existing.payment_method_id,
          notes: data.notes !== undefined ? data.notes : existing.notes,
          status: nextStatus,
        },
        include: {
          client: true,
          service: true,
          professional: { select: { id: true, full_name: true } },
          payment_method: true,
          financial_entries: true,
        },
      });
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'appointment', id, 'UPDATE', {
      start_time: existing.start_time,
      total_amount_cents: existing.total_amount_cents,
      status: existing.status,
    }, {
      start_time: updated.start_time,
      total_amount_cents: updated.total_amount_cents,
      status: updated.status,
    }, req);

    res.json(updated);
  } catch (err) {
    if (err.message && err.message.startsWith('CONFLITO_HORARIO:')) {
      return res.status(409).json({ error: err.message.replace('CONFLITO_HORARIO:', '') });
    }
    console.error('[APPOINTMENT_UPDATE_ERROR]', err.message);
    res.status(500).json({ error: 'Erro ao atualizar agendamento.' });
  }
});

// PUT /api/appointments/:id/status - Update Status (TOTALMENTE INDEPENDENTE de Pagamento Automático)
router.put('/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const { status, cancellation_reason } = req.body || {};
    const orgId = req.user.organizationId;

    if (!status || !VALID_APPOINTMENT_STATUSES.includes(status)) {
      return res.status(400).json({ error: 'Status de atendimento inválido.' });
    }

    const existing = await prisma.appointment.findFirst({
      where: { id, organization_id: orgId },
      include: { client: true, service: true, financial_entries: true },
    });

    if (!existing) return res.status(404).json({ error: 'Agendamento não encontrado.' });

    const result = await prisma.$transaction(async (tx) => {
      // Atualiza estatística da cliente SOMENTE na transição para COMPLETED (sem duplicar e sem gerar receita fictícia)
      if (status === 'COMPLETED' && existing.status !== 'COMPLETED') {
        await tx.client.update({
          where: { id: existing.client_id },
          data: {
            total_visits: { increment: 1 },
            last_visit_date: new Date(),
            ...(existing.client.first_visit_date ? {} : { first_visit_date: new Date() }),
          },
        });
      }

      // Em CANCELLED ou NO_SHOW, zera saldo a receber pendente para não inflar Contas a Receber
      const updateData = {
        status,
        cancellation_reason: cancellation_reason ?? existing.cancellation_reason,
      };
      if ((status === 'CANCELLED' || status === 'NO_SHOW') && existing.remaining_cents > 0) {
        updateData.remaining_cents = 0;
      }

      return tx.appointment.update({
        where: { id },
        data: updateData,
        include: {
          client: true,
          service: true,
          professional: { select: { id: true, full_name: true } },
          payment_method: true,
          financial_entries: true,
        },
      });
    });

    await logAudit(
      orgId,
      req.user.userId,
      req.user.fullName,
      'appointment',
      id,
      'UPDATE',
      { status: existing.status },
      { status, cancellation_reason: cancellation_reason || null },
      req
    );

    res.json(result);
  } catch (err) {
    console.error('[APPOINTMENT_STATUS_ERROR]', err.message);
    res.status(500).json({ error: 'Erro ao atualizar status do atendimento.' });
  }
});

// POST /api/appointments/:id/payments - Pagamento Explícito Transacional & Idempotente
router.post('/:id/payments', async (req, res) => {
  try {
    const { id } = req.params;
    const { amount_cents, payment_method_id, notes, idempotency_key } = req.body || {};
    const orgId = req.user.organizationId;
    const effectiveIdempotencyKey = idempotency_key || req.headers['idempotency-key'] || null;

    if (typeof amount_cents !== 'number' || !Number.isInteger(amount_cents) || amount_cents <= 0) {
      return res.status(400).json({ error: 'Valor de pagamento inválido. Informe um valor inteiro positivo em centavos.' });
    }

    if (payment_method_id) {
      const pm = await prisma.paymentMethod.findFirst({ where: { id: payment_method_id, organization_id: orgId } });
      if (!pm) return res.status(404).json({ error: 'Forma de pagamento não encontrada nesta organização.' });
    }

    const lockKey = `payment:${orgId}:${id}`;

    const result = await prisma.$transaction(async (tx) => {
      // Lock exclusivo por agendamento impede pagamentos concorrentes duplicados
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${lockKey}))`;

      const appointment = await tx.appointment.findFirst({
        where: { id, organization_id: orgId },
        include: { client: true, service: true, financial_entries: true },
      });

      if (!appointment) {
        return { error: 'Agendamento não encontrado.', status: 404 };
      }

      if (appointment.status === 'CANCELLED' || appointment.status === 'NO_SHOW') {
        return { error: 'Não é possível registrar pagamento para um atendimento cancelado ou com falta.', status: 400 };
      }

      // Verificação de Idempotência persistida no banco (índice único organization_id + idempotency_key)
      if (effectiveIdempotencyKey) {
        const cleanKey = String(effectiveIdempotencyKey).trim().slice(0, 128);
        const existingByKey = await tx.financialEntry.findUnique({
          where: {
            organization_id_idempotency_key: {
              organization_id: orgId,
              idempotency_key: cleanKey,
            },
          },
        });
        if (existingByKey) {
          return { status: 200, appointment, entry: existingByKey, idempotent: true };
        }
      }

      const totalPaidSoFar = appointment.financial_entries
        .filter((e) => e.status === 'RECEIVED')
        .reduce((acc, curr) => acc + curr.amount_cents, 0);

      const remainingDue = Math.max(0, appointment.total_amount_cents - totalPaidSoFar);

      if (remainingDue === 0) {
        return { error: 'Este atendimento já foi quitado integralmente.', status: 400 };
      }

      if (amount_cents > remainingDue) {
        return {
          error: `Valor informado excede o saldo devedor restante (R$ ${(remainingDue / 100).toFixed(2)}).`,
          status: 400,
        };
      }

      const newTotalPaid = totalPaidSoFar + amount_cents;
      const newRemaining = Math.max(0, appointment.total_amount_cents - newTotalPaid);
      const newPaymentStatus = computePaymentStatus(appointment.total_amount_cents, newTotalPaid);

      const cleanIdemKey = effectiveIdempotencyKey
        ? String(effectiveIdempotencyKey).trim().slice(0, 128)
        : null;

      const entry = await tx.financialEntry.create({
        data: {
          organization_id: orgId,
          client_id: appointment.client_id,
          service_id: appointment.service_id,
          appointment_id: appointment.id,
          description: `Pagamento: ${appointment.service.name} — ${appointment.client.full_name}`,
          category: 'SERVICE',
          amount_cents: amount_cents,
          payment_method_id: payment_method_id || appointment.payment_method_id,
          date: new Date(),
          status: 'RECEIVED',
          idempotency_key: cleanIdemKey,
          notes: notes || 'Pagamento registrado no studio',
        },
      });

      const updatedApp = await tx.appointment.update({
        where: { id },
        data: {
          remaining_cents: newRemaining,
          payment_status: newPaymentStatus,
        },
        include: {
          client: true,
          service: true,
          professional: { select: { id: true, full_name: true } },
          payment_method: true,
          financial_entries: true,
        },
      });

      await tx.client.update({
        where: { id: appointment.client_id },
        data: {
          total_spent_cents: { increment: amount_cents },
        },
      });

      return { status: 201, appointment: updatedApp, entry };
    }, { maxWait: 15000, timeout: 15000 });

    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }

    if (!result.idempotent) {
      await logAudit(orgId, req.user.userId, req.user.fullName, 'appointment', id, 'UPDATE', null, {
        payment_amount_cents: amount_cents,
        payment_status: result.appointment.payment_status,
        remaining_cents: result.appointment.remaining_cents,
      }, req);
    }

    res.status(result.status).json({ appointment: result.appointment, entry: result.entry });
  } catch (err) {
    console.error('[APPOINTMENT_PAYMENT_ERROR]', err.message);
    res.status(500).json({ error: 'Erro ao registrar pagamento do atendimento.' });
  }
});

// POST /api/appointments/:id/refund - Estorno Auditável Parcial ou Integral
router.post('/:id/refund', authorize('OWNER', 'ADMIN', 'MANAGER', 'FINANCIAL'), async (req, res) => {
  try {
    const { id } = req.params;
    const { amount_cents, reason } = req.body || {};
    const orgId = req.user.organizationId;

    const lockKey = `payment:${orgId}:${id}`;

    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${lockKey}))`;

      const appointment = await tx.appointment.findFirst({
        where: { id, organization_id: orgId },
        include: { client: true, service: true, financial_entries: true },
      });

      if (!appointment) return { error: 'Agendamento não encontrado.', status: 404 };

      const receivedEntries = appointment.financial_entries.filter((e) => e.status === 'RECEIVED');
      const totalPaid = receivedEntries.reduce((acc, e) => acc + e.amount_cents, 0);

      if (totalPaid <= 0) {
        return { error: 'Não há pagamentos recebidos para estornar neste agendamento.', status: 400 };
      }

      const refundCents = amount_cents === undefined ? totalPaid : amount_cents;
      if (typeof refundCents !== 'number' || !Number.isInteger(refundCents) || refundCents <= 0 || refundCents > totalPaid) {
        return { error: 'Valor de estorno inválido ou superior ao total pago.', status: 400 };
      }

      // Se for estorno integral, marca entradas como REFUNDED; se parcial, registra despesa de estorno auditável
      if (refundCents === totalPaid) {
        await tx.financialEntry.updateMany({
          where: { appointment_id: id, status: 'RECEIVED' },
          data: { status: 'REFUNDED' },
        });
      } else {
        await tx.financialExpense.create({
          data: {
            organization_id: orgId,
            description: `Estorno parcial: ${appointment.service.name} — ${appointment.client.full_name}`,
            amount_cents: refundCents,
            date: new Date(),
            paid_date: new Date(),
            status: 'PAID',
            notes: reason || 'Estorno parcial solicitado',
          },
        });
      }

      const newPaid = totalPaid - refundCents;
      const newRemaining = appointment.status === 'CANCELLED' ? 0 : Math.max(0, appointment.total_amount_cents - newPaid);
      const newPaymentStatus = newPaid === 0 ? 'REFUNDED' : computePaymentStatus(appointment.total_amount_cents, newPaid);

      const updatedApp = await tx.appointment.update({
        where: { id },
        data: {
          remaining_cents: newRemaining,
          payment_status: newPaymentStatus,
        },
        include: { client: true, service: true, financial_entries: true },
      });

      const nextClientSpent = Math.max(0, (appointment.client.total_spent_cents || 0) - refundCents);
      await tx.client.update({
        where: { id: appointment.client_id },
        data: { total_spent_cents: nextClientSpent },
      });

      return { status: 200, appointment: updatedApp, refunded_cents: refundCents };
    });

    if (result.error) return res.status(result.status).json({ error: result.error });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'appointment', id, 'UPDATE', null, {
      refunded_cents: result.refunded_cents,
      reason: reason || null,
    }, req);

    res.json(result);
  } catch (err) {
    console.error('[APPOINTMENT_REFUND_ERROR]', err.message);
    res.status(500).json({ error: 'Erro ao processar estorno.' });
  }
});

// DELETE /api/appointments/:id - Delete Appointment (RBAC protegido)
router.delete('/:id', authorize('OWNER', 'ADMIN', 'MANAGER'), async (req, res) => {
  try {
    const { id } = req.params;
    const orgId = req.user.organizationId;

    const existing = await prisma.appointment.findFirst({
      where: { id, organization_id: orgId },
      include: { client: true, financial_entries: true },
    });

    if (!existing) return res.status(404).json({ error: 'Agendamento não encontrado.' });

    const paidTotal = existing.financial_entries
      .filter((e) => e.status === 'RECEIVED')
      .reduce((acc, e) => acc + e.amount_cents, 0);

    await prisma.$transaction(async (tx) => {
      await tx.financialEntry.updateMany({
        where: { appointment_id: id },
        data: { status: 'CANCELLED', appointment_id: null },
      });

      if (paidTotal > 0 || existing.status === 'COMPLETED') {
        await tx.client.update({
          where: { id: existing.client_id },
          data: {
            total_spent_cents: Math.max(0, (existing.client.total_spent_cents || 0) - paidTotal),
            ...(existing.status === 'COMPLETED'
              ? { total_visits: Math.max(0, (existing.client.total_visits || 0) - 1) }
              : {}),
          },
        });
      }

      await tx.appointment.delete({ where: { id } });
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'appointment', id, 'DELETE', {
      id: existing.id,
      start_time: existing.start_time,
    }, null, req);

    res.json({ message: 'Agendamento excluído com sucesso.' });
  } catch (err) {
    console.error('[APPOINTMENT_DELETE_ERROR]', err.message);
    res.status(500).json({ error: 'Erro ao excluir agendamento.' });
  }
});

export default router;
