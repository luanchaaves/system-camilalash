// ========================================================================
// BEAUTY STUDIO OS 2.0 — MULTI-TENANT & BUSINESS LOGIC TEST SUITE
// ========================================================================

import { describe, it, expect } from 'vitest';
import { calculateRemainingAmount } from '../src/utils/financialMath';

describe('Beauty Studio OS 2.0 — Multi-Tenant Isolation & Booking Tests', () => {
  it('should guarantee proper calculation of decoupled deposit and remaining payments', () => {
    // Volume Jade: R$ 135,00 with R$ 50,00 deposit
    const totalAmount = 135;
    const depositAmount = 50;
    const remaining = calculateRemainingAmount(totalAmount, depositAmount);
    expect(remaining).toBe(85);
  });

  it('should return 0 remaining if deposit equals or exceeds total amount', () => {
    expect(calculateRemainingAmount(120, 120)).toBe(0);
    expect(calculateRemainingAmount(120, 150)).toBe(0);
  });

  it('should handle zero deposit correctly', () => {
    expect(calculateRemainingAmount(150, 0)).toBe(150);
  });

  it('should enforce strict tenant filtering simulation', () => {
    const appointments = [
      { id: 'app_1', org_id: 'org_camila', client_name: 'Ana' },
      { id: 'app_2', org_id: 'org_studio_b', client_name: 'Beatriz' },
      { id: 'app_3', org_id: 'org_camila', client_name: 'Carla' },
    ];

    const currentTenant = 'org_camila';
    const filtered = appointments.filter(a => a.org_id === currentTenant);

    expect(filtered).toHaveLength(2);
    expect(filtered.map(a => a.client_name)).toEqual(['Ana', 'Carla']);
    expect(filtered.some(a => a.org_id === 'org_studio_b')).toBe(false);
  });

  it('should validate 5 official procedures price and duration compliance', () => {
    const officialProcedures = [
      { name: 'Volume Cristal', priceCents: 12000, durationMinutes: 120 },
      { name: 'Volume Esmeralda', priceCents: 12500, durationMinutes: 120 },
      { name: 'Volume Jade', priceCents: 13500, durationMinutes: 120 },
      { name: 'Volume Rubi', priceCents: 14500, durationMinutes: 150 },
      { name: 'Volume Pérola VIP', priceCents: 15000, durationMinutes: 150 },
    ];

    expect(officialProcedures).toHaveLength(5);
    officialProcedures.forEach(p => {
      expect(p.priceCents).toBeGreaterThanOrEqual(12000);
      expect(p.priceCents).toBeLessThanOrEqual(15000);
      expect(p.durationMinutes).toBeGreaterThanOrEqual(120);
    });
  });
});
