-- ==============================================================================
-- MIGRATION 0065: Compatibilidade Integral do Perfil do Colaborador & Escalas
-- Adiciona campos opcionais de contatos/emergência/endereço/banco em public.workers
-- e campos de ciclo de escala em public.contract_work_shifts (alias employee_scales).
-- ==============================================================================

ALTER TABLE public.workers
    ADD COLUMN IF NOT EXISTS social_name TEXT,
    ADD COLUMN IF NOT EXISTS corporate_email TEXT,
    ADD COLUMN IF NOT EXISTS mobile TEXT,
    ADD COLUMN IF NOT EXISTS emergency_contact_name TEXT,
    ADD COLUMN IF NOT EXISTS emergency_contact_phone TEXT,
    ADD COLUMN IF NOT EXISTS emergency_contact_relation TEXT,
    ADD COLUMN IF NOT EXISTS reference_point TEXT,
    ADD COLUMN IF NOT EXISTS residence_type TEXT,
    ADD COLUMN IF NOT EXISTS country TEXT DEFAULT 'Brasil',
    ADD COLUMN IF NOT EXISTS bank_name TEXT;

ALTER TABLE public.contract_work_shifts
    ADD COLUMN IF NOT EXISTS cycle_type TEXT NOT NULL DEFAULT 'WEEKLY',
    ADD COLUMN IF NOT EXISTS worked_days INT,
    ADD COLUMN IF NOT EXISTS free_days INT,
    ADD COLUMN IF NOT EXISTS weekly_schedule JSONB;

-- Preenche mobile a partir de phone se mobile estiver vazio
UPDATE public.workers
SET mobile = phone
WHERE mobile IS NULL AND phone IS NOT NULL;
