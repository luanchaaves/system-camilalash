// ========================================================================
// BEAUTY STUDIO OS 2.0 — INVENTORY & SUPPLIERS ROUTES
// Full CRUD, Negative Stock Guard, Supplier Anti-IDOR & Movements History
// ========================================================================

import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate, authorize, logAudit } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

const VALID_CATEGORIES = new Set(['LASHES', 'GLUE', 'PADS', 'DISPOSABLES', 'CHEMICALS', 'RESALE_PRODUCTS', 'EQUIPMENT', 'OTHER']);
const VALID_MOVEMENTS = new Set(['IN', 'OUT', 'ADJUSTMENT', 'WASTE', 'PROCEDURE_USE']);

// GET /api/inventory - Items, Low Stock Alerts & Suppliers
router.get('/', async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const [items, suppliers] = await Promise.all([
      prisma.inventoryItem.findMany({
        where: { organization_id: orgId },
        include: { supplier: true },
        orderBy: { name: 'asc' },
      }),
      prisma.supplier.findMany({
        where: { organization_id: orgId },
        orderBy: { name: 'asc' },
      }),
    ]);

    const lowStockItems = items.filter((item) => Number(item.quantity) <= Number(item.min_quantity));

    res.json({ items, lowStockItems, suppliers });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao carregar estoque.' });
  }
});

// GET /api/inventory/movements - Recent Stock Movements
router.get('/movements', async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const movements = await prisma.stockMovement.findMany({
      where: { organization_id: orgId },
      include: {
        item: { select: { id: true, name: true, unit: true } },
        user: { select: { id: true, full_name: true } },
      },
      orderBy: { created_at: 'desc' },
      take: 100,
    });
    res.json(movements);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao carregar histórico de movimentações.' });
  }
});

// POST /api/inventory/items - Create Inventory Item
router.post('/items', authorize('OWNER', 'ADMIN', 'MANAGER'), async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const body = req.body || {};

    if (!body.name || !String(body.name).trim()) {
      return res.status(400).json({ error: 'Nome do insumo é obrigatório.' });
    }

    const category = body.category || 'LASHES';
    if (!VALID_CATEGORIES.has(category)) {
      return res.status(400).json({ error: 'Categoria de insumo inválida.' });
    }

    const qty = Number(body.quantity ?? 0);
    const minQty = Number(body.min_quantity ?? 3);
    const costPrice = Number(body.cost_price ?? 0);
    if (!Number.isFinite(qty) || qty < 0 || !Number.isFinite(minQty) || minQty < 0 || !Number.isFinite(costPrice) || costPrice < 0) {
      return res.status(400).json({ error: 'Quantidades e custos não podem ser negativos.' });
    }

    if (body.supplier_id) {
      const sup = await prisma.supplier.findFirst({ where: { id: body.supplier_id, organization_id: orgId } });
      if (!sup) return res.status(404).json({ error: 'Fornecedor não encontrado nesta organização.' });
    }

    const item = await prisma.inventoryItem.create({
      data: {
        organization_id: orgId,
        supplier_id: body.supplier_id || null,
        name: String(body.name).trim(),
        sku: body.sku || null,
        category,
        quantity: qty,
        unit: body.unit || 'un',
        min_quantity: minQty,
        cost_price_cents: Math.round(costPrice * 100),
        sale_price_cents: body.sale_price ? Math.round(Number(body.sale_price) * 100) : null,
        lot_number: body.lot_number || null,
        expiration_date: body.expiration_date ? new Date(body.expiration_date) : null,
      },
      include: { supplier: true },
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'inventory_item', item.id, 'CREATE', null, item, req);
    res.status(201).json(item);
  } catch (err) {
    console.error('[INVENTORY_CREATE_ERROR]', err.message);
    res.status(500).json({ error: 'Erro ao cadastrar item de estoque.' });
  }
});

// PUT /api/inventory/items/:id - Update Inventory Item
router.put('/items/:id', authorize('OWNER', 'ADMIN', 'MANAGER'), async (req, res) => {
  try {
    const { id } = req.params;
    const orgId = req.user.organizationId;
    const body = req.body || {};

    const existing = await prisma.inventoryItem.findFirst({ where: { id, organization_id: orgId } });
    if (!existing) return res.status(404).json({ error: 'Item de estoque não encontrado.' });

    if (body.category && !VALID_CATEGORIES.has(body.category)) {
      return res.status(400).json({ error: 'Categoria de insumo inválida.' });
    }
    if (body.supplier_id) {
      const sup = await prisma.supplier.findFirst({ where: { id: body.supplier_id, organization_id: orgId } });
      if (!sup) return res.status(404).json({ error: 'Fornecedor não encontrado nesta organização.' });
    }

    const updated = await prisma.inventoryItem.update({
      where: { id },
      data: {
        supplier_id: body.supplier_id !== undefined ? body.supplier_id || null : undefined,
        name: body.name !== undefined ? String(body.name).trim() : undefined,
        sku: body.sku !== undefined ? body.sku || null : undefined,
        category: body.category !== undefined ? body.category : undefined,
        unit: body.unit !== undefined ? body.unit : undefined,
        min_quantity: body.min_quantity !== undefined ? Math.max(0, Number(body.min_quantity)) : undefined,
        cost_price_cents: body.cost_price !== undefined ? Math.max(0, Math.round(Number(body.cost_price) * 100)) : undefined,
        sale_price_cents: body.sale_price !== undefined ? (body.sale_price ? Math.round(Number(body.sale_price) * 100) : null) : undefined,
        lot_number: body.lot_number !== undefined ? body.lot_number || null : undefined,
        expiration_date: body.expiration_date !== undefined ? (body.expiration_date ? new Date(body.expiration_date) : null) : undefined,
      },
      include: { supplier: true },
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'inventory_item', id, 'UPDATE', existing, updated, req);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao atualizar item de estoque.' });
  }
});

// DELETE /api/inventory/items/:id - Delete Inventory Item
router.delete('/items/:id', authorize('OWNER', 'ADMIN', 'MANAGER'), async (req, res) => {
  try {
    const { id } = req.params;
    const orgId = req.user.organizationId;

    const existing = await prisma.inventoryItem.findFirst({ where: { id, organization_id: orgId } });
    if (!existing) return res.status(404).json({ error: 'Item de estoque não encontrado.' });

    await prisma.inventoryItem.delete({ where: { id } });
    await logAudit(orgId, req.user.userId, req.user.fullName, 'inventory_item', id, 'DELETE', existing, null, req);
    res.json({ message: 'Item removido do estoque.' });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao remover item de estoque.' });
  }
});

// POST /api/inventory/movement - Stock Adjustment / In / Out (Prevents Negative Stock)
router.post('/movement', async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const { inventory_item_id, movement_type, quantity, notes } = req.body || {};

    if (!inventory_item_id) return res.status(400).json({ error: 'Selecione um item de estoque.' });
    const resolvedType = movement_type || 'ADJUSTMENT';
    if (!VALID_MOVEMENTS.has(resolvedType)) {
      return res.status(400).json({ error: 'Tipo de movimentação inválido.' });
    }

    const qtyNumber = Number(quantity);
    if (!Number.isFinite(qtyNumber) || qtyNumber <= 0) {
      return res.status(400).json({ error: 'Quantidade da movimentação deve ser maior que zero.' });
    }

    const lockKey = `inv:${orgId}:${inventory_item_id}`;
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${lockKey}))`;

      const item = await tx.inventoryItem.findFirst({
        where: { id: inventory_item_id, organization_id: orgId },
      });
      if (!item) return { error: 'Item de estoque não encontrado.', status: 404 };

      const currentQty = Number(item.quantity);
      let newQty = currentQty;

      if (resolvedType === 'IN') {
        newQty = currentQty + qtyNumber;
      } else {
        if (currentQty - qtyNumber < 0) {
          return {
            error: `Estoque insuficiente. Saldo atual: ${currentQty} ${item.unit}. Não é permitido estoque negativo.`,
            status: 400,
          };
        }
        newQty = currentQty - qtyNumber;
      }

      const updatedItem = await tx.inventoryItem.update({
        where: { id: item.id },
        data: { quantity: newQty },
        include: { supplier: true },
      });

      const movement = await tx.stockMovement.create({
        data: {
          organization_id: orgId,
          inventory_item_id: item.id,
          user_id: req.user.userId,
          movement_type: resolvedType,
          quantity: qtyNumber,
          notes: notes || '',
        },
      });

      return { status: 200, updatedItem, item: updatedItem, movement, oldQty: currentQty };
    });

    if (result.error) return res.status(result.status).json({ error: result.error });

    await logAudit(
      orgId,
      req.user.userId,
      req.user.fullName,
      'inventory_movement',
      result.movement.id,
      'CREATE',
      { oldQty: result.oldQty },
      { newQty: result.updatedItem.quantity, movement_type: resolvedType },
      req
    );

    res.json({ updatedItem: result.updatedItem, item: result.updatedItem, movement: result.movement });
  } catch (err) {
    console.error('[INVENTORY_MOVEMENT_ERROR]', err.message);
    res.status(500).json({ error: 'Erro ao registrar movimentação de estoque.' });
  }
});

// POST /api/inventory/suppliers - Create Supplier
router.post('/suppliers', authorize('OWNER', 'ADMIN', 'MANAGER'), async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const { name, company_name, contact_name, phone, whatsapp, email, delivery_days, notes } = req.body || {};
    if (!name || !String(name).trim()) return res.status(400).json({ error: 'Nome do fornecedor é obrigatório.' });

    const supplier = await prisma.supplier.create({
      data: {
        organization_id: orgId,
        name: String(name).trim(),
        company_name: company_name || null,
        contact_name: contact_name || null,
        phone: phone || null,
        whatsapp: whatsapp || null,
        email: email || null,
        delivery_days: delivery_days ? Number(delivery_days) : null,
        notes: notes || null,
      },
    });
    res.status(201).json(supplier);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao cadastrar fornecedor.' });
  }
});

export default router;
