-- ============================================================================
-- Migration 0067: Correção Integral do Motor RBAC (Perfis Padrão & Customizados)
-- ============================================================================
-- 1. Garante todas as permissões do catálogo em system_admin e tenant_admin.
-- 2. Corrige public.has_permission(uuid, text) para respeitar estritamente
--    tu.role_id quando presente (evitando vazamento de permissões por tu.role).
-- 3. Evolui public.update_tenant_user_access para gravar role_id, worker_id,
--    scope_mode, role e is_active com suporte a perfis customizados do tenant,
--    preservando integralmente as travas anti-escalada P0.
-- ============================================================================

-- 1. Sincroniza matriz completa de permissões para system_admin e tenant_admin
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.tenant_id IS NULL
  AND r.slug IN ('system_admin', 'tenant_admin')
ON CONFLICT DO NOTHING;

-- 2. Corrige has_permission para usar role_id exclusivo quando preenchido
CREATE OR REPLACE FUNCTION public.has_permission(p_tenant_id uuid, p_permission_slug text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.tenant_users tu
    JOIN public.users u ON u.id = tu.user_id
    LEFT JOIN public.roles r ON (
      (tu.role_id IS NOT NULL AND r.id = tu.role_id)
      OR (tu.role_id IS NULL AND r.tenant_id IS NULL AND r.slug = tu.role)
    )
    LEFT JOIN public.role_permissions rp ON rp.role_id = r.id
    LEFT JOIN public.permissions p ON p.id = rp.permission_id
    WHERE tu.user_id = public.current_app_user_id()
      AND tu.tenant_id = p_tenant_id
      AND tu.is_active = TRUE
      AND u.is_active = TRUE
      AND (
        -- 1. Super Admin Global tem acesso irrestrito
        tu.role = 'system_admin'
        OR r.slug = 'system_admin'
        -- 2. Permissão explícita concedida pelo papel vinculado
        OR p.slug = p_permission_slug
      )
  );
$function$;

-- 3. Remove assinatura antiga (4 args) e cria versão completa com defaults compatíveis (6 args)
DROP FUNCTION IF EXISTS public.update_tenant_user_access(uuid, text, uuid, boolean);
DROP FUNCTION IF EXISTS public.update_tenant_user_access(uuid, text, uuid, uuid, text, boolean);

CREATE OR REPLACE FUNCTION public.update_tenant_user_access(
  p_tenant_user_id uuid,
  p_role text,
  p_worker_id uuid DEFAULT NULL::uuid,
  p_is_active boolean DEFAULT true,
  p_role_id uuid DEFAULT NULL::uuid,
  p_scope_mode text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_caller_id UUID := public.current_app_user_id();
    v_target_tenant_id UUID;
    v_target_user_id UUID;
    v_target_role TEXT;
    v_target_role_id UUID;
    v_target_scope_mode TEXT;
    v_caller_actual_role TEXT;
    v_caller_active BOOLEAN;
    v_resolved_role_id UUID;
    v_resolved_role_slug TEXT;
    v_effective_scope_mode TEXT;
BEGIN
    -- 1. Exige autenticação
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Acesso nao autorizado: usuario nao autenticado.' USING ERRCODE = '42501';
    END IF;

    -- 2. Localiza o registro do tenant_user alvo
    SELECT tenant_id, user_id, role, role_id, scope_mode
    INTO v_target_tenant_id, v_target_user_id, v_target_role, v_target_role_id, v_target_scope_mode
    FROM public.tenant_users
    WHERE id = p_tenant_user_id;

    IF v_target_tenant_id IS NULL THEN
        RAISE EXCEPTION 'Usuario do tenant nao encontrado.' USING ERRCODE = 'P0002';
    END IF;

    -- 3. Identifica a role real e atividade do chamador no tenant
    SELECT tu.role, tu.is_active
    INTO v_caller_actual_role, v_caller_active
    FROM public.tenant_users tu
    WHERE tu.user_id = v_caller_id AND tu.tenant_id = v_target_tenant_id;

    IF v_caller_active IS NULL OR NOT v_caller_active THEN
        RAISE EXCEPTION 'Acesso negado: sua conta ou vinculo com a empresa esta inativo.' USING ERRCODE = '42501';
    END IF;

    -- 4. Regra de Bloqueio P0: Apenas system_admin e tenant_admin podem gerenciar usuários
    IF v_caller_actual_role NOT IN ('system_admin', 'tenant_admin') THEN
        RAISE EXCEPTION 'Acesso negado: Perfil % nao possui permissao para gerenciar usuarios ou alterar acessos.', COALESCE(v_caller_actual_role, 'Sem Perfil') USING ERRCODE = '42501';
    END IF;

    -- 5. Resolve role_id e slug real a partir da tabela public.roles
    IF p_role_id IS NOT NULL THEN
        SELECT r.id, r.slug
        INTO v_resolved_role_id, v_resolved_role_slug
        FROM public.roles r
        WHERE r.id = p_role_id
          AND (r.tenant_id = v_target_tenant_id OR (r.is_system = TRUE AND r.tenant_id IS NULL))
        LIMIT 1;

        IF v_resolved_role_id IS NULL THEN
            RAISE EXCEPTION 'Perfil de acesso (role_id) nao encontrado nesta organizacao.' USING ERRCODE = '22023';
        END IF;
    ELSE
        SELECT r.id, r.slug
        INTO v_resolved_role_id, v_resolved_role_slug
        FROM public.roles r
        WHERE r.slug = p_role
          AND (r.tenant_id = v_target_tenant_id OR (r.is_system = TRUE AND r.tenant_id IS NULL))
        ORDER BY (r.tenant_id IS NOT NULL) DESC
        LIMIT 1;

        IF v_resolved_role_slug IS NULL THEN
            IF p_role IN ('system_admin', 'tenant_admin', 'dp_analyst', 'manager', 'accountant', 'employee', 'sst_specialist', 'auditor') THEN
                v_resolved_role_slug := p_role;
            ELSE
                RAISE EXCEPTION 'Papel de acesso invalido: %', p_role USING ERRCODE = '22023';
            END IF;
        END IF;
    END IF;

    -- 6. Regra de Bloqueio P0: tenant_admin NUNCA pode promover a system_admin ou alterar um system_admin
    IF v_resolved_role_slug = 'system_admin' AND v_caller_actual_role != 'system_admin' THEN
        RAISE EXCEPTION 'Escalada de privilegio bloqueada: Apenas administradores do sistema podem conceder o perfil system_admin.' USING ERRCODE = '42501';
    END IF;

    IF v_target_role = 'system_admin' AND v_caller_actual_role != 'system_admin' THEN
        RAISE EXCEPTION 'Operacao proibida: Apenas administradores do sistema podem alterar o perfil de outro system_admin.' USING ERRCODE = '42501';
    END IF;

    -- 7. Bloqueio de auto-rebaixamento/auto-desativação para evitar lockout
    IF v_caller_id = v_target_user_id AND (v_resolved_role_slug != v_target_role OR p_is_active = FALSE) THEN
        RAISE EXCEPTION 'Operacao proibida: Um administrador nao pode desativar ou rebaixar seu proprio acesso.' USING ERRCODE = '42501';
    END IF;

    -- 8. Validação de worker_id se fornecido: deve pertencer ao mesmo tenant
    IF p_worker_id IS NOT NULL THEN
        IF NOT EXISTS (SELECT 1 FROM public.workers WHERE id = p_worker_id AND tenant_id = v_target_tenant_id) THEN
            RAISE EXCEPTION 'Colaborador selecionado nao pertence a esta empresa/tenant.' USING ERRCODE = '23503';
        END IF;
    END IF;

    -- 9. Validação de scope_mode
    v_effective_scope_mode := COALESCE(p_scope_mode, v_target_scope_mode, 'ALL');
    IF v_effective_scope_mode NOT IN ('ALL', 'RESTRICTED', 'OWN_TEAM', 'SELF_ONLY') THEN
        RAISE EXCEPTION 'Modo de escopo invalido: %', v_effective_scope_mode USING ERRCODE = '22023';
    END IF;

    -- 10. Atualização atômica completa
    UPDATE public.tenant_users SET
        role = v_resolved_role_slug,
        role_id = v_resolved_role_id,
        worker_id = p_worker_id,
        scope_mode = v_effective_scope_mode,
        is_active = p_is_active,
        updated_at = NOW()
    WHERE id = p_tenant_user_id;

    RETURN jsonb_build_object(
        'success', true,
        'tenant_user_id', p_tenant_user_id,
        'role', v_resolved_role_slug,
        'role_id', v_resolved_role_id,
        'worker_id', p_worker_id,
        'scope_mode', v_effective_scope_mode,
        'is_active', p_is_active,
        'updated_at', NOW()
    );
END;
$function$;

GRANT EXECUTE ON FUNCTION public.has_permission(uuid, text) TO couplerh_app;
GRANT EXECUTE ON FUNCTION public.update_tenant_user_access(uuid, text, uuid, boolean, uuid, text) TO couplerh_app;
