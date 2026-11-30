-- ==============================================================================
-- Migration 0047: Visão de Compatibilidade Canônica public.people
-- Cria visão sobre public.workers para retrocompatibilidade com queries legadas
-- ==============================================================================

CREATE OR REPLACE VIEW public.people AS
SELECT 
  id,
  tenant_id,
  user_id,
  full_name,
  cpf,
  rg,
  rg_issuer,
  rg_state,
  pis,
  ctps_number,
  ctps_series,
  ctps_state,
  birth_date,
  gender,
  marital_status,
  race_ethnicity,
  mother_name,
  father_name,
  email,
  phone,
  address_zip,
  address_street,
  address_number,
  address_complement,
  address_district,
  address_city,
  address_state,
  bank_code,
  bank_agency,
  bank_account,
  bank_account_type,
  pix_key,
  pix_key_type,
  is_apprentice,
  is_active,
  created_at,
  updated_at,
  deleted_at
FROM public.workers;

-- Concede privilégios para o role da aplicação Fastify
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'couplerh_app') THEN
    GRANT SELECT ON public.people TO couplerh_app;
  END IF;
END $$;
