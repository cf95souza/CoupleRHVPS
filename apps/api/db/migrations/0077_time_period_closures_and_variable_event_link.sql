-- ==============================================================================
-- Migration 0077: Tabela public.time_period_closures e vínculo com payroll_variable_events
-- ==============================================================================
-- Corrige o fluxo de Fechamento de Ponto no módulo TimeTracking / Folha:
-- 1. Cria public.time_period_closures para registrar o fechamento por competência/empresa.
-- 2. Habilita RLS estrito com isolamento de tenant e escopo por empresa (can_access_company).
-- 3. Adiciona time_period_closure_id em public.payroll_variable_events para rastreabilidade.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.time_period_closures (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
    payroll_period_id UUID NOT NULL REFERENCES public.payroll_periods(id) ON DELETE CASCADE,
    period_start DATE NOT NULL,
    period_end DATE NOT NULL,
    status TEXT NOT NULL DEFAULT 'CLOSED',
    total_contracts INTEGER NOT NULL DEFAULT 0,
    total_events_generated INTEGER NOT NULL DEFAULT 0,
    summary JSONB NOT NULL DEFAULT '{}'::jsonb,
    closed_by TEXT,
    closed_at TIMESTAMPTZ,
    reopened_by TEXT,
    reopened_at TIMESTAMPTZ,
    reopen_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT time_period_closures_status_check CHECK (status IN ('OPEN', 'PROCESSING', 'CLOSED', 'REOPENED')),
    CONSTRAINT uq_time_period_closures_period UNIQUE NULLS NOT DISTINCT (tenant_id, payroll_period_id, company_id)
);

CREATE INDEX IF NOT EXISTS idx_time_period_closures_lookup
    ON public.time_period_closures (tenant_id, payroll_period_id, company_id);

ALTER TABLE public.time_period_closures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.time_period_closures FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS time_period_closures_isolation_policy ON public.time_period_closures;
CREATE POLICY time_period_closures_isolation_policy ON public.time_period_closures
    FOR ALL
    USING (
        tenant_id = current_app_tenant_id()
        AND (
            current_app_user_id() IS NULL
            OR company_id IS NULL
            OR public.can_access_company(tenant_id, company_id)
        )
    )
    WITH CHECK (
        tenant_id = current_app_tenant_id()
        AND (
            current_app_user_id() IS NULL
            OR company_id IS NULL
            OR public.can_access_company(tenant_id, company_id)
        )
    );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.time_period_closures TO couplerh_app;

-- Rastreabilidade na tabela de eventos variáveis da folha
ALTER TABLE public.payroll_variable_events
    ADD COLUMN IF NOT EXISTS time_period_closure_id UUID REFERENCES public.time_period_closures(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_payroll_variable_events_closure
    ON public.payroll_variable_events (time_period_closure_id);
