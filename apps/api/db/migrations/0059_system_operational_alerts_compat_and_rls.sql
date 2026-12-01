-- ==============================================================================
-- Migration 0059: Compatibilização e RLS de public.system_operational_alerts
-- Item V11.5-01:
-- 1. Adiciona colunas canônicas de multi-tenancy e observabilidade frontend:
--    tenant_id, subsystem, error_code, resolved, resolution_notes
-- 2. Sincroniza bidirecionalmente is_resolved <-> resolved e category <-> subsystem
-- 3. Habilita e força RLS (isolamento estrito por tenant + acesso de sistema interno)
-- 4. Concede permissões à role restrita couplerh_app
-- ==============================================================================

-- 1. Evolução de colunas (idempotente)
ALTER TABLE public.system_operational_alerts
    ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS subsystem VARCHAR(50) NOT NULL DEFAULT 'GENERAL',
    ADD COLUMN IF NOT EXISTS error_code VARCHAR(100),
    ADD COLUMN IF NOT EXISTS resolved BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS resolution_notes TEXT;

-- Permitir default 'SYSTEM' em category para inserts via frontend que informam subsystem
ALTER TABLE public.system_operational_alerts
    ALTER COLUMN category SET DEFAULT 'SYSTEM';

-- Expandir CHECK constraint de category para compatibilizar subsistemas operacionais
DO $$
DECLARE
    v_constraint_name TEXT;
BEGIN
    FOR v_constraint_name IN
        SELECT con.conname
        FROM pg_constraint con
        JOIN pg_class rel ON rel.oid = con.conrelid
        JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
        WHERE nsp.nspname = 'public'
          AND rel.relname = 'system_operational_alerts'
          AND con.contype = 'c'
          AND pg_get_constraintdef(con.oid) LIKE '%category%'
    LOOP
        EXECUTE format('ALTER TABLE public.system_operational_alerts DROP CONSTRAINT %I', v_constraint_name);
    END LOOP;
END $$;

ALTER TABLE public.system_operational_alerts
    ADD CONSTRAINT system_operational_alerts_category_check
    CHECK (category IN (
        'DATABASE', 'STORAGE', 'QUEUE', 'AUTH', 'BACKUP', 'SYSTEM', 'SECURITY',
        'PAYROLL', 'TIME_TRACKING', 'DOCUMENT_SIGNING', 'GENERAL'
    ));

-- 2. Backfill seguro para registros existentes
UPDATE public.system_operational_alerts
SET resolved = COALESCE(is_resolved, FALSE)
WHERE resolved IS DISTINCT FROM COALESCE(is_resolved, FALSE);

UPDATE public.system_operational_alerts
SET subsystem = CASE
    WHEN category IN ('SECURITY', 'AUTH') THEN 'SECURITY'
    WHEN category IN ('PAYROLL', 'TIME_TRACKING', 'DOCUMENT_SIGNING', 'GENERAL') THEN category
    ELSE 'GENERAL'
END
WHERE subsystem = 'GENERAL' AND category IN ('SECURITY', 'AUTH', 'PAYROLL', 'TIME_TRACKING', 'DOCUMENT_SIGNING');

UPDATE public.system_operational_alerts a
SET tenant_id = (a.metadata ->> 'tenant_id')::uuid
WHERE a.tenant_id IS NULL
  AND (a.metadata ->> 'tenant_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  AND EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = (a.metadata ->> 'tenant_id')::uuid);

-- 3. Trigger de sincronização bidirecional (resolved <-> is_resolved, category <-> subsystem, tenant_id)
CREATE OR REPLACE FUNCTION public.fn_sync_system_operational_alerts()
RETURNS TRIGGER AS $$
DECLARE
    v_meta_tenant TEXT;
BEGIN
    -- Sincronização de status de resolução (compatibilidade AlertService <-> ObservabilityService)
    IF TG_OP = 'INSERT' THEN
        IF COALESCE(NEW.resolved, FALSE) OR COALESCE(NEW.is_resolved, FALSE) THEN
            NEW.resolved := TRUE;
            NEW.is_resolved := TRUE;
        ELSE
            NEW.resolved := FALSE;
            NEW.is_resolved := FALSE;
        END IF;
    ELSIF TG_OP = 'UPDATE' THEN
        IF NEW.resolved IS DISTINCT FROM OLD.resolved THEN
            NEW.is_resolved := NEW.resolved;
        ELSIF NEW.is_resolved IS DISTINCT FROM OLD.is_resolved THEN
            NEW.resolved := NEW.is_resolved;
        END IF;
    END IF;

    -- Garante preenchimento de category a partir de subsystem
    IF NEW.category IS NULL OR NEW.category = '' THEN
        NEW.category := CASE
            WHEN NEW.subsystem IN ('SECURITY', 'PAYROLL', 'TIME_TRACKING', 'DOCUMENT_SIGNING', 'GENERAL') THEN NEW.subsystem
            ELSE 'SYSTEM'
        END;
    END IF;

    -- Garante preenchimento de subsystem a partir de category
    IF NEW.subsystem IS NULL OR NEW.subsystem = '' THEN
        NEW.subsystem := CASE
            WHEN NEW.category IN ('SECURITY', 'AUTH') THEN 'SECURITY'
            WHEN NEW.category IN ('PAYROLL', 'TIME_TRACKING', 'DOCUMENT_SIGNING', 'GENERAL') THEN NEW.category
            ELSE 'GENERAL'
        END;
    END IF;

    -- Se tenant_id não foi informado explicitamente, tenta herdar de metadata->>'tenant_id'
    IF NEW.tenant_id IS NULL AND NEW.metadata IS NOT NULL THEN
        v_meta_tenant := NEW.metadata ->> 'tenant_id';
        IF v_meta_tenant IS NOT NULL AND v_meta_tenant ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
            IF EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = v_meta_tenant::uuid) THEN
                NEW.tenant_id := v_meta_tenant::uuid;
            END IF;
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_system_operational_alerts ON public.system_operational_alerts;
CREATE TRIGGER trg_sync_system_operational_alerts
BEFORE INSERT OR UPDATE ON public.system_operational_alerts
FOR EACH ROW EXECUTE FUNCTION public.fn_sync_system_operational_alerts();

-- 4. Índices otimizados para consulta por tenant e status
CREATE INDEX IF NOT EXISTS idx_operational_alerts_tenant_resolved
    ON public.system_operational_alerts (tenant_id, resolved, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_operational_alerts_tenant_subsystem
    ON public.system_operational_alerts (tenant_id, subsystem, resolved);

-- 5. Segurança: RLS (Isolamento estrito multi-tenant + suporte a processos internos de sistema sem sessão HTTP)
ALTER TABLE public.system_operational_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_operational_alerts FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS system_operational_alerts_tenant_policy ON public.system_operational_alerts;
CREATE POLICY system_operational_alerts_tenant_policy ON public.system_operational_alerts
    USING (
        (public.current_app_tenant_id() IS NOT NULL AND tenant_id = public.current_app_tenant_id())
        OR (public.current_app_tenant_id() IS NULL AND public.current_app_user_id() IS NULL)
    )
    WITH CHECK (
        (public.current_app_tenant_id() IS NOT NULL AND tenant_id = public.current_app_tenant_id())
        OR (public.current_app_tenant_id() IS NULL AND public.current_app_user_id() IS NULL)
    );

-- 6. Privilégios para role restrita da aplicação
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'couplerh_app') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.system_operational_alerts TO couplerh_app;
    END IF;
END $$;
