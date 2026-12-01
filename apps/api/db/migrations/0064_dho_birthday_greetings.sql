-- ==============================================================================
-- Migration 0064: DHO — Persistência de Descarte do Modal de Aniversário (V12-08)
-- Garante que o modal de parabéns seja exibido uma única vez no dia do
-- aniversário em cada ano, mesmo que o colaborador troque de dispositivo.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.dho_birthday_dismissals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    worker_id UUID NOT NULL REFERENCES public.workers(id) ON DELETE CASCADE,
    celebration_year INT NOT NULL CHECK (celebration_year BETWEEN 2000 AND 2150),
    dismissed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_dho_birthday_dismissal_year UNIQUE (tenant_id, worker_id, celebration_year)
);

CREATE INDEX IF NOT EXISTS idx_dho_birthday_dismissals_lookup
    ON public.dho_birthday_dismissals (tenant_id, worker_id, celebration_year);

ALTER TABLE public.dho_birthday_dismissals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dho_birthday_dismissals FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS dho_birthday_dismissals_tenant_policy ON public.dho_birthday_dismissals;
CREATE POLICY dho_birthday_dismissals_tenant_policy ON public.dho_birthday_dismissals
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id())
    WITH CHECK (tenant_id = public.current_app_tenant_id());

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'couplerh_app') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.dho_birthday_dismissals TO couplerh_app;
    END IF;
END $$;
