// ========================================================================
// SISTEMA DE GESTÃO — CAMILA RODRIGUES BEAUTY STUDIO
// Service: Inventory Service (Connected to Express API)
// ========================================================================

import { apiClient } from '../lib/apiClient';

export interface InventoryItemDTO {
  name: string;
  sku?: string;
  category: string;
  quantity: number;
  unit?: string;
  min_quantity?: number;
  cost_price: number;
  sale_price?: number;
  supplier_id?: string;
  lot_number?: string;
  expiration_date?: string;
}

export interface InventoryItem {
  id: string;
  name: string;
  sku?: string | null;
  category: string;
  quantity: number;
  unit: string;
  min_quantity: number;
  cost_price_cents: number;
  sale_price_cents?: number | null;
  lot_number?: string | null;
  expiration_date?: string | null;
  created_at: string;
  supplier?: {
    id: string;
    name: string;
  } | null;
}

export interface Supplier {
  id: string;
  name: string;
  contact_person?: string | null;
  phone?: string | null;
  email?: string | null;
}

export interface InventoryDataResponse {
  items: InventoryItem[];
  lowStockItems: InventoryItem[];
  suppliers: Supplier[];
}

export const inventoryService = {
  async getInventoryData(): Promise<InventoryDataResponse> {
    return await apiClient.get<InventoryDataResponse>('/inventory');
  },

  async createItem(dto: InventoryItemDTO): Promise<InventoryItem> {
    return await apiClient.post<InventoryItem>('/inventory/items', dto);
  },

  async updateItem(id: string, dto: Partial<InventoryItemDTO>): Promise<InventoryItem> {
    return await apiClient.put<InventoryItem>(`/inventory/items/${id}`, dto);
  },

  async deleteItem(id: string): Promise<void> {
    await apiClient.delete(`/inventory/items/${id}`);
  },

  async recordMovement(movement: {
    inventory_item_id: string;
    movement_type: 'IN' | 'OUT' | 'ADJUSTMENT';
    quantity: number;
    notes?: string;
  }): Promise<{ item: InventoryItem; updatedItem: InventoryItem; movement: unknown }> {
    const res = await apiClient.post<{ item?: InventoryItem; updatedItem?: InventoryItem; movement: unknown }>(
      '/inventory/movement',
      movement
    );
    const resolvedItem = (res.item || res.updatedItem)!;
    return { item: resolvedItem, updatedItem: resolvedItem, movement: res.movement };
  },
};
