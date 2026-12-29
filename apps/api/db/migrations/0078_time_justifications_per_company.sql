-- ==============================================================================
-- Migration 0078: Cadastro Parametrizável de Justificativas de Ponto por Empresa
-- ==============================================================================
-- 1. Cria public.time_justifications com suporte a justificativas exclusivas por
--    empresa (company_id) ou padrão global da organização (company_id IS NULL).
-- 2. Habilita RLS estrito com isolamento por tenant e escopo can_access_company.
-- 3. Adiciona justification_id opcional em time_punch_records e time_entry_adjustments
--    preservando o texto congelado (reason) para imutabilidade (Portaria MTP 671/2021).
-- 4. Seed inicial idempotente com as 13 justificativas padrão do sistema.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.time_justifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
    code VARCHAR(20),
    name VARCHAR(140) NOT NULL,
    description TEXT,
    category TEXT NOT NULL DEFAULT 'BOTH',
    legal_basis VARCHAR(180),
    abono_mode TEXT NOT NULL DEFAULT 'FULL_DAY',
    requires_notes BOOLEAN NOT NULL DEFAULT TRUE,
    requires_attachment BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ,
    CONSTRAINT time_justifications_category_check
        CHECK (category IN ('MANUAL_PUNCH', 'ABONO', 'BOTH')),
    CONSTRAINT time_justifications_abono_mode_check
        CHECK (abono_mode IN ('FULL_DAY', 'PARTIAL', 'JUSTIFICATION_ONLY'))
);

CREATE INDEX IF NOT EXISTS idx_time_justifications_lookup
    ON public.time_justifications (tenant_id, company_id, category, is_active, sort_order)
    WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_time_justifications_tenant_company_name
    ON public.time_justifications (tenant_id, company_id, lower(btrim(name)))
    NULLS NOT DISTINCT
    WHERE deleted_at IS NULL;

ALTER TABLE public.time_justifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.time_justifications FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS time_justifications_select_policy ON public.time_justifications;
CREATE POLICY time_justifications_select_policy ON public.time_justifications
    FOR SELECT
    USING (
        tenant_id = current_app_tenant_id()
        AND deleted_at IS NULL
        AND (
            current_app_user_id() IS NULL
            OR company_id IS NULL
            OR public.can_access_company(tenant_id, company_id)
        )
    );

DROP POLICY IF EXISTS time_justifications_write_policy ON public.time_justifications;
CREATE POLICY time_justifications_write_policy ON public.time_justifications
    FOR ALL
    USING (
        tenant_id = current_app_tenant_id()
        AND (
            current_app_user_id() IS NULL
            OR (
                (company_id IS NULL OR public.can_access_company(tenant_id, company_id))
                AND (
                    public.has_permission(tenant_id, 'manage_time_tracking')
                    OR public.has_permission(tenant_id, 'manage_settings')
                )
            )
        )
    )
    WITH CHECK (
        tenant_id = current_app_tenant_id()
        AND (
            current_app_user_id() IS NULL
            OR (
                (company_id IS NULL OR public.can_access_company(tenant_id, company_id))
                AND (
                    public.has_permission(tenant_id, 'manage_time_tracking')
                    OR public.has_permission(tenant_id, 'manage_settings')
                )
            )
        )
    );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.time_justifications TO couplerh_app;

-- Colunas opcionais de rastreabilidade mantendo imutabilidade do texto gravado
ALTER TABLE public.time_punch_records
    ADD COLUMN IF NOT EXISTS justification_id UUID REFERENCES public.time_justifications(id) ON DELETE SET NULL;

ALTER TABLE public.time_entry_adjustments
    ADD COLUMN IF NOT EXISTS justification_id UUID REFERENCES public.time_justifications(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_time_punch_records_justification
    ON public.time_punch_records (justification_id)
    WHERE justification_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_time_entry_adjustments_justification
    ON public.time_entry_adjustments (justification_id)
    WHERE justification_id IS NOT NULL;

-- Seed inicial idempotente por tenant existente (company_id IS NULL = padrão global editável)
WITH default_seed(code, name, description, category, legal_basis, abono_mode, requires_notes, requires_attachment, sort_order) AS (
    VALUES
        ('QEN', 'Queda de energia / Relógio parou', 'Queda de energia no estabelecimento / Relógio parou de funcionar', 'MANUAL_PUNCH', 'Portaria MTP nº 671/2021', 'JUSTIFICATION_ONLY', TRUE, FALSE, 10),
        ('ESQ', 'Esquecimento do colaborador', 'Esquecimento do registro de ponto pelo colaborador', 'MANUAL_PUNCH', 'Portaria MTP nº 671/2021', 'JUSTIFICATION_ONLY', TRUE, FALSE, 20),
        ('REP', 'Falha técnica no coletor REP', 'Inconsistência técnica no coletor / Biometria não reconhecida', 'MANUAL_PUNCH', 'Portaria MTP nº 671/2021', 'JUSTIFICATION_ONLY', TRUE, FALSE, 30),
        ('EXT', 'Serviço externo autorizado', 'Serviço externo autorizado / Trabalho fora da sede', 'MANUAL_PUNCH', 'Art. 62 / Portaria MTP nº 671/2021', 'JUSTIFICATION_ONLY', TRUE, FALSE, 40),
        ('ATE', 'Atestado Médico (Art. 473 CLT)', 'Apresentação de atestado médico conforme Art. 473 CLT', 'ABONO', 'Art. 473 CLT / Lei 605/49', 'FULL_DAY', TRUE, TRUE, 50),
        ('CMP', 'Declaração de Comparecimento Médico / Consulta', 'Declaração de comparecimento à consulta ou exame médico', 'ABONO', 'Liberalidade / Acordo Coletivo', 'PARTIAL', TRUE, TRUE, 60),
        ('LIB', 'Falta Abonada pela Empresa (Liberalidade)', 'Falta abonada por liberalidade da empresa', 'ABONO', 'Liberalidade do Empregador', 'FULL_DAY', TRUE, FALSE, 70),
        ('GAL', 'Casamento / Gala (3 dias - Art. 473 II CLT)', 'Licença gala por motivo de casamento (3 dias consecutivos - Art. 473 II CLT)', 'ABONO', 'Art. 473, II da CLT', 'FULL_DAY', TRUE, TRUE, 80),
        ('LUT', 'Falecimento / Luto (2 dias - Art. 473 I CLT)', 'Licença nojo por falecimento de cônjuge/ascendente/descendente (2 dias - Art. 473 I CLT)', 'ABONO', 'Art. 473, I da CLT', 'FULL_DAY', TRUE, TRUE, 90),
        ('SAN', 'Doação de Sangue Voluntária (Art. 473 IV CLT)', 'Doação de sangue voluntária devidamente comprovada (1 dia a cada 12 meses - Art. 473 IV CLT)', 'ABONO', 'Art. 473, IV da CLT', 'FULL_DAY', TRUE, TRUE, 100),
        ('JUD', 'Convocação Judicial / Júri / Eleitoral', 'Comparecimento perante a Justiça, Tribunal do Júri ou Justiça Eleitoral', 'ABONO', 'Art. 473, VIII CLT / Lei Eleitoral', 'FULL_DAY', TRUE, TRUE, 110),
        ('PAT', 'Licença Paternidade (5 dias CLT)', 'Licença paternidade (5 dias consecutivos - Art. 7º XIX CF / ADCT Art. 10 §1º)', 'ABONO', 'Art. 473, III CLT / ADCT Art. 10 §1º', 'FULL_DAY', TRUE, TRUE, 120),
        ('OUT', 'Outra Justificativa Deferida pelo DP', NULL, 'ABONO', 'Deferimento Administrativo DP/RH', 'FULL_DAY', TRUE, FALSE, 130)
)
INSERT INTO public.time_justifications (
    tenant_id,
    company_id,
    code,
    name,
    description,
    category,
    legal_basis,
    abono_mode,
    requires_notes,
    requires_attachment,
    is_active,
    sort_order
)
SELECT
    t.id,
    NULL,
    s.code,
    s.name,
    s.description,
    s.category,
    s.legal_basis,
    s.abono_mode,
    s.requires_notes,
    s.requires_attachment,
    TRUE,
    s.sort_order
FROM public.tenants t
CROSS JOIN default_seed s
WHERE NOT EXISTS (
    SELECT 1
    FROM public.time_justifications tj
    WHERE tj.tenant_id = t.id
      AND tj.company_id IS NULL
      AND lower(btrim(tj.name)) = lower(btrim(s.name))
      AND tj.deleted_at IS NULL
);
