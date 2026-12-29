import { describe, it, expect, vi } from 'vitest';
import {
  cancelVacationSchedule,
  ensureVacationBalanceDeducted,
  VacationLifecycleError,
} from '../src/modules/vacations/vacationLifecycleService.js';

describe('VacationLifecycleService (Unit)', () => {
  it('cancela férias via RPC e retorna resultado estruturado sem recalcular quando não há outros holerites', async () => {
    const mockClient = {
      query: vi.fn().mockResolvedValueOnce({
        rows: [
          {
            res: {
              schedule: { id: 'sch-1', status: 'CANCELLED', cancellation_reason: 'Adiamento' },
              restored_days: 20,
              deleted_vacation_payslips: 1,
              cleaned_vacation_period_ids: ['pp-1'],
              recalculate_vacation_period_ids: [],
              affected_monthly_periods: [{ period_id: 'pm-1', month: 11, year: 2026, status: 'CALCULATED' }],
              voided_documents_count: 2,
            },
          },
        ],
      }),
    } as any;

    const result = await cancelVacationSchedule(mockClient, {
      tenantId: 'tenant-1',
      scheduleId: 'sch-1',
      reason: 'Adiamento',
    });

    expect(mockClient.query).toHaveBeenCalledWith(
      expect.stringContaining('public.cancel_vacation_schedule'),
      ['sch-1', 'Adiamento']
    );
    expect(result.restoredDays).toBe(20);
    expect(result.deletedVacationPayslips).toBe(1);
    expect(result.cleanedVacationPeriodIds).toEqual(['pp-1']);
    expect(result.affectedMonthlyPeriods).toHaveLength(1);
    expect(result.voidedDocumentsCount).toBe(2);
  });

  it('mapeia erros de folha fechada para HTTP 422 VacationLifecycleError', async () => {
    const mockClient = {
      query: vi.fn().mockRejectedValueOnce(
        new Error('CLOSED_PAYROLL: Nao e possivel cancelar estas ferias porque a folha de Ferias (11/2026) ja esta FECHADA.')
      ),
    } as any;

    await expect(
      cancelVacationSchedule(mockClient, {
        tenantId: 'tenant-1',
        scheduleId: 'sch-1',
      })
    ).rejects.toMatchObject({
      name: 'Error',
      statusCode: 422,
      code: 'VACATION_CLOSED_PAYROLL',
    });
  });

  it('debita saldo apenas quando balance_deducted = false em ensureVacationBalanceDeducted', async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'sch-2',
            vacation_period_id: 'vp-2',
            days_count: 15,
            sell_days_count: 5,
            balance_deducted: false,
          },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'vp-2',
            days_accrued: 30,
            days_taken: 0,
            days_remaining: 30,
            acquisition_end: '2025-01-01',
            status: 'OPEN',
            lost_by_leave: false,
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });

    await ensureVacationBalanceDeducted({ query } as any, 'sch-2', 'tenant-1');

    expect(query).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining('UPDATE public.vacation_periods'),
      [20, 10, 'OPEN', 'vp-2']
    );
    expect(query).toHaveBeenNthCalledWith(
      4,
      expect.stringContaining('SET balance_deducted = TRUE'),
      ['sch-2']
    );
  });

  it('lança VacationLifecycleError quando saldo é insuficiente na aprovação', async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'sch-3',
            vacation_period_id: 'vp-3',
            days_count: 20,
            sell_days_count: 0,
            balance_deducted: false,
          },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'vp-3',
            days_accrued: 30,
            days_taken: 15,
            days_remaining: 15,
            acquisition_end: '2025-01-01',
            status: 'OPEN',
            lost_by_leave: false,
          },
        ],
      });

    await expect(
      ensureVacationBalanceDeducted({ query } as any, 'sch-3', 'tenant-1')
    ).rejects.toBeInstanceOf(VacationLifecycleError);
  });
});
