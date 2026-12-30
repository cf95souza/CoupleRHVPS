-- ==============================================================================
-- Migration 0081: Defaults Seguros em public.contracts (Matrícula e Estabelecimento)
-- e Compatibilidade de overtime_regime (OVERTIME_PAYROLL / HYBRID)
-- ==============================================================================

-- 1. Expande check constraint de overtime_regime para suportar os 3 regimes
--    oferecidos na UI de Contrato e Ponto (TIME_BANK, OVERTIME_PAYROLL, HYBRID)
--    além dos valores legados (STANDARD, EXEMPT).
DO $$
DECLARE
    v_conname TEXT;
BEGIN
    SELECT conname INTO v_conname
    FROM pg_constraint
    WHERE conrelid = 'public.contracts'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%overtime_regime%';

    IF v_conname IS NOT NULL THEN
        EXECUTE format('ALTER TABLE public.contracts DROP CONSTRAINT %I;', v_conname);
    END IF;
END $$;

ALTER TABLE public.contracts
    ADD CONSTRAINT contracts_overtime_regime_check
    CHECK (overtime_regime IN ('STANDARD', 'EXEMPT', 'TIME_BANK', 'OVERTIME_PAYROLL', 'HYBRID'));

-- 2. Trigger BEFORE INSERT em public.contracts para garantir:
--    a) Geração automática de registration_number único (MAT-0001...) caso omitido/vazio;
--    b) Resolução automática de establishment_id real da empresa quando omitido.
CREATE OR REPLACE FUNCTION public.fn_contracts_ensure_defaults()
RETURNS TRIGGER AS $$
DECLARE
    v_seq INT := 1;
    v_candidate TEXT;
    v_est_id UUID;
BEGIN
    -- Resolve establishment_id válido para a empresa se nulo ou inválido
    IF NEW.company_id IS NOT NULL THEN
        IF NEW.establishment_id IS NULL THEN
            SELECT e.id INTO v_est_id
            FROM public.establishments e
            WHERE e.tenant_id = NEW.tenant_id
              AND e.company_id = NEW.company_id
            ORDER BY (e.id = NEW.company_id) DESC, e.created_at ASC
            LIMIT 1;

            NEW.establishment_id := COALESCE(v_est_id, NEW.company_id);
        END IF;
    END IF;

    -- Gera matrícula automática única por (tenant_id, company_id) se não informada
    IF NEW.registration_number IS NULL OR BTRIM(NEW.registration_number) = '' THEN
        SELECT COALESCE(COUNT(*), 0) + 1 INTO v_seq
        FROM public.contracts
        WHERE tenant_id = NEW.tenant_id
          AND company_id = NEW.company_id;

        LOOP
            v_candidate := 'MAT-' || LPAD(v_seq::text, 4, '0');
            EXIT WHEN NOT EXISTS (
                SELECT 1
                FROM public.contracts c
                WHERE c.tenant_id = NEW.tenant_id
                  AND c.company_id = NEW.company_id
                  AND c.registration_number = v_candidate
            );
            v_seq := v_seq + 1;
        END LOOP;

        NEW.registration_number := v_candidate;
    ELSE
        NEW.registration_number := BTRIM(NEW.registration_number);
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_contracts_ensure_defaults ON public.contracts;
CREATE TRIGGER trg_contracts_ensure_defaults
    BEFORE INSERT ON public.contracts
    FOR EACH ROW EXECUTE FUNCTION public.fn_contracts_ensure_defaults();
