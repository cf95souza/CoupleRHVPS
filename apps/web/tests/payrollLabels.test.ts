import { describe, it, expect } from 'vitest';
import {
  formatPayrollPeriodType,
  formatPayrollPeriodStatus,
  formatPayrollPeriodOption,
  formatReconciliationStatus,
} from '../src/utils/payrollLabels';

describe('Helper de Tradução PT-BR de Competências da Folha (V11.5-07)', () => {
  it('deve traduzir todos os tipos de folha para Português do Brasil', () => {
    expect(formatPayrollPeriodType('MONTHLY')).toBe('Folha Mensal');
    expect(formatPayrollPeriodType('ADVANCE')).toBe('Adiantamento Salarial');
    expect(formatPayrollPeriodType('THIRTEENTH_1')).toBe('13º Salário (1ª Parcela)');
    expect(formatPayrollPeriodType('THIRTEENTH_2')).toBe('13º Salário (2ª Parcela)');
    expect(formatPayrollPeriodType('THIRTEENTH_SINGLE')).toBe('13º Salário (Parcela Única)');
    expect(formatPayrollPeriodType('THIRTEENTH_COMPLEMENTARY')).toBe('13º Salário (Complementar)');
    expect(formatPayrollPeriodType('VACATION')).toBe('Férias');
    expect(formatPayrollPeriodType('TERMINATION')).toBe('Rescisão');
    expect(formatPayrollPeriodType('COMPLEMENTARY')).toBe('Folha Complementar');
    expect(formatPayrollPeriodType('PLR')).toBe('PLR');
    expect(formatPayrollPeriodType('PROFIT_SHARING')).toBe('PLR');
  });

  it('deve traduzir todos os status de competência e conciliação para Português do Brasil', () => {
    expect(formatPayrollPeriodStatus('DRAFT')).toBe('Rascunho');
    expect(formatPayrollPeriodStatus('OPEN')).toBe('Aberta');
    expect(formatPayrollPeriodStatus('CALCULATED')).toBe('Calculada');
    expect(formatPayrollPeriodStatus('CLOSED')).toBe('Fechada');
    expect(formatPayrollPeriodStatus('PAID')).toBe('Paga');
    expect(formatPayrollPeriodStatus('REOPENED')).toBe('Reaberta');
    expect(formatReconciliationStatus('MATCHED')).toBe('Conciliado');
    expect(formatReconciliationStatus('DIVERGENT')).toBe('Divergente');
  });

  it('deve formatar corretamente a opção completa do dropdown de competências', () => {
    expect(
      formatPayrollPeriodOption({
        month: 11,
        year: 2026,
        type: 'THIRTEENTH_SINGLE',
        status: 'DRAFT',
      })
    ).toBe('11/2026 — 13º Salário (Parcela Única) (Rascunho)');

    expect(
      formatPayrollPeriodOption(
        {
          month: 5,
          year: 2026,
          type: 'MONTHLY',
          status: 'CLOSED',
        },
        false
      )
    ).toBe('05/2026 — Folha Mensal');
  });
});
