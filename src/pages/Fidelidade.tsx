// ========================================================================
// BEAUTY STUDIO OS 2.0 — CLUBE VIP & PROGRAMA DE FIDELIDADE
// Page: Fidelidade.tsx
// ========================================================================

import React, { useState } from 'react';
import {
  Award,
  Crown,
  Gift,
  Star,
  Users,
  Search,
  Plus,
  TrendingUp,
  Sparkles
} from 'lucide-react';

interface LoyaltyMember {
  id: string;
  name: string;
  phone: string;
  tier: 'BRONZE' | 'PRATA' | 'OURO' | 'DIAMANTE_VIP';
  pointsBalance: number;
  lifetimePoints: number;
  totalAppointments: number;
  lastVisit: string;
}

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

  const [members] = useState<LoyaltyMember[]>([
    {
      id: '1',
      name: 'Camila Fernandes',
      phone: '(11) 98765-4321',
      tier: 'DIAMANTE_VIP',
      pointsBalance: 650,
      lifetimePoints: 1200,
      totalAppointments: 12,
      lastVisit: '2026-03-01'
    },
    {
      id: '2',
      name: 'Mariana Souza',
      phone: '(11) 97654-3210',
      tier: 'OURO',
      pointsBalance: 420,
      lifetimePoints: 780,
      totalAppointments: 8,
      lastVisit: '2026-02-28'
    },
    {
      id: '3',
      name: 'Beatriz Lima',
      phone: '(11) 96543-2109',
      tier: 'PRATA',
      pointsBalance: 240,
      lifetimePoints: 400,
      totalAppointments: 4,
      lastVisit: '2026-02-20'
    },
    {
      id: '4',
      name: 'Fernanda Rocha',
      phone: '(11) 95432-1098',
      tier: 'BRONZE',
      pointsBalance: 90,
      lifetimePoints: 150,
      totalAppointments: 2,
      lastVisit: '2026-01-15'
    }
  ]);

  const [rewards] = useState<LoyaltyReward[]>([
    {
      id: '1',
      title: 'Higienização Profunda & SPA dos Cílios',
      pointsRequired: 150,
      tierRequired: 'BRONZE',
      description: 'Higienização profunda com espuma neutra e esfoliação pré-aplicação.',
      active: true
    },
    {
      id: '2',
      title: 'Kit Home Care Camila Lash (Escova + Espuma)',
      pointsRequired: 300,
      tierRequired: 'PRATA',
      description: 'Kit de cuidados diários para prolongar a retenção dos fios.',
      active: true
    },
    {
      id: '3',
      title: '50% OFF na Manutenção de Volume',
      pointsRequired: 500,
      tierRequired: 'OURO',
      description: 'Desconto exclusivo de 50% na manutenção de qualquer procedimento.',
      active: true
    },
    {
      id: '4',
      title: 'Aplicação Completa VIP Pérola Grátis',
      pointsRequired: 900,
      tierRequired: 'DIAMANTE_VIP',
      description: 'Aplicação completa do procedimento mais nobre com direito a massagem facial.',
      active: true
    }
  ]);

  const getTierBadge = (tier: string) => {
    switch (tier) {
      case 'DIAMANTE_VIP':
        return {
          label: 'Diamante VIP',
          classes: 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 border-purple-300 dark:border-purple-800',
          icon: Crown
        };
      case 'OURO':
        return {
          label: 'Ouro',
          classes: 'bg-gold-100 text-gold-800 dark:bg-gold-950/60 dark:text-gold-300 border-gold-300 dark:border-gold-800',
          icon: Star
        };
      case 'PRATA':
        return {
          label: 'Prata',
          classes: 'bg-slate-100 text-slate-800 dark:bg-slate-800/60 dark:text-slate-300 border-slate-300 dark:border-slate-700',
          icon: Award
        };
      default:
        return {
          label: 'Bronze',
          classes: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300 dark:border-amber-800',
          icon: Award
        };
    }
  };

  const filteredMembers = members.filter(m => {
    const matchesSearch = m.name.toLowerCase().includes(searchTerm.toLowerCase()) || m.phone.includes(searchTerm);
    const matchesTier = selectedTierFilter === 'ALL' || m.tier === selectedTierFilter;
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
            <div className="text-xl font-bold text-studio-text dark:text-champagne-100">{members.length}</div>
          </div>
        </div>

        <div className="card p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-100 dark:bg-purple-900/40 text-purple-600 flex items-center justify-center">
            <Crown className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-studio-muted dark:text-champagne-400 font-semibold">Clientes VIP</div>
            <div className="text-xl font-bold text-studio-text dark:text-champagne-100">
              {members.filter(m => m.tier === 'DIAMANTE_VIP' || m.tier === 'OURO').length}
            </div>
          </div>
        </div>

        <div className="card p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 flex items-center justify-center">
            <Gift className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-studio-muted dark:text-champagne-400 font-semibold">Resgates no Mês</div>
            <div className="text-xl font-bold text-studio-text dark:text-champagne-100">7</div>
          </div>
        </div>

        <div className="card p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-900/40 text-blue-600 flex items-center justify-center">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-studio-muted dark:text-champagne-400 font-semibold">Taxa de Retorno</div>
            <div className="text-xl font-bold text-studio-text dark:text-champagne-100">84%</div>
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
                onChange={e => setSelectedTierFilter(e.target.value)}
                className="input-field text-xs py-1 px-2 w-auto"
              >
                <option value="ALL">Todos os Níveis</option>
                <option value="DIAMANTE_VIP">Diamante VIP</option>
                <option value="OURO">Ouro</option>
                <option value="PRATA">Prata</option>
                <option value="BRONZE">Bronze</option>
              </select>
            </div>

            {/* Barra de Busca */}
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-studio-muted" />
              <input
                type="text"
                placeholder="Buscar membro por nome ou telefone..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="input-field pl-9 text-xs"
              />
            </div>

            {/* Lista de Membros */}
            <div className="divide-y divide-champagne-200 dark:divide-studio-darkBorder">
              {filteredMembers.map(member => {
                const tierInfo = getTierBadge(member.tier);
                const TierIcon = tierInfo.icon;
                return (
                  <div key={member.id} className="py-3 flex items-center justify-between gap-3 hover:bg-champagne-50/50 dark:hover:bg-studio-darkBg/50 p-2 rounded-xl transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-gold-100 dark:bg-gold-900/30 flex items-center justify-center font-bold text-gold-700 dark:text-gold-300 text-sm">
                        {member.name.charAt(0)}
                      </div>
                      <div>
                        <div className="font-semibold text-xs text-studio-text dark:text-champagne-100 flex items-center gap-2">
                          {member.name}
                          <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${tierInfo.classes} flex items-center gap-1`}>
                            <TierIcon className="w-2.5 h-2.5" />
                            {tierInfo.label}
                          </span>
                        </div>
                        <div className="text-[11px] text-studio-muted dark:text-champagne-400">
                          {member.phone} • {member.totalAppointments} atendimentos realizados
                        </div>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-sm font-bold text-gold-600 dark:text-gold-400">
                        {member.pointsBalance} pts
                      </div>
                      <div className="text-[10px] text-studio-muted dark:text-champagne-400">
                        Histórico: {member.lifetimePoints} pts
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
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
              <button className="btn-primary text-xs py-1 px-2.5 flex items-center gap-1">
                <Plus className="w-3.5 h-3.5" />
                Novo Mimo
              </button>
            </div>

            <div className="space-y-3">
              {rewards.map(reward => (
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
                    <span>Nível mínimo: <strong>{reward.tierRequired}</strong></span>
                    <button className="text-gold-600 dark:text-gold-400 font-bold hover:underline">
                      Resgatar p/ Cliente
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Card explicativo */}
          <div className="card p-5 bg-gradient-to-br from-gold-500/10 to-champagne-100/30 dark:from-gold-950/30 dark:to-studio-darkCard border-gold-300 dark:border-gold-800">
            <h4 className="text-xs font-bold text-gold-700 dark:text-gold-300 flex items-center gap-1.5 mb-2">
              <Sparkles className="w-4 h-4 text-gold-500" />
              Automação WhatsApp VIP
            </h4>
            <p className="text-xs text-studio-muted dark:text-champagne-400 leading-relaxed">
              O sistema avisa a cliente automaticamente via WhatsApp quando ela atinge a pontuação suficiente para um novo mimo ou sobe de categoria para o nível Diamante VIP.
            </p>
          </div>
        </div>

      </div>
    </div>
  );
};
