// ========================================================================
// BEAUTY STUDIO OS 2.0 — CALCULADORA INTELIGENTE DE PRECIFICAÇÃO LASH
// Page: Precificacao.tsx
// ========================================================================

import React, { useState } from 'react';
import {
  Calculator,
  Clock,
  Package,
  AlertCircle,
  RefreshCw,
  Sparkles
} from 'lucide-react';

interface MaterialCost {
  id: string;
  name: string;
  packCost: number; // in R$
  yieldApplications: number; // how many procedures it covers
}

export const Precificacao: React.FC = () => {
  // Parâmetros do Studio
  const [procedureName, setProcedureName] = useState('Volume Brasileiro (Jade)');
  const [durationMinutes, setDurationMinutes] = useState(120);
  const [monthlyFixedCosts, setMonthlyFixedCosts] = useState(2500); // Aluguel, Luz, Água, Internet, Softwares
  const [monthlyHoursWorked, setMonthlyHoursWorked] = useState(160); // 8h/dia * 20 dias
  const [desiredHourlyProfit, setDesiredHourlyProfit] = useState(50); // Salário/Pró-labore por hora desejado
  const [cardTaxPercent, setCardTaxPercent] = useState(4.5); // Taxa da maquininha / cartão
  const [taxPercent, setTaxPercent] = useState(6.0); // Impostos (MEI / Simples Nacional)
  const [targetMarginPercent, setTargetMarginPercent] = useState(30); // Margem de lucro líquido para reinvestimento

  // Lista de materiais consumidos por atendimento
  const [materials, setMaterials] = useState<MaterialCost[]>([
    { id: '1', name: 'Bandeja de Fios 0.07/YY (Fadvan/Nagaraku)', packCost: 45.0, yieldApplications: 15 },
    { id: '2', name: 'Adesivo/Cola Lash (Elite HS-16/Lash Touch)', packCost: 110.0, yieldApplications: 40 },
    { id: '3', name: 'Par de Eye Patches em Gel', packCost: 2.5, yieldApplications: 1 },
    { id: '4', name: 'Escovinha descartável + Microbrush (Kit)', packCost: 1.5, yieldApplications: 1 },
    { id: '5', name: 'Higienizador & Primer Pré-Aplicação', packCost: 65.0, yieldApplications: 60 },
    { id: '6', name: 'Finalizador / Nanomister / Bruma', packCost: 40.0, yieldApplications: 50 },
    { id: '7', name: 'EPIs (Luvas de nitrilo, Máscara, Touca)', packCost: 3.0, yieldApplications: 1 }
  ]);

  const [newMatName, setNewMatName] = useState('');
  const [newMatPackCost, setNewMatPackCost] = useState(0);
  const [newMatYield, setNewMatYield] = useState(1);

  // Cálculos de Engenharia Financeira
  // 1. Custo Direto de Materiais por Aplicação
  const directMaterialCost = materials.reduce((acc, item) => {
    return acc + (item.yieldApplications > 0 ? item.packCost / item.yieldApplications : 0);
  }, 0);

  // 2. Custo Fixo por Hora e por Procedimento
  const studioFixedCostPerHour = monthlyHoursWorked > 0 ? monthlyFixedCosts / monthlyHoursWorked : 0;
  const procedureFixedCost = (studioFixedCostPerHour * durationMinutes) / 60;

  // 3. Mão de Obra Técnica (Pró-labore)
  const procedureLaborCost = (desiredHourlyProfit * durationMinutes) / 60;

  // 4. Custo Base Total de Execução (Materiais + Custo Fixo + Mão de Obra)
  const baseExecutionCost = directMaterialCost + procedureFixedCost + procedureLaborCost;

  // 5. Deduções percentuais (Impostos + Taxa de Cartão + Margem de Lucro)
  const totalDeductionPercent = cardTaxPercent + taxPercent + targetMarginPercent;
  const isInvalidMargin = totalDeductionPercent >= 95;
  const effectiveDivisor = isInvalidMargin ? 0.05 : 1 - totalDeductionPercent / 100;

  // 6. Preço de Venda Sugerido (Formação por Margem Líquida sobre o Preço de Venda)
  const suggestedPrice = baseExecutionCost / effectiveDivisor;
  const markupFactor = baseExecutionCost > 0 ? suggestedPrice / baseExecutionCost : 1;
  const markupPercent = (markupFactor - 1) * 100;

  // 7. Breakdown do Preço Sugerido (matematicamente consistente: suggestedPrice - baseExecutionCost - taxes == netProfitAmount)
  const cardTaxAmount = (suggestedPrice * cardTaxPercent) / 100;
  const taxAmount = (suggestedPrice * taxPercent) / 100;
  const netProfitAmount = suggestedPrice - baseExecutionCost - cardTaxAmount - taxAmount;
  const realNetMarginPercent = suggestedPrice > 0 ? (netProfitAmount / suggestedPrice) * 100 : 0;

  const handleAddMaterial = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMatName.trim() || newMatPackCost <= 0 || newMatYield <= 0) return;
    setMaterials(prev => [
      ...prev,
      {
        id: Date.now().toString(),
        name: newMatName,
        packCost: newMatPackCost,
        yieldApplications: newMatYield
      }
    ]);
    setNewMatName('');
    setNewMatPackCost(0);
    setNewMatYield(1);
  };

  const handleRemoveMaterial = (id: string) => {
    setMaterials(prev => prev.filter(m => m.id !== id));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-serif font-bold text-studio-text dark:text-champagne-100 flex items-center gap-2">
            <Calculator className="w-7 h-7 text-gold-500" />
            Engenharia de Precificação Inteligente
          </h1>
          <p className="text-sm text-studio-muted dark:text-champagne-400">
            Calcule o preço ideal para cada procedimento considerando insumos, tempo de cabine, custos fixos e margem líquida.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              setProcedureName('Volume Brasileiro (Jade)');
              setDurationMinutes(120);
              setMonthlyFixedCosts(2500);
              setMonthlyHoursWorked(160);
              setDesiredHourlyProfit(50);
              setCardTaxPercent(4.5);
              setTaxPercent(6.0);
              setTargetMarginPercent(30);
            }}
            className="btn-secondary flex items-center gap-2 text-xs"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Restaurar Padrões
          </button>
        </div>
      </div>

      {isInvalidMargin && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>
            A soma de Taxa de Cartão ({cardTaxPercent}%) + Impostos ({taxPercent}%) + Margem Desejada ({targetMarginPercent}%) atingiu {totalDeductionPercent.toFixed(1)}%. Reduza os percentuais abaixo de 95% para um cálculo viável.
          </span>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="card p-3">
          <span className="text-studio-muted block">Custo Base (Execução)</span>
          <strong className="text-sm">R$ {baseExecutionCost.toFixed(2)}</strong>
        </div>
        <div className="card p-3">
          <span className="text-studio-muted block">Markup Aplicado</span>
          <strong className="text-sm text-gold-600">{markupFactor.toFixed(2)}x (+{markupPercent.toFixed(1)}%)</strong>
        </div>
        <div className="card p-3">
          <span className="text-studio-muted block">Margem Líquida Real</span>
          <strong className="text-sm text-emerald-600">{realNetMarginPercent.toFixed(1)}%</strong>
        </div>
        <div className="card p-3">
          <span className="text-studio-muted block">Lucro Líquido / Proced.</span>
          <strong className="text-sm text-emerald-600">R$ {netProfitAmount.toFixed(2)}</strong>
        </div>
      </div>

      {/* Grid: Inputs vs Resultados */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column: Form de Parâmetros e Insumos (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          
          {/* Card 1: Dados do Procedimento & Custos do Studio */}
          <div className="card p-6 space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-wider text-studio-text dark:text-champagne-200 flex items-center gap-2">
              <Clock className="w-4 h-4 text-gold-500" />
              1. Tempo de Cabine & Estrutura do Studio
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-studio-muted dark:text-champagne-300">
                  Nome do Procedimento
                </label>
                <input
                  type="text"
                  value={procedureName}
                  onChange={e => setProcedureName(e.target.value)}
                  className="input-field mt-1 text-sm font-medium"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-studio-muted dark:text-champagne-300">
                  Duração Estimada (minutos)
                </label>
                <input
                  type="number"
                  value={durationMinutes}
                  onChange={e => setDurationMinutes(Math.max(15, Number(e.target.value)))}
                  className="input-field mt-1 text-sm font-medium"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-studio-muted dark:text-champagne-300">
                  Custos Fixos Mensais do Studio (R$)
                </label>
                <input
                  type="number"
                  value={monthlyFixedCosts}
                  onChange={e => setMonthlyFixedCosts(Math.max(0, Number(e.target.value)))}
                  className="input-field mt-1 text-sm font-medium"
                />
                <span className="text-[10px] text-studio-muted dark:text-champagne-400">
                  Aluguel, Luz, Internet, Secretária, etc.
                </span>
              </div>

              <div>
                <label className="text-xs font-semibold text-studio-muted dark:text-champagne-300">
                  Horas Trabalhadas no Mês
                </label>
                <input
                  type="number"
                  value={monthlyHoursWorked}
                  onChange={e => setMonthlyHoursWorked(Math.max(1, Number(e.target.value)))}
                  className="input-field mt-1 text-sm font-medium"
                />
                <span className="text-[10px] text-studio-muted dark:text-champagne-400">
                  Ex: 20 dias x 8h = 160h
                </span>
              </div>

              <div>
                <label className="text-xs font-semibold text-studio-muted dark:text-champagne-300">
                  Seu Salário / Pró-labore p/ Hora (R$)
                </label>
                <input
                  type="number"
                  value={desiredHourlyProfit}
                  onChange={e => setDesiredHourlyProfit(Math.max(0, Number(e.target.value)))}
                  className="input-field mt-1 text-sm font-medium"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-studio-muted dark:text-champagne-300">
                  Margem de Lucro Reinvestimento (%)
                </label>
                <input
                  type="number"
                  value={targetMarginPercent}
                  onChange={e => setTargetMarginPercent(Math.max(0, Number(e.target.value)))}
                  className="input-field mt-1 text-sm font-medium"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 pt-2 border-t border-champagne-200 dark:border-studio-darkBorder">
              <div>
                <label className="text-xs font-semibold text-studio-muted dark:text-champagne-300">
                  Taxa Média Maquininha (%)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={cardTaxPercent}
                  onChange={e => setCardTaxPercent(Math.max(0, Number(e.target.value)))}
                  className="input-field mt-1 text-sm font-medium"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-studio-muted dark:text-champagne-300">
                  Impostos / Simples Nacional (%)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={taxPercent}
                  onChange={e => setTaxPercent(Math.max(0, Number(e.target.value)))}
                  className="input-field mt-1 text-sm font-medium"
                />
              </div>
            </div>
          </div>

          {/* Card 2: Composição de Materiais e Insumos */}
          <div className="card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase tracking-wider text-studio-text dark:text-champagne-200 flex items-center gap-2">
                <Package className="w-4 h-4 text-gold-500" />
                2. Consumo de Insumos & Descartáveis
              </h3>
              <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-gold-100 dark:bg-gold-900/40 text-gold-700 dark:text-gold-300">
                Total Insumos: R$ {directMaterialCost.toFixed(2)}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-champagne-200 dark:border-studio-darkBorder text-studio-muted dark:text-champagne-400">
                    <th className="pb-2 font-semibold">Material / Insumo</th>
                    <th className="pb-2 font-semibold text-right">Custo Pacote</th>
                    <th className="pb-2 font-semibold text-right">Rendimento</th>
                    <th className="pb-2 font-semibold text-right">Custo p/ Aplicação</th>
                    <th className="pb-2 text-center">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-champagne-100 dark:divide-studio-darkBorder">
                  {materials.map(item => {
                    const unitCost = item.yieldApplications > 0 ? item.packCost / item.yieldApplications : 0;
                    return (
                      <tr key={item.id} className="hover:bg-champagne-50/50 dark:hover:bg-studio-darkBg/50">
                        <td className="py-2 font-medium text-studio-text dark:text-champagne-200">{item.name}</td>
                        <td className="py-2 text-right text-studio-muted dark:text-champagne-400">R$ {item.packCost.toFixed(2)}</td>
                        <td className="py-2 text-right text-studio-muted dark:text-champagne-400">{item.yieldApplications} atendimentos</td>
                        <td className="py-2 text-right font-bold text-gold-600 dark:text-gold-400">R$ {unitCost.toFixed(2)}</td>
                        <td className="py-2 text-center">
                          <button
                            onClick={() => handleRemoveMaterial(item.id)}
                            className="text-red-500 hover:text-red-700 text-xs px-1"
                            title="Remover"
                          >
                            ×
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Form inline para adicionar insumo */}
            <form onSubmit={handleAddMaterial} className="pt-3 border-t border-champagne-200 dark:border-studio-darkBorder grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
              <div className="sm:col-span-5">
                <input
                  type="text"
                  placeholder="Novo insumo..."
                  value={newMatName}
                  onChange={e => setNewMatName(e.target.value)}
                  className="input-field text-xs py-1.5"
                />
              </div>
              <div className="sm:col-span-3">
                <input
                  type="number"
                  placeholder="Custo R$"
                  value={newMatPackCost || ''}
                  onChange={e => setNewMatPackCost(Number(e.target.value))}
                  className="input-field text-xs py-1.5"
                />
              </div>
              <div className="sm:col-span-2">
                <input
                  type="number"
                  placeholder="Rendimento"
                  value={newMatYield || ''}
                  onChange={e => setNewMatYield(Number(e.target.value))}
                  className="input-field text-xs py-1.5"
                />
              </div>
              <div className="sm:col-span-2">
                <button type="submit" className="btn-primary w-full text-xs py-1.5 justify-center">
                  + Adicionar
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Right Column: Preço Sugerido & DRE do Procedimento (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          
          {/* Card Principal: Preço Recomendado */}
          <div className="card p-6 bg-gradient-to-br from-gold-500/10 via-champagne-100/50 to-gold-400/10 dark:from-gold-950/40 dark:via-studio-darkCard dark:to-gold-900/20 border-gold-300 dark:border-gold-800 shadow-lux">
            <div className="flex items-center justify-between pb-3 border-b border-gold-200 dark:border-gold-800">
              <span className="text-xs uppercase font-bold tracking-wider text-gold-700 dark:text-gold-300">
                Resultado de Precificação
              </span>
              <Sparkles className="w-4 h-4 text-gold-500 animate-pulse" />
            </div>

            <div className="text-center py-6">
              <span className="text-xs text-studio-muted dark:text-champagne-400 block mb-1">
                Preço Sugerido para {procedureName}
              </span>
              <div className="text-4xl font-serif font-black text-gold-600 dark:text-gold-400">
                R$ {suggestedPrice.toFixed(2)}
              </div>
              <span className="inline-block mt-2 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                Garante Margem Líquida de {targetMarginPercent}% + Pró-labore
              </span>
            </div>

            {/* DRE Unitário do Atendimento */}
            <div className="space-y-2.5 text-xs pt-4 border-t border-gold-200 dark:border-gold-800">
              <div className="flex justify-between items-center text-studio-text dark:text-champagne-200">
                <span>(-) Custo de Insumos Diretos:</span>
                <span className="font-semibold text-rose-600 dark:text-rose-400">R$ {directMaterialCost.toFixed(2)}</span>
              </div>

              <div className="flex justify-between items-center text-studio-text dark:text-champagne-200">
                <span>(-) Custo Fixo de Cabine ({durationMinutes}min):</span>
                <span className="font-semibold text-rose-600 dark:text-rose-400">R$ {procedureFixedCost.toFixed(2)}</span>
              </div>

              <div className="flex justify-between items-center text-studio-text dark:text-champagne-200">
                <span>(-) Pró-labore Lash Designer ({durationMinutes}min):</span>
                <span className="font-semibold text-blue-600 dark:text-blue-400">R$ {procedureLaborCost.toFixed(2)}</span>
              </div>

              <div className="flex justify-between items-center text-studio-text dark:text-champagne-200">
                <span>(-) Taxa Maquininha ({cardTaxPercent}%):</span>
                <span className="font-semibold text-amber-600 dark:text-amber-400">R$ {cardTaxAmount.toFixed(2)}</span>
              </div>

              <div className="flex justify-between items-center text-studio-text dark:text-champagne-200">
                <span>(-) Imposto / NF ({taxPercent}%):</span>
                <span className="font-semibold text-amber-600 dark:text-amber-400">R$ {taxAmount.toFixed(2)}</span>
              </div>

              <div className="flex justify-between items-center pt-2 border-t border-gold-300 dark:border-gold-700 font-bold text-sm text-emerald-700 dark:text-emerald-300">
                <span>(=) Lucro Líquido Studio:</span>
                <span>R$ {netProfitAmount.toFixed(2)}</span>
              </div>
            </div>
          </div>

          {/* Dica Estratégica de Precificação */}
          <div className="card p-5 bg-champagne-50 dark:bg-studio-darkCard border-champagne-300 dark:border-studio-darkBorder space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-gold-700 dark:text-gold-300">
              <AlertCircle className="w-4 h-4 text-gold-500" />
              <span>Dicas de Posicionamento High-Ticket</span>
            </div>
            <p className="text-xs text-studio-muted dark:text-champagne-400 leading-relaxed">
              No mercado premium de Lash Design, o cliente paga por <strong>segurança ocular</strong>, <strong>retenção de 30+ dias</strong> e <strong>visagismo exclusivo</strong>. Nunca dê descontos no valor facial; prefira bonificar com mimos como um Nano Mister ou Kit Home Care para preservar sua margem.
            </p>
          </div>

        </div>

      </div>
    </div>
  );
};
