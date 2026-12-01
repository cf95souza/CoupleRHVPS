-- ==============================================================================
-- Migration 0058: View segura public.user_profiles e RPC list_tenant_users_with_profiles
-- 1. View public.user_profiles expondo apenas metadados seguros de perfil
--    restritos aos usuários do tenant autenticado (sem password_hash/dados sensíveis)
-- 2. Função RPC public.list_tenant_users_with_profiles() retornando JSONB
--    enriquecido para a tela de Usuários & Perfis (RBAC)
-- ==============================================================================

-- -----------------------------------------------------------------------------
-- 1. View segura public.user_profiles (Isolada por Tenant)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.user_profiles AS
SELECT
    u.id,
    u.full_name,
    u.email::text AS email,
    u.phone,
    u.is_active,
    u.created_at,
    u.updated_at
FROM public.users u
WHERE u.deleted_at IS NULL
  AND EXISTS (
      SELECT 1
      FROM public.tenant_users tu
      WHERE tu.user_id = u.id
        AND tu.tenant_id = public.current_app_tenant_id()
  );

GRANT SELECT ON public.user_profiles TO couplerh_app;

-- -----------------------------------------------------------------------------
-- 2. RPC public.list_tenant_users_with_profiles() -> JSONB
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.list_tenant_users_with_profiles()
RETURNS JSONB AS $$
DECLARE
    v_tenant_id UUID := public.current_app_tenant_id();
    v_result JSONB;
BEGIN
    IF v_tenant_id IS NULL THEN
        RETURN '[]'::jsonb;
    END IF;

    SELECT COALESCE(
        jsonb_agg(
            jsonb_build_object(
                'tenant_user_id', tu.id,
                'user_id', tu.user_id,
                'tenant_id', tu.tenant_id,
                'role', COALESCE(tu.role, 'employee'),
                'role_id', tu.role_id,
                'role_name', COALESCE(r.name, tu.role, 'Colaborador'),
                'worker_id', tu.worker_id,
                'worker_name', w.full_name,
                'worker_cpf', w.cpf,
                'full_name', COALESCE(u.full_name, w.full_name, 'Usuário do Sistema'),
                'email', COALESCE(u.email::text, ''),
                'scope_mode', COALESCE(tu.scope_mode, 'ALL'),
                'is_active', COALESCE(tu.is_active, true),
                'created_at', tu.created_at
            )
            ORDER BY COALESCE(u.full_name, w.full_name, u.email::text) ASC
        ),
        '[]'::jsonb
    )
    INTO v_result
    FROM public.tenant_users tu
    JOIN public.users u ON u.id = tu.user_id AND u.deleted_at IS NULL
    LEFT JOIN public.roles r ON r.id = tu.role_id
    LEFT JOIN public.workers w ON w.id = tu.worker_id
    WHERE tu.tenant_id = v_tenant_id;

    RETURN v_result;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.list_tenant_users_with_profiles() TO couplerh_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tenant_user_scopes TO couplerh_app;
