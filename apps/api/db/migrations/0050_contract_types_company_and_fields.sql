-- ==============================================================================
-- MIGRATION 0050: Suporte a Multi-Empresa e Campos Canônicos em contract_types
-- Alinha public.contract_types ao módulo de Organização e Vínculos Trabalhistas:
-- - company_id (UUID) com FK para public.companies
-- - category (TEXT), term_type (TEXT), default_days (INT), status (TEXT)
-- - Flexibilização de code NOT NULL e trigger de auto-preenchimento
-- - Seed inicial de tipos de contrato padrão CLT / Estágio / Aprendiz
-- ==============================================================================

-- 1. Adicionar colunas corporativas e de modelo contratual
ALTER TABLE public.contract_types
    ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'CLT',
    ADD COLUMN IF NOT EXISTS term_type TEXT NOT NULL DEFAULT 'INDETERMINADO',
    ADD COLUMN IF NOT EXISTS default_days INT,
    ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'ACTIVE';

-- 2. Flexibilizar code para permitir geração automática
ALTER TABLE public.contract_types
    ALTER COLUMN code DROP NOT NULL;

-- 3. Índices de performance
CREATE INDEX IF NOT EXISTS idx_contract_types_company
    ON public.contract_types (tenant_id, company_id);

CREATE INDEX IF NOT EXISTS idx_contract_types_status
    ON public.contract_types (tenant_id, status);

-- 4. Trigger de compatibilidade e preenchimento de metadados
CREATE OR REPLACE FUNCTION public.fn_sync_contract_types_compat()
RETURNS TRIGGER AS $$
BEGIN
    -- Gera código amigável e único se não fornecido
    IF NEW.code IS NULL OR TRIM(NEW.code) = '' THEN
        NEW.code := UPPER(SUBSTRING(REGEXP_REPLACE(COALESCE(NEW.name, 'TIPO'), '[^a-zA-Z0-9]', '', 'g'), 1, 15)) || '_' || SUBSTRING(gen_random_uuid()::text, 1, 6);
    END IF;

    -- Sincroniza category com regime de cálculo e flags de encargos
    IF NEW.category IS NOT NULL THEN
        IF UPPER(NEW.category) = 'CLT' THEN
            NEW.is_clt := TRUE;
            NEW.calculation_regime := 'CLT';
            NEW.esocial_category_code := '101';
        ELSIF UPPER(NEW.category) = 'ESTAGIO' THEN
            NEW.is_clt := FALSE;
            NEW.calculation_regime := 'INTERN';
            NEW.esocial_category_code := '901';
            NEW.has_fgts := FALSE;
            NEW.has_inss := FALSE;
        ELSIF UPPER(NEW.category) = 'APRENDIZ' THEN
            NEW.is_clt := TRUE;
            NEW.calculation_regime := 'APPRENTICE';
            NEW.esocial_category_code := '103';
        ELSIF UPPER(NEW.category) = 'PJ' OR UPPER(NEW.category) = 'AUTONOMO' THEN
            NEW.is_clt := FALSE;
            NEW.calculation_regime := 'AUTONOMOUS_RPA';
            NEW.esocial_category_code := '701';
            NEW.has_fgts := FALSE;
            NEW.has_13th := FALSE;
            NEW.has_vacation := FALSE;
        END IF;
    END IF;

    -- Padrões de segurança
    IF NEW.status IS NULL THEN
        NEW.status := 'ACTIVE';
    END IF;

    IF NEW.term_type IS NULL THEN
        NEW.term_type := 'INDETERMINADO';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_contract_types_compat ON public.contract_types;
CREATE TRIGGER trg_sync_contract_types_compat
BEFORE INSERT OR UPDATE ON public.contract_types
FOR EACH ROW
EXECUTE FUNCTION public.fn_sync_contract_types_compat();

-- 5. Seed inicial de Tipos de Contrato padrão se ausentes
INSERT INTO public.contract_types (
    tenant_id, company_id, code, name, category, term_type, is_clt,
    has_inss, has_fgts, has_13th, has_vacation, status
)
SELECT
    t.id AS tenant_id,
    NULL AS company_id,
    ct_seed.code,
    ct_seed.name,
    ct_seed.category,
    ct_seed.term_type,
    ct_seed.is_clt,
    ct_seed.has_inss,
    ct_seed.has_fgts,
    ct_seed.has_13th,
    ct_seed.has_vacation,
    'ACTIVE' AS status
FROM public.tenants t
CROSS JOIN (
    VALUES
        ('CLT_INDET', 'CLT - Prazo Indeterminado', 'CLT', 'INDETERMINADO', TRUE, TRUE, TRUE, TRUE, TRUE),
        ('CLT_DETER', 'CLT - Prazo Determinado (Experiência)', 'CLT', 'DETERMINADO', TRUE, TRUE, TRUE, TRUE, TRUE),
        ('ESTAGIO', 'Estágio Lei 11.788/2008', 'ESTAGIO', 'DETERMINADO', FALSE, FALSE, FALSE, FALSE, TRUE),
        ('APRENDIZ', 'Aprendizagem Lei 10.097/2000', 'APRENDIZ', 'DETERMINADO', TRUE, TRUE, TRUE, TRUE, TRUE)
) AS ct_seed(code, name, category, term_type, is_clt, has_inss, has_fgts, has_13th, has_vacation)
WHERE NOT EXISTS (
    SELECT 1 FROM public.contract_types existing
    WHERE existing.tenant_id = t.id AND existing.code = ct_seed.code
);
