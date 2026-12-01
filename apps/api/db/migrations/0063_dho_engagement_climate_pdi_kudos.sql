-- ==============================================================================
-- Migration 0063: DHO — Engajamento & Retenção: Pulse de Clima Anônimo,
--                 PDI (Plano de Desenvolvimento Individual / 1:1) e Mural Kudos
-- Item V12-07
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. TERMÔMETRO DE CLIMA SEMANAL 100% ANÔNIMO (public.dho_climate_pulses)
--    Não armazena worker_id; utiliza responder_hash (SHA-256) para impedir
--    duplicidade semanal preservando anonimato criptográfico real.
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.dho_climate_pulses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    org_unit_id UUID REFERENCES public.org_units(id) ON DELETE SET NULL,
    week_start_date DATE NOT NULL,
    mood_score INT NOT NULL CHECK (mood_score BETWEEN 1 AND 5),
    comment TEXT,
    responder_hash VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_dho_climate_pulse_week_hash UNIQUE (tenant_id, week_start_date, responder_hash)
);

CREATE INDEX IF NOT EXISTS idx_dho_climate_pulses_tenant_week
    ON public.dho_climate_pulses (tenant_id, week_start_date DESC);
CREATE INDEX IF NOT EXISTS idx_dho_climate_pulses_unit
    ON public.dho_climate_pulses (tenant_id, org_unit_id, week_start_date DESC);

-- ------------------------------------------------------------------------------
-- 2. PDI — PLANO DE DESENVOLVIMENTO INDIVIDUAL & 1:1
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.dho_pdi_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    worker_id UUID NOT NULL REFERENCES public.workers(id) ON DELETE CASCADE,
    cycle_id UUID REFERENCES public.dho_evaluation_cycles(id) ON DELETE SET NULL,
    created_by_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    focus_pillar VARCHAR(30) NOT NULL DEFAULT 'POTENTIAL'
        CHECK (focus_pillar IN ('PERFORMANCE', 'POTENTIAL', 'CULTURE', 'LEADERSHIP', 'TECHNICAL')),
    description TEXT,
    mentor_notes TEXT,
    target_date DATE,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE', 'COMPLETED', 'PAUSED', 'CANCELLED')),
    progress_percent INT NOT NULL DEFAULT 0 CHECK (progress_percent BETWEEN 0 AND 100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dho_pdi_plans_tenant_worker
    ON public.dho_pdi_plans (tenant_id, worker_id, status);

CREATE TABLE IF NOT EXISTS public.dho_pdi_actions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    plan_id UUID NOT NULL REFERENCES public.dho_pdi_plans(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    action_type VARCHAR(20) NOT NULL DEFAULT 'COURSE'
        CHECK (action_type IN ('COURSE', 'MENTORING', 'PROJECT', 'READING', 'ONE_ON_ONE')),
    due_date DATE,
    is_completed BOOLEAN NOT NULL DEFAULT FALSE,
    completed_at TIMESTAMPTZ,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dho_pdi_actions_plan
    ON public.dho_pdi_actions (tenant_id, plan_id);

-- ------------------------------------------------------------------------------
-- 3. MURAL DE RECONHECIMENTO — KUDOS / VALORES CORPORATIVOS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.dho_kudos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    from_worker_id UUID NOT NULL REFERENCES public.workers(id) ON DELETE CASCADE,
    to_worker_id UUID NOT NULL REFERENCES public.workers(id) ON DELETE CASCADE,
    company_value VARCHAR(30) NOT NULL DEFAULT 'COLABORACAO'
        CHECK (company_value IN ('COLABORACAO', 'EXCELENCIA', 'DONO', 'INOVACAO', 'LIDERANCA', 'CLIENTE')),
    message TEXT NOT NULL,
    is_public BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_dho_kudos_not_self CHECK (from_worker_id <> to_worker_id)
);

CREATE INDEX IF NOT EXISTS idx_dho_kudos_tenant_created
    ON public.dho_kudos (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_dho_kudos_to_worker
    ON public.dho_kudos (tenant_id, to_worker_id);

-- ------------------------------------------------------------------------------
-- 4. RLS ENABLE + FORCE, AUDITORIA T29 E GRANTS PARA couplerh_app
-- ------------------------------------------------------------------------------
ALTER TABLE public.dho_climate_pulses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dho_climate_pulses FORCE ROW LEVEL SECURITY;

ALTER TABLE public.dho_pdi_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dho_pdi_plans FORCE ROW LEVEL SECURITY;

ALTER TABLE public.dho_pdi_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dho_pdi_actions FORCE ROW LEVEL SECURITY;

ALTER TABLE public.dho_kudos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dho_kudos FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS dho_climate_pulses_tenant_policy ON public.dho_climate_pulses;
CREATE POLICY dho_climate_pulses_tenant_policy ON public.dho_climate_pulses
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id())
    WITH CHECK (tenant_id = public.current_app_tenant_id());

DROP POLICY IF EXISTS dho_pdi_plans_tenant_policy ON public.dho_pdi_plans;
CREATE POLICY dho_pdi_plans_tenant_policy ON public.dho_pdi_plans
    FOR ALL
    USING (
        tenant_id = public.current_app_tenant_id()
        AND (
            worker_id = public.current_app_worker_id()
            OR public.has_permission(tenant_id, 'manage_dho')
            OR public.has_permission(tenant_id, 'view_dho_results')
            OR EXISTS (
                SELECT 1 FROM public.get_leader_team_worker_ids(public.current_app_worker_id(), TRUE) t
                WHERE t.worker_id = dho_pdi_plans.worker_id
            )
        )
    )
    WITH CHECK (tenant_id = public.current_app_tenant_id());

DROP POLICY IF EXISTS dho_pdi_actions_tenant_policy ON public.dho_pdi_actions;
CREATE POLICY dho_pdi_actions_tenant_policy ON public.dho_pdi_actions
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id())
    WITH CHECK (tenant_id = public.current_app_tenant_id());

DROP POLICY IF EXISTS dho_kudos_tenant_policy ON public.dho_kudos;
CREATE POLICY dho_kudos_tenant_policy ON public.dho_kudos
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id())
    WITH CHECK (tenant_id = public.current_app_tenant_id());

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.triggers WHERE trigger_name = 'trg_audit_dho_pdi_plans') THEN
        CREATE TRIGGER trg_audit_dho_pdi_plans
            AFTER INSERT OR UPDATE OR DELETE ON public.dho_pdi_plans
            FOR EACH ROW EXECUTE FUNCTION audit.audit_trigger_func();
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.triggers WHERE trigger_name = 'trg_audit_dho_pdi_actions') THEN
        CREATE TRIGGER trg_audit_dho_pdi_actions
            AFTER INSERT OR UPDATE OR DELETE ON public.dho_pdi_actions
            FOR EACH ROW EXECUTE FUNCTION audit.audit_trigger_func();
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.triggers WHERE trigger_name = 'trg_audit_dho_kudos') THEN
        CREATE TRIGGER trg_audit_dho_kudos
            AFTER INSERT OR UPDATE OR DELETE ON public.dho_kudos
            FOR EACH ROW EXECUTE FUNCTION audit.audit_trigger_func();
    END IF;
END $$;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'couplerh_app') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.dho_climate_pulses TO couplerh_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.dho_pdi_plans TO couplerh_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.dho_pdi_actions TO couplerh_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.dho_kudos TO couplerh_app;
    END IF;
END $$;
