import { describe, it, expect } from 'vitest';
import {
  PayrollContext,
  PayrollEngine,
  TerminationOrchestrator,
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

const baseRubrics: Rubric[] = [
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
      inss: true,
      irrf: true,
      fgts: true,
      inss_patronal: true,
      rat: true,
      terceiros: true,
      gera_base_inss: true,
      gera_base_irrf: true,
      gera_base_fgts: true,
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

describe('Incidências por Flags do Tipo de Contrato (v2.0)', () => {
  it('zera INSS, IRRF e FGTS quando todas as flags forem false (independente do nome do contrato)', async () => {
    const ctx = new PayrollContext({
      competencia: '12/2026',
      tipo_folha: 'MONTHLY',
      empregado_id: 'w-1',
      contrato_id: 'c-1',
      salario_base: 10000,
      dias_trabalhados: 30,
      dias_uteis: 26,
      dias_inuteis: 4,
      divisor: 220,
      rubricas: baseRubrics,
      eventos: [{ rubric_id: 'r-101', quantity: 30, origin: 'AUTOMATICA' }],
      contract_incidences: {
        name: 'c.l.t Especial Sem Impostos',
        has_inss: false,
        has_fgts: false,
        has_irrf: false,
      },
      inss_parameters: inssBrackets2026,
      irrf_parameters: irrfBrackets,
      general_legal_parameters: generalParams2026,
    });

    const result = await new PayrollEngine(ctx).run();

    expect(result.total_proventos).toBe(10000);
    expect(result.total_inss).toBe(0);
    expect(result.total_irrf).toBe(0);
    expect(result.total_fgts).toBe(0);
    expect(result.bases.inss).toBe(0);
    expect(result.bases.irrf).toBe(0);
    expect(result.bases.fgts).toBe(0);
    expect(result.liquido).toBe(10000);
    expect(result.memoria_calculo.some((m) => ['INSS', 'IRRF', 'FGTS'].includes(m.step_name))).toBe(false);
  });

  it('calcula apenas IRRF quando has_inss=false, has_fgts=false e has_irrf=true', async () => {
    const ctx = new PayrollContext({
      competencia: '12/2026',
      tipo_folha: 'MONTHLY',
      empregado_id: 'w-2',
      contrato_id: 'c-2',
      salario_base: 10000,
      dias_trabalhados: 30,
      dias_uteis: 26,
      dias_inuteis: 4,
      divisor: 220,
      rubricas: baseRubrics,
      eventos: [{ rubric_id: 'r-101', quantity: 30, origin: 'AUTOMATICA' }],
      contract_incidences: {
        name: 'PJ com Retenção IRRF',
        has_inss: false,
        has_fgts: false,
        has_irrf: true,
      },
      inss_parameters: inssBrackets2026,
      irrf_parameters: irrfBrackets,
      general_legal_parameters: generalParams2026,
    });

    const result = await new PayrollEngine(ctx).run();

    expect(result.total_inss).toBe(0);
    expect(result.total_fgts).toBe(0);
    expect(result.total_irrf).toBeGreaterThan(0);
    expect(result.liquido).toBe(10000 - result.total_irrf);
  });

  it('ignora regime especial AUTONOMOUS_RPA para INSS/FGTS/IRRF quando has_inss=false, has_fgts=false, has_irrf=false', async () => {
    const ctx = new PayrollContext({
      competencia: '12/2026',
      tipo_folha: 'MONTHLY',
      empregado_id: 'w-pj',
      contrato_id: 'c-pj',
      salario_base: 10000,
      dias_trabalhados: 30,
      dias_uteis: 26,
      dias_inuteis: 4,
      divisor: 220,
      calculation_regime: 'AUTONOMOUS_RPA',
      rubricas: baseRubrics,
      eventos: [{ rubric_id: 'r-101', quantity: 30, origin: 'AUTOMATICA' }],
      contract_incidences: {
        name: 'Pessoa Jurídica',
        has_inss: false,
        has_fgts: false,
        has_irrf: false,
        has_13th: false,
        has_vacation: false,
      },
      inss_parameters: inssBrackets2026,
      irrf_parameters: irrfBrackets,
      general_legal_parameters: generalParams2026,
    });

    const result = await new PayrollEngine(ctx).run();

    expect(result.total_proventos).toBe(10000);
    expect(result.total_inss).toBe(0);
    expect(result.total_fgts).toBe(0);
    expect(result.total_irrf).toBe(0);
    expect(result.liquido).toBe(10000);
  });

  it('respeita has_inss, has_fgts, has_irrf, has_13th e has_vacation no TerminationOrchestrator', () => {
    const trct = TerminationOrchestrator.calculate({
      contractId: 'c-pj',
      baseSalary: 9000,
      admissionDate: '2026-01-01',
      resignationDate: '2026-12-15',
      noticeDate: '2026-12-15',
      dismissalType: 'WITHOUT_JUST_CAUSE',
      noticeType: 'INDEMNIFIED',
      hasInssIncidence: false,
      hasFgtsIncidence: false,
      hasIrrfIncidence: false,
      has13thRight: false,
      hasVacationRight: false,
      inssParameters: inssBrackets2026,
      irrfParameters: irrfBrackets,
      generalLegalParameters: generalParams2026,
    });

    expect(trct.descontos.inssSaldo.valor).toBe(0);
    expect(trct.descontos.inssDecimo.valor).toBe(0);
    expect(trct.descontos.irrf.valor).toBe(0);
    expect(trct.descontos.irrfDecimo.valor).toBe(0);
    expect(trct.encargos.fgtsMes).toBe(0);
    expect(trct.encargos.fgtsAviso).toBe(0);
    expect(trct.encargos.fgtsDecimo).toBe(0);
    expect(trct.encargos.multaFGTS).toBe(0);
    expect(trct.proventos.decimoTerceiro.valor).toBe(0);
    expect(trct.proventos.feriasProporcionais.valor).toBe(0);
    expect(trct.payslip.base_inss).toBe(0);
    expect(trct.payslip.base_irrf).toBe(0);
    expect(trct.payslip.base_fgts).toBe(0);
  });
});
