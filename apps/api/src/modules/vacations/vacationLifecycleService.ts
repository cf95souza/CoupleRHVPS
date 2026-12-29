import type pg from 'pg';
import { calculatePayrollPeriod } from '../payroll/payrollCalculationService.js';

export interface CancelVacationResult {
  schedule: any;
  restoredDays: number;
  deletedVacationPayslips: number;
  cleanedVacationPeriodIds: string[];
  recalculatedVacationPeriodIds: string[];
  pendingRecalculationPeriodIds: string[];
  affectedMonthlyPeriods: Array<{
    period_id: string;
    month: number;
    year: number;
    status: string;
  }>;
  voidedDocumentsCount: number;
}

export class VacationLifecycleError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode = 400, code = 'VACATION_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

/**
 * Cancela uma programação de férias de forma atômica, restaurando o saldo do
 * período aquisitivo, removendo holerites em folhas VACATION abertas para permitir
 * recálculo posterior e invalidando documentos pendentes de assinatura.
 */
export async function cancelVacationSchedule(
  client: pg.PoolClient,
  params: {
    tenantId: string;
    scheduleId: string;
    reason?: string | null;
  }
): Promise<CancelVacationResult> {
  const { tenantId, scheduleId, reason = null } = params;

  try {
    const { rows } = await client.query<{ res: any }>(
      `SELECT public.cancel_vacation_schedule($1::uuid, $2::text) AS res;`,
      [scheduleId, reason]
    );
    const res = rows[0]?.res || {};

    const recalcTargets: string[] = Array.isArray(res.recalculate_vacation_period_ids)
      ? res.recalculate_vacation_period_ids
      : [];
    const recalculatedVacationPeriodIds: string[] = [];
    const pendingRecalculationPeriodIds: string[] = [];

    if (recalcTargets.length > 0) {
      const { rows: permRows } = await client.query<{ allowed: boolean }>(
        `SELECT public.has_permission($1::uuid, 'calculate_payroll') AS allowed;`,
        [tenantId]
      );
      const canCalc = permRows[0]?.allowed === true;

      for (const vacPeriodId of recalcTargets) {
        if (!canCalc) {
          pendingRecalculationPeriodIds.push(vacPeriodId);
          continue;
        }
        const calcOutcome = await calculatePayrollPeriod(client, {
          tenantId,
          periodId: vacPeriodId,
        });
        if (calcOutcome.success) {
          recalculatedVacationPeriodIds.push(vacPeriodId);
        } else {
          pendingRecalculationPeriodIds.push(vacPeriodId);
        }
      }
    }

    return {
      schedule: res.schedule,
      restoredDays: Number(res.restored_days || 0),
      deletedVacationPayslips: Number(res.deleted_vacation_payslips || 0),
      cleanedVacationPeriodIds: Array.isArray(res.cleaned_vacation_period_ids)
        ? res.cleaned_vacation_period_ids
        : [],
      recalculatedVacationPeriodIds,
      pendingRecalculationPeriodIds,
      affectedMonthlyPeriods: Array.isArray(res.affected_monthly_periods)
        ? res.affected_monthly_periods
        : [],
      voidedDocumentsCount: Number(res.voided_documents_count || 0),
    };
  } catch (err: any) {
    const rawMsg = String(err?.message || 'Erro ao cancelar férias.');
    if (rawMsg.startsWith('NOT_FOUND:')) {
      throw new VacationLifecycleError(rawMsg.replace(/^NOT_FOUND:\s*/, ''), 404, 'VACATION_NOT_FOUND');
    }
    if (rawMsg.startsWith('FORBIDDEN:')) {
      throw new VacationLifecycleError(rawMsg.replace(/^FORBIDDEN:\s*/, ''), 403, 'FORBIDDEN_VACATION_CANCEL');
    }
    if (rawMsg.startsWith('CLOSED_PAYROLL:')) {
      throw new VacationLifecycleError(rawMsg.replace(/^CLOSED_PAYROLL:\s*/, ''), 422, 'VACATION_CLOSED_PAYROLL');
    }
    if (rawMsg.startsWith('ALREADY_CANCELLED:')) {
      throw new VacationLifecycleError(rawMsg.replace(/^ALREADY_CANCELLED:\s*/, ''), 400, 'VACATION_ALREADY_CANCELLED');
    }
    throw new VacationLifecycleError(rawMsg, 400, 'VACATION_CANCEL_FAILED');
  }
}

/**
 * Garante que o saldo do período aquisitivo seja debitado (1 única vez) quando
 * uma solicitação vinda do Portal é aprovada pelo líder ou pelo DP.
 */
export async function ensureVacationBalanceDeducted(
  client: pg.PoolClient,
  scheduleId: string,
  tenantId: string
): Promise<void> {
  const { rows: schRows } = await client.query(
    `SELECT id, vacation_period_id, days_count, sell_days_count, balance_deducted
     FROM public.vacation_schedules
     WHERE id = $1::uuid AND tenant_id = $2::uuid
     FOR UPDATE;`,
    [scheduleId, tenantId]
  );
  if (schRows.length === 0) return;

  const sch = schRows[0];
  if (sch.balance_deducted === true) return;

  const totalDays = Number(sch.days_count || 0) + Number(sch.sell_days_count || 0);
  if (totalDays <= 0) return;

  const { rows: vpRows } = await client.query(
    `SELECT id, days_accrued, days_taken, days_remaining, acquisition_end, status, lost_by_leave
     FROM public.vacation_periods
     WHERE id = $1::uuid AND tenant_id = $2::uuid
     FOR UPDATE;`,
    [sch.vacation_period_id, tenantId]
  );
  if (vpRows.length === 0) return;

  const vp = vpRows[0];
  const accrued = Number(vp.days_accrued || 30);
  const currentTaken = Number(vp.days_taken || 0);
  const currentRemaining = Math.max(0, accrued - currentTaken);

  if (totalDays > currentRemaining) {
    throw new VacationLifecycleError(
      `Saldo insuficiente no período aquisitivo para aprovar estas férias (solicitados: ${totalDays}d, disponível: ${currentRemaining}d).`,
      400,
      'INSUFFICIENT_VACATION_BALANCE'
    );
  }

  const newTaken = currentTaken + totalDays;
  const newRemaining = Math.max(0, accrued - newTaken);
  const nextVpStatus =
    vp.lost_by_leave || vp.status === 'FORFEITED'
      ? 'FORFEITED'
      : newRemaining === 0
        ? 'CLOSED'
        : new Date(vp.acquisition_end) >= new Date()
          ? 'IN_PROGRESS'
          : 'OPEN';

  await client.query(
    `UPDATE public.vacation_periods
     SET days_taken = $1,
         taken_days = $1,
         days_remaining = $2,
         remaining_days = $2,
         status = $3,
         updated_at = NOW()
     WHERE id = $4::uuid;`,
    [newTaken, newRemaining, nextVpStatus, vp.id]
  );

  await client.query(
    `UPDATE public.vacation_schedules
     SET balance_deducted = TRUE,
         updated_at = NOW()
     WHERE id = $1::uuid;`,
    [scheduleId]
  );
}
