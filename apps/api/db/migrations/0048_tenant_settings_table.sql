-- ==============================================================================
-- Migration 0048: Tabela Canônica de Configurações do Tenant (tenant_settings)
-- Suporte completo a configurações gerais, de segurança e de notificações
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.tenant_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  timezone TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
  timesheet_cutoff_day INTEGER NOT NULL DEFAULT 25,
  esocial_environment TEXT NOT NULL DEFAULT 'producao',
  session_timeout_minutes INTEGER NOT NULL DEFAULT 60,
  require_mfa_roles JSONB NOT NULL DEFAULT '["system_admin", "tenant_admin"]'::jsonb,
  max_login_attempts INTEGER NOT NULL DEFAULT 5,
  notify_vacation_warning BOOLEAN NOT NULL DEFAULT true,
  vacation_warning_days INTEGER NOT NULL DEFAULT 60,
  notify_timesheet_cutoff BOOLEAN NOT NULL DEFAULT true,
  timesheet_cutoff_warning_days INTEGER NOT NULL DEFAULT 5,
  notify_aso_expiration BOOLEAN NOT NULL DEFAULT true,
  aso_expiration_warning_days INTEGER NOT NULL DEFAULT 30,
  notify_salary_advances BOOLEAN NOT NULL DEFAULT true,
  notify_payroll_divergences BOOLEAN NOT NULL DEFAULT true,
  notify_esocial_inconsistencies BOOLEAN NOT NULL DEFAULT true,
  in_app_notifications_enabled BOOLEAN NOT NULL DEFAULT true,
  email_notifications_enabled BOOLEAN NOT NULL DEFAULT false,
  dp_notification_email TEXT,
  whatsapp_notifications_enabled BOOLEAN NOT NULL DEFAULT false,
  dp_notification_phone TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CONSTRAINT tenant_settings_tenant_id_key UNIQUE (tenant_id)
);

-- Popula registro inicial para os tenants existentes
INSERT INTO public.tenant_settings (tenant_id)
SELECT id FROM public.tenants
ON CONFLICT (tenant_id) DO NOTHING;

-- Habilita RLS
ALTER TABLE public.tenant_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_settings FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_settings_isolation_policy ON public.tenant_settings;
CREATE POLICY tenant_settings_isolation_policy ON public.tenant_settings
  USING (tenant_id = current_app_tenant_id())
  WITH CHECK (tenant_id = current_app_tenant_id());

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'couplerh_app') THEN
    GRANT ALL ON public.tenant_settings TO couplerh_app;
  END IF;
END $$;
