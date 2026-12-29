import { describe, it, expect, vi, beforeEach } from 'vitest';
import { vacationService } from '../src/services/vacationService';
import { apiClient } from '../src/lib/apiClient';

describe('vacationService - cancelamento de férias', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('envia POST /api/v1/vacations/schedules/:id/cancel com motivo sanitizado', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      success: true,
      data: {
        schedule: { id: 'sch-1', status: 'CANCELLED' },
        restoredDays: 20,
        deletedVacationPayslips: 1,
        cleanedVacationPeriodIds: ['vp-1'],
        recalculatedVacationPeriodIds: [],
        pendingRecalculationPeriodIds: [],
        affectedMonthlyPeriods: [],
        voidedDocumentsCount: 2,
      },
    });

    const result = await vacationService.cancelSchedule('sch-1', '  Mudança de escala  ');

    expect(postSpy).toHaveBeenCalledWith('/api/v1/vacations/schedules/sch-1/cancel', {
      reason: 'Mudança de escala',
    });
    expect(result.restoredDays).toBe(20);
    expect(result.deletedVacationPayslips).toBe(1);
  });

  it('propaga mensagem de erro da API quando folha estiver fechada', async () => {
    vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      success: false,
      error: 'Folha de férias 11/2026 já está FECHADA.',
    });

    await expect(vacationService.cancelSchedule('sch-1', 'Teste')).rejects.toThrow(
      'Folha de férias 11/2026 já está FECHADA.'
    );
  });
});
