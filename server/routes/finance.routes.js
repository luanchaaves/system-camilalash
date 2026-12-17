// ========================================================================
// BEAUTY STUDIO OS 2.0 — FINANCIAL ENGINE & DRE ROUTES
// Exact Integer-Cents Arithmetic, Strict Validation, RBAC & Anti-IDOR
// ========================================================================

import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate, authorize, logAudit } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

const VALID_ENTRY_CATEGORIES = new Set(['SERVICE', 'DEPOSIT', 'PRODUCT', 'COURSE', 'SALE', 'OTHER']);
const VALID_ENTRY_STATUSES = new Set(['PENDING', 'RECEIVED', 'REFUNDED', 'CANCELLED']);
const VALID_EXPENSE_STATUSES = new Set(['PENDING', 'PAID', 'OVERDUE', 'CANCELLED']);
const VALID_RECURRENCE = new Set(['NONE', 'WEEKLY', 'MONTHLY', 'YEARLY']);
const VALID_COST_TYPES = new Set(['FIXED', 'VARIABLE']);

function parsePositiveCents(body) {
  if (body.amount_cents !== undefined && body.amount_cents !== null && body.amount_cents !== '') {
    const c = Number(body.amount_cents);
    if (!Number.isInteger(c) || c <= 0) return null;
    return c;
  }
  if (body.amount !== undefined && body.amount !== null && body.amount !== '') {
    const v = Number(body.amount);
    if (!Number.isFinite(v) || v <= 0) return null;
    return Math.round(v * 100);
  }
  return null;
}

function getBrtMonthRange(year, month) {
  const y = Number(year);
  if (month !== undefined && month !== null && month !== '' && month !== 'all') {
    const m = Number(month);
    const lastDay = new Date(y, m, 0).getDate();
    return {
      start: new Date(`${y}-${String(m).padStart(2, '0')}-01T00:00:00.000-03:00`),
      end: new Date(`${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}T23:59:59.999-03:00`),
    };
  }
  return {
    start: new Date(`${y}-01-01T00:00:00.000-03:00`),
    end: new Date(`${y}-12-31T23:59:59.999-03:00`),
  };
}

async function recalculateAppointmentFinancials(tx, appointmentId) {
  const app = await tx.appointment.findUnique({
    where: { id: appointmentId },
    include: { financial_entries: { where: { status: 'RECEIVED' } } },
  });
  if (!app) return;

  const totalPaid = app.financial_entries.reduce((acc, e) => acc + e.amount_cents, 0);
  const remaining = Math.max(0, app.total_amount_cents - totalPaid);
  let paymentStatus = 'PENDING';
  if (app.total_amount_cents === 0 || totalPaid >= app.total_amount_cents) {
    paymentStatus = 'FULLY_PAID';
  } else if (totalPaid > 0) {
    paymentStatus = 'DEPOSIT_PAID';
  }

  await tx.appointment.update({
    where: { id: appointmentId },
    data: { remaining_cents: remaining, payment_status: paymentStatus },
  });
}

// GET /api/finance/overview - Financial KPIs & Summary
router.get('/overview', async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const { start_date, end_date } = req.query;

    const nowBrt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
    const [curYear, curMonth] = nowBrt.split('-').map(Number);
    const defaultRange = getBrtMonthRange(curYear, curMonth);

    const rangeStart = start_date ? new Date(String(start_date)) : defaultRange.start;
    const rangeEnd = end_date ? new Date(String(end_date)) : defaultRange.end;

    const [entries, expenses, pendingAppointments, pendingExpenses, completedAppointmentsCount] = await Promise.all([
      prisma.financialEntry.findMany({
        where: {
          organization_id: orgId,
          date: { gte: rangeStart, lte: rangeEnd },
          status: 'RECEIVED',
        },
        include: { payment_method: true, client: true, service: true },
        orderBy: { date: 'desc' },
      }),
      prisma.financialExpense.findMany({
        where: {
          organization_id: orgId,
          date: { gte: rangeStart, lte: rangeEnd },
          status: 'PAID',
        },
        include: { category: true },
        orderBy: { date: 'desc' },
      }),
      prisma.appointment.findMany({
        where: {
          organization_id: orgId,
          start_time: { gte: rangeStart, lte: rangeEnd },
          status: { notIn: ['CANCELLED', 'NO_SHOW', 'RESCHEDULED'] },
          payment_status: { in: ['PENDING', 'DEPOSIT_PAID'] },
        },
      }),
      prisma.financialExpense.findMany({
        where: {
          organization_id: orgId,
          status: { in: ['PENDING', 'OVERDUE'] },
        },
      }),
      prisma.appointment.count({
        where: {
          organization_id: orgId,
          status: 'COMPLETED',
          start_time: { gte: rangeStart, lte: rangeEnd },
        },
      }),
    ]);

    const totalRevenueCents = entries.reduce((acc, curr) => acc + curr.amount_cents, 0);
    const procedureRevenueCents = entries
      .filter((e) => e.category === 'SERVICE' || e.category === 'DEPOSIT')
      .reduce((acc, curr) => acc + curr.amount_cents, 0);

    const totalExpensesCents = expenses.reduce((acc, curr) => acc + curr.amount_cents, 0);
    const fixedExpensesCents = expenses
      .filter((e) => e.category?.cost_type === 'FIXED')
      .reduce((acc, curr) => acc + curr.amount_cents, 0);
    const variableExpensesCents = expenses
      .filter((e) => e.category?.cost_type === 'VARIABLE' || !e.category)
      .reduce((acc, curr) => acc + curr.amount_cents, 0);

    const netProfitCents = totalRevenueCents - totalExpensesCents;
    const accountsReceivableCents = pendingAppointments.reduce((acc, curr) => acc + curr.remaining_cents, 0);
    const accountsPayableCents = pendingExpenses.reduce((acc, curr) => acc + curr.amount_cents, 0);

    const averageTicketCents =
      completedAppointmentsCount > 0 ? Math.round(procedureRevenueCents / completedAppointmentsCount) : 0;

    res.json({
      period: { start: rangeStart, end: rangeEnd },
      kpis: {
        total_revenue_cents: totalRevenueCents,
        procedure_revenue_cents: procedureRevenueCents,
        total_expenses_cents: totalExpensesCents,
        fixed_expenses_cents: fixedExpensesCents,
        variable_expenses_cents: variableExpensesCents,
        net_profit_cents: netProfitCents,
        accounts_receivable_cents: accountsReceivableCents,
        accounts_payable_cents: accountsPayableCents,
        completed_appointments_count: completedAppointmentsCount,
        average_ticket_cents: averageTicketCents,
      },
      recent_entries: entries.slice(0, 10),
      recent_expenses: expenses.slice(0, 10),
    });
  } catch (err) {
    console.error('[FINANCE_OVERVIEW_ERROR]', err.message);
    res.status(500).json({ error: 'Erro ao gerar visão geral financeira.' });
  }
});

// GET /api/finance/dre - Demonstrativo de Resultado do Exercício
router.get('/dre', async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const { year = new Date().getFullYear(), month } = req.query;
    const { start, end } = getBrtMonthRange(year, month);

    const [entries, expenses] = await Promise.all([
      prisma.financialEntry.findMany({
        where: { organization_id: orgId, date: { gte: start, lte: end }, status: 'RECEIVED' },
        include: { payment_method: true },
      }),
      prisma.financialExpense.findMany({
        where: { organization_id: orgId, date: { gte: start, lte: end }, status: 'PAID' },
        include: { category: true },
      }),
    ]);

    const grossRevenueCents = entries.reduce((acc, curr) => acc + curr.amount_cents, 0);

    let estimatedPaymentFeesCents = 0;
    for (const entry of entries) {
      if (entry.payment_method?.fee_percentage) {
        const fee = Number(entry.payment_method.fee_percentage) / 100;
        estimatedPaymentFeesCents += Math.round(entry.amount_cents * fee);
      }
    }

    const netRevenueCents = grossRevenueCents - estimatedPaymentFeesCents;

    // Inclui despesas sem categoria nos custos variáveis para que total DRE == total despesas
    const variableCostsCents = expenses
      .filter((e) => !e.category || e.category.cost_type === 'VARIABLE')
      .reduce((acc, curr) => acc + curr.amount_cents, 0);

    const contributionMarginCents = netRevenueCents - variableCostsCents;
    const contributionMarginPct = grossRevenueCents > 0 ? (contributionMarginCents / grossRevenueCents) * 100 : 0;

    const fixedCostsCents = expenses
      .filter((e) => e.category?.cost_type === 'FIXED')
      .reduce((acc, curr) => acc + curr.amount_cents, 0);

    const operatingIncomeCents = contributionMarginCents - fixedCostsCents;
    const netMarginPct = grossRevenueCents > 0 ? (operatingIncomeCents / grossRevenueCents) * 100 : 0;

    res.json({
      period: { year: Number(year), month: month && month !== 'all' ? Number(month) : 'all' },
      dre: {
        gross_revenue_cents: grossRevenueCents,
        payment_fees_cents: estimatedPaymentFeesCents,
        net_revenue_cents: netRevenueCents,
        variable_costs_cents: variableCostsCents,
        contribution_margin_cents: contributionMarginCents,
        contribution_margin_percentage: contributionMarginPct.toFixed(2),
        fixed_costs_cents: fixedCostsCents,
        operating_income_cents: operatingIncomeCents,
        net_margin_percentage: netMarginPct.toFixed(2),
      },
    });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao gerar DRE gerencial.' });
  }
});

// GET /api/finance/entries
router.get('/entries', async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const entries = await prisma.financialEntry.findMany({
      where: { organization_id: orgId },
      include: { client: true, service: true, payment_method: true },
      orderBy: { date: 'desc' },
      take: 300,
    });
    res.json(entries);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao carregar receitas financeiras.' });
  }
});

// POST /api/finance/entries
router.post('/entries', authorize('OWNER', 'ADMIN', 'MANAGER', 'FINANCIAL', 'RECEPTIONIST'), async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const body = req.body || {};

    if (!body.description || !String(body.description).trim()) {
      return res.status(400).json({ error: 'Descrição da entrada é obrigatória.' });
    }

    const amountCents = parsePositiveCents(body);
    if (!amountCents) {
      return res.status(400).json({ error: 'Informe um valor positivo válido.' });
    }

    const category = body.category || 'SERVICE';
    const status = body.status || 'RECEIVED';
    if (!VALID_ENTRY_CATEGORIES.has(category)) return res.status(400).json({ error: 'Categoria de entrada inválida.' });
    if (!VALID_ENTRY_STATUSES.has(status)) return res.status(400).json({ error: 'Status de entrada inválido.' });

    // Anti-IDOR: valida pertencimento das FKs à organização
    const [client, service, pm] = await Promise.all([
      body.client_id ? prisma.client.findFirst({ where: { id: body.client_id, organization_id: orgId } }) : null,
      body.service_id ? prisma.service.findFirst({ where: { id: body.service_id, organization_id: orgId } }) : null,
      body.payment_method_id ? prisma.paymentMethod.findFirst({ where: { id: body.payment_method_id, organization_id: orgId } }) : null,
    ]);
    if (body.client_id && !client) return res.status(404).json({ error: 'Cliente não encontrada nesta organização.' });
    if (body.service_id && !service) return res.status(404).json({ error: 'Serviço não encontrado nesta organização.' });
    if (body.payment_method_id && !pm) return res.status(404).json({ error: 'Forma de pagamento não encontrada nesta organização.' });

    const rawIdemKey = body.idempotency_key || req.headers['idempotency-key'] || null;
    const cleanIdemKey = rawIdemKey ? String(rawIdemKey).trim().slice(0, 128) : null;

    if (cleanIdemKey) {
      const existingByKey = await prisma.financialEntry.findUnique({
        where: {
          organization_id_idempotency_key: {
            organization_id: orgId,
            idempotency_key: cleanIdemKey,
          },
        },
        include: { client: true, service: true, payment_method: true },
      });
      if (existingByKey) {
        return res.status(200).json(existingByKey);
      }
    }

    const entry = await prisma.financialEntry.create({
      data: {
        organization_id: orgId,
        client_id: body.client_id || null,
        service_id: body.service_id || null,
        description: String(body.description).trim(),
        category,
        amount_cents: amountCents,
        payment_method_id: body.payment_method_id || null,
        date: new Date(body.date || Date.now()),
        status,
        idempotency_key: cleanIdemKey,
        notes: body.notes || '',
      },
      include: { client: true, service: true, payment_method: true },
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'financial_entry', entry.id, 'CREATE', null, {
      id: entry.id,
      amount_cents: entry.amount_cents,
      status: entry.status,
    }, req);

    res.status(201).json(entry);
  } catch (err) {
    console.error('[FINANCE_ENTRY_CREATE_ERROR]', err.message);
    res.status(500).json({ error: 'Erro ao registrar entrada financeira.' });
  }
});

// PUT /api/finance/entries/:id
router.put('/entries/:id', authorize('OWNER', 'ADMIN', 'MANAGER', 'FINANCIAL'), async (req, res) => {
  try {
    const { id } = req.params;
    const orgId = req.user.organizationId;
    const body = req.body || {};

    const existing = await prisma.financialEntry.findFirst({ where: { id, organization_id: orgId } });
    if (!existing) return res.status(404).json({ error: 'Entrada não encontrada.' });

    let nextAmountCents;
    if (body.amount !== undefined || body.amount_cents !== undefined) {
      nextAmountCents = parsePositiveCents(body);
      if (!nextAmountCents) return res.status(400).json({ error: 'Valor inválido. Informe um valor positivo.' });
    }

    if (body.category && !VALID_ENTRY_CATEGORIES.has(body.category)) {
      return res.status(400).json({ error: 'Categoria de entrada inválida.' });
    }
    if (body.status && !VALID_ENTRY_STATUSES.has(body.status)) {
      return res.status(400).json({ error: 'Status de entrada inválido.' });
    }

    if (body.client_id) {
      const c = await prisma.client.findFirst({ where: { id: body.client_id, organization_id: orgId } });
      if (!c) return res.status(404).json({ error: 'Cliente não encontrada nesta organização.' });
    }
    if (body.service_id) {
      const s = await prisma.service.findFirst({ where: { id: body.service_id, organization_id: orgId } });
      if (!s) return res.status(404).json({ error: 'Serviço não encontrado nesta organização.' });
    }
    if (body.payment_method_id) {
      const pm = await prisma.paymentMethod.findFirst({ where: { id: body.payment_method_id, organization_id: orgId } });
      if (!pm) return res.status(404).json({ error: 'Forma de pagamento não encontrada nesta organização.' });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.financialEntry.update({
        where: { id },
        data: {
          client_id: body.client_id !== undefined ? body.client_id || null : undefined,
          service_id: body.service_id !== undefined ? body.service_id || null : undefined,
          description: body.description !== undefined ? String(body.description).trim() : undefined,
          category: body.category !== undefined ? body.category : undefined,
          amount_cents: nextAmountCents,
          payment_method_id: body.payment_method_id !== undefined ? body.payment_method_id || null : undefined,
          date: body.date ? new Date(body.date) : undefined,
          status: body.status !== undefined ? body.status : undefined,
          notes: body.notes !== undefined ? body.notes : undefined,
        },
        include: { client: true, service: true, payment_method: true },
      });

      if (existing.appointment_id) {
        await recalculateAppointmentFinancials(tx, existing.appointment_id);
      }
      return u;
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'financial_entry', id, 'UPDATE', {
      amount_cents: existing.amount_cents,
      status: existing.status,
    }, { amount_cents: updated.amount_cents, status: updated.status }, req);

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao atualizar entrada financeira.' });
  }
});

// DELETE /api/finance/entries/:id
router.delete('/entries/:id', authorize('OWNER', 'ADMIN', 'MANAGER', 'FINANCIAL'), async (req, res) => {
  try {
    const { id } = req.params;
    const orgId = req.user.organizationId;

    const existing = await prisma.financialEntry.findFirst({ where: { id, organization_id: orgId } });
    if (!existing) return res.status(404).json({ error: 'Entrada não encontrada.' });

    await prisma.$transaction(async (tx) => {
      await tx.financialEntry.delete({ where: { id } });
      if (existing.appointment_id) {
        await recalculateAppointmentFinancials(tx, existing.appointment_id);
      }
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'financial_entry', id, 'DELETE', {
      id: existing.id,
      amount_cents: existing.amount_cents,
    }, null, req);

    res.json({ message: 'Entrada financeira removida com sucesso.' });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao excluir entrada financeira.' });
  }
});

// GET /api/finance/expenses
router.get('/expenses', async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const expenses = await prisma.financialExpense.findMany({
      where: { organization_id: orgId },
      include: { category: true, supplier: true, payment_method: true },
      orderBy: { date: 'desc' },
      take: 300,
    });
    res.json(expenses);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao carregar despesas financeiras.' });
  }
});

// POST /api/finance/expenses
router.post('/expenses', authorize('OWNER', 'ADMIN', 'MANAGER', 'FINANCIAL'), async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const body = req.body || {};

    if (!body.description || !String(body.description).trim()) {
      return res.status(400).json({ error: 'Descrição da despesa é obrigatória.' });
    }

    const amountCents = parsePositiveCents(body);
    if (!amountCents) {
      return res.status(400).json({ error: 'Informe um valor positivo válido.' });
    }

    const status = body.status || 'PAID';
    const recurrence = body.recurrence || 'NONE';
    if (!VALID_EXPENSE_STATUSES.has(status)) return res.status(400).json({ error: 'Status de despesa inválido.' });
    if (!VALID_RECURRENCE.has(recurrence)) return res.status(400).json({ error: 'Recorrência inválida.' });

    // Anti-IDOR
    const [cat, sup, pm] = await Promise.all([
      body.category_id ? prisma.expenseCategory.findFirst({ where: { id: body.category_id, organization_id: orgId } }) : null,
      body.supplier_id ? prisma.supplier.findFirst({ where: { id: body.supplier_id, organization_id: orgId } }) : null,
      body.payment_method_id ? prisma.paymentMethod.findFirst({ where: { id: body.payment_method_id, organization_id: orgId } }) : null,
    ]);
    if (body.category_id && !cat) return res.status(404).json({ error: 'Categoria não encontrada nesta organização.' });
    if (body.supplier_id && !sup) return res.status(404).json({ error: 'Fornecedor não encontrado nesta organização.' });
    if (body.payment_method_id && !pm) return res.status(404).json({ error: 'Forma de pagamento não encontrada nesta organização.' });

    const expense = await prisma.financialExpense.create({
      data: {
        organization_id: orgId,
        category_id: body.category_id || null,
        supplier_id: body.supplier_id || null,
        description: String(body.description).trim(),
        amount_cents: amountCents,
        payment_method_id: body.payment_method_id || null,
        date: new Date(body.date || Date.now()),
        due_date: body.due_date ? new Date(body.due_date) : null,
        paid_date: status === 'PAID' ? new Date(body.paid_date || Date.now()) : null,
        recurrence,
        status,
        notes: body.notes || '',
      },
      include: { category: true, supplier: true, payment_method: true },
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'financial_expense', expense.id, 'CREATE', null, {
      id: expense.id,
      amount_cents: expense.amount_cents,
      status: expense.status,
    }, req);

    res.status(201).json(expense);
  } catch (err) {
    console.error('[FINANCE_EXPENSE_CREATE_ERROR]', err.message);
    res.status(500).json({ error: 'Erro ao registrar despesa.' });
  }
});

// PUT /api/finance/expenses/:id
router.put('/expenses/:id', authorize('OWNER', 'ADMIN', 'MANAGER', 'FINANCIAL'), async (req, res) => {
  try {
    const { id } = req.params;
    const orgId = req.user.organizationId;
    const body = req.body || {};

    const existing = await prisma.financialExpense.findFirst({ where: { id, organization_id: orgId } });
    if (!existing) return res.status(404).json({ error: 'Despesa não encontrada.' });

    let nextAmountCents;
    if (body.amount !== undefined || body.amount_cents !== undefined) {
      nextAmountCents = parsePositiveCents(body);
      if (!nextAmountCents) return res.status(400).json({ error: 'Valor inválido. Informe um valor positivo.' });
    }

    if (body.status && !VALID_EXPENSE_STATUSES.has(body.status)) {
      return res.status(400).json({ error: 'Status de despesa inválido.' });
    }
    if (body.recurrence && !VALID_RECURRENCE.has(body.recurrence)) {
      return res.status(400).json({ error: 'Recorrência inválida.' });
    }

    if (body.category_id) {
      const cat = await prisma.expenseCategory.findFirst({ where: { id: body.category_id, organization_id: orgId } });
      if (!cat) return res.status(404).json({ error: 'Categoria não encontrada nesta organização.' });
    }
    if (body.supplier_id) {
      const sup = await prisma.supplier.findFirst({ where: { id: body.supplier_id, organization_id: orgId } });
      if (!sup) return res.status(404).json({ error: 'Fornecedor não encontrado nesta organização.' });
    }
    if (body.payment_method_id) {
      const pm = await prisma.paymentMethod.findFirst({ where: { id: body.payment_method_id, organization_id: orgId } });
      if (!pm) return res.status(404).json({ error: 'Forma de pagamento não encontrada nesta organização.' });
    }

    const nextStatus = body.status ?? existing.status;
    const resolvedPaidDate =
      body.paid_date !== undefined
        ? body.paid_date
          ? new Date(body.paid_date)
          : null
        : nextStatus === 'PAID' && !existing.paid_date
        ? new Date()
        : undefined;

    const updated = await prisma.financialExpense.update({
      where: { id },
      data: {
        category_id: body.category_id !== undefined ? body.category_id || null : undefined,
        supplier_id: body.supplier_id !== undefined ? body.supplier_id || null : undefined,
        description: body.description !== undefined ? String(body.description).trim() : undefined,
        amount_cents: nextAmountCents,
        payment_method_id: body.payment_method_id !== undefined ? body.payment_method_id || null : undefined,
        date: body.date ? new Date(body.date) : undefined,
        due_date: body.due_date !== undefined ? (body.due_date ? new Date(body.due_date) : null) : undefined,
        paid_date: resolvedPaidDate,
        recurrence: body.recurrence !== undefined ? body.recurrence : undefined,
        status: body.status !== undefined ? body.status : undefined,
        notes: body.notes !== undefined ? body.notes : undefined,
      },
      include: { category: true, supplier: true, payment_method: true },
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'financial_expense', id, 'UPDATE', {
      amount_cents: existing.amount_cents,
      status: existing.status,
    }, { amount_cents: updated.amount_cents, status: updated.status }, req);

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao atualizar despesa.' });
  }
});

// DELETE /api/finance/expenses/:id
router.delete('/expenses/:id', authorize('OWNER', 'ADMIN', 'MANAGER', 'FINANCIAL'), async (req, res) => {
  try {
    const { id } = req.params;
    const orgId = req.user.organizationId;

    const existing = await prisma.financialExpense.findFirst({ where: { id, organization_id: orgId } });
    if (!existing) return res.status(404).json({ error: 'Despesa não encontrada.' });

    await prisma.financialExpense.delete({ where: { id } });
    await logAudit(orgId, req.user.userId, req.user.fullName, 'financial_expense', id, 'DELETE', {
      id: existing.id,
      amount_cents: existing.amount_cents,
    }, null, req);

    res.json({ message: 'Despesa removida com sucesso.' });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao excluir despesa.' });
  }
});

// GET /api/finance/payment-methods
router.get('/payment-methods', async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const methods = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${'pm_seed:' + orgId}))`;
      let list = await tx.paymentMethod.findMany({
        where: { organization_id: orgId },
        orderBy: { name: 'asc' },
      });

      if (list.length === 0) {
        const defaultMethods = [
          { name: 'PIX Instantâneo', code: 'pix', fee_percentage: 0.0 },
          { name: 'Cartão de Crédito', code: 'credit_card', fee_percentage: 3.5 },
          { name: 'Cartão de Débito', code: 'debit_card', fee_percentage: 1.5 },
          { name: 'Dinheiro (Espécie)', code: 'cash', fee_percentage: 0.0 },
        ];
        for (const dm of defaultMethods) {
          await tx.paymentMethod.create({
            data: { organization_id: orgId, ...dm, is_active: true },
          });
        }
        list = await tx.paymentMethod.findMany({
          where: { organization_id: orgId },
          orderBy: { name: 'asc' },
        });
      }
      return list;
    });

    res.json(methods);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao carregar métodos de pagamento.' });
  }
});

// POST /api/finance/payment-methods
router.post('/payment-methods', authorize('OWNER', 'ADMIN', 'MANAGER', 'FINANCIAL'), async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const { name, code, fee_percentage } = req.body || {};
    if (!name || !String(name).trim()) return res.status(400).json({ error: 'Nome do método de pagamento é obrigatório.' });

    const fee = Number(fee_percentage || 0);
    if (!Number.isFinite(fee) || fee < 0 || fee > 100) {
      return res.status(400).json({ error: 'Taxa percentual deve estar entre 0% e 100%.' });
    }

    const pm = await prisma.paymentMethod.create({
      data: {
        organization_id: orgId,
        name: String(name).trim(),
        code: code || String(name).trim().toLowerCase().replace(/\s+/g, '_'),
        fee_percentage: fee,
        is_active: true,
      },
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'payment_method', pm.id, 'CREATE', null, pm, req);
    res.status(201).json(pm);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao criar método de pagamento.' });
  }
});

// PUT /api/finance/payment-methods/:id
router.put('/payment-methods/:id', authorize('OWNER', 'ADMIN', 'MANAGER', 'FINANCIAL'), async (req, res) => {
  try {
    const { id } = req.params;
    const orgId = req.user.organizationId;
    const { name, fee_percentage, is_active } = req.body || {};

    const existing = await prisma.paymentMethod.findFirst({ where: { id, organization_id: orgId } });
    if (!existing) return res.status(404).json({ error: 'Método de pagamento não encontrado.' });

    if (fee_percentage !== undefined) {
      const fee = Number(fee_percentage);
      if (!Number.isFinite(fee) || fee < 0 || fee > 100) {
        return res.status(400).json({ error: 'Taxa percentual deve estar entre 0% e 100%.' });
      }
    }

    const updated = await prisma.paymentMethod.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name: String(name).trim() } : {}),
        ...(fee_percentage !== undefined ? { fee_percentage: Number(fee_percentage) } : {}),
        ...(typeof is_active === 'boolean' ? { is_active } : {}),
      },
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'payment_method', id, 'UPDATE', existing, updated, req);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao atualizar método de pagamento.' });
  }
});

// DELETE /api/finance/payment-methods/:id
router.delete('/payment-methods/:id', authorize('OWNER', 'ADMIN'), async (req, res) => {
  try {
    const { id } = req.params;
    const orgId = req.user.organizationId;
    const existing = await prisma.paymentMethod.findFirst({ where: { id, organization_id: orgId } });
    if (!existing) return res.status(404).json({ error: 'Método de pagamento não encontrado.' });

    await prisma.paymentMethod.update({ where: { id }, data: { is_active: false } });
    await logAudit(orgId, req.user.userId, req.user.fullName, 'payment_method', id, 'DELETE', existing, { is_active: false }, req);
    res.json({ message: 'Método de pagamento desativado com sucesso.' });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao desativar método de pagamento.' });
  }
});

// GET /api/finance/expense-categories
router.get('/expense-categories', async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const categories = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${'ec_seed:' + orgId}))`;
      let list = await tx.expenseCategory.findMany({
        where: { organization_id: orgId },
        orderBy: { name: 'asc' },
      });

      if (list.length === 0) {
        const defaultCats = [
          { name: 'Materiais & Fios', cost_type: 'VARIABLE' },
          { name: 'Adesivos & Químicos', cost_type: 'VARIABLE' },
          { name: 'Aluguel do Espaço', cost_type: 'FIXED' },
          { name: 'Energia & Água', cost_type: 'FIXED' },
          { name: 'Marketing & Tráfego Pago', cost_type: 'VARIABLE' },
          { name: 'Software & Ferramentas', cost_type: 'FIXED' },
        ];
        for (const dc of defaultCats) {
          await tx.expenseCategory.create({
            data: { organization_id: orgId, ...dc, is_active: true },
          });
        }
        list = await tx.expenseCategory.findMany({
          where: { organization_id: orgId },
          orderBy: { name: 'asc' },
        });
      }
      return list;
    });

    res.json(categories);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao carregar categorias de despesas.' });
  }
});

// POST /api/finance/expense-categories
router.post('/expense-categories', authorize('OWNER', 'ADMIN', 'MANAGER', 'FINANCIAL'), async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const { name, cost_type } = req.body || {};
    if (!name || !String(name).trim()) return res.status(400).json({ error: 'Nome da categoria de despesa é obrigatório.' });

    const resolvedCostType = cost_type ? String(cost_type).toUpperCase() : 'VARIABLE';
    if (!VALID_COST_TYPES.has(resolvedCostType)) {
      return res.status(400).json({ error: 'Tipo de custo inválido (FIXED ou VARIABLE).' });
    }

    const ec = await prisma.expenseCategory.create({
      data: {
        organization_id: orgId,
        name: String(name).trim(),
        cost_type: resolvedCostType,
        is_active: true,
      },
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'expense_category', ec.id, 'CREATE', null, ec, req);
    res.status(201).json(ec);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao criar categoria de despesa.' });
  }
});

// PUT /api/finance/expense-categories/:id
router.put('/expense-categories/:id', authorize('OWNER', 'ADMIN', 'MANAGER', 'FINANCIAL'), async (req, res) => {
  try {
    const { id } = req.params;
    const orgId = req.user.organizationId;
    const { name, cost_type, is_active } = req.body || {};

    const existing = await prisma.expenseCategory.findFirst({ where: { id, organization_id: orgId } });
    if (!existing) return res.status(404).json({ error: 'Categoria não encontrada.' });

    if (cost_type && !VALID_COST_TYPES.has(String(cost_type).toUpperCase())) {
      return res.status(400).json({ error: 'Tipo de custo inválido.' });
    }

    const updated = await prisma.expenseCategory.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name: String(name).trim() } : {}),
        ...(cost_type !== undefined ? { cost_type: String(cost_type).toUpperCase() } : {}),
        ...(typeof is_active === 'boolean' ? { is_active } : {}),
      },
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'expense_category', id, 'UPDATE', existing, updated, req);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao atualizar categoria de despesa.' });
  }
});

// DELETE /api/finance/expense-categories/:id
router.delete('/expense-categories/:id', authorize('OWNER', 'ADMIN'), async (req, res) => {
  try {
    const { id } = req.params;
    const orgId = req.user.organizationId;
    const existing = await prisma.expenseCategory.findFirst({ where: { id, organization_id: orgId } });
    if (!existing) return res.status(404).json({ error: 'Categoria não encontrada.' });

    await prisma.expenseCategory.update({ where: { id }, data: { is_active: false } });
    await logAudit(orgId, req.user.userId, req.user.fullName, 'expense_category', id, 'DELETE', existing, { is_active: false }, req);
    res.json({ message: 'Categoria desativada com sucesso.' });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao desativar categoria.' });
  }
});

export default router;
