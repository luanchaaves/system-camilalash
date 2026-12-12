// ========================================================================
// BEAUTY STUDIO OS 2.0 — INVENTORY & SUPPLIERS ROUTES
// ========================================================================

import { Router } from 'express';
import { z } from 'zod';
import prisma from '../lib/prisma.js';
import { authenticate, logAudit } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

// GET /api/inventory - Items & Low Stock Alerts
router.get('/', async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const items = await prisma.inventoryItem.findMany({
      where: { organization_id: orgId },
      include: { supplier: true },
      orderBy: { name: 'asc' },
    });

    const lowStockItems = items.filter(
      (item) => Number(item.quantity) <= Number(item.min_quantity)
    );

    const suppliers = await prisma.supplier.findMany({
      where: { organization_id: orgId },
      orderBy: { name: 'asc' },
    });

    res.json({ items, lowStockItems, suppliers });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao carregar estoque.' });
  }
});

// POST /api/inventory/items - Create Inventory Item
router.post('/items', async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const body = req.body;

    const item = await prisma.inventoryItem.create({
      data: {
        organization_id: orgId,
        supplier_id: body.supplier_id || null,
        name: body.name,
        sku: body.sku || null,
        category: body.category || 'LASHES',
        quantity: Number(body.quantity || 0),
        unit: body.unit || 'un',
        min_quantity: Number(body.min_quantity || 3),
        cost_price_cents: Math.round(Number(body.cost_price || 0) * 100),
        sale_price_cents: body.sale_price ? Math.round(Number(body.sale_price) * 100) : null,
        lot_number: body.lot_number || null,
        expiration_date: body.expiration_date ? new Date(body.expiration_date) : null,
      },
    });

    await logAudit(orgId, req.user.userId, req.user.fullName, 'inventory_item', item.id, 'CREATE', null, item, req);

    res.status(201).json(item);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao cadastrar item de estoque.' });
  }
});

// POST /api/inventory/movement - Stock Adjustment / In / Out / Procedure Depletion
router.post('/movement', async (req, res) => {
  try {
    const orgId = req.user.organizationId;
    const { inventory_item_id, movement_type, quantity, notes } = req.body;

    const item = await prisma.inventoryItem.findFirst({
      where: { id: inventory_item_id, organization_id: orgId },
    });

    if (!item) return res.status(404).json({ error: 'Item de estoque não encontrado.' });

    const qtyNumber = Number(quantity);
    let newQty = Number(item.quantity);

    if (movement_type === 'IN') {
      newQty += qtyNumber;
    } else {
      newQty = Math.max(0, newQty - qtyNumber);
    }

    const [updatedItem, movement] = await prisma.$transaction([
      prisma.inventoryItem.update({
        where: { id: item.id },
        data: { quantity: newQty },
      }),
      prisma.stockMovement.create({
        data: {
          organization_id: orgId,
          inventory_item_id: item.id,
          user_id: req.user.userId,
          movement_type: movement_type || 'ADJUSTMENT',
          quantity: qtyNumber,
          notes: notes || '',
        },
      }),
    ]);

    await logAudit(orgId, req.user.userId, req.user.fullName, 'inventory_movement', movement.id, 'CREATE', { oldQty: item.quantity }, { newQty: updatedItem.quantity }, req);

    res.json({ updatedItem, movement });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao registrar movimentação de estoque.' });
  }
});

export default router;
