import { apiClient, supabase } from '../lib/apiClient';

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

export const vacationService = {
  /**
   * Busca os períodos aquisitivos de um contrato.
   */
  getVestingPeriodsByContract: async (contractId: string) => {
    const { data, error } = await supabase
      .from('vacation_vesting_periods')
      .select('*')
      .eq('contract_id', contractId)
      .order('start_date', { ascending: false });

    if (error) throw error;
    return data;
  },

  /**
   * Busca as solicitações (recibos) de férias de um período aquisitivo específico.
   */
  getVacationRequestsByVestingPeriod: async (vestingPeriodId: string) => {
    const { data, error } = await supabase
      .from('vacation_requests')
      .select('*')
      .eq('vesting_period_id', vestingPeriodId)
      .order('start_date', { ascending: false });

    if (error) throw error;
    return data;
  },

  /**
   * Cria um novo período aquisitivo manualmente.
   */
  createVestingPeriod: async (periodData: any) => {
    const { data, error } = await supabase
      .from('vacation_vesting_periods')
      .insert([periodData])
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  /**
   * Registra uma nova solicitação/gozo de férias.
   */
  createVacationRequest: async (requestData: any) => {
    const { data, error } = await supabase
      .from('vacation_requests')
      .insert([requestData])
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  /**
   * Atualiza o status de uma programação de férias via REST API oficial.
   */
  updateScheduleStatus: async (
    scheduleId: string,
    status: 'REQUESTED' | 'APPROVED' | 'CALCULATED' | 'PAID' | 'CANCELLED',
    reason?: string
  ) => {
    const res = await apiClient.patch<{ success: boolean; data: any; error?: string }>(
      `/api/v1/vacations/schedules/${scheduleId}/status`,
      { status, reason }
    );
    if (!res?.success) {
      throw new Error(res?.error || 'Falha ao atualizar status das férias.');
    }
    return res.data;
  },

  /**
   * Cancela férias programadas/calculadas, restaura o saldo aquisitivo e limpa
   * holerites em folha de férias aberta para permitir recálculo posterior.
   */
  cancelSchedule: async (scheduleId: string, reason?: string): Promise<CancelVacationResult> => {
    const res = await apiClient.post<{
      success: boolean;
      data?: CancelVacationResult;
      error?: string;
    }>(`/api/v1/vacations/schedules/${scheduleId}/cancel`, {
      reason: reason?.trim() || undefined,
    });
    if (!res?.success || !res.data) {
      throw new Error(res?.error || 'Não foi possível cancelar a programação de férias.');
    }
    return res.data;
  },

  /**
   * Cancela uma solicitação de férias ainda pendente no Portal do Colaborador.
   */
  cancelPortalVacation: async (scheduleId: string, reason?: string): Promise<CancelVacationResult> => {
    const res = await apiClient.post<{
      success: boolean;
      data?: CancelVacationResult;
      error?: string;
    }>(`/api/v1/portal/vacations/${scheduleId}/cancel`, {
      reason: reason?.trim() || undefined,
    });
    if (!res?.success || !res.data) {
      throw new Error(res?.error || 'Não foi possível cancelar a solicitação de férias.');
    }
    return res.data;
  },

  /**
   * Busca os períodos aquisitivos enriquecidos com dados do colaborador (evita joins profundos).
   */
  getEnrichedVestingPeriods: async () => {
    const { data: periods, error: periodsError } = await supabase
      .from('vacation_vesting_periods')
      .select('*')
      .order('start_date', { ascending: false });
    if (periodsError) throw periodsError;

    const { data: workers, error: workersError } = await supabase
      .from('workers')
      .select('id, people(full_name, cpf), employment_contracts(id, company_id)');
    if (workersError) throw workersError;

    const contractToWorker = new Map();
    workers?.forEach((w) => {
      // @ts-ignore
      w.employment_contracts?.forEach((c) => {
        contractToWorker.set(c.id, {
          worker_id: w.id,
          company_id: c.company_id,
          // @ts-ignore
          full_name: w.people?.full_name,
          // @ts-ignore
          cpf: w.people?.cpf,
        });
      });
    });

    return periods?.map((p) => ({
      ...p,
      start_date: p.start_date || p.acquisition_start,
      end_date: p.end_date || p.acquisition_end,
      concessive_end_date: p.concessive_end_date || p.concessive_end,
      earned_days: Number(p.earned_days ?? p.days_accrued ?? 30),
      taken_days: Number(p.taken_days ?? p.days_taken ?? 0),
      remaining_days: Number(p.remaining_days ?? p.days_remaining ?? 0),
      employment_contracts: {
        company_id: contractToWorker.get(p.contract_id)?.company_id || null,
        workers: {
          id: contractToWorker.get(p.contract_id)?.worker_id || null,
          people: contractToWorker.get(p.contract_id) || null,
        },
      },
    }));
  },

  /**
   * Busca as solicitações de férias enriquecidas com dados do colaborador.
   */
  getEnrichedRequests: async () => {
    const { data: requests, error: reqError } = await supabase
      .from('vacation_requests')
      .select('*')
      .order('start_date', { ascending: false });
    if (reqError) throw reqError;

    const { data: periods, error: periodsError } = await supabase
      .from('vacation_vesting_periods')
      .select('id, contract_id');
    if (periodsError) throw periodsError;

    const { data: workers, error: workersError } = await supabase
      .from('workers')
      .select('id, people(full_name, cpf), employment_contracts(id, company_id)');
    if (workersError) throw workersError;

    const contractToWorker = new Map();
    workers?.forEach((w) => {
      // @ts-ignore
      w.employment_contracts?.forEach((c) => {
        contractToWorker.set(c.id, {
          worker_id: w.id,
          company_id: c.company_id,
          // @ts-ignore
          full_name: w.people?.full_name,
          // @ts-ignore
          cpf: w.people?.cpf,
        });
      });
    });

    const periodToWorker = new Map();
    periods?.forEach((p) => {
      periodToWorker.set(p.id, contractToWorker.get(p.contract_id) || null);
    });

    return requests?.map((r) => {
      const vestingId = r.vesting_period_id || r.vacation_period_id;
      return {
        ...r,
        vesting_period_id: vestingId,
        days_taken: Number(r.days_taken ?? r.days_count ?? 0),
        cash_allowance_days: Number(r.cash_allowance_days ?? r.sell_days_count ?? 0),
        vacation_vesting_periods: {
          employment_contracts: {
            company_id: periodToWorker.get(vestingId)?.company_id || r.company_id || null,
            workers: {
              id: periodToWorker.get(vestingId)?.worker_id || r.worker_id || null,
              people: periodToWorker.get(vestingId) || null,
            },
          },
        },
      };
    });
  },
};
