-- ==============================================================================
-- Migration 0052: Tabela de Ajustes de Ponto do Portal / Ponto (time_entry_adjustments)
-- Suporte completo ao fluxo de inclusão de batidas manuais, abonos,
-- deslocamento de jornada e aprovações do DP/Gestor.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.time_entry_adjustments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    contract_id UUID NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
    time_entry_id UUID,
    requested_timestamp TIMESTAMPTZ,
    entry_type VARCHAR(20) DEFAULT 'IN',
    adjustment_reason TEXT,
    status VARCHAR(50) NOT NULL DEFAULT 'PENDING_APPROVAL',
    requested_by VARCHAR(255),
    approved_by VARCHAR(255),
    review_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_time_entry_adjustments_tenant_status 
    ON public.time_entry_adjustments (tenant_id, status);

CREATE INDEX IF NOT EXISTS idx_time_entry_adjustments_contract 
    ON public.time_entry_adjustments (tenant_id, contract_id, requested_timestamp);

-- Habilita RLS
ALTER TABLE public.time_entry_adjustments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.time_entry_adjustments FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS time_entry_adjustments_isolation_policy ON public.time_entry_adjustments;
CREATE POLICY time_entry_adjustments_isolation_policy ON public.time_entry_adjustments
    USING (tenant_id = current_app_tenant_id())
    WITH CHECK (tenant_id = current_app_tenant_id());

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'couplerh_app') THEN
        GRANT ALL ON public.time_entry_adjustments TO couplerh_app;
    END IF;
END $$;
