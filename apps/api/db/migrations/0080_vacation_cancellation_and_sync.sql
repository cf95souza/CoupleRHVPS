-- ==============================================================================
-- Migration 0080: Cancelamento Auditado de Férias, Sincronização de Saldo e Limpeza para Recálculo
-- ==============================================================================
-- 1. Adiciona colunas de rastreabilidade de cancelamento e controle de débito de
--    saldo em public.vacation_schedules.
-- 2. Corrige public.fn_sync_vacation_periods() para sincronizar bidirecionalmente
--    days_taken <-> taken_days, days_remaining <-> remaining_days e
--    days_accrued <-> earned_days também em operações UPDATE.
-- 3. Cria função transacional SECURITY DEFINER public.cancel_vacation_schedule()
--    para cancelar férias com segurança CLT/RBAC, restaurar saldo aquisitivo,
--    limpar holerites em folhas VACATION abertas (permitindo recálculo),
--    invalidar documentos pendentes e sinalizar folhas mensais abertas impactadas.
-- ==============================================================================

ALTER TABLE public.vacation_schedules
    ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS cancelled_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS cancellation_reason TEXT,
    ADD COLUMN IF NOT EXISTS balance_deducted BOOLEAN NOT NULL DEFAULT TRUE;

-- Backfill seguro: solicitações feitas pelo Portal que ainda não foram aprovadas
-- não debitaram saldo de vacation_periods.
UPDATE public.vacation_schedules
SET balance_deducted = FALSE
WHERE requested_by_worker_id IS NOT NULL
  AND status IN ('REQUESTED', 'PENDING_MANAGER', 'REJECTED_MANAGER')
  AND balance_deducted IS DISTINCT FROM FALSE;

-- Corrige trigger de compatibilidade de vacation_periods em INSERT e UPDATE
CREATE OR REPLACE FUNCTION public.fn_sync_vacation_periods()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.start_date IS NULL AND NEW.acquisition_start IS NOT NULL THEN
            NEW.start_date := NEW.acquisition_start;
        ELSIF NEW.acquisition_start IS NULL AND NEW.start_date IS NOT NULL THEN
            NEW.acquisition_start := NEW.start_date;
        END IF;

        IF NEW.end_date IS NULL AND NEW.acquisition_end IS NOT NULL THEN
            NEW.end_date := NEW.acquisition_end;
        ELSIF NEW.acquisition_end IS NULL AND NEW.end_date IS NOT NULL THEN
            NEW.acquisition_end := NEW.end_date;
        END IF;

        IF NEW.concessive_end_date IS NULL AND NEW.concessive_end IS NOT NULL THEN
            NEW.concessive_end_date := NEW.concessive_end;
        ELSIF NEW.concessive_end IS NULL AND NEW.concessive_end_date IS NOT NULL THEN
            NEW.concessive_end := NEW.concessive_end_date;
        END IF;

        IF NEW.concessive_start_date IS NULL THEN
            NEW.concessive_start_date := COALESCE(NEW.acquisition_end, NEW.end_date);
        END IF;

        IF NEW.earned_days IS NULL AND NEW.days_accrued IS NOT NULL THEN
            NEW.earned_days := NEW.days_accrued;
        ELSIF NEW.days_accrued IS NULL AND NEW.earned_days IS NOT NULL THEN
            NEW.days_accrued := NEW.earned_days;
        END IF;

        IF NEW.taken_days IS NULL AND NEW.days_taken IS NOT NULL THEN
            NEW.taken_days := NEW.days_taken;
        ELSIF NEW.days_taken IS NULL AND NEW.taken_days IS NOT NULL THEN
            NEW.days_taken := NEW.taken_days;
        END IF;

        IF NEW.remaining_days IS NULL AND NEW.days_remaining IS NOT NULL THEN
            NEW.remaining_days := NEW.days_remaining;
        ELSIF NEW.days_remaining IS NULL AND NEW.remaining_days IS NOT NULL THEN
            NEW.remaining_days := NEW.remaining_days;
        END IF;
    ELSE
        IF NEW.start_date IS DISTINCT FROM OLD.start_date AND NEW.acquisition_start IS NOT DISTINCT FROM OLD.acquisition_start THEN
            NEW.acquisition_start := NEW.start_date;
        ELSIF NEW.acquisition_start IS DISTINCT FROM OLD.acquisition_start AND NEW.start_date IS NOT DISTINCT FROM OLD.start_date THEN
            NEW.start_date := NEW.acquisition_start;
        END IF;

        IF NEW.end_date IS DISTINCT FROM OLD.end_date AND NEW.acquisition_end IS NOT DISTINCT FROM OLD.acquisition_end THEN
            NEW.acquisition_end := NEW.end_date;
        ELSIF NEW.acquisition_end IS DISTINCT FROM OLD.acquisition_end AND NEW.end_date IS NOT DISTINCT FROM OLD.end_date THEN
            NEW.end_date := NEW.acquisition_end;
        END IF;

        IF NEW.concessive_end_date IS DISTINCT FROM OLD.concessive_end_date AND NEW.concessive_end IS NOT DISTINCT FROM OLD.concessive_end THEN
            NEW.concessive_end := NEW.concessive_end_date;
        ELSIF NEW.concessive_end IS DISTINCT FROM OLD.concessive_end AND NEW.concessive_end_date IS NOT DISTINCT FROM OLD.concessive_end_date THEN
            NEW.concessive_end_date := NEW.concessive_end;
        END IF;

        IF NEW.earned_days IS DISTINCT FROM OLD.earned_days AND NEW.days_accrued IS NOT DISTINCT FROM OLD.days_accrued THEN
            NEW.days_accrued := NEW.earned_days;
        ELSIF NEW.days_accrued IS DISTINCT FROM OLD.days_accrued AND NEW.earned_days IS NOT DISTINCT FROM OLD.earned_days THEN
            NEW.earned_days := NEW.days_accrued;
        END IF;

        IF NEW.taken_days IS DISTINCT FROM OLD.taken_days AND NEW.days_taken IS NOT DISTINCT FROM OLD.days_taken THEN
            NEW.days_taken := NEW.taken_days;
        ELSIF NEW.days_taken IS DISTINCT FROM OLD.days_taken AND NEW.taken_days IS NOT DISTINCT FROM OLD.taken_days THEN
            NEW.taken_days := NEW.days_taken;
        END IF;

        IF NEW.remaining_days IS DISTINCT FROM OLD.remaining_days AND NEW.days_remaining IS NOT DISTINCT FROM OLD.days_remaining THEN
            NEW.days_remaining := NEW.remaining_days;
        ELSIF NEW.days_remaining IS DISTINCT FROM OLD.days_remaining AND NEW.remaining_days IS NOT DISTINCT FROM OLD.remaining_days THEN
            NEW.remaining_days := NEW.days_remaining;
        END IF;
    END IF;

    IF NEW.contract_id IS NOT NULL AND (NEW.worker_id IS NULL OR NEW.company_id IS NULL) THEN
        SELECT ct.worker_id, ct.company_id INTO NEW.worker_id, NEW.company_id
        FROM public.contracts ct WHERE ct.id = NEW.contract_id;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Sincroniza imediatamente quaisquer registros divergentes existentes
UPDATE public.vacation_periods
SET taken_days = GREATEST(COALESCE(days_taken, 0), COALESCE(taken_days, 0)),
    days_taken = GREATEST(COALESCE(days_taken, 0), COALESCE(taken_days, 0)),
    remaining_days = GREATEST(0, COALESCE(days_accrued, earned_days, 30) - GREATEST(COALESCE(days_taken, 0), COALESCE(taken_days, 0))),
    days_remaining = GREATEST(0, COALESCE(days_accrued, earned_days, 30) - GREATEST(COALESCE(days_taken, 0), COALESCE(taken_days, 0)))
WHERE taken_days IS DISTINCT FROM days_taken
   OR remaining_days IS DISTINCT FROM days_remaining;

-- Função atômica de cancelamento de programação de férias
CREATE OR REPLACE FUNCTION public.cancel_vacation_schedule(
    p_schedule_id UUID,
    p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_tenant_id UUID := public.current_app_tenant_id();
    v_user_id UUID := public.current_app_user_id();
    v_worker_id UUID := public.current_app_worker_id();
    v_schedule RECORD;
    v_period RECORD;
    v_can_manage BOOLEAN := FALSE;
    v_is_self_pending BOOLEAN := FALSE;
    v_closed_period RECORD;
    v_total_days INT := 0;
    v_restored_days INT := 0;
    v_new_taken INT := 0;
    v_new_remaining INT := 0;
    v_new_vp_status TEXT;
    v_vac_period RECORD;
    v_has_other_vac BOOLEAN := FALSE;
    v_deleted_payslips INT := 0;
    v_cleaned_period_ids UUID[] := ARRAY[]::UUID[];
    v_recalc_period_ids UUID[] := ARRAY[]::UUID[];
    v_remaining_slips INT := 0;
    v_sum_e NUMERIC(15,2) := 0;
    v_sum_d NUMERIC(15,2) := 0;
    v_sum_n NUMERIC(15,2) := 0;
    v_affected_monthly JSONB := '[]'::jsonb;
    v_voided_docs INT := 0;
    v_has_active_today BOOLEAN := FALSE;
    v_updated_schedule JSONB;
BEGIN
    IF v_tenant_id IS NULL THEN
        RAISE EXCEPTION 'FORBIDDEN: Contexto de organizacao nao inicializado.' USING ERRCODE = '42501';
    END IF;

    SELECT vs.*, c.worker_id AS contract_worker_id, c.status AS contract_status
    INTO v_schedule
    FROM public.vacation_schedules vs
    JOIN public.contracts c ON c.id = vs.contract_id
    WHERE vs.id = p_schedule_id
      AND vs.tenant_id = v_tenant_id
    FOR UPDATE OF vs;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'NOT_FOUND: Programacao de ferias nao encontrada.' USING ERRCODE = 'P0002';
    END IF;

    IF v_user_id IS NOT NULL THEN
        v_can_manage := public.has_permission(v_tenant_id, 'manage_vacations')
                        AND public.can_access_contract(v_tenant_id, v_schedule.contract_id);
        v_is_self_pending := (v_worker_id IS NOT NULL AND v_schedule.contract_worker_id = v_worker_id)
                             AND v_schedule.status IN ('REQUESTED', 'PENDING_MANAGER');

        IF NOT v_can_manage AND NOT v_is_self_pending THEN
            RAISE EXCEPTION 'FORBIDDEN: Usuario sem permissao para cancelar esta programacao de ferias.' USING ERRCODE = '42501';
        END IF;
    END IF;

    IF v_schedule.status = 'CANCELLED' THEN
        RAISE EXCEPTION 'ALREADY_CANCELLED: Esta programacao de ferias ja foi cancelada.' USING ERRCODE = '22023';
    END IF;

    -- 1. Trava de integridade: não permite cancelar férias já consolidadas em folha FECHADA
    IF v_schedule.status IN ('APPROVED', 'CALCULATED', 'PAID') THEN
        SELECT pp.id, pp.type, pp.month, pp.year
        INTO v_closed_period
        FROM public.payslips ps
        JOIN public.payroll_periods pp ON pp.id = ps.payroll_period_id
        WHERE ps.tenant_id = v_tenant_id
          AND ps.contract_id = v_schedule.contract_id
          AND pp.status = 'CLOSED'
          AND pp.type IN ('VACATION', 'MONTHLY')
          AND make_date(pp.year, pp.month, 1) <= v_schedule.end_date
          AND (make_date(pp.year, pp.month, 1) + INTERVAL '1 month - 1 day')::date >= v_schedule.start_date
        ORDER BY pp.year DESC, pp.month DESC
        LIMIT 1;

        IF FOUND THEN
            RAISE EXCEPTION 'CLOSED_PAYROLL: Nao e possivel cancelar estas ferias porque a folha % (%/% ) ja esta FECHADA. Reabra a folha correspondente antes de cancelar.',
                CASE WHEN v_closed_period.type = 'VACATION' THEN 'de Ferias' ELSE 'Mensal' END,
                LPAD(v_closed_period.month::text, 2, '0'),
                v_closed_period.year
                USING ERRCODE = '22023';
        END IF;
    END IF;

    -- 2. Restaura saldo no período aquisitivo se os dias haviam sido debitados
    v_total_days := COALESCE(v_schedule.days_count, 0) + COALESCE(v_schedule.sell_days_count, 0);

    SELECT * INTO v_period
    FROM public.vacation_periods
    WHERE id = v_schedule.vacation_period_id
      AND tenant_id = v_tenant_id
    FOR UPDATE;

    IF FOUND AND COALESCE(v_schedule.balance_deducted, TRUE) AND v_total_days > 0 THEN
        v_restored_days := LEAST(COALESCE(v_period.days_taken, v_period.taken_days, 0), v_total_days);
        v_new_taken := GREATEST(0, COALESCE(v_period.days_taken, v_period.taken_days, 0) - v_total_days);
        v_new_remaining := GREATEST(0, COALESCE(v_period.days_accrued, v_period.earned_days, 30) - v_new_taken);

        IF COALESCE(v_period.lost_by_leave, FALSE) OR v_period.status = 'FORFEITED' THEN
            v_new_vp_status := 'FORFEITED';
        ELSIF v_new_remaining = 0 THEN
            v_new_vp_status := 'CLOSED';
        ELSIF v_period.acquisition_end >= CURRENT_DATE THEN
            v_new_vp_status := 'IN_PROGRESS';
        ELSE
            v_new_vp_status := 'OPEN';
        END IF;

        UPDATE public.vacation_periods
        SET days_taken = v_new_taken,
            taken_days = v_new_taken,
            days_remaining = v_new_remaining,
            remaining_days = v_new_remaining,
            status = v_new_vp_status,
            updated_at = NOW()
        WHERE id = v_period.id;
    END IF;

    -- 3. Atualiza status da programação para CANCELLED
    UPDATE public.vacation_schedules
    SET status = 'CANCELLED',
        cancelled_at = NOW(),
        cancelled_by = v_user_id,
        cancellation_reason = NULLIF(BTRIM(COALESCE(p_reason, '')), ''),
        balance_deducted = FALSE,
        updated_at = NOW()
    WHERE id = p_schedule_id
    RETURNING to_jsonb(public.vacation_schedules.*) INTO v_updated_schedule;

    -- 4. Limpa holerites em folhas VACATION abertas (status <> 'CLOSED') para permitir recálculo
    FOR v_vac_period IN
        SELECT DISTINCT pp.id, pp.month, pp.year, ps.id AS payslip_id
        FROM public.payslips ps
        JOIN public.payroll_periods pp ON pp.id = ps.payroll_period_id
        WHERE ps.tenant_id = v_tenant_id
          AND ps.contract_id = v_schedule.contract_id
          AND pp.type = 'VACATION'
          AND pp.status <> 'CLOSED'
          AND make_date(pp.year, pp.month, 1) <= v_schedule.end_date
          AND (make_date(pp.year, pp.month, 1) + INTERVAL '1 month - 1 day')::date >= v_schedule.start_date
    LOOP
        SELECT EXISTS (
            SELECT 1
            FROM public.vacation_schedules vs2
            WHERE vs2.tenant_id = v_tenant_id
              AND vs2.contract_id = v_schedule.contract_id
              AND vs2.id <> p_schedule_id
              AND vs2.status IN ('APPROVED', 'CALCULATED', 'PAID')
              AND vs2.start_date <= (make_date(v_vac_period.year, v_vac_period.month, 1) + INTERVAL '1 month - 1 day')::date
              AND vs2.end_date >= make_date(v_vac_period.year, v_vac_period.month, 1)
        ) INTO v_has_other_vac;

        IF NOT v_has_other_vac THEN
            DELETE FROM public.payslip_alimony_splits
            WHERE payslip_id = v_vac_period.payslip_id
              AND tenant_id = v_tenant_id;

            DELETE FROM public.irrf_cash_ledger
            WHERE period_id = v_vac_period.id
              AND contract_id = v_schedule.contract_id
              AND tenant_id = v_tenant_id;

            DELETE FROM public.payslips
            WHERE id = v_vac_period.payslip_id
              AND tenant_id = v_tenant_id;

            v_deleted_payslips := v_deleted_payslips + 1;
            v_cleaned_period_ids := array_append(v_cleaned_period_ids, v_vac_period.id);

            SELECT COUNT(*),
                   COALESCE(SUM(total_earnings), 0),
                   COALESCE(SUM(total_deductions), 0),
                   COALESCE(SUM(net_salary), 0)
            INTO v_remaining_slips, v_sum_e, v_sum_d, v_sum_n
            FROM public.payslips
            WHERE payroll_period_id = v_vac_period.id
              AND tenant_id = v_tenant_id;

            IF v_remaining_slips = 0 THEN
                DELETE FROM public.payroll_company_taxes
                WHERE payroll_period_id = v_vac_period.id
                  AND tenant_id = v_tenant_id;

                UPDATE public.payroll_periods
                SET status = 'DRAFT',
                    total_earnings = 0,
                    total_deductions = 0,
                    total_net = 0,
                    updated_at = NOW()
                WHERE id = v_vac_period.id;
            ELSE
                UPDATE public.payroll_periods
                SET total_earnings = v_sum_e,
                    total_deductions = v_sum_d,
                    total_net = v_sum_n,
                    updated_at = NOW()
                WHERE id = v_vac_period.id;
                v_recalc_period_ids := array_append(v_recalc_period_ids, v_vac_period.id);
            END IF;
        ELSE
            v_recalc_period_ids := array_append(v_recalc_period_ids, v_vac_period.id);
        END IF;
    END LOOP;

    -- 5. Detecta folhas mensais abertas que já haviam sido calculadas com sobreposição dessas férias
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'period_id', pp.id,
        'month', pp.month,
        'year', pp.year,
        'status', pp.status
    )), '[]'::jsonb)
    INTO v_affected_monthly
    FROM public.payslips ps
    JOIN public.payroll_periods pp ON pp.id = ps.payroll_period_id
    WHERE ps.tenant_id = v_tenant_id
      AND ps.contract_id = v_schedule.contract_id
      AND pp.type = 'MONTHLY'
      AND pp.status IN ('CALCULATED', 'APPROVED')
      AND make_date(pp.year, pp.month, 1) <= v_schedule.end_date
      AND (make_date(pp.year, pp.month, 1) + INTERVAL '1 month - 1 day')::date >= v_schedule.start_date;

    -- 6. Invalida documentos pendentes de assinatura gerados para estas férias
    UPDATE public.employee_documents
    SET deleted_at = NOW(),
        updated_at = NOW()
    WHERE tenant_id = v_tenant_id
      AND worker_id = v_schedule.contract_worker_id
      AND deleted_at IS NULL
      AND status = 'PENDING'
      AND COALESCE(document_type, doc_type, category) IN ('VACATION_NOTICE', 'VACATION_RECEIPT')
      AND (
          metadata->>'vacationScheduleId' = p_schedule_id::text
          OR (
              metadata->>'vestingPeriodId' = v_schedule.vacation_period_id::text
              AND metadata->>'startDate' = v_schedule.start_date::text
          )
      );
    GET DIAGNOSTICS v_voided_docs = ROW_COUNT;

    -- 7. Restaura status do contrato se estava marcado como VACATION e não há outra férias em curso hoje
    IF v_schedule.contract_status = 'VACATION' THEN
        SELECT EXISTS (
            SELECT 1 FROM public.vacation_schedules vs3
            WHERE vs3.tenant_id = v_tenant_id
              AND vs3.contract_id = v_schedule.contract_id
              AND vs3.id <> p_schedule_id
              AND vs3.status IN ('APPROVED', 'CALCULATED', 'PAID')
              AND CURRENT_DATE BETWEEN vs3.start_date AND vs3.end_date
        ) INTO v_has_active_today;

        IF NOT v_has_active_today THEN
            UPDATE public.contracts
            SET status = 'ACTIVE',
                updated_at = NOW()
            WHERE id = v_schedule.contract_id;
        END IF;
    END IF;

    RETURN jsonb_build_object(
        'schedule', v_updated_schedule,
        'restored_days', v_restored_days,
        'deleted_vacation_payslips', v_deleted_payslips,
        'cleaned_vacation_period_ids', to_jsonb(v_cleaned_period_ids),
        'recalculate_vacation_period_ids', to_jsonb(v_recalc_period_ids),
        'affected_monthly_periods', v_affected_monthly,
        'voided_documents_count', v_voided_docs
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.cancel_vacation_schedule(UUID, TEXT) TO couplerh_app;
