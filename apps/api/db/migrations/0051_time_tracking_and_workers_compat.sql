-- ==============================================================================
-- MIGRATION 0051: Compatibilidade de Ponto Eletrônico, Banco de Horas e Jornadas
-- Alinha public.workers, public.time_bank_accounts e public.work_shifts ao frontend:
-- 1. public.workers: pis_pasep (com trigger de sincronização para pis)
-- 2. public.time_bank_accounts: start_date, end_date, policy_type, validity_months,
--    warning_days_before_expiration, expiration_rule, status
-- 3. public.work_shifts: company_id, monthly_hours, standard_tolerance, divisor,
--    shifts, status (com trigger de sincronização para schedule_data e is_active)
-- 4. Seed da Jornada Padrão 44h (Seg a Sex)
-- ==============================================================================

-- -----------------------------------------------------------------------------
-- 1. public.workers (pis_pasep)
-- -----------------------------------------------------------------------------
ALTER TABLE public.workers
    ADD COLUMN IF NOT EXISTS pis_pasep VARCHAR(20);

UPDATE public.workers
SET pis_pasep = pis
WHERE pis_pasep IS NULL AND pis IS NOT NULL;

CREATE OR REPLACE FUNCTION public.fn_sync_workers_pis()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.pis_pasep IS NOT NULL AND (NEW.pis IS NULL OR NEW.pis = '') THEN
        NEW.pis := NEW.pis_pasep;
    ELSIF NEW.pis IS NOT NULL AND (NEW.pis_pasep IS NULL OR NEW.pis_pasep = '') THEN
        NEW.pis_pasep := NEW.pis;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_workers_pis ON public.workers;
CREATE TRIGGER trg_sync_workers_pis
BEFORE INSERT OR UPDATE ON public.workers
FOR EACH ROW EXECUTE FUNCTION public.fn_sync_workers_pis();

-- -----------------------------------------------------------------------------
-- 2. public.time_bank_accounts
-- -----------------------------------------------------------------------------
ALTER TABLE public.time_bank_accounts
    ADD COLUMN IF NOT EXISTS start_date DATE,
    ADD COLUMN IF NOT EXISTS end_date DATE,
    ADD COLUMN IF NOT EXISTS policy_type TEXT DEFAULT 'INDIVIDUAL_AGREEMENT',
    ADD COLUMN IF NOT EXISTS validity_months INT DEFAULT 6,
    ADD COLUMN IF NOT EXISTS warning_days_before_expiration INT DEFAULT 30,
    ADD COLUMN IF NOT EXISTS expiration_rule TEXT DEFAULT 'PAY_AS_OVERTIME',
    ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'ACTIVE';

CREATE INDEX IF NOT EXISTS idx_time_bank_accounts_status
    ON public.time_bank_accounts (tenant_id, status);

-- -----------------------------------------------------------------------------
-- 3. public.work_shifts (work_schedules)
-- -----------------------------------------------------------------------------
ALTER TABLE public.work_shifts
    ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS monthly_hours NUMERIC(5,2) DEFAULT 220.00,
    ADD COLUMN IF NOT EXISTS standard_tolerance INT DEFAULT 10,
    ADD COLUMN IF NOT EXISTS divisor NUMERIC(5,2) DEFAULT 220.00,
    ADD COLUMN IF NOT EXISTS shifts JSONB DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'ACTIVE';

CREATE INDEX IF NOT EXISTS idx_work_shifts_company
    ON public.work_shifts (tenant_id, company_id);

-- Atualiza CHECK constraint para aceitar tanto WEEKLY quanto STANDARD
DO $$
BEGIN
    ALTER TABLE public.work_shifts DROP CONSTRAINT IF EXISTS work_shifts_shift_type_check;
    ALTER TABLE public.work_shifts ADD CONSTRAINT work_shifts_shift_type_check
        CHECK (shift_type = ANY (ARRAY['WEEKLY'::text, 'STANDARD'::text, 'ROTATING_12X36'::text, 'SHIFT_12X36'::text, 'ROTATING_5X1'::text, 'ROTATING_6X1'::text, 'ROTATING_6X2'::text, 'ROTATING_4X2'::text, 'ROTATING_24X48'::text, 'FLEXIBLE'::text, 'FREE'::text]));
END $$;

CREATE OR REPLACE FUNCTION public.fn_sync_work_shifts_compat()
RETURNS TRIGGER AS $$
BEGIN
    -- Sincroniza status <-> is_active
    IF NEW.status IS NOT NULL THEN
        NEW.is_active := (UPPER(NEW.status) = 'ACTIVE');
    ELSIF NEW.is_active IS NOT NULL THEN
        NEW.status := CASE WHEN NEW.is_active THEN 'ACTIVE' ELSE 'INACTIVE' END;
    ELSE
        NEW.status := 'ACTIVE';
        NEW.is_active := TRUE;
    END IF;

    -- Normaliza shift_type
    IF NEW.shift_type IS NULL OR NEW.shift_type = 'STANDARD' THEN
        NEW.shift_type := 'WEEKLY';
    END IF;

    -- Sincroniza shifts <-> schedule_data
    IF NEW.shifts IS NOT NULL AND (NEW.schedule_data IS NULL OR NEW.schedule_data = '{}'::jsonb) THEN
        NEW.schedule_data := NEW.shifts;
    ELSIF NEW.schedule_data IS NOT NULL AND NEW.schedule_data <> '{}'::jsonb AND (NEW.shifts IS NULL OR NEW.shifts = '[]'::jsonb) THEN
        NEW.shifts := NEW.schedule_data;
    END IF;

    -- Gera divisor e monthly_hours se ausentes
    IF NEW.divisor IS NULL THEN
        NEW.divisor := COALESCE(NEW.monthly_hours, ROUND(COALESCE(NEW.weekly_hours, 44.0) * 5, 0), 220.0);
    END IF;
    IF NEW.monthly_hours IS NULL THEN
        NEW.monthly_hours := NEW.divisor;
    END IF;

    -- Gera código amigável se ausente
    IF NEW.code IS NULL OR TRIM(NEW.code) = '' THEN
        NEW.code := UPPER(SUBSTRING(REGEXP_REPLACE(COALESCE(NEW.name, 'JORNADA'), '[^a-zA-Z0-9]', '', 'g'), 1, 15)) || '_' || SUBSTRING(gen_random_uuid()::text, 1, 6);
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_work_shifts_compat ON public.work_shifts;
CREATE TRIGGER trg_sync_work_shifts_compat
BEFORE INSERT OR UPDATE ON public.work_shifts
FOR EACH ROW EXECUTE FUNCTION public.fn_sync_work_shifts_compat();

-- -----------------------------------------------------------------------------
-- 4. Seed de Jornada Padrão 44h se ausente
-- -----------------------------------------------------------------------------
INSERT INTO public.work_shifts (
    tenant_id, company_id, code, name, shift_type, weekly_hours, monthly_hours, divisor,
    standard_tolerance, status, is_active, schedule_data, shifts
)
SELECT
    t.id,
    NULL,
    'PADRAO_44H',
    'Jornada Administrativa 44h (Segunda a Sexta)',
    'WEEKLY',
    44.00,
    220.00,
    220.00,
    10,
    'ACTIVE',
    TRUE,
    '[
      {"day": 1, "entry": "08:00", "interval_start": "12:00", "interval_end": "13:00", "exit": "17:00", "is_working_day": true},
      {"day": 2, "entry": "08:00", "interval_start": "12:00", "interval_end": "13:00", "exit": "17:00", "is_working_day": true},
      {"day": 3, "entry": "08:00", "interval_start": "12:00", "interval_end": "13:00", "exit": "17:00", "is_working_day": true},
      {"day": 4, "entry": "08:00", "interval_start": "12:00", "interval_end": "13:00", "exit": "17:00", "is_working_day": true},
      {"day": 5, "entry": "08:00", "interval_start": "12:00", "interval_end": "13:00", "exit": "17:00", "is_working_day": true},
      {"day": 6, "entry": "", "interval_start": "", "interval_end": "", "exit": "", "is_working_day": false},
      {"day": 0, "entry": "", "interval_start": "", "interval_end": "", "exit": "", "is_working_day": false}
    ]'::jsonb,
    '[
      {"day": 1, "entry": "08:00", "interval_start": "12:00", "interval_end": "13:00", "exit": "17:00", "is_working_day": true},
      {"day": 2, "entry": "08:00", "interval_start": "12:00", "interval_end": "13:00", "exit": "17:00", "is_working_day": true},
      {"day": 3, "entry": "08:00", "interval_start": "12:00", "interval_end": "13:00", "exit": "17:00", "is_working_day": true},
      {"day": 4, "entry": "08:00", "interval_start": "12:00", "interval_end": "13:00", "exit": "17:00", "is_working_day": true},
      {"day": 5, "entry": "08:00", "interval_start": "12:00", "interval_end": "13:00", "exit": "17:00", "is_working_day": true},
      {"day": 6, "entry": "", "interval_start": "", "interval_end": "", "exit": "", "is_working_day": false},
      {"day": 0, "entry": "", "interval_start": "", "interval_end": "", "exit": "", "is_working_day": false}
    ]'::jsonb
FROM public.tenants t
WHERE NOT EXISTS (
    SELECT 1 FROM public.work_shifts existing WHERE existing.tenant_id = t.id AND existing.code = 'PADRAO_44H'
);
