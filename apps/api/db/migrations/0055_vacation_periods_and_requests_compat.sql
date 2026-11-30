-- ==============================================================================
-- Migration 0055: Compatibilidade de Férias (Períodos Aquisitivos e Solicitações)
-- 1. Compatibilização de public.vacation_periods com start_date, end_date,
--    concessive_start_date, concessive_end_date, earned_days, taken_days,
--    remaining_days, company_id e worker_id
-- 2. Compatibilização de public.vacation_schedules com vesting_period_id,
--    days_taken, cash_allowance_days, company_id e worker_id
-- ==============================================================================

-- -----------------------------------------------------------------------------
-- 1. public.vacation_periods
-- -----------------------------------------------------------------------------
ALTER TABLE public.vacation_periods
    ADD COLUMN IF NOT EXISTS start_date DATE,
    ADD COLUMN IF NOT EXISTS end_date DATE,
    ADD COLUMN IF NOT EXISTS concessive_start_date DATE,
    ADD COLUMN IF NOT EXISTS concessive_end_date DATE,
    ADD COLUMN IF NOT EXISTS earned_days INT DEFAULT 30,
    ADD COLUMN IF NOT EXISTS taken_days INT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS remaining_days INT DEFAULT 30,
    ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS worker_id UUID REFERENCES public.workers(id) ON DELETE CASCADE;

-- Backfill de dados existentes em vacation_periods
UPDATE public.vacation_periods vp
SET start_date = COALESCE(vp.start_date, vp.acquisition_start),
    end_date = COALESCE(vp.end_date, vp.acquisition_end),
    concessive_start_date = COALESCE(vp.concessive_start_date, vp.acquisition_end),
    concessive_end_date = COALESCE(vp.concessive_end_date, vp.concessive_end),
    earned_days = COALESCE(vp.earned_days, vp.days_accrued, 30),
    taken_days = COALESCE(vp.taken_days, vp.days_taken, 0),
    remaining_days = COALESCE(vp.remaining_days, vp.days_remaining, 30),
    company_id = COALESCE(vp.company_id, ct.company_id),
    worker_id = COALESCE(vp.worker_id, ct.worker_id)
FROM public.contracts ct
WHERE ct.id = vp.contract_id;

-- Função e Trigger de Sincronização para vacation_periods
CREATE OR REPLACE FUNCTION public.fn_sync_vacation_periods()
RETURNS TRIGGER AS $$
BEGIN
    -- Sincronização de datas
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

    -- Sincronização de dias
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
        NEW.days_remaining := NEW.remaining_days;
    END IF;

    -- Preenchimento de worker_id e company_id a partir do contrato
    IF NEW.contract_id IS NOT NULL AND (NEW.worker_id IS NULL OR NEW.company_id IS NULL) THEN
        SELECT ct.worker_id, ct.company_id INTO NEW.worker_id, NEW.company_id
        FROM public.contracts ct WHERE ct.id = NEW.contract_id;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_vacation_periods ON public.vacation_periods;
CREATE TRIGGER trg_sync_vacation_periods
BEFORE INSERT OR UPDATE ON public.vacation_periods
FOR EACH ROW EXECUTE FUNCTION public.fn_sync_vacation_periods();

CREATE INDEX IF NOT EXISTS idx_vacation_periods_dates
    ON public.vacation_periods (tenant_id, start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_vacation_periods_concessive
    ON public.vacation_periods (tenant_id, concessive_end_date);
CREATE INDEX IF NOT EXISTS idx_vacation_periods_company
    ON public.vacation_periods (tenant_id, company_id);
CREATE INDEX IF NOT EXISTS idx_vacation_periods_worker
    ON public.vacation_periods (tenant_id, worker_id);

-- -----------------------------------------------------------------------------
-- 2. public.vacation_schedules (Férias Solicitadas / Programadas)
-- -----------------------------------------------------------------------------
ALTER TABLE public.vacation_schedules
    ADD COLUMN IF NOT EXISTS vesting_period_id UUID REFERENCES public.vacation_periods(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS days_taken INT,
    ADD COLUMN IF NOT EXISTS cash_allowance_days INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS worker_id UUID REFERENCES public.workers(id) ON DELETE CASCADE;

-- Backfill de dados existentes em vacation_schedules
UPDATE public.vacation_schedules vs
SET vesting_period_id = COALESCE(vs.vesting_period_id, vs.vacation_period_id),
    days_taken = COALESCE(vs.days_taken, vs.days_count),
    cash_allowance_days = COALESCE(vs.cash_allowance_days, vs.sell_days_count, 0),
    company_id = COALESCE(vs.company_id, ct.company_id),
    worker_id = COALESCE(vs.worker_id, ct.worker_id)
FROM public.contracts ct
WHERE ct.id = vs.contract_id;

-- Função e Trigger de Sincronização para vacation_schedules
CREATE OR REPLACE FUNCTION public.fn_sync_vacation_schedules()
RETURNS TRIGGER AS $$
BEGIN
    -- Sincroniza vesting_period_id e vacation_period_id
    IF NEW.vesting_period_id IS NULL AND NEW.vacation_period_id IS NOT NULL THEN
        NEW.vesting_period_id := NEW.vacation_period_id;
    ELSIF NEW.vacation_period_id IS NULL AND NEW.vesting_period_id IS NOT NULL THEN
        NEW.vacation_period_id := NEW.vesting_period_id;
    END IF;

    -- Sincroniza dias
    IF NEW.days_taken IS NULL AND NEW.days_count IS NOT NULL THEN
        NEW.days_taken := NEW.days_count;
    ELSIF NEW.days_count IS NULL AND NEW.days_taken IS NOT NULL THEN
        NEW.days_count := NEW.days_taken;
    END IF;

    IF NEW.cash_allowance_days IS NULL AND NEW.sell_days_count IS NOT NULL THEN
        NEW.cash_allowance_days := NEW.sell_days_count;
    ELSIF NEW.sell_days_count IS NULL AND NEW.cash_allowance_days IS NOT NULL THEN
        NEW.sell_days_count := NEW.cash_allowance_days;
    END IF;

    -- Se contract_id não foi passado mas vesting_period_id foi, resolve contract_id
    IF NEW.contract_id IS NULL AND NEW.vacation_period_id IS NOT NULL THEN
        SELECT vp.contract_id INTO NEW.contract_id
        FROM public.vacation_periods vp WHERE vp.id = NEW.vacation_period_id;
    END IF;

    -- Preenchimento de worker_id e company_id a partir do contrato
    IF NEW.contract_id IS NOT NULL AND (NEW.worker_id IS NULL OR NEW.company_id IS NULL) THEN
        SELECT ct.worker_id, ct.company_id INTO NEW.worker_id, NEW.company_id
        FROM public.contracts ct WHERE ct.id = NEW.contract_id;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_vacation_schedules ON public.vacation_schedules;
CREATE TRIGGER trg_sync_vacation_schedules
BEFORE INSERT OR UPDATE ON public.vacation_schedules
FOR EACH ROW EXECUTE FUNCTION public.fn_sync_vacation_schedules();

CREATE INDEX IF NOT EXISTS idx_vacation_schedules_vesting
    ON public.vacation_schedules (tenant_id, vesting_period_id);
CREATE INDEX IF NOT EXISTS idx_vacation_schedules_company
    ON public.vacation_schedules (tenant_id, company_id);
CREATE INDEX IF NOT EXISTS idx_vacation_schedules_worker
    ON public.vacation_schedules (tenant_id, worker_id);

-- Permissões para aplicação
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vacation_periods TO couplerh_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vacation_schedules TO couplerh_app;
