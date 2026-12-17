// ========================================================================
// BEAUTY STUDIO OS 2.0 — CLUBE VIP & PROGRAMA DE FIDELIDADE
// Page: Fidelidade.tsx (Connected to Express API)
// ========================================================================

import React, { useState, useEffect } from 'react';
import {
  Award,
  Crown,
  Gift,
  Star,
  Users,
  Search,
  Plus,
  TrendingUp,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { loyaltyService, LoyaltyAccount } from '../services/loyalty.service';
import { toast } from 'sonner';

interface LoyaltyReward {
  id: string;
  title: string;
  pointsRequired: number;
  tierRequired: string;
  description: string;
  active: boolean;
}

export const Fidelidade: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTierFilter, setSelectedTierFilter] = useState('ALL');
  const [accounts, setAccounts] = useState<LoyaltyAccount[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [adjustModal, setAdjustModal] = useState<{
    clientId: string;
    points: number;
    reason: string;
  } | null>(null);
  const [isAdjusting, setIsAdjusting] = useState(false);

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustModal || !adjustModal.clientId || adjustModal.points === 0) {
      toast.error('Selecione uma cliente e informe os pontos.');
      return;
    }
    setIsAdjusting(true);
    try {
      await loyaltyService.adjustPoints(adjustModal.clientId, adjustModal.points, adjustModal.reason);
      toast.success('Saldo de pontos atualizado com sucesso!');
      setAdjustModal(null);
      await loadRanking();
    } catch (err: unknown) {
      toast.error((err as Error).message || 'Erro ao ajustar pontos.');
    } finally {
      setIsAdjusting(false);
    }
  };

  const [rewards] = useState<LoyaltyReward[]>([
    {
      id: '1',
      title: 'Higienização Profunda & SPA dos Cílios',
      pointsRequired: 150,
      tierRequired: 'STANDARD',
      description: 'Higienização profunda com espuma neutra e esfoliação pré-aplicação.',
      active: true,
    },
    {
      id: '2',
      title: 'Kit Home Care Camila Lash (Escova + Espuma)',
      pointsRequired: 300,
      tierRequired: 'SILVER',
      description: 'Kit de cuidados diários para prolongar a retenção dos fios.',
      active: true,
    },
    {
      id: '3',
      title: '50% OFF na Manutenção de Volume',
      pointsRequired: 500,
      tierRequired: 'GOLD',
      description: 'Desconto exclusivo de 50% na manutenção de qualquer procedimento.',
      active: true,
    },
    {
      id: '4',
      title: 'Aplicação Completa VIP Pérola Grátis',
      pointsRequired: 900,
      tierRequired: 'VIP',
      description: 'Aplicação completa do procedimento mais nobre com direito a massagem facial.',
      active: true,
    },
  ]);

  const loadRanking = async () => {
    setIsLoading(true);
    try {
      const data = await loyaltyService.getRanking();
      setAccounts(data);
    } catch (err: any) {
      toast.error(err.message || 'Erro ao carregar ranking de fidelidade.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadRanking();
  }, []);

  const getTierBadge = (tier: string) => {
    const t = tier?.toUpperCase();
    switch (t) {
      case 'VIP':
      case 'DIAMANTE_VIP':
        return {
          label: 'Diamante VIP',
          classes:
            'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 border-purple-300 dark:border-purple-800',
          icon: Crown,
        };
      case 'GOLD':
      case 'OURO':
        return {
          label: 'Ouro',
          classes:
            'bg-gold-100 text-gold-800 dark:bg-gold-950/60 dark:text-gold-300 border-gold-300 dark:border-gold-800',
          icon: Star,
        };
      case 'SILVER':
      case 'PRATA':
        return {
          label: 'Prata',
          classes:
            'bg-slate-100 text-slate-800 dark:bg-slate-800/60 dark:text-slate-300 border-slate-300 dark:border-slate-700',
          icon: Award,
        };
      default:
        return {
          label: 'Bronze',
          classes:
            'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300 dark:border-amber-800',
          icon: Award,
        };
    }
  };

  const filteredAccounts = accounts.filter((acc) => {
    const name = acc.client?.full_name || '';
    const phone = acc.client?.phone || '';
    const matchesSearch =
      name.toLowerCase().includes(searchTerm.toLowerCase()) || phone.includes(searchTerm);
    const matchesTier =
      selectedTierFilter === 'ALL' ||
      acc.tier?.toUpperCase() === selectedTierFilter ||
      (selectedTierFilter === 'VIP' && acc.tier?.toUpperCase() === 'DIAMANTE_VIP');
    return matchesSearch && matchesTier;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-serif font-bold text-studio-text dark:text-champagne-100 flex items-center gap-2">
            <Crown className="w-7 h-7 text-gold-500" />
            Clube VIP & Pontos de Fidelidade
          </h1>
          <p className="text-sm text-studio-muted dark:text-champagne-400">
            Fidelize clientes, aumente a recorrência com acúmulo automático de pontos por atendimento e resgates exclusivos.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs px-3 py-1.5 rounded-xl font-bold bg-gold-100 dark:bg-gold-950/60 text-gold-700 dark:text-gold-300 border border-gold-200 dark:border-gold-800">
            Regra Ativa: 1 Ponto a cada R$ 1,00 gasto
          </span>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="card p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gold-100 dark:bg-gold-900/40 text-gold-600 flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-studio-muted dark:text-champagne-400 font-semibold">Membros Ativos</div>
            <div className="text-xl font-bold text-studio-text dark:text-champagne-100">{accounts.length}</div>
          </div>
        </div>

        <div className="card p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-100 dark:bg-purple-900/40 text-purple-600 flex items-center justify-center">
            <Crown className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-studio-muted dark:text-champagne-400 font-semibold">Clientes VIP</div>
            <div className="text-xl font-bold text-studio-text dark:text-champagne-100">
              {accounts.filter((m) => m.tier === 'VIP' || m.tier === 'GOLD' || m.tier === 'DIAMANTE_VIP').length}
            </div>
          </div>
        </div>

        <div className="card p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 flex items-center justify-center">
            <Gift className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-studio-muted dark:text-champagne-400 font-semibold">Resgates Disponíveis</div>
            <div className="text-xl font-bold text-studio-text dark:text-champagne-100">{rewards.length}</div>
          </div>
        </div>

        <div className="card p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-900/40 text-blue-600 flex items-center justify-center">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-studio-muted dark:text-champagne-400 font-semibold">Pontos em Circulação</div>
            <div className="text-xl font-bold text-studio-text dark:text-champagne-100">
              {accounts.reduce((acc, a) => acc + (a.points_balance || 0), 0)} pts
            </div>
          </div>
        </div>
      </div>

      {/* Main Grid: Ranking de Clientes & Catálogo de Recompensas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Membros e Saldo de Pontos (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="card p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-studio-text dark:text-champagne-200 flex items-center gap-2">
                <Users className="w-4 h-4 text-gold-500" />
                Membros do Clube & Saldo de Pontos
              </h2>

              {/* Filtro Tier */}
              <select
                value={selectedTierFilter}
                onChange={(e) => setSelectedTierFilter(e.target.value)}
                className="input-field text-xs py-1 px-2 w-auto"
              >
                <option value="ALL">Todos os Níveis</option>
                <option value="VIP">Diamante VIP</option>
                <option value="GOLD">Ouro</option>
                <option value="SILVER">Prata</option>
                <option value="STANDARD">Bronze</option>
              </select>
            </div>

            {/* Barra de Busca */}
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-studio-muted" />
              <input
                type="text"
                placeholder="Buscar membro por nome ou telefone..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="input-field pl-9 text-xs"
              />
            </div>

            {/* Loading */}
            {isLoading ? (
              <div className="p-8 text-center text-studio-muted flex flex-col items-center justify-center gap-2">
                <Loader2 className="w-6 h-6 animate-spin text-gold-500" />
                <p className="text-xs">Carregando programa de fidelidade...</p>
              </div>
            ) : (
              /* Lista de Membros */
              <div className="divide-y divide-champagne-200 dark:divide-studio-darkBorder">
                {filteredAccounts.map((account) => {
                  const tierInfo = getTierBadge(account.tier);
                  const TierIcon = tierInfo.icon;
                  const clientName = account.client?.full_name || 'Cliente';
                  return (
                    <div
                      key={account.id}
                      className="py-3 flex items-center justify-between gap-3 hover:bg-champagne-50/50 dark:hover:bg-studio-darkBg/50 p-2 rounded-xl transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-gold-100 dark:bg-gold-900/30 flex items-center justify-center font-bold text-gold-700 dark:text-gold-300 text-sm">
                          {clientName.charAt(0)}
                        </div>
                        <div>
                          <div className="font-semibold text-xs text-studio-text dark:text-champagne-100 flex items-center gap-2">
                            {clientName}
                            <span
                              className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${tierInfo.classes} flex items-center gap-1`}
                            >
                              <TierIcon className="w-2.5 h-2.5" />
                              {tierInfo.label}
                            </span>
                          </div>
                          <div className="text-[11px] text-studio-muted dark:text-champagne-400">
                            {account.client?.phone || 'Sem telefone'} • Nível {account.tier}
                          </div>
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-sm font-bold text-gold-600 dark:text-gold-400">
                          {account.points_balance} pts
                        </div>
                        <div className="text-[10px] text-studio-muted dark:text-champagne-400">
                          Histórico: {account.total_points_earned} pts
                        </div>
                      </div>
                    </div>
                  );
                })}

                {filteredAccounts.length === 0 && (
                  <div className="p-8 text-center text-xs text-studio-muted">
                    Nenhum membro encontrado.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Catálogo de Recompensas e Regras (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          <div className="card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold uppercase tracking-wider text-studio-text dark:text-champagne-200 flex items-center gap-2">
                <Gift className="w-4 h-4 text-gold-500" />
                Catálogo de Resgates
              </h2>
              <button
                onClick={() => setAdjustModal({ clientId: accounts[0]?.client_id || '', points: 50, reason: 'Bonificação de atendimento' })}
                className="btn-primary text-xs py-1 px-2.5 flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Lançar Pontos
              </button>
            </div>

            <div className="space-y-3">
              {rewards.map((reward) => (
                <div
                  key={reward.id}
                  className="p-3.5 rounded-xl border border-champagne-300 dark:border-studio-darkBorder bg-white/60 dark:bg-studio-darkCard/60 hover:border-gold-400 transition-colors space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-xs text-studio-text dark:text-champagne-100">
                      {reward.title}
                    </span>
                    <span className="font-bold text-xs px-2 py-0.5 rounded-lg bg-gold-100 dark:bg-gold-900/40 text-gold-700 dark:text-gold-300">
                      {reward.pointsRequired} pts
                    </span>
                  </div>
                  <p className="text-[11px] text-studio-muted dark:text-champagne-400">
                    {reward.description}
                  </p>
                  <div className="flex items-center justify-between text-[10px] text-studio-muted pt-1">
                    <span>
                      Nível mínimo: <strong>{reward.tierRequired}</strong>
                    </span>
                    <button
                      onClick={() =>
                        setAdjustModal({
                          clientId: accounts[0]?.client_id || '',
                          points: -reward.pointsRequired,
                          reason: `Resgate: ${reward.title}`,
                        })
                      }
                      className="text-gold-600 dark:text-gold-400 font-bold hover:underline"
                    >
                      Resgatar p/ Cliente
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="card p-5 bg-gradient-to-br from-gold-500/10 to-champagne-100/30 dark:from-gold-950/30 dark:to-studio-darkCard border-gold-300 dark:border-gold-800">
            <h4 className="text-xs font-bold text-gold-700 dark:text-gold-300 flex items-center gap-1.5 mb-2">
              <Sparkles className="w-4 h-4 text-gold-500" />
              Regras de Níveis VIP
            </h4>
            <p className="text-xs text-studio-muted dark:text-champagne-400 leading-relaxed">
              Silver a partir de 150 pts • Gold a partir de 300 pts • Diamante VIP a partir de 500 pts acumulados. Todos os ajustes ficam registrados na auditoria.
            </p>
          </div>
        </div>
      </div>

      {/* Modal Lançar / Resgatar Pontos */}
      {adjustModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md card p-6 space-y-4">
            <h3 className="text-lg font-serif font-bold text-studio-text dark:text-champagne-100">
              {adjustModal.points < 0 ? 'Resgatar Recompensa' : 'Lançar / Ajustar Pontos'}
            </h3>
            <form onSubmit={handleAdjustSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Cliente *</label>
                <select
                  value={adjustModal.clientId}
                  onChange={(e) => setAdjustModal({ ...adjustModal, clientId: e.target.value })}
                  required
                  className="input-field"
                >
                  <option value="">Selecione a cliente...</option>
                  {accounts.map((a) => (
                    <option key={a.client_id} value={a.client_id}>
                      {a.client?.full_name || 'Cliente'} ({a.points_balance} pts)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Pontos (+ para adicionar, - para resgatar) *</label>
                <input
                  type="number"
                  value={adjustModal.points}
                  onChange={(e) => setAdjustModal({ ...adjustModal, points: Number(e.target.value) })}
                  required
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Motivo / Descrição</label>
                <input
                  type="text"
                  value={adjustModal.reason}
                  onChange={(e) => setAdjustModal({ ...adjustModal, reason: e.target.value })}
                  className="input-field"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAdjustModal(null)} className="btn-secondary text-xs">
                  Cancelar
                </button>
                <button type="submit" disabled={isAdjusting} className="btn-primary text-xs">
                  {isAdjusting ? 'Salvando...' : 'Confirmar Operação'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Fidelidade;
