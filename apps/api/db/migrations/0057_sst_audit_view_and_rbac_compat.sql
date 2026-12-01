-- ==============================================================================
-- Migration 0057: SST (sst_health_exams), Trilha de Auditoria (audit_logs_view)
--                 e Compatibilidade RBAC (permissions.module)
-- 1. Criação da tabela canônica public.sst_health_exams (ASO / eSocial S-2220)
-- 2. Criação das views seguras public.audit_logs e public.audit_logs_view
--    sobre audit.logs com isolamento multitenant estrito
-- 3. Compatibilização de public.permissions com coluna module <-> category
-- ==============================================================================

-- -----------------------------------------------------------------------------
-- 1. public.sst_health_exams (Saúde e Segurança do Trabalho - ASO)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sst_health_exams (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
    contract_id UUID NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
    worker_id UUID REFERENCES public.workers(id) ON DELETE CASCADE,
    exam_type VARCHAR(50) NOT NULL DEFAULT 'PERIODIC',
    exam_date DATE NOT NULL DEFAULT CURRENT_DATE,
    next_exam_date DATE,
    doctor_name TEXT NOT NULL DEFAULT '',
    doctor_crm VARCHAR(50) NOT NULL DEFAULT '',
    doctor_uf VARCHAR(2),
    result VARCHAR(30) NOT NULL DEFAULT 'APTO',
    observations TEXT,
    file_url TEXT,
    esocial_event_id UUID,
    status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sst_health_exams_tenant_created
    ON public.sst_health_exams (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sst_health_exams_contract
    ON public.sst_health_exams (tenant_id, contract_id);
CREATE INDEX IF NOT EXISTS idx_sst_health_exams_company
    ON public.sst_health_exams (tenant_id, company_id);

CREATE OR REPLACE FUNCTION public.fn_sync_sst_health_exams()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.contract_id IS NOT NULL AND (NEW.worker_id IS NULL OR NEW.company_id IS NULL) THEN
        SELECT ct.worker_id, ct.company_id INTO NEW.worker_id, NEW.company_id
        FROM public.contracts ct
        WHERE ct.id = NEW.contract_id;
    END IF;
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_sst_health_exams ON public.sst_health_exams;
CREATE TRIGGER trg_sync_sst_health_exams
BEFORE INSERT OR UPDATE ON public.sst_health_exams
FOR EACH ROW EXECUTE FUNCTION public.fn_sync_sst_health_exams();

ALTER TABLE public.sst_health_exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sst_health_exams FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS sst_health_exams_isolation_policy ON public.sst_health_exams;
CREATE POLICY sst_health_exams_isolation_policy ON public.sst_health_exams
    USING (tenant_id = public.current_app_tenant_id())
    WITH CHECK (tenant_id = public.current_app_tenant_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.sst_health_exams TO couplerh_app;

-- -----------------------------------------------------------------------------
-- 2. public.audit_logs & public.audit_logs_view (Isolamento sobre audit.logs)
-- -----------------------------------------------------------------------------
GRANT USAGE ON SCHEMA audit TO couplerh_app;
GRANT SELECT ON audit.logs TO couplerh_app;

CREATE OR REPLACE VIEW public.audit_logs_view AS
SELECT
    l.id,
    l.tenant_id,
    l.created_at AS timestamp,
    l.created_at,
    l.action,
    l.table_name AS entity_type,
    l.table_name,
    COALESCE(l.record_id, '') AS entity_id,
    l.record_id,
    COALESCE(l.user_id, '00000000-0000-0000-0000-000000000000'::uuid) AS actor_id,
    l.user_id,
    COALESCE(l.new_data ->> 'reason', l.new_data ->> 'adjustment_reason', l.old_data ->> 'reason') AS reason,
    'v2.0'::text AS engine_version,
    l.old_data,
    l.new_data,
    l.changed_fields,
    l.ip_address,
    l.user_agent
FROM audit.logs l
WHERE l.tenant_id = public.current_app_tenant_id();

CREATE OR REPLACE VIEW public.audit_logs AS
SELECT * FROM public.audit_logs_view;

GRANT SELECT ON public.audit_logs_view TO couplerh_app;
GRANT SELECT ON public.audit_logs TO couplerh_app;

-- -----------------------------------------------------------------------------
-- 3. public.permissions (Compatibilidade module <-> category para tela RBAC)
-- -----------------------------------------------------------------------------
ALTER TABLE public.permissions
    ADD COLUMN IF NOT EXISTS module TEXT;

UPDATE public.permissions
SET module = COALESCE(module, category, 'GERAL')
WHERE module IS NULL;

CREATE OR REPLACE FUNCTION public.fn_sync_permissions_module()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.module IS NULL AND NEW.category IS NOT NULL THEN
        NEW.module := NEW.category;
    ELSIF NEW.category IS NULL AND NEW.module IS NOT NULL THEN
        NEW.category := NEW.module;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_permissions_module ON public.permissions;
CREATE TRIGGER trg_sync_permissions_module
BEFORE INSERT OR UPDATE ON public.permissions
FOR EACH ROW EXECUTE FUNCTION public.fn_sync_permissions_module();

GRANT SELECT, INSERT, UPDATE, DELETE ON public.roles TO couplerh_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.permissions TO couplerh_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.role_permissions TO couplerh_app;
