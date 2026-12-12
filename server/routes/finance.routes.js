// ========================================================================
// BEAUTY STUDIO OS 2.0 — FINANCIAL ENGINE & DRE ROUTES
// Exact Integer-Cents Arithmetic, Cash vs Accrual, DRE, Accounts Payable/Receivable
// ========================================================================

import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate, logAudit } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

// GET /api/finance/overview - Financial KPIs & Summary
router.get('/overview', async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const { start_date, end_date } = req.query;

    const now = new Date();
    const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastDayOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

    const rangeStart = start_date ? new Date(String(start_date)) : firstDayOfMonth;
    const rangeEnd = end_date ? new Date(String(end_date)) : lastDayOfMonth;

    // 1. Receitas recebidas no período
    const entries = await prisma.financialEntry.findMany({
      where: {
        organization_id: orgId,
        date: { gte: rangeStart, lte: rangeEnd },
        status: 'RECEIVED',
      },
      include: { payment_method: true },
    });

    const totalRevenueCents = entries.reduce((acc, curr) => acc + curr.amount_cents, 0);

    // 2. Despesas pagas no período
    const expenses = await prisma.financialExpense.findMany({
      where: {
        organization_id: orgId,
        date: { gte: rangeStart, lte: rangeEnd },
        status: 'PAID',
      },
      include: { category: true },
    });

    const totalExpensesCents = expenses.reduce((acc, curr) => acc + curr.amount_cents, 0);
    const fixedExpensesCents = expenses
      .filter((e) => e.category?.cost_type === 'FIXED')
      .reduce((acc, curr) => acc + curr.amount_cents, 0);
    const variableExpensesCents = expenses
      .filter((e) => e.category?.cost_type === 'VARIABLE')
      .reduce((acc, curr) => acc + curr.amount_cents, 0);

    // 3. Lucro Líquido
    const netProfitCents = totalRevenueCents - totalExpensesCents;

    // 4. Contas a Receber (Agendamentos com saldo pendente)
    const pendingAppointments = await prisma.appointment.findMany({
      where: {
        organization_id: orgId,
        status: { notIn: ['CANCELLED', 'NO_SHOW'] },
        payment_status: { in: ['PENDING', 'DEPOSIT_PAID'] },
      },
    });
    const accountsReceivableCents = pendingAppointments.reduce((acc, curr) => acc + curr.remaining_cents, 0);

    // 5. Contas a Pagar (Despesas pendentes)
    const pendingExpenses = await prisma.financialExpense.findMany({
      where: {
        organization_id: orgId,
        status: 'PENDING',
      },
    });
    const accountsPayableCents = pendingExpenses.reduce((acc, curr) => acc + curr.amount_cents, 0);

    // 6. Contagem de atendimentos concluídos & Ticket Médio
    const completedAppointmentsCount = await prisma.appointment.count({
      where: {
        organization_id: orgId,
        status: 'COMPLETED',
        start_time: { gte: rangeStart, lte: rangeEnd },
      },
    });

    const averageTicketCents =
      completedAppointmentsCount > 0 ? Math.round(totalRevenueCents / completedAppointmentsCount) : 0;

    res.json({
      period: { start: rangeStart, end: rangeEnd },
      kpis: {
        total_revenue_cents: totalRevenueCents,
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
    console.error('[FINANCE_OVERVIEW_ERROR]', err);
    res.status(500).json({ error: 'Erro ao gerar visão geral financeira.' });
  }
});

// GET /api/finance/dre - Demonstrativo de Resultado do Exercício
router.get('/dre', async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const { year = new Date().getFullYear(), month } = req.query;

    const start = month ? new Date(Number(year), Number(month) - 1, 1) : new Date(Number(year), 0, 1);
    const end = month ? new Date(Number(year), Number(month), 0, 23, 59, 59) : new Date(Number(year), 11, 31, 23, 59, 59);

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

    // Deduções estimadas de taxas de meios de pagamento
    let estimatedPaymentFeesCents = 0;
    for (const entry of entries) {
      if (entry.payment_method?.fee_percentage) {
        const fee = Number(entry.payment_method.fee_percentage) / 100;
        estimatedPaymentFeesCents += Math.round(entry.amount_cents * fee);
      }
    }

    const netRevenueCents = grossRevenueCents - estimatedPaymentFeesCents;

    // Custos Variáveis
    const variableCostsCents = expenses
      .filter((e) => e.category?.cost_type === 'VARIABLE')
      .reduce((acc, curr) => acc + curr.amount_cents, 0);

    const contributionMarginCents = netRevenueCents - variableCostsCents;
    const contributionMarginPct = grossRevenueCents > 0 ? (contributionMarginCents / grossRevenueCents) * 100 : 0;

    // Despesas Fixas
    const fixedCostsCents = expenses
      .filter((e) => e.category?.cost_type === 'FIXED')
      .reduce((acc, curr) => acc + curr.amount_cents, 0);

    const operatingIncomeCents = contributionMarginCents - fixedCostsCents;
    const netMarginPct = grossRevenueCents > 0 ? (operatingIncomeCents / grossRevenueCents) * 100 : 0;

    res.json({
      period: { year: Number(year), month: month ? Number(month) : 'all' },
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
      take: 200,
    });
    res.json(entries);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao carregar receitas financeiras.' });
  }
});

// POST /api/finance/entries
router.post('/entries', async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const body = req.body;

    const entry = await prisma.financialEntry.create({
      data: {
        organization_id: orgId,
        client_id: body.client_id || null,
        service_id: body.service_id || null,
        description: body.description,
        category: body.category || 'SERVICE',
        amount_cents: Math.round(Number(body.amount || body.amount_cents / 100) * 100),
        payment_method_id: body.payment_method_id || null,
        date: new Date(body.date || Date.now()),
        status: body.status || 'RECEIVED',
        notes: body.notes || '',
      },
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'financial_entry', entry.id, 'CREATE', null, entry, req);

    res.status(201).json(entry);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao registrar entrada financeira.' });
  }
});

// PUT /api/finance/entries/:id
router.put('/entries/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const orgId = req.user.organizationId;
    const body = req.body;

    const existing = await prisma.financialEntry.findFirst({ where: { id, organization_id: orgId } });
    if (!existing) return res.status(404).json({ error: 'Entrada não encontrada.' });

    const updated = await prisma.financialEntry.update({
      where: { id },
      data: {
        client_id: body.client_id !== undefined ? body.client_id : undefined,
        service_id: body.service_id !== undefined ? body.service_id : undefined,
        description: body.description !== undefined ? body.description : undefined,
        category: body.category !== undefined ? body.category : undefined,
        amount_cents: body.amount !== undefined ? Math.round(Number(body.amount) * 100) : (body.amount_cents !== undefined ? Number(body.amount_cents) : undefined),
        payment_method_id: body.payment_method_id !== undefined ? body.payment_method_id : undefined,
        date: body.date ? new Date(body.date) : undefined,
        status: body.status !== undefined ? body.status : undefined,
        notes: body.notes !== undefined ? body.notes : undefined,
      },
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'financial_entry', id, 'UPDATE', existing, updated, req);

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao atualizar entrada financeira.' });
  }
});

// DELETE /api/finance/entries/:id
router.delete('/entries/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const orgId = req.user.organizationId;

    const existing = await prisma.financialEntry.findFirst({ where: { id, organization_id: orgId } });
    if (!existing) return res.status(404).json({ error: 'Entrada não encontrada.' });

    await prisma.financialEntry.delete({ where: { id } });
    await logAudit(orgId, req.user.userId, req.user.fullName, 'financial_entry', id, 'DELETE', existing, null, req);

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
      take: 200,
    });
    res.json(expenses);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao carregar despesas financeiras.' });
  }
});

// POST /api/finance/expenses
router.post('/expenses', async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const body = req.body;

    const expense = await prisma.financialExpense.create({
      data: {
        organization_id: orgId,
        category_id: body.category_id || null,
        supplier_id: body.supplier_id || null,
        description: body.description,
        amount_cents: Math.round(Number(body.amount || body.amount_cents / 100) * 100),
        payment_method_id: body.payment_method_id || null,
        date: new Date(body.date || Date.now()),
        due_date: body.due_date ? new Date(body.due_date) : null,
        paid_date: body.status === 'PAID' ? new Date(body.paid_date || Date.now()) : null,
        recurrence: body.recurrence || 'NONE',
        status: body.status || 'PAID',
        notes: body.notes || '',
      },
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'financial_expense', expense.id, 'CREATE', null, expense, req);

    res.status(201).json(expense);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao registrar despesa.' });
  }
});

// PUT /api/finance/expenses/:id
router.put('/expenses/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const orgId = req.user.organizationId;
    const body = req.body;

    const existing = await prisma.financialExpense.findFirst({ where: { id, organization_id: orgId } });
    if (!existing) return res.status(404).json({ error: 'Despesa não encontrada.' });

    const updated = await prisma.financialExpense.update({
      where: { id },
      data: {
        category_id: body.category_id !== undefined ? body.category_id : undefined,
        supplier_id: body.supplier_id !== undefined ? body.supplier_id : undefined,
        description: body.description !== undefined ? body.description : undefined,
        amount_cents: body.amount !== undefined ? Math.round(Number(body.amount) * 100) : (body.amount_cents !== undefined ? Number(body.amount_cents) : undefined),
        payment_method_id: body.payment_method_id !== undefined ? body.payment_method_id : undefined,
        date: body.date ? new Date(body.date) : undefined,
        due_date: body.due_date !== undefined ? (body.due_date ? new Date(body.due_date) : null) : undefined,
        paid_date: body.paid_date !== undefined ? (body.paid_date ? new Date(body.paid_date) : null) : undefined,
        recurrence: body.recurrence !== undefined ? body.recurrence : undefined,
        status: body.status !== undefined ? body.status : undefined,
        notes: body.notes !== undefined ? body.notes : undefined,
      },
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'financial_expense', id, 'UPDATE', existing, updated, req);

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao atualizar despesa.' });
  }
});

// DELETE /api/finance/expenses/:id
router.delete('/expenses/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const orgId = req.user.organizationId;

    const existing = await prisma.financialExpense.findFirst({ where: { id, organization_id: orgId } });
    if (!existing) return res.status(404).json({ error: 'Despesa não encontrada.' });

    await prisma.financialExpense.delete({ where: { id } });
    await logAudit(orgId, req.user.userId, req.user.fullName, 'financial_expense', id, 'DELETE', existing, null, req);

    res.json({ message: 'Despesa removida com sucesso.' });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao excluir despesa.' });
  }
});

// GET /api/finance/payment-methods
router.get('/payment-methods', async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    let methods = await prisma.paymentMethod.findMany({
      where: { organization_id: orgId },
      orderBy: { name: 'asc' },
    });

    if (methods.length === 0) {
      // Seed default payment methods if empty
      const defaultMethods = [
        { name: 'PIX Instantâneo', code: 'pix', fee_percentage: 0.0 },
        { name: 'Cartão de Crédito', code: 'credit_card', fee_percentage: 3.5 },
        { name: 'Cartão de Débito', code: 'debit_card', fee_percentage: 1.5 },
        { name: 'Dinheiro (Espécie)', code: 'cash', fee_percentage: 0.0 },
      ];
      for (const dm of defaultMethods) {
        await prisma.paymentMethod.create({
          data: {
            organization_id: orgId,
            name: dm.name,
            code: dm.code,
            fee_percentage: dm.fee_percentage,
            is_active: true,
          },
        });
      }
      methods = await prisma.paymentMethod.findMany({
        where: { organization_id: orgId },
        orderBy: { name: 'asc' },
      });
    }

    res.json(methods);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao carregar métodos de pagamento.' });
  }
});

// POST /api/finance/payment-methods
router.post('/payment-methods', async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const { name, code, fee_percentage } = req.body;
    if (!name) return res.status(400).json({ error: 'Nome do método de pagamento é obrigatório.' });

    const pm = await prisma.paymentMethod.create({
      data: {
        organization_id: orgId,
        name,
        code: code || name.toLowerCase().replace(/\s+/g, '_'),
        fee_percentage: Number(fee_percentage) || 0,
        is_active: true,
      },
    });

    res.status(201).json(pm);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao criar método de pagamento.' });
  }
});

// GET /api/finance/expense-categories
router.get('/expense-categories', async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    let categories = await prisma.expenseCategory.findMany({
      where: { organization_id: orgId },
      orderBy: { name: 'asc' },
    });

    if (categories.length === 0) {
      // Seed default expense categories if empty
      const defaultCats = [
        { name: 'Materiais & Fios', cost_type: 'VARIABLE' },
        { name: 'Adesivos & Químicos', cost_type: 'VARIABLE' },
        { name: 'Aluguel do Espaço', cost_type: 'FIXED' },
        { name: 'Energia & Água', cost_type: 'FIXED' },
        { name: 'Marketing & Tráfego Pago', cost_type: 'VARIABLE' },
        { name: 'Software & Ferramentas', cost_type: 'FIXED' },
      ];
      for (const dc of defaultCats) {
        await prisma.expenseCategory.create({
          data: {
            organization_id: orgId,
            name: dc.name,
            cost_type: dc.cost_type,
            is_active: true,
          },
        });
      }
      categories = await prisma.expenseCategory.findMany({
        where: { organization_id: orgId },
        orderBy: { name: 'asc' },
      });
    }

    res.json(categories);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao carregar categorias de despesas.' });
  }
});

// POST /api/finance/expense-categories
router.post('/expense-categories', async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const { name, cost_type } = req.body;
    if (!name) return res.status(400).json({ error: 'Nome da categoria de despesa é obrigatório.' });

    const ec = await prisma.expenseCategory.create({
      data: {
        organization_id: orgId,
        name,
        cost_type: cost_type || 'VARIABLE',
        is_active: true,
      },
    });

    res.status(201).json(ec);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao criar categoria de despesa.' });
  }
});

export default router;
