// ========================================================================
// BEAUTY STUDIO OS 2.0 — ESTOQUE & INSUMOS
// Controle de Fios, Colas, Lotes, Validades, Baixa de Consumo e Fornecedores
// ========================================================================

import React, { useState, useEffect } from 'react';
import {
  Package,
  Plus,
  AlertTriangle,
  Sparkles,
  Layers,
  Loader2,
} from 'lucide-react';
import { inventoryService, InventoryItem } from '../services/inventory.service';
import { toast } from 'sonner';

export const Estoque: React.FC = () => {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Form state
  const [name, setName] = useState('');
  const [category, setCategory] = useState('LASHES');
  const [quantity, setQuantity] = useState(1);
  const [minQuantity, setMinQuantity] = useState(2);
  const [costPrice, setCostPrice] = useState(30);
  const [unit, setUnit] = useState('un');
  const [lotNumber, setLotNumber] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const CATEGORY_LABELS: Record<string, string> = {
    LASHES: 'Fios de Extensão',
    GLUE: 'Adesivos & Colas',
    PADS: 'Pads & Protetores',
    DISPOSABLES: 'Descartáveis',
    CHEMICALS: 'Químicos & Higienização',
    EQUIPMENT: 'Pinças & Equipamentos',
    RESALE_PRODUCTS: 'Revenda',
    OTHER: 'Outros',
  };

  const loadInventory = async () => {
    setIsLoading(true);
    try {
      const data = await inventoryService.getInventoryData();
      setItems(data.items || []);
    } catch (err: any) {
      toast.error(err.message || 'Erro ao carregar dados de estoque.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadInventory();
  }, []);

  const lowStock = items.filter((i) => Number(i.quantity) <= Number(i.min_quantity));

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const newItem = await inventoryService.createItem({
        name: name.trim(),
        category,
        quantity: Number(quantity),
        unit,
        min_quantity: Number(minQuantity),
        cost_price: Number(costPrice),
        lot_number: lotNumber.trim() || undefined,
      });

      toast.success('Insumo cadastrado com sucesso!');
      setItems([newItem, ...items]);
      setIsModalOpen(false);
      setName('');
      setLotNumber('');
    } catch (err: unknown) {
      toast.error((err as Error).message || 'Erro ao cadastrar insumo.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteItem = async (item: InventoryItem) => {
    if (!window.confirm(`Deseja remover "${item.name}" do estoque?`)) return;
    try {
      await inventoryService.deleteItem(item.id);
      setItems((prev) => prev.filter((i) => i.id !== item.id));
      toast.success('Insumo removido do estoque.');
    } catch (err: unknown) {
      toast.error((err as Error).message || 'Erro ao remover insumo.');
    }
  };

  const handleAdjustQuantity = async (item: InventoryItem, delta: number) => {
    const movementType = delta > 0 ? 'IN' : 'OUT';
    const absQty = Math.abs(delta);

    try {
      const res = await inventoryService.recordMovement({
        inventory_item_id: item.id,
        movement_type: movementType,
        quantity: absQty,
        notes: `Ajuste manual via painel (${delta > 0 ? '+' : ''}${delta})`,
      });

      toast.success(`Estoque atualizado: ${item.name} (${res.item.quantity} ${res.item.unit})`);
      setItems(items.map((i) => (i.id === item.id ? res.item : i)));
    } catch (err: any) {
      toast.error(err.message || 'Erro ao atualizar quantidade do insumo.');
    }
  };

  const totalValue = items.reduce(
    (acc, curr) => acc + Number(curr.quantity) * (Number(curr.cost_price_cents || 0) / 100),
    0
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-serif font-bold text-studio-text dark:text-champagne-100 flex items-center gap-2">
            <Package className="w-6 h-6 text-gold-500" />
            Estoque & Insumos do Studio
          </h1>
          <p className="text-sm text-studio-muted dark:text-champagne-400">
            Controle de fios, colas, descartáveis, lotes de adesivo e alertas de reposição.
          </p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-gold-500 to-gold-600 hover:from-gold-600 hover:to-gold-700 text-white font-semibold text-sm shadow-lux transition-all"
        >
          <Plus className="w-4 h-4" />
          Novo Insumo
        </button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl border border-champagne-300 dark:border-studio-darkBorder bg-white dark:bg-studio-darkCard shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-studio-muted">Total de Itens</span>
            <Layers className="w-4 h-4 text-gold-500" />
          </div>
          <div className="text-2xl font-bold font-serif text-studio-text dark:text-champagne-100 mt-2">
            {items.length} produtos
          </div>
          <span className="text-[11px] text-studio-muted">Cadastrados no catálogo</span>
        </div>

        <div className="p-4 rounded-2xl border border-champagne-300 dark:border-studio-darkBorder bg-white dark:bg-studio-darkCard shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-studio-muted">Patrimônio em Estoque</span>
            <Sparkles className="w-4 h-4 text-gold-500" />
          </div>
          <div className="text-2xl font-bold font-serif text-studio-text dark:text-champagne-100 mt-2">
            R$ {totalValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </div>
          <span className="text-[11px] text-emerald-600 font-semibold">Valor de custo total</span>
        </div>

        <div className="p-4 rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-800 dark:text-amber-300">Estoque Crítico / Baixo</span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold font-serif text-amber-900 dark:text-amber-200 mt-2">
            {lowStock.length} itens
          </div>
          <span className="text-[11px] text-amber-700 dark:text-amber-400">Necessitam de reposição</span>
        </div>
      </div>

      {/* Loading */}
      {isLoading ? (
        <div className="p-12 text-center text-studio-muted flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-gold-500" />
          <p className="text-sm font-medium">Carregando estoque do banco de dados...</p>
        </div>
      ) : (
        /* Inventory Table */
        <div className="rounded-2xl border border-champagne-300 dark:border-studio-darkBorder bg-white dark:bg-studio-darkCard shadow-xs overflow-hidden">
          <div className="p-4 border-b border-champagne-200 dark:border-studio-darkBorder flex items-center justify-between">
            <h2 className="font-bold text-sm text-studio-text dark:text-champagne-100">Posição Atual de Estoque</h2>
            <span className="text-xs text-studio-muted">{items.length} itens listados</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-champagne-50/80 dark:bg-studio-darkBg text-studio-muted uppercase tracking-wider font-semibold border-b border-champagne-200 dark:border-studio-darkBorder">
                <tr>
                  <th className="px-4 py-3">Insumo / Produto</th>
                  <th className="px-4 py-3">Categoria</th>
                  <th className="px-4 py-3">Lote / Validade</th>
                  <th className="px-4 py-3">Custo Unit.</th>
                  <th className="px-4 py-3 text-center">Quantidade</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-4 py-3 text-right">Ajuste Rápido</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-champagne-200 dark:divide-studio-darkBorder text-studio-text dark:text-champagne-200">
                {items.map((item) => {
                  const isCritical = Number(item.quantity) <= Number(item.min_quantity);
                  const cost = Number(item.cost_price_cents || 0) / 100;
                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-champagne-50/50 dark:hover:bg-studio-darkBorder/30 transition-colors"
                    >
                      <td className="px-4 py-3 font-medium text-studio-text dark:text-champagne-100">
                        <div>{item.name}</div>
                        {item.sku && <span className="text-[10px] text-studio-muted">{item.sku}</span>}
                      </td>
                      <td className="px-4 py-3 text-studio-muted">{CATEGORY_LABELS[item.category] || item.category}</td>
                      <td className="px-4 py-3 text-studio-muted">
                        {item.lot_number ? (
                          <div>
                            <span>{item.lot_number}</span>
                            {item.expiration_date && (
                              <span className="block text-[10px]">
                                Val: {new Date(item.expiration_date).toLocaleDateString('pt-BR')}
                              </span>
                            )}
                          </div>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className="px-4 py-3 font-semibold">R$ {cost.toFixed(2)}</td>
                      <td className="px-4 py-3 text-center font-bold text-sm">
                        {item.quantity} {item.unit}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {isCritical ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                            Repor
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                            OK
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => handleAdjustQuantity(item, -1)}
                            className="p-1 px-2 rounded-lg border border-champagne-300 hover:bg-champagne-100 text-studio-muted hover:text-studio-text font-bold"
                            title="Dar baixa (-1)"
                          >
                            -1
                          </button>
                          <button
                            onClick={() => handleAdjustQuantity(item, 1)}
                            className="p-1 px-2 rounded-lg border border-champagne-300 hover:bg-champagne-100 text-studio-muted hover:text-studio-text font-bold"
                            title="Dar entrada (+1)"
                          >
                            +1
                          </button>
                          <button
                            onClick={() => handleDeleteItem(item)}
                            className="p-1 px-2 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600 font-bold"
                            title="Excluir insumo"
                          >
                            ×
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {items.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-studio-muted">
                      Nenhum insumo cadastrado no estoque.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Add Item */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-studio-darkCard border border-champagne-300 dark:border-studio-darkBorder p-6 shadow-2xl">
            <h2 className="text-lg font-serif font-bold text-studio-text dark:text-champagne-100 mb-4">
              Cadastrar Novo Insumo
            </h2>

            <form onSubmit={handleAddItem} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-studio-text dark:text-champagne-200 mb-1">
                  Nome do Produto *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  placeholder="Ex: Fios Nagaraku 0.07 C Mix"
                  className="w-full px-3 py-2 rounded-xl border border-champagne-300 dark:border-studio-darkBorder bg-champagne-50/50 dark:bg-studio-darkBg text-sm text-studio-text dark:text-champagne-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-studio-text dark:text-champagne-200 mb-1">
                    Categoria
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-champagne-300 dark:border-studio-darkBorder bg-champagne-50/50 dark:bg-studio-darkBg text-sm text-studio-text dark:text-champagne-100"
                  >
                    <option value="LASHES">Fios de Extensão</option>
                    <option value="GLUE">Adesivos & Colas</option>
                    <option value="PADS">Pads & Protetores</option>
                    <option value="DISPOSABLES">Descartáveis</option>
                    <option value="CHEMICALS">Químicos & Higienização</option>
                    <option value="EQUIPMENT">Pinças & Equipamentos</option>
                    <option value="RESALE_PRODUCTS">Revenda</option>
                    <option value="OTHER">Outros</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-studio-text dark:text-champagne-200 mb-1">
                    Unidade
                  </label>
                  <select
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-champagne-300 dark:border-studio-darkBorder bg-champagne-50/50 dark:bg-studio-darkBg text-sm text-studio-text dark:text-champagne-100"
                  >
                    <option value="un">un (Unidade)</option>
                    <option value="cx">cx (Caixa)</option>
                    <option value="par">par (Par)</option>
                    <option value="pct">pct (Pacote)</option>
                    <option value="ml">ml (Mililitros)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-studio-text dark:text-champagne-200 mb-1">
                    Qtd Inicial
                  </label>
                  <input
                    type="number"
                    value={quantity}
                    onChange={(e) => setQuantity(Number(e.target.value))}
                    min={0}
                    className="w-full px-3 py-2 rounded-xl border border-champagne-300 dark:border-studio-darkBorder bg-champagne-50/50 dark:bg-studio-darkBg text-sm text-studio-text dark:text-champagne-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-studio-text dark:text-champagne-200 mb-1">
                    Qtd Mínima
                  </label>
                  <input
                    type="number"
                    value={minQuantity}
                    onChange={(e) => setMinQuantity(Number(e.target.value))}
                    min={1}
                    className="w-full px-3 py-2 rounded-xl border border-champagne-300 dark:border-studio-darkBorder bg-champagne-50/50 dark:bg-studio-darkBg text-sm text-studio-text dark:text-champagne-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-studio-text dark:text-champagne-200 mb-1">
                    Custo (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={costPrice}
                    onChange={(e) => setCostPrice(Number(e.target.value))}
                    min={0}
                    className="w-full px-3 py-2 rounded-xl border border-champagne-300 dark:border-studio-darkBorder bg-champagne-50/50 dark:bg-studio-darkBg text-sm text-studio-text dark:text-champagne-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-studio-text dark:text-champagne-200 mb-1">
                  Número do Lote (Opcional)
                </label>
                <input
                  type="text"
                  value={lotNumber}
                  onChange={(e) => setLotNumber(e.target.value)}
                  placeholder="Ex: L2026-10"
                  className="w-full px-3 py-2 rounded-xl border border-champagne-300 dark:border-studio-darkBorder bg-champagne-50/50 dark:bg-studio-darkBg text-sm text-studio-text dark:text-champagne-100"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-champagne-300 text-xs font-semibold text-studio-muted"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-gold-500 to-gold-600 text-white text-xs font-semibold shadow-lux"
                >
                  Salvar Insumo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Estoque;
