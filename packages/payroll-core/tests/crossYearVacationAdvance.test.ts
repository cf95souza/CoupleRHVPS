import { describe, expect, it } from 'vitest';
import {
  calculateVacationDaysInMonth,
  calculateProportionalAdvance,
  PayrollContext,
  PayrollEngine,
  type Rubric,
} from '../src/index.js';

const inssBrackets2026 = [
  { bracket_number: 1, base_limit: 1518.0, aliquot: 7.5, deduction: 0 },
  { bracket_number: 2, base_limit: 2793.88, aliquot: 9.0, deduction: 0 },
  { bracket_number: 3, base_limit: 4190.83, aliquot: 12.0, deduction: 0 },
  { bracket_number: 4, base_limit: 8157.41, aliquot: 14.0, deduction: 0 },
];

const irrfBrackets = [
  { bracket_number: 1, base_limit: 2259.2, aliquot: 0.0, deduction: 0.0 },
  { bracket_number: 2, base_limit: 2826.65, aliquot: 7.5, deduction: 169.44 },
  { bracket_number: 3, base_limit: 3751.05, aliquot: 15.0, deduction: 381.44 },
  { bracket_number: 4, base_limit: 4664.68, aliquot: 22.5, deduction: 662.77 },
  { bracket_number: 5, base_limit: null, aliquot: 27.5, deduction: 896.0 },
];

const generalParams2026 = {
  minimum_wage: 1518.0,
  inss_ceiling: 8157.41,
  dependent_deduction: 189.59,
  simplified_discount: 564.8,
  family_salary_ceiling: 1819.26,
  family_salary_value: 62.04,
  fgts_standard_aliquot: 8.0,
  fgts_apprentice_aliquot: 2.0,
};

const rubrics: Rubric[] = [
  {
    id: 'r-101',
    code: '101',
    name: 'Salário Base',
    type: 'EARNING',
    category: 'SALARY',
    rubric_kind: 'SALARY_BASE',
    calculation_form: 'FIXO',
    calculation_base: 'SALARIO_BASE',
    calculation_order: 1,
    incidencias: {
      inss: true, irrf: true, fgts: true, inss_patronal: true, rat: true, terceiros: true,
      gera_base_inss: true, gera_base_irrf: true, gera_base_fgts: true,
    },
  },
  {
    id: 'r-250',
    code: '250',
    name: 'Adiantamento Salarial',
    type: 'EARNING',
    category: 'ADVANCE',
    rubric_kind: 'ADVANCE',
    calculation_form: 'FIXO',
    calculation_order: 10,
    incidencias: {
      inss: false, irrf: false, fgts: false, inss_patronal: false, rat: false, terceiros: false,
      gera_base_inss: false, gera_base_irrf: false, gera_base_fgts: false,
    },
  },
  {
    id: 'r-850',
    code: '850',
    name: 'Desconto de Adiantamento Salarial',
    type: 'DEDUCTION',
    category: 'ADVANCE',
    rubric_kind: 'ADVANCE',
    calculation_form: 'FIXO',
    calculation_order: 850,
    incidencias: {
      inss: false, irrf: false, fgts: false, inss_patronal: false, rat: false, terceiros: false,
      gera_base_inss: false, gera_base_irrf: false, gera_base_fgts: false,
    },
  },
  {
    id: 'r-901',
    code: '901',
    name: 'INSS',
    type: 'DEDUCTION',
    category: 'TAX',
    rubric_kind: 'INSS',
    calculation_form: 'FIXO',
    calculation_order: 901,
    incidencias: {
      inss: false, irrf: false, fgts: false, inss_patronal: false, rat: false, terceiros: false,
      gera_base_inss: false, gera_base_irrf: false, gera_base_fgts: false,
    },
  },
  {
    id: 'r-902',
    code: '902',
    name: 'IRRF',
    type: 'DEDUCTION',
    category: 'TAX',
    rubric_kind: 'IRRF',
    calculation_form: 'FIXO',
    calculation_order: 902,
    incidencias: {
      inss: false, irrf: false, fgts: false, inss_patronal: false, rat: false, terceiros: false,
      gera_base_inss: false, gera_base_irrf: false, gera_base_fgts: false,
    },
  },
  {
    id: 'r-903',
    code: '903',
    name: 'FGTS',
    type: 'NEUTRAL',
    category: 'TAX',
    rubric_kind: 'FGTS',
    calculation_form: 'FIXO',
    calculation_order: 903,
    incidencias: {
      inss: false, irrf: false, fgts: false, inss_patronal: false, rat: false, terceiros: false,
      gera_base_inss: false, gera_base_irrf: false, gera_base_fgts: false,
    },
  },
];

describe('Férias Partidas entre Anos (21/12/2026 a 09/01/2027) - Adiantamento e Mensal', () => {
  const vacations = [
    {
      id: 'vac-1',
      contract_id: 'c-1',
      start_date: '2026-12-21',
      end_date: '2027-01-09',
      days_taken: 20,
      status: 'APPROVED_DP',
    },
  ];

  it('Dezembro/2026: calcula 19 dias trabalhados, adiantamento proporcional (40% de 19/30) e folha mensal proporcional', async () => {
    const decOverlap = calculateVacationDaysInMonth(vacations, 2026, 12, 30);
    expect(decOverlap.vacationCommercialDays).toBe(11); // 21/12..31/12
    expect(decOverlap.remainingWorkedDays).toBe(19);

    const decAdvance = calculateProportionalAdvance({
      baseSalary: 3000,
      advancePercentage: 40,
      workedDaysInMonth: decOverlap.remainingWorkedDays,
    });
    expect(decAdvance.eligible).toBe(true);
    expect(decAdvance.proportionalBaseSalary).toBe(1900);
    expect(decAdvance.advanceAmount).toBe(760);

    const monthlyCtx = new PayrollContext({
      competencia: '12/2026',
      tipo_folha: 'MONTHLY',
      empregado_id: 'w-1',
      contrato_id: 'c-1',
      salario_base: 3000,
      dias_trabalhados: decOverlap.remainingWorkedDays,
      dias_uteis: 26,
      dias_inuteis: 5,
      divisor: 220,
      rubricas: rubrics,
      eventos: [
        { rubric_id: 'r-101', quantity: 30 },
        { rubric_id: 'r-850', manual_value: decAdvance.advanceAmount, quantity: 1 },
      ],
      inss_parameters: inssBrackets2026,
      irrf_parameters: irrfBrackets,
      general_legal_parameters: generalParams2026,
    });
    const monthlyRes = await new PayrollEngine(monthlyCtx).run();
    expect(monthlyRes.total_proventos).toBe(1900);
    expect(monthlyRes.liquido).toBeGreaterThan(0);
    expect(monthlyRes.memoria_calculo.find((m) => m.rubric_id === 'r-101')?.quantity_used).toBe(19);
  });

  it('Janeiro/2027: calcula 21 dias trabalhados, adiantamento proporcional (40% de 21/30) e folha mensal proporcional', async () => {
    const janOverlap = calculateVacationDaysInMonth(vacations, 2027, 1, 30);
    expect(janOverlap.vacationCommercialDays).toBe(9); // 01/01..09/01
    expect(janOverlap.remainingWorkedDays).toBe(21);

    const janAdvance = calculateProportionalAdvance({
      baseSalary: 3000,
      advancePercentage: 40,
      workedDaysInMonth: janOverlap.remainingWorkedDays,
    });
    expect(janAdvance.eligible).toBe(true);
    expect(janAdvance.proportionalBaseSalary).toBe(2100);
    expect(janAdvance.advanceAmount).toBe(840);

    const monthlyCtx = new PayrollContext({
      competencia: '01/2027',
      tipo_folha: 'MONTHLY',
      empregado_id: 'w-1',
      contrato_id: 'c-1',
      salario_base: 3000,
      dias_trabalhados: janOverlap.remainingWorkedDays,
      dias_uteis: 25,
      dias_inuteis: 6,
      divisor: 220,
      rubricas: rubrics,
      eventos: [
        { rubric_id: 'r-101', quantity: 30 },
        { rubric_id: 'r-850', manual_value: janAdvance.advanceAmount, quantity: 1 },
      ],
      inss_parameters: inssBrackets2026,
      irrf_parameters: irrfBrackets,
      general_legal_parameters: generalParams2026,
    });
    const monthlyRes = await new PayrollEngine(monthlyCtx).run();
    expect(monthlyRes.total_proventos).toBe(2100);
    expect(monthlyRes.liquido).toBeGreaterThan(0);
    expect(monthlyRes.memoria_calculo.find((m) => m.rubric_id === 'r-101')?.quantity_used).toBe(21);
  });

  it('Fevereiro/2027: retorna ao salário integral (30 dias) e adiantamento integral (R$ 1.200,00)', () => {
    const febOverlap = calculateVacationDaysInMonth(vacations, 2027, 2, 30);
    expect(febOverlap.vacationCommercialDays).toBe(0);
    expect(febOverlap.remainingWorkedDays).toBe(30);

    const febAdvance = calculateProportionalAdvance({
      baseSalary: 3000,
      advancePercentage: 40,
      workedDaysInMonth: febOverlap.remainingWorkedDays,
    });
    expect(febAdvance.eligible).toBe(true);
    expect(febAdvance.proportionalBaseSalary).toBe(3000);
    expect(febAdvance.advanceAmount).toBe(1200);
  });

  it('Férias o mês inteiro (30 dias): bloqueia adiantamento salarial (eligible=false)', () => {
    const fullMonthAdv = calculateProportionalAdvance({
      baseSalary: 3000,
      advancePercentage: 40,
      workedDaysInMonth: 0,
    });
    expect(fullMonthAdv.eligible).toBe(false);
    expect(fullMonthAdv.advanceAmount).toBe(0);
  });
});
