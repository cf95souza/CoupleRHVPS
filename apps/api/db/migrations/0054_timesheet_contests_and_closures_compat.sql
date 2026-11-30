-- ==============================================================================
-- Migration 0054: Tabela timesheet_contests e Compatibilidade de timesheet_closures
-- 1. Criação da tabela canônica public.timesheet_contests (contestações de espelho de ponto)
-- 2. Compatibilização de public.timesheet_closures com period_start, period_end, company_id e worker_id
-- ==============================================================================

-- -----------------------------------------------------------------------------
-- 1. public.timesheet_closures
-- -----------------------------------------------------------------------------
ALTER TABLE public.timesheet_closures
    ADD COLUMN IF NOT EXISTS period_start DATE,
    ADD COLUMN IF NOT EXISTS period_end DATE,
    ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS worker_id UUID REFERENCES public.workers(id) ON DELETE CASCADE;

UPDATE public.timesheet_closures c
SET period_start = make_date(c.year, c.month, 1),
    period_end = (make_date(c.year, c.month, 1) + interval '1 month - 1 day')::date,
    company_id = ct.company_id,
    worker_id = ct.worker_id
FROM public.contracts ct
WHERE ct.id = c.contract_id AND (c.period_start IS NULL OR c.company_id IS NULL OR c.worker_id IS NULL);

CREATE OR REPLACE FUNCTION public.fn_sync_timesheet_closures()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.year IS NOT NULL AND NEW.month IS NOT NULL THEN
        NEW.period_start := make_date(NEW.year, NEW.month, 1);
        NEW.period_end := (make_date(NEW.year, NEW.month, 1) + interval '1 month - 1 day')::date;
    END IF;
    IF NEW.contract_id IS NOT NULL AND (NEW.worker_id IS NULL OR NEW.company_id IS NULL) THEN
        SELECT ct.worker_id, ct.company_id INTO NEW.worker_id, NEW.company_id
        FROM public.contracts ct WHERE ct.id = NEW.contract_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_timesheet_closures ON public.timesheet_closures;
CREATE TRIGGER trg_sync_timesheet_closures
BEFORE INSERT OR UPDATE ON public.timesheet_closures
FOR EACH ROW EXECUTE FUNCTION public.fn_sync_timesheet_closures();

CREATE INDEX IF NOT EXISTS idx_timesheet_closures_dates
    ON public.timesheet_closures (tenant_id, period_start, period_end);
CREATE INDEX IF NOT EXISTS idx_timesheet_closures_company
    ON public.timesheet_closures (tenant_id, company_id);

-- -----------------------------------------------------------------------------
-- 2. public.timesheet_contests
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.timesheet_contests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
    contract_id UUID NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
    worker_id UUID REFERENCES public.workers(id) ON DELETE CASCADE,
    timesheet_id UUID REFERENCES public.timesheet_closures(id) ON DELETE CASCADE,
    reason TEXT NOT NULL,
    affected_dates TEXT[] DEFAULT '{}'::text[],
    attachment_url TEXT,
    status TEXT NOT NULL DEFAULT 'PENDING',
    reviewed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    review_notes TEXT,
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT timesheet_contests_status_check CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED'))
);

CREATE INDEX IF NOT EXISTS idx_timesheet_contests_tenant_status
    ON public.timesheet_contests (tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_timesheet_contests_contract
    ON public.timesheet_contests (tenant_id, contract_id);
CREATE INDEX IF NOT EXISTS idx_timesheet_contests_timesheet
    ON public.timesheet_contests (tenant_id, timesheet_id);

CREATE OR REPLACE FUNCTION public.fn_sync_timesheet_contests()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.contract_id IS NOT NULL AND (NEW.worker_id IS NULL OR NEW.company_id IS NULL) THEN
        SELECT ct.worker_id, ct.company_id INTO NEW.worker_id, NEW.company_id
        FROM public.contracts ct WHERE ct.id = NEW.contract_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_timesheet_contests ON public.timesheet_contests;
CREATE TRIGGER trg_sync_timesheet_contests
BEFORE INSERT OR UPDATE ON public.timesheet_contests
FOR EACH ROW EXECUTE FUNCTION public.fn_sync_timesheet_contests();

-- Habilita RLS
ALTER TABLE public.timesheet_contests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.timesheet_contests FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS timesheet_contests_isolation_policy ON public.timesheet_contests;
CREATE POLICY timesheet_contests_isolation_policy ON public.timesheet_contests
    USING (tenant_id = current_app_tenant_id())
    WITH CHECK (tenant_id = current_app_tenant_id());

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'couplerh_app') THEN
        GRANT ALL ON public.timesheet_contests TO couplerh_app;
    END IF;
END $$;
