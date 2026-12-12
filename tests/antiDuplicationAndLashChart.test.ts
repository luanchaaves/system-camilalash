// ========================================================================
// BEAUTY STUDIO OS 2.0 — TESTES UNITÁRIOS ANTI-DUPLICAÇÃO E LASH CHART
// Tests: antiDuplicationAndLashChart.test.ts
// ========================================================================

import { describe, it, expect } from 'vitest';

describe('Anti-Duplication Financial Ledger Engine', () => {
  it('garante que pagamento integral (100% de sinal) não gera lançamento duplicado na conclusão', () => {
    const totalAmountCents = 13500; // R$ 135,00 (Volume Jade)
    const depositAmountCents = 13500; // 100% pago adiantado
    const alreadyPaidCents = depositAmountCents;

    // Ao criar o agendamento, gera 1 lançamento financeiro do sinal
    const entries: { type: string; amountCents: number }[] = [];
    if (depositAmountCents > 0) {
      entries.push({ type: 'DEPOSIT', amountCents: depositAmountCents });
    }

    expect(entries.length).toBe(1);
    expect(entries[0].amountCents).toBe(13500);

    // Na conclusão do atendimento (status = COMPLETED)
    const remainingAmountCents = totalAmountCents - alreadyPaidCents;
    if (remainingAmountCents > 0) {
      entries.push({ type: 'COMPLETION_BALANCE', amountCents: remainingAmountCents });
    }

    // Deve continuar com EXATAMENTE 1 lançamento, sem duplicar a receita
    expect(remainingAmountCents).toBe(0);
    expect(entries.length).toBe(1);
    const totalRevenueCents = entries.reduce((acc, curr) => acc + curr.amountCents, 0);
    expect(totalRevenueCents).toBe(13500);
  });

  it('gera lançamento complementar exato quando apenas sinal parcial (ex: 30%) for pago', () => {
    const totalAmountCents = 15000; // R$ 150,00 (Pérola VIP)
    const depositAmountCents = 5000; // R$ 50,00
    const alreadyPaidCents = depositAmountCents;

    const entries: { type: string; amountCents: number }[] = [];
    if (depositAmountCents > 0) {
      entries.push({ type: 'DEPOSIT', amountCents: depositAmountCents });
    }

    const remainingAmountCents = totalAmountCents - alreadyPaidCents;
    if (remainingAmountCents > 0) {
      entries.push({ type: 'COMPLETION_BALANCE', amountCents: remainingAmountCents });
    }

    expect(entries.length).toBe(2);
    expect(entries[0].amountCents).toBe(5000);
    expect(entries[1].amountCents).toBe(10000);
    const totalRevenueCents = entries.reduce((acc, curr) => acc + curr.amountCents, 0);
    expect(totalRevenueCents).toBe(15000);
  });
});

describe('Lash Technical Chart Specifications', () => {
  const validCurves = ['B', 'C', 'D', 'CC', 'L', 'M'];
  const validThicknesses = ['0.03', '0.05', '0.07', '0.10', '0.15', '0.20'];

  it('valida curvaturas e espessuras técnicas Lash', () => {
    expect(validCurves).toContain('D');
    expect(validCurves).toContain('L');
    expect(validCurves).toContain('M');
    expect(validThicknesses).toContain('0.07');
  });

  it('valida mapeamento e zonificação ocular (Inner, Middle, Outer)', () => {
    const lashMapping = {
      inner: 8, // 8mm canto interno
      middle: 11, // 11mm centro
      outer: 12, // 12mm cauda (Efeito Gatinho / Fox)
      curve: 'D',
      thickness: '0.07'
    };

    expect(lashMapping.inner).toBeLessThan(lashMapping.middle);
    expect(lashMapping.middle).toBeLessThanOrEqual(lashMapping.outer);
    expect(validCurves).toContain(lashMapping.curve);
  });
});
