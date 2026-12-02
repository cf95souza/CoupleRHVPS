-- ==============================================================================
-- MIGRATION 0066: Compatibilidade das Abas de Perfil do Colaborador
-- (Reajustes Salariais, Histórico Funcional, Consignados e Eventos Fixos)
-- ==============================================================================

-- 1. public.contract_salaries (alias salary_adjustments)
ALTER TABLE public.contract_salaries
    ADD COLUMN IF NOT EXISTS old_salary NUMERIC(15,2),
    ADD COLUMN IF NOT EXISTS new_salary NUMERIC(15,2),
    ADD COLUMN IF NOT EXISTS percentage NUMERIC(6,2);

ALTER TABLE public.contract_salaries
    ALTER COLUMN amount DROP NOT NULL;

CREATE OR REPLACE FUNCTION public.fn_sync_contract_salaries_compat()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.new_salary IS NOT NULL AND NEW.amount IS NULL THEN
        NEW.amount := NEW.new_salary;
    ELSIF NEW.amount IS NOT NULL AND NEW.new_salary IS NULL THEN
        NEW.new_salary := NEW.amount;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_contract_salaries_compat ON public.contract_salaries;
CREATE TRIGGER trg_sync_contract_salaries_compat
BEFORE INSERT OR UPDATE ON public.contract_salaries
FOR EACH ROW EXECUTE FUNCTION public.fn_sync_contract_salaries_compat();

-- Garante RLS + permissões para couplerh_app em contract_salaries
ALTER TABLE public.contract_salaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contract_salaries FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contract_salaries_tenant_policy ON public.contract_salaries;
CREATE POLICY contract_salaries_tenant_policy ON public.contract_salaries
    USING (tenant_id = public.current_app_tenant_id())
    WITH CHECK (tenant_id = public.current_app_tenant_id());

-- 2. public.employment_contract_history (Linha do Tempo Funcional)
CREATE TABLE IF NOT EXISTS public.employment_contract_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    employment_contract_id UUID NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL,
    old_value TEXT,
    new_value TEXT,
    reason TEXT,
    event_date DATE NOT NULL DEFAULT CURRENT_DATE,
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_employment_contract_history_contract
    ON public.employment_contract_history (tenant_id, employment_contract_id, event_date DESC);

ALTER TABLE public.employment_contract_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employment_contract_history FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS employment_contract_history_tenant_policy ON public.employment_contract_history;
CREATE POLICY employment_contract_history_tenant_policy ON public.employment_contract_history
    USING (tenant_id = public.current_app_tenant_id())
    WITH CHECK (tenant_id = public.current_app_tenant_id());

-- 3. public.payroll_loans (alias employee_loans)
ALTER TABLE public.payroll_loans
    ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS bank_name TEXT,
    ADD COLUMN IF NOT EXISTS current_installment INT NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS end_date DATE,
    ADD COLUMN IF NOT EXISTS provision_on_advance BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS advance_provision_percentage NUMERIC(5,2) NOT NULL DEFAULT 40.00,
    ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'ACTIVE',
    ADD COLUMN IF NOT EXISTS notes TEXT;

ALTER TABLE public.payroll_loans
    ALTER COLUMN financial_institution DROP NOT NULL,
    ALTER COLUMN contract_number DROP NOT NULL,
    ALTER COLUMN total_amount DROP NOT NULL;

CREATE OR REPLACE FUNCTION public.fn_sync_payroll_loans_compat()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.bank_name IS NOT NULL AND (NEW.financial_institution IS NULL OR NEW.financial_institution = '') THEN
        NEW.financial_institution := NEW.bank_name;
    ELSIF NEW.financial_institution IS NOT NULL AND (NEW.bank_name IS NULL OR NEW.bank_name = '') THEN
        NEW.bank_name := NEW.financial_institution;
    END IF;
    IF NEW.total_amount IS NULL AND NEW.installment_amount IS NOT NULL AND NEW.total_installments IS NOT NULL THEN
        NEW.total_amount := ROUND(NEW.installment_amount * NEW.total_installments, 2);
    END IF;
    IF NEW.status IS NOT NULL THEN
        NEW.is_active := (UPPER(NEW.status) = 'ACTIVE');
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_payroll_loans_compat ON public.payroll_loans;
CREATE TRIGGER trg_sync_payroll_loans_compat
BEFORE INSERT OR UPDATE ON public.payroll_loans
FOR EACH ROW EXECUTE FUNCTION public.fn_sync_payroll_loans_compat();

-- 4. public.payroll_fixed_events (alias employee_fixed_events)
ALTER TABLE public.payroll_fixed_events
    ADD COLUMN IF NOT EXISTS value NUMERIC(15,2),
    ADD COLUMN IF NOT EXISTS quantity NUMERIC(10,4) DEFAULT 1,
    ADD COLUMN IF NOT EXISTS start_date DATE,
    ADD COLUMN IF NOT EXISTS end_date DATE,
    ADD COLUMN IF NOT EXISTS notes TEXT;

CREATE OR REPLACE FUNCTION public.fn_sync_payroll_fixed_events_compat()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.start_date IS NOT NULL AND NEW.valid_from IS NULL THEN
        NEW.valid_from := NEW.start_date;
    ELSIF NEW.valid_from IS NOT NULL AND NEW.start_date IS NULL THEN
        NEW.start_date := NEW.valid_from;
    END IF;
    IF NEW.end_date IS NOT NULL AND NEW.valid_to IS NULL THEN
        NEW.valid_to := NEW.end_date;
    ELSIF NEW.valid_to IS NOT NULL AND NEW.end_date IS NULL THEN
        NEW.end_date := NEW.valid_to;
    END IF;
    IF NEW.value IS NOT NULL THEN
        IF UPPER(COALESCE(NEW.value_type, 'AMOUNT')) = 'PERCENT' AND NEW.percentage IS NULL THEN
            NEW.percentage := NEW.value;
        ELSIF NEW.amount IS NULL THEN
            NEW.amount := NEW.value;
        END IF;
    ELSIF NEW.value IS NULL THEN
        NEW.value := COALESCE(NEW.amount, NEW.percentage);
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_payroll_fixed_events_compat ON public.payroll_fixed_events;
CREATE TRIGGER trg_sync_payroll_fixed_events_compat
BEFORE INSERT OR UPDATE ON public.payroll_fixed_events
FOR EACH ROW EXECUTE FUNCTION public.fn_sync_payroll_fixed_events_compat();

-- 5. Grants para a role da aplicacao
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'couplerh_app') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.contract_salaries TO couplerh_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.employment_contract_history TO couplerh_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.payroll_loans TO couplerh_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.payroll_fixed_events TO couplerh_app;
    END IF;
END $$;
