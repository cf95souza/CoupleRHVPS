-- ==============================================================================
-- MIGRATION 0049: Compatibilidade e Colunas da Tabela public.terminations
-- Alinha public.terminations aos campos esperados pelo frontend de Rescisões:
-- - last_working_day (DATE)
-- - notice_period_type (TEXT)
-- - calculated_trct (JSONB)
-- - fgts_fine_percentage (NUMERIC)
-- - Trigger bidirecional de sincronização e flexibilização de NOT NULL
-- - Unique constraint em contract_id para suporte a upsert onConflict
-- ==============================================================================

-- 1. Adicionar colunas de compatibilidade
ALTER TABLE public.terminations
    ADD COLUMN IF NOT EXISTS last_working_day DATE,
    ADD COLUMN IF NOT EXISTS notice_period_type TEXT,
    ADD COLUMN IF NOT EXISTS calculated_trct JSONB,
    ADD COLUMN IF NOT EXISTS fgts_fine_percentage NUMERIC(5,2) DEFAULT 40.00;

-- 2. Flexibilizar restrições NOT NULL para colunas com contraparte
ALTER TABLE public.terminations
    ALTER COLUMN dismissal_date DROP NOT NULL,
    ALTER COLUMN projected_end_date DROP NOT NULL,
    ALTER COLUMN notice_type DROP NOT NULL,
    ALTER COLUMN notice_date DROP NOT NULL;

-- 3. Trigger para garantir sincronização mútua e preenchimento de campos canônicos
CREATE OR REPLACE FUNCTION public.fn_sync_terminations_compat()
RETURNS TRIGGER AS $$
BEGIN
    -- Sincroniza last_working_day e dismissal_date
    IF NEW.last_working_day IS NULL AND NEW.dismissal_date IS NOT NULL THEN
        NEW.last_working_day := NEW.dismissal_date;
    ELSIF NEW.dismissal_date IS NULL AND NEW.last_working_day IS NOT NULL THEN
        NEW.dismissal_date := NEW.last_working_day;
    END IF;

    -- Sincroniza notice_period_type e notice_type
    IF NEW.notice_period_type IS NULL AND NEW.notice_type IS NOT NULL THEN
        NEW.notice_period_type := NEW.notice_type;
    ELSIF NEW.notice_type IS NULL AND NEW.notice_period_type IS NOT NULL THEN
        NEW.notice_type := NEW.notice_period_type;
    END IF;

    -- Sincroniza calculated_trct e trct_data
    IF NEW.calculated_trct IS NULL AND NEW.trct_data IS NOT NULL THEN
        NEW.calculated_trct := NEW.trct_data;
    ELSIF NEW.trct_data IS NULL AND NEW.calculated_trct IS NOT NULL THEN
        NEW.trct_data := NEW.calculated_trct;
    END IF;

    -- Se calculated_trct existir, extrai valores para colunas monetárias se ainda estiverem zeradas
    IF NEW.calculated_trct IS NOT NULL AND (NEW.net_amount IS NULL OR NEW.net_amount = 0) THEN
        BEGIN
            NEW.gross_amount := COALESCE((NEW.calculated_trct->'totais'->>'proventos')::numeric, NEW.gross_amount, 0);
            NEW.deductions_amount := COALESCE((NEW.calculated_trct->'totais'->>'descontos')::numeric, NEW.deductions_amount, 0);
            NEW.net_amount := COALESCE((NEW.calculated_trct->'totais'->>'liquido')::numeric, NEW.net_amount, 0);
            NEW.fgts_fine_amount := COALESCE((NEW.calculated_trct->'encargos'->>'multaFgts')::numeric, NEW.fgts_fine_amount, 0);
        EXCEPTION WHEN OTHERS THEN
            -- Ignora falha de parse se formato customizado
        END;
    END IF;

    -- Valores padrão de contingência
    IF NEW.dismissal_date IS NULL THEN
        NEW.dismissal_date := CURRENT_DATE;
        NEW.last_working_day := CURRENT_DATE;
    END IF;

    IF NEW.projected_end_date IS NULL THEN
        NEW.projected_end_date := COALESCE(NEW.dismissal_date, CURRENT_DATE);
    END IF;

    IF NEW.notice_date IS NULL THEN
        NEW.notice_date := COALESCE(NEW.dismissal_date, CURRENT_DATE);
    END IF;

    IF NEW.notice_type IS NULL THEN
        NEW.notice_type := 'WORKED';
        NEW.notice_period_type := 'WORKED';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_terminations_compat ON public.terminations;
CREATE TRIGGER trg_sync_terminations_compat
BEFORE INSERT OR UPDATE ON public.terminations
FOR EACH ROW
EXECUTE FUNCTION public.fn_sync_terminations_compat();

-- 4. Constraint UNIQUE em contract_id para suporte a upsert onConflict
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.terminations'::regclass
          AND conname = 'uq_terminations_contract_id'
    ) THEN
        ALTER TABLE public.terminations
            ADD CONSTRAINT uq_terminations_contract_id UNIQUE (contract_id);
    END IF;
END $$;
