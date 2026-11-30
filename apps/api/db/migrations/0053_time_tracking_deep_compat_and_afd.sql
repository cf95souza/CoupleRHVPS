-- ==============================================================================
-- Migration 0053: Compatibilidade Profunda de Ponto, Banco de Horas e Arquivos AFD
-- 1. time_punch_daily_summaries: worker_id, company_id, date, minutos e status estendido
-- 2. time_bank_accounts: worker_id (com trigger e backfill)
-- 3. time_entry_adjustments: worker_id, company_id (com trigger e backfill)
-- 4. workers: contract_id, company_id (com backfill)
-- 5. Criação da tabela canônica public.afd_files (com RLS e permissões)
-- ==============================================================================

-- -----------------------------------------------------------------------------
-- 1. public.time_punch_daily_summaries
-- -----------------------------------------------------------------------------
ALTER TABLE public.time_punch_daily_summaries
    ADD COLUMN IF NOT EXISTS worker_id UUID REFERENCES public.workers(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS date DATE,
    ADD COLUMN IF NOT EXISTS expected_work_minutes INT DEFAULT 480,
    ADD COLUMN IF NOT EXISTS worked_minutes INT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS overtime_50_minutes INT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS overtime_100_minutes INT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS night_shift_minutes INT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS night_overtime_minutes INT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS delay_minutes INT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS absence_minutes INT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS break_taken_minutes INT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS break_expected_minutes INT DEFAULT 60,
    ADD COLUMN IF NOT EXISTS intrajornada_violation_minutes INT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS interjornada_violation_minutes INT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS time_bank_credited_minutes INT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS time_bank_debited_minutes INT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS inconsistencies TEXT[] DEFAULT '{}'::text[],
    ADD COLUMN IF NOT EXISTS approved_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS notes TEXT;

-- Atualiza restrição de status para cobrir todos os estados aceitos pelo frontend
ALTER TABLE public.time_punch_daily_summaries DROP CONSTRAINT IF EXISTS time_punch_daily_summaries_status_check;
ALTER TABLE public.time_punch_daily_summaries ADD CONSTRAINT time_punch_daily_summaries_status_check
    CHECK (status = ANY (ARRAY[
        'REGULAR'::text, 'ABSENCE'::text, 'HOLIDAY'::text, 'WEEKEND'::text,
        'LEAVE'::text, 'VACATION'::text, 'PENDING_APPROVAL'::text,
        'JUSTIFIED'::text, 'INCONSISTENT'::text, 'DAY_OFF'::text
    ]));

UPDATE public.time_punch_daily_summaries s
SET worker_id = ct.worker_id,
    company_id = ct.company_id,
    date = s.work_date
FROM public.contracts ct
WHERE ct.id = s.contract_id AND (s.worker_id IS NULL OR s.company_id IS NULL OR s.date IS NULL);

UPDATE public.time_punch_daily_summaries
SET date = work_date
WHERE date IS NULL AND work_date IS NOT NULL;

CREATE OR REPLACE FUNCTION public.fn_sync_daily_summary_worker()
RETURNS TRIGGER AS $$
BEGIN
    -- Sincroniza datas
    IF NEW.date IS NOT NULL AND NEW.work_date IS NULL THEN
        NEW.work_date := NEW.date;
    ELSIF NEW.work_date IS NOT NULL AND NEW.date IS NULL THEN
        NEW.date := NEW.work_date;
    END IF;

    -- Sincroniza vínculos com contratos
    IF NEW.contract_id IS NOT NULL AND (NEW.worker_id IS NULL OR NEW.company_id IS NULL) THEN
        SELECT ct.worker_id, ct.company_id INTO NEW.worker_id, NEW.company_id
        FROM public.contracts ct WHERE ct.id = NEW.contract_id;
    END IF;

    -- Sincroniza horas <-> minutos
    IF NEW.worked_minutes = 0 AND NEW.worked_hours > 0 THEN
        NEW.worked_minutes := ROUND(NEW.worked_hours * 60);
    ELSIF NEW.worked_hours = 0 AND NEW.worked_minutes > 0 THEN
        NEW.worked_hours := ROUND(NEW.worked_minutes::numeric / 60.0, 2);
    END IF;

    IF NEW.expected_work_minutes = 480 AND NEW.expected_hours > 0 AND NEW.expected_hours <> 8.00 THEN
        NEW.expected_work_minutes := ROUND(NEW.expected_hours * 60);
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_daily_summary_worker ON public.time_punch_daily_summaries;
CREATE TRIGGER trg_sync_daily_summary_worker
BEFORE INSERT OR UPDATE ON public.time_punch_daily_summaries
FOR EACH ROW EXECUTE FUNCTION public.fn_sync_daily_summary_worker();

CREATE INDEX IF NOT EXISTS idx_time_daily_summary_worker
    ON public.time_punch_daily_summaries (tenant_id, worker_id, date);
CREATE INDEX IF NOT EXISTS idx_time_daily_summary_company
    ON public.time_punch_daily_summaries (tenant_id, company_id, date);

-- -----------------------------------------------------------------------------
-- 2. public.time_bank_accounts
-- -----------------------------------------------------------------------------
ALTER TABLE public.time_bank_accounts
    ADD COLUMN IF NOT EXISTS worker_id UUID REFERENCES public.workers(id) ON DELETE CASCADE;

UPDATE public.time_bank_accounts a
SET worker_id = ct.worker_id
FROM public.contracts ct
WHERE ct.id = a.contract_id AND a.worker_id IS NULL;

CREATE OR REPLACE FUNCTION public.fn_sync_time_bank_worker()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.contract_id IS NOT NULL AND (NEW.worker_id IS NULL OR NEW.company_id IS NULL) THEN
        SELECT ct.worker_id, ct.company_id INTO NEW.worker_id, NEW.company_id
        FROM public.contracts ct WHERE ct.id = NEW.contract_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_time_bank_worker ON public.time_bank_accounts;
CREATE TRIGGER trg_sync_time_bank_worker
BEFORE INSERT OR UPDATE ON public.time_bank_accounts
FOR EACH ROW EXECUTE FUNCTION public.fn_sync_time_bank_worker();

CREATE INDEX IF NOT EXISTS idx_time_bank_accounts_worker
    ON public.time_bank_accounts (tenant_id, worker_id, status);

-- -----------------------------------------------------------------------------
-- 3. public.time_entry_adjustments
-- -----------------------------------------------------------------------------
ALTER TABLE public.time_entry_adjustments
    ADD COLUMN IF NOT EXISTS worker_id UUID REFERENCES public.workers(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE;

UPDATE public.time_entry_adjustments t
SET worker_id = ct.worker_id,
    company_id = ct.company_id
FROM public.contracts ct
WHERE ct.id = t.contract_id AND (t.worker_id IS NULL OR t.company_id IS NULL);

CREATE OR REPLACE FUNCTION public.fn_sync_time_adjustments_worker()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.contract_id IS NOT NULL AND (NEW.worker_id IS NULL OR NEW.company_id IS NULL) THEN
        SELECT ct.worker_id, ct.company_id INTO NEW.worker_id, NEW.company_id
        FROM public.contracts ct WHERE ct.id = NEW.contract_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_time_adjustments_worker ON public.time_entry_adjustments;
CREATE TRIGGER trg_sync_time_adjustments_worker
BEFORE INSERT OR UPDATE ON public.time_entry_adjustments
FOR EACH ROW EXECUTE FUNCTION public.fn_sync_time_adjustments_worker();

CREATE INDEX IF NOT EXISTS idx_time_entry_adjustments_worker
    ON public.time_entry_adjustments (tenant_id, worker_id, status);

-- -----------------------------------------------------------------------------
-- 4. public.workers (contract_id, company_id)
-- -----------------------------------------------------------------------------
ALTER TABLE public.workers
    ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS contract_id UUID REFERENCES public.contracts(id) ON DELETE SET NULL;

UPDATE public.workers w
SET contract_id = (SELECT ct.id FROM public.contracts ct WHERE ct.worker_id = w.id ORDER BY (ct.status = 'ACTIVE') DESC, ct.admission_date DESC LIMIT 1),
    company_id = (SELECT ct.company_id FROM public.contracts ct WHERE ct.worker_id = w.id ORDER BY (ct.status = 'ACTIVE') DESC, ct.admission_date DESC LIMIT 1)
WHERE w.contract_id IS NULL OR w.company_id IS NULL;

-- -----------------------------------------------------------------------------
-- 5. public.afd_files
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.afd_files (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
    device_id UUID REFERENCES public.time_devices(id) ON DELETE SET NULL,
    file_name TEXT NOT NULL,
    file_hash TEXT NOT NULL,
    file_size_bytes BIGINT NOT NULL DEFAULT 0,
    period_start DATE,
    period_end DATE,
    total_records INT NOT NULL DEFAULT 0,
    imported_records INT NOT NULL DEFAULT 0,
    duplicate_records INT NOT NULL DEFAULT 0,
    rejected_records INT NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'IMPORTED',
    error_message TEXT,
    uploaded_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_afd_files_tenant_company ON public.afd_files (tenant_id, company_id);
CREATE INDEX IF NOT EXISTS idx_afd_files_device ON public.afd_files (tenant_id, device_id);
CREATE INDEX IF NOT EXISTS idx_afd_files_hash ON public.afd_files (tenant_id, file_hash);

ALTER TABLE public.afd_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.afd_files FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS afd_files_isolation_policy ON public.afd_files;
CREATE POLICY afd_files_isolation_policy ON public.afd_files
    USING (tenant_id = current_app_tenant_id())
    WITH CHECK (tenant_id = current_app_tenant_id());

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'couplerh_app') THEN
        GRANT ALL ON public.afd_files TO couplerh_app;
    END IF;
END $$;
