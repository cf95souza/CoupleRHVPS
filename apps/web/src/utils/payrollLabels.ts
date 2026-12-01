/**
 * Helper centralizado de tradução PT-BR para tipos e status de competências da Folha de Pagamento.
 * Evita exibição de enums técnicos em inglês (MONTHLY, THIRTEENTH_SINGLE, DRAFT, etc.) na interface.
 */

const PAYROLL_PERIOD_TYPE_LABELS: Record<string, string> = {
  MONTHLY: 'Folha Mensal',
  ADVANCE: 'Adiantamento Salarial',
  THIRTEENTH: '13º Salário',
  THIRTEENTH_1: '13º Salário (1ª Parcela)',
  THIRTEENTH_2: '13º Salário (2ª Parcela)',
  THIRTEENTH_SINGLE: '13º Salário (Parcela Única)',
  THIRTEENTH_COMPLEMENTARY: '13º Salário (Complementar)',
  VACATION: 'Férias',
  TERMINATION: 'Rescisão',
  SEVERANCE: 'Rescisão',
  COMPLEMENTARY: 'Folha Complementar',
  PLR: 'PLR',
  PROFIT_SHARING: 'PLR',
};

const PAYROLL_PERIOD_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Rascunho',
  OPEN: 'Aberta',
  CALCULATING: 'Calculando',
  PROCESSING: 'Processando',
  CALCULATED: 'Calculada',
  APPROVED: 'Aprovada',
  CLOSED: 'Fechada',
  PAID: 'Paga',
  REOPENED: 'Reaberta',
  ERROR: 'Com Erro',
};

const RECONCILIATION_STATUS_LABELS: Record<string, string> = {
  MATCHED: 'Conciliado',
  DIVERGENT: 'Divergente',
  PENDING: 'Pendente',
  GENERATED: 'Gerada',
  SENT: 'Enviada',
  PROCESSED: 'Processada',
  PARTIAL: 'Parcial',
  REJECTED: 'Rejeitada',
};

export function formatPayrollPeriodType(type?: string | null): string {
  if (!type) return 'Folha Mensal';
  const key = String(type).trim().toUpperCase();
  return PAYROLL_PERIOD_TYPE_LABELS[key] || type;
}

export function formatPayrollPeriodStatus(status?: string | null): string {
  if (!status) return 'Rascunho';
  const key = String(status).trim().toUpperCase();
  return PAYROLL_PERIOD_STATUS_LABELS[key] || status;
}

export function formatReconciliationStatus(status?: string | null): string {
  if (!status) return 'Pendente';
  const key = String(status).trim().toUpperCase();
  return RECONCILIATION_STATUS_LABELS[key] || PAYROLL_PERIOD_STATUS_LABELS[key] || status;
}

export function formatPayrollPeriodOption(
  period: { month: number; year: number; type?: string | null; status?: string | null },
  includeStatus = true
): string {
  const mm = String(period.month).padStart(2, '0');
  const typeLabel = formatPayrollPeriodType(period.type);
  if (includeStatus && period.status) {
    return `${mm}/${period.year} — ${typeLabel} (${formatPayrollPeriodStatus(period.status)})`;
  }
  return `${mm}/${period.year} — ${typeLabel}`;
}
