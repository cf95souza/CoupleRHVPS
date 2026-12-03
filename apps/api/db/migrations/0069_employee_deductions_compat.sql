-- ==============================================================================
-- MIGRATION 0069: Compatibilidade de public.employee_deductions
-- (amount_type, value, notes e tipos LOAN / ADVANCE / COPARTICIPATION / UNION)
-- ==============================================================================

ALTER TABLE public.employee_deductions
    ADD COLUMN IF NOT EXISTS amount_type TEXT,
    ADD COLUMN IF NOT EXISTS value NUMERIC(15,2),
    ADD COLUMN IF NOT EXISTS notes TEXT;

DO $$
BEGIN
    ALTER TABLE public.employee_deductions DROP CONSTRAINT IF EXISTS employee_deductions_deduction_type_check;
    ALTER TABLE public.employee_deductions ADD CONSTRAINT employee_deductions_deduction_type_check
        CHECK (deduction_type = ANY (ARRAY[
            'ALIMONY'::text,
            'JUDICIAL_ATTACHMENT'::text,
            'CONSIGNMENT'::text,
            'LOAN'::text,
            'ADVANCE'::text,
            'COPARTICIPATION'::text,
            'UNION'::text,
            'OTHER'::text
        ]));
END $$;

CREATE OR REPLACE FUNCTION public.fn_sync_employee_deductions_compat()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.amount_type IS NOT NULL AND NEW.value IS NOT NULL THEN
        IF UPPER(NEW.amount_type) = 'PERCENTAGE' THEN
            NEW.amount_type := 'PERCENTAGE';
            NEW.percentage := NEW.value;
            NEW.fixed_amount := NULL;
        ELSE
            NEW.amount_type := 'FIXED';
            NEW.fixed_amount := NEW.value;
            NEW.percentage := NULL;
        END IF;
    ELSIF NEW.percentage IS NOT NULL THEN
        NEW.amount_type := 'PERCENTAGE';
        NEW.value := NEW.percentage;
    ELSIF NEW.fixed_amount IS NOT NULL THEN
        NEW.amount_type := 'FIXED';
        NEW.value := NEW.fixed_amount;
    END IF;

    IF NEW.apply_on_types IS NULL OR array_length(NEW.apply_on_types, 1) IS NULL THEN
        IF COALESCE(NEW.deduct_on_advance, FALSE) THEN
            NEW.apply_on_types := ARRAY['ADVANCE']::text[];
        ELSE
            NEW.apply_on_types := ARRAY['MONTHLY']::text[];
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_employee_deductions_compat ON public.employee_deductions;
CREATE TRIGGER trg_sync_employee_deductions_compat
BEFORE INSERT OR UPDATE ON public.employee_deductions
FOR EACH ROW EXECUTE FUNCTION public.fn_sync_employee_deductions_compat();

-- Backfill para registros já existentes
UPDATE public.employee_deductions
SET
    amount_type = CASE WHEN percentage IS NOT NULL THEN 'PERCENTAGE' ELSE 'FIXED' END,
    value = COALESCE(percentage, fixed_amount, 0)
WHERE amount_type IS NULL OR value IS NULL;
