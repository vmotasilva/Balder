import { describe, expect, it } from 'vitest';
import { calculatePresentValue, simulateLoanRenegotiation } from './loanMath';

// Contrato de 30 parcelas de R$ 2.153,45 vencendo todo dia 15 a partir de 15/01/2026; as 2 primeiras já pagas.
const open = Array.from({ length: 28 }, (_, k) => {
  const idx = k + 2; // meses desde jan/2026
  const y = 2026 + Math.floor(idx / 12);
  const m = (idx % 12) + 1;
  return { dueDate: `${y}-${String(m).padStart(2, '0')}-15`, amount: 2153.45 };
});
const base = { openInstallments: open, simulationDate: '2026-03-20', contractRatePercent: 2.5, prepayMode: 'LAST' as const };

describe('simulateLoanRenegotiation', () => {
  it('sem antecipar e sem renegociar, nada muda', () => {
    const r = simulateLoanRenegotiation({ ...base, prepayCount: 0, newInstallmentCount: null });
    expect(r.payTodayTotal).toBe(0);
    expect(r.newCount).toBe(28);
    expect(r.totalSaving).toBe(0);
  });

  it('renegociar na mesma quantidade que já restava devolve a parcela original', () => {
    const r = simulateLoanRenegotiation({ ...base, prepayCount: 0, newInstallmentCount: 28 });
    expect(Math.abs(r.newInstallmentValue - 2153.45)).toBeLessThan(0.05);
  });

  it('antecipa as últimas e mantém a quantidade em aberto: parcela cai e o total economizado é positivo', () => {
    const r = simulateLoanRenegotiation({ ...base, prepayCount: 4, newInstallmentCount: 28 });
    expect(r.prepaid).toHaveLength(4);
    expect(r.prepaid[3].dueDate).toBe(open[27].dueDate);
    expect(r.newCount).toBe(28);
    expect(r.newInstallmentValue).toBeLessThan(2153.45);
    expect(r.installmentChange).toBeGreaterThan(0);
    expect(r.totalSaving).toBeGreaterThan(0);
    // Valor pago hoje bate com o cálculo individual de valor presente
    const expected = open.slice(24).reduce((s, p) => s + calculatePresentValue(p.amount, p.dueDate, base.simulationDate, 2.5).discountedAmount, 0);
    expect(r.payTodayTotal).toBeCloseTo(expected, 2);
  });

  it('só antecipar (sem renegociar) encurta o contrato e mantém a parcela', () => {
    const r = simulateLoanRenegotiation({ ...base, prepayCount: 4, newInstallmentCount: null });
    expect(r.newCount).toBe(24);
    expect(r.newInstallmentValue).toBeCloseTo(2153.45, 2);
    expect(r.lastDueDate).toBe(open[23].dueDate);
  });

  it('taxa de renegociação menor reduz a parcela', () => {
    const same = simulateLoanRenegotiation({ ...base, prepayCount: 2, newInstallmentCount: 28 });
    const lower = simulateLoanRenegotiation({ ...base, prepayCount: 2, newInstallmentCount: 28, newRatePercent: 1.5 });
    expect(lower.newInstallmentValue).toBeLessThan(same.newInstallmentValue);
  });

  it('limita a antecipação ao número de parcelas em aberto', () => {
    const r = simulateLoanRenegotiation({ ...base, prepayCount: 99, newInstallmentCount: 12 });
    expect(r.prepaid).toHaveLength(28);
    expect(r.newCount).toBe(0);
    expect(r.renegotiated).toBe(false);
  });
});
